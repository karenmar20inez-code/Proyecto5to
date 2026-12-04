const mongoose = require('mongoose');
const { pluginCifrado, estaCifrado } = require('../Services/seguridad/cifrado');

const ESTADOS = ['activo', 'baja'];
const SEXOS = ['Femenino', 'Masculino', 'Otro'];

/** Edad cumplida a una fecha dada (por omisión, hoy). */
function edadEnFecha(fechaNacimiento, fecha = new Date()) {
  if (!fechaNacimiento) return null;
  const n = new Date(fechaNacimiento);
  const f = new Date(fecha);
  let edad = f.getUTCFullYear() - n.getUTCFullYear();
  const m = f.getUTCMonth() - n.getUTCMonth();
  if (m < 0 || (m === 0 && f.getUTCDate() < n.getUTCDate())) edad -= 1;
  return edad;
}

/* NUTRIONIX no es para menores de edad: solo pacientes de 18 años o más */
const EDAD_MINIMA = 18;
const MENSAJE_MAYORIA = 'NUTRIONIX es solo para personas mayores de 18 años';

/* Valida un formato solo si el valor no está cifrado (el cifrado ocurre al guardar) */
const formato = (regex) => (v) => !v || estaCifrado(v) || regex.test(v);

/**
 * Identificación del paciente. Los datos clínicos viven en colecciones
 * propias ligadas por `pacienteId` (ver docs/arquitectura-clinica.md).
 * Teléfono, dirección y contacto de emergencia se guardan cifrados.
 */
