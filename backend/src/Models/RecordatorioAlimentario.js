const mongoose = require('mongoose');
const { pluginCifrado } = require('../Services/seguridad/cifrado');

/** Tiempos de comida del recordatorio de 24 horas (en el orden del día) */
const TIEMPOS_COMIDA = {
  desayuno: 'Desayuno',
  colacion_matutina: 'Colación matutina',
  comida: 'Comida',
  colacion_vespertina: 'Colación vespertina',
  cena: 'Cena',
  otros: 'Otros',
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const alimentoSchema = new mongoose.Schema({
  alimento: { type: String, required: [true, 'Indica el alimento o bebida'], trim: true, maxlength: 200 },
  cantidad: { type: String, trim: true, maxlength: 60 }, // tal como lo refiere el paciente: "2", "1/2", "150"
  porcion: { type: String, trim: true, maxlength: 60 }, // medida casera o unidad: "taza", "piezas", "g"
}, { _id: false });

const comidaSchema = new mongoose.Schema({
  tiempo: { type: String, enum: { values: Object.keys(TIEMPOS_COMIDA), message: 'Tiempo de comida no válido' }, required: true },
  hora: { type: String, trim: true, match: [HORA, 'La hora debe tener formato HH:MM'] },
  alimentos: { type: [alimentoSchema], default: [] },
  bebidas: { type: [alimentoSchema], default: [] },
  observaciones: { type: String, trim: true, maxlength: 500 },
}, { _id: false });

/**
 * Recordatorio de 24 horas: lo que el paciente refiere haber comido y bebido el día anterior,
 * organizado por tiempo de comida. Solo registra lo referido; no calcula energía ni equivalentes.
 * Versionado como los antecedentes (`grupoId` / `version` / `vigente`); los textos se guardan cifrados.
 */
const recordatorioSchema = new mongoose.Schema(
  {
    pacienteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Paciente', required: true, index: true },
    consultaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Consulta' },
    fechaRecordada: { type: Date, required: [true, 'Indica el día que se recuerda'] },
    diaHabitual: { type: Boolean, default: true }, // ¿fue un día habitual para el paciente?
    comidas: {
      type: [comidaSchema],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'Registra al menos un tiempo de comida' },
    },
    observaciones: { type: String, trim: true, maxlength: 1000 },

    registradoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    registradoPorNombre: String,
    grupoId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    version: { type: Number, default: 1 },
    vigente: { type: Boolean, default: true },
    motivoCambio: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true, versionKey: false }
);

recordatorioSchema.index({ pacienteId: 1, vigente: 1, fechaRecordada: -1 });
// Una sola versión vigente por grupo y números de versión únicos (respaldo del cambio atómico de vigencia)
recordatorioSchema.index({ grupoId: 1, version: 1 }, { unique: true });
recordatorioSchema.index({ grupoId: 1 }, { unique: true, partialFilterExpression: { vigente: true }, name: 'grupo_vigente_unico' });
recordatorioSchema.pre('validate', function validarFecha() {
  if (this.fechaRecordada && this.fechaRecordada > new Date()) this.invalidate('fechaRecordada', 'El día recordado no puede ser futuro');
});
recordatorioSchema.plugin(pluginCifrado, {
  rutas: [
    'comidas.alimentos.alimento', 'comidas.alimentos.cantidad', 'comidas.alimentos.porcion',
    'comidas.bebidas.alimento', 'comidas.bebidas.cantidad', 'comidas.bebidas.porcion',
    'comidas.observaciones', 'observaciones', 'motivoCambio',
  ],
});

module.exports = mongoose.model('RecordatorioAlimentario', recordatorioSchema, 'recordatorios24h');
module.exports.TIEMPOS_COMIDA = TIEMPOS_COMIDA;