const pacienteSchema = new mongoose.Schema(
  {
    nombreCompleto: {
      type: String,
      required: [true, 'El nombre completo es obligatorio'],
      trim: true,
      minlength: [3, 'El nombre completo debe tener al menos 3 caracteres'],
      maxlength: [120, 'El nombre completo no puede exceder 120 caracteres'],
    },
    fechaNacimiento: {
      type: Date,
      validate: [
        {
          validator: (v) => !v || (v <= new Date() && v >= new Date('1900-01-01')),
          message: 'Fecha de nacimiento no válida',
        },
        {
          // NUTRIONIX es solo para personas mayores de edad
          validator: (v) => !v || edadEnFecha(v) >= EDAD_MINIMA,
          message: MENSAJE_MAYORIA,
        },
      ],
    },
    // Edad declarada (registros anteriores). Si hay fecha de nacimiento se recalcula al guardar.
    edad: {
      type: Number,
      min: [EDAD_MINIMA, MENSAJE_MAYORIA],
      max: [120, 'La edad no puede ser mayor a 120 años'],
      validate: { validator: Number.isInteger, message: 'La edad debe ser un número entero' },
    },
    curp: {
      type: String, trim: true, uppercase: true,
      validate: { validator: formato(/^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d$/), message: 'CURP con formato no válido' },
    },
    correo: {
      type: String,
      required: [true, 'El correo electrónico es obligatorio'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'El correo electrónico no es válido'],
    },
    telefono: {
      type: String,
      required: [true, 'El teléfono es obligatorio'],
      trim: true,
      validate: { validator: formato(/^[0-9+()\-\s]{7,20}$/), message: 'El teléfono no es válido' },
    },
    direccion: { type: String, trim: true },
    ocupacion: { type: String, trim: true, maxlength: 120 },
    contactoEmergencia: {
      nombre: { type: String, trim: true },
      parentesco: { type: String, trim: true, maxlength: 60 },
      telefono: { type: String, trim: true, validate: { validator: formato(/^[0-9+()\-\s]{7,20}$/), message: 'Teléfono de emergencia no válido' } },
    },
    sexo: {
      type: String,
      enum: { values: SEXOS, message: 'El sexo debe ser Femenino, Masculino u Otro' },
    },
    // Objetivo nutricional general: lo asigna el nutriólogo después del alta (ya no es obligatorio al registrar).
    // Los registros existentes conservan el suyo.
    objetivo: {
      type: String,
      trim: true,
      maxlength: [200, 'El objetivo no puede exceder 200 caracteres'],
    },
    // Historial de cambios del objetivo general (lo asigna solo el personal con escritura clínica). Solo se agrega.
    historialObjetivo: [{
      _id: false,
      fecha: { type: Date, default: Date.now },
      usuarioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' },
      usuario: { type: String, trim: true },
      anterior: { type: String, trim: true, maxlength: 200 },
      nuevo: { type: String, trim: true, maxlength: 200 },
      motivo: { type: String, trim: true, maxlength: 300 },
    }],
    peso: { type: Number, min: [1, 'El peso debe ser mayor a 0 kg'], max: [400, 'El peso no puede exceder 400 kg'] },
    estatura: { type: Number, min: [30, 'La estatura debe ser de al menos 30 cm'], max: [250, 'La estatura no puede exceder 250 cm'] },
    // Peso habitual referido por el paciente (opcional, sin valor por omisión): para el % de pérdida de Blackburn
    pesoHabitualKg: { type: Number, min: [1, 'El peso habitual debe ser mayor a 0 kg'], max: [400, 'El peso habitual no puede exceder 400 kg'] },
    fechaRegistro: { type: Date, default: Date.now },
    estado: {
      type: String,
      enum: { values: ESTADOS, message: 'El estado debe ser "activo" o "baja"' },
      default: 'activo',
    },
    // Plan de alimentación asignado (catálogo de dietas del frontend)
    dietaId: { type: String, trim: true, default: '' },
    /* Consultorio al que pertenece (ámbito del personal administrativo ligado a un consultorio) */
    consultorioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Consultorio', index: true },
    /* Cómo se asignó la dieta actual: 'automatica' (según sus preferencias; se reevalúa si cambian) o
       'profesional' (la eligió el personal; la asignación automática nunca la reemplaza) */
    dietaAsignacion: {
      origen: { type: String, enum: ['automatica', 'profesional'] },
      fecha: Date,
      motivo: { type: String, trim: true, maxlength: 300 },
      // Requerimiento de energía registrado al asignar (solo personal clínico; el portal no lo devuelve)
      kcalReferencia: { type: Number, min: 0, max: 15000 },
      origenKcal: { type: String, enum: ['prescripción vigente', 'plan nutricional vigente', 'respaldo'] },
    },
    /* Cómo se dio de alta: por el personal o por el propio paciente en «Crear cuenta» */
    origenRegistro: { type: String, enum: ['personal', 'portal'], default: 'personal' },
    /* Nutriólogo asignado automáticamente al registrarse (sorteado en el servidor entre los autorizados).
       `usuarioId` se llena cuando existe la cuenta de nutriólogo con ese nombre (entonces es el responsable
       del expediente). El paciente no puede cambiarlo. */
    nutriologoAsignado: {
      nombre: { type: String, trim: true, maxlength: 120 },
      usuarioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' },
      fecha: Date,
    },
  },
  { timestamps: true, versionKey: false }
);

pacienteSchema.pre('validate', function completarEdad() {
  if (this.fechaNacimiento) this.edad = edadEnFecha(this.fechaNacimiento);
  // Quien se registra solo da nombre, correo y teléfono: la fecha de nacimiento se captura en su primera consulta
  if ((this.edad === undefined || this.edad === null) && this.origenRegistro !== 'portal') {
    this.invalidate('fechaNacimiento', 'Indica la fecha de nacimiento (o la edad en registros anteriores)');
  }
});

pacienteSchema.plugin(pluginCifrado, {
  rutas: ['telefono', 'direccion', 'contactoEmergencia.nombre', 'contactoEmergencia.telefono'],
});

module.exports = mongoose.model('Paciente', pacienteSchema);
module.exports.ESTADOS = ESTADOS;
module.exports.SEXOS = SEXOS;
module.exports.edadEnFecha = edadEnFecha;
module.exports.EDAD_MINIMA = EDAD_MINIMA;
module.exports.MENSAJE_MAYORIA = MENSAJE_MAYORIA;
