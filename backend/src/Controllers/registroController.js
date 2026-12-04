/**
 * Registro autónomo de pacientes (público).
 *
 *  POST /api/auth/registro  { nombre, fechaNacimiento (AAAA-MM-DD, 18 años o más), correo, telefono, contrasena, mensaje?, aceptaPrivacidad: true }
 *  NUTRIONIX no es para menores de edad: sin fecha de nacimiento o con menos de 18 años no se crea la cuenta.
 *
 * Crea en un solo paso, sin aprobación manual:
 *   1. el paciente (identificación) y su expediente clínico,
 *   2. su cuenta con rol PACIENTE (el rol lo fija el servidor; cualquier rol enviado se ignora),
 *   3. el registro de su consentimiento (aviso de privacidad y datos sensibles),
 *   4. la asignación aleatoria de su nutriólogo (Axel Ponce, Julio Cadena o Luis Mata).
 * La cuenta queda activa de inmediato y entra con su correo y contraseña.
 *
 * Seguridad: contraseña con la política y el hash scrypt de siempre; límite de registros por IP;
 * campos permitidos en lista blanca; si algo falla se deshace lo creado (no quedan registros a medias).
 */
const Paciente = require('../Models/Paciente');
const Expediente = require('../Models/Expediente');
const Usuario = require('../Models/Usuario');
const Consentimiento = require('../Models/Consentimiento');
const { generarHash, validarPolitica } = require('../Services/seguridad/contrasenas');
const { registrarAuditoria } = require('../Services/auditoria');
const { ErrorHttp, controlador } = require('../Services/http');
const { sortearNutriologo, cuentaDe } = require('../Services/pacientes/asignacionNutriologo');

const VERSION_AVISO = 'Aviso web (registro en línea)'; // máx. 40 caracteres (Consentimiento.versionDocumento)
const OBJETIVO_INICIAL = 'Por definir en la primera consulta';
const BIENVENIDA = '¡Tu cuenta NUTRIONIX ha sido creada exitosamente! Ya puedes comenzar a utilizar tu espacio de bienestar nutricional.';

/* Límite por IP (memoria del proceso): REGISTROS_MAX_POR_IP por hora (5 por omisión) */
const MAX_POR_IP = Number(process.env.REGISTROS_MAX_POR_IP) || 5;
const porIp = new Map();
function limitar(ip) {
  const ahora = Date.now();
  const reg = porIp.get(ip) || { n: 0, desde: ahora };
  if (ahora - reg.desde > 3600000) { reg.n = 0; reg.desde = ahora; }
  reg.n += 1;
  porIp.set(ip, reg);
  if (reg.n > MAX_POR_IP) throw new ErrorHttp(429, 'Demasiados registros desde esta conexión. Intenta más tarde.');
}

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^[0-9+()\-\s]{7,20}$/;
const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

/** Valida los datos del formulario; devuelve los datos limpios o lanza 400 con errores por campo */
function validar(body = {}) {
  const datos = {
    nombre: texto(body.nombre).replace(/\s+/g, ' '),
    correo: texto(body.correo).toLowerCase(),
    telefono: texto(body.telefono),
    mensaje: texto(body.mensaje),
  };
  const errores = {};
  if (datos.nombre.length < 3 || datos.nombre.length > 120) errores.nombre = 'Escribe tu nombre completo (3 a 120 caracteres)';
  if (!CORREO.test(datos.correo) || datos.correo.length > 254) errores.correo = 'El correo electrónico no es válido';
  if (!TELEFONO.test(datos.telefono)) errores.telefono = 'Teléfono no válido (7 a 20 caracteres: números, espacios, +, ( ) o -)';
  // Solo mayores de edad: la fecha de nacimiento es obligatoria y se verifica aquí (nunca se confía en el navegador)
  const nacimiento = /^\d{4}-\d{2}-\d{2}$/.test(texto(body.fechaNacimiento)) ? new Date(`${texto(body.fechaNacimiento)}T00:00:00Z`) : null;
  if (!nacimiento || Number.isNaN(nacimiento.getTime()) || nacimiento > new Date() || nacimiento < new Date('1900-01-01')) {
    errores.fechaNacimiento = 'Indica tu fecha de nacimiento';
  } else if (Paciente.edadEnFecha(nacimiento) < Paciente.EDAD_MINIMA) {
    errores.fechaNacimiento = Paciente.MENSAJE_MAYORIA;
  } else {
    datos.fechaNacimiento = nacimiento;
  }
  if (datos.mensaje.length > 500) errores.mensaje = 'El mensaje no puede exceder 500 caracteres';
  const politica = validarPolitica(body.contrasena);
  if (politica.length) errores.contrasena = politica.join(', ');
  if (body.confirmacion !== undefined && body.confirmacion !== body.contrasena) errores.confirmacion = 'Las contraseñas no coinciden';
  if (body.aceptaPrivacidad !== true) errores.aceptaPrivacidad = 'Debes aceptar el aviso de privacidad';
  if (Object.keys(errores).length) {
    const primero = Object.values(errores)[0];
    throw new ErrorHttp(400, errores.contrasena ? `Contraseña insegura: ${errores.contrasena}` : primero, errores);
  }
  return datos;
}

/* El registro de pacientes lo hace el personal (observación de la coordinación de Nutrición).
   El autorregistro queda desactivado por omisión; se reabre con REGISTRO_PACIENTES=abierto sin cambiar el código. */
const registroAbierto = () => process.env.REGISTRO_PACIENTES === 'abierto';

// POST /api/auth/registro
const registrarPaciente = controlador(async (req, res) => {
  if (!registroAbierto()) {
    throw new ErrorHttp(403, 'El registro de pacientes lo realiza tu consultorio. Pide a tu nutriólogo que cree tu cuenta.');
  }
  limitar(req.ip);
  const datos = validar(req.body || {});

  // Una cuenta por correo (ni cuenta de usuario ni paciente previo con ese correo)
  if (await Usuario.exists({ correo: datos.correo }) || await Paciente.exists({ correo: datos.correo })) {
    throw new ErrorHttp(409, 'Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo.', { correo: 'Correo ya registrado' });
  }

  // Nutriólogo: sorteado en el servidor entre los autorizados; si ya tiene cuenta, es el responsable
  const nombreNutriologo = sortearNutriologo();
  const cuenta = await cuentaDe(nombreNutriologo);
  const contrasenaHash = await generarHash(req.body.contrasena);

  let paciente;
  let expediente;
  let usuario;
  try {
    paciente = await Paciente.create({
      nombreCompleto: datos.nombre,
      fechaNacimiento: datos.fechaNacimiento,
      correo: datos.correo,
      telefono: datos.telefono,
      objetivo: OBJETIVO_INICIAL,
      origenRegistro: 'portal',
      nutriologoAsignado: { nombre: nombreNutriologo, ...(cuenta && { usuarioId: cuenta._id }), fecha: new Date() },
      ...(cuenta?.consultorioId && { consultorioId: cuenta.consultorioId }),
    });
    expediente = await Expediente.create({
      pacienteId: paciente._id,
      folio: await Expediente.siguienteFolio(),
      ...(cuenta && { responsableId: cuenta._id }),
      motivoConsulta: datos.mensaje ? `Mensaje del paciente al registrarse: ${datos.mensaje}` : undefined,
    });
    usuario = await Usuario.create({
      nombre: datos.nombre,
      correo: datos.correo,
      telefono: datos.telefono,
      rol: 'paciente', // siempre paciente: el rol nunca viene del formulario
      pacienteId: paciente._id,
      contrasenaHash,
      activo: true,
      debeCambiarContrasena: false,
    });
    await Consentimiento.insertMany(['aviso_privacidad', 'datos_sensibles'].map((tipo) => ({
      pacienteId: paciente._id, tipo, versionDocumento: VERSION_AVISO, medio: 'medio_electronico',
      otorgado: true, registradoPor: usuario._id, observaciones: 'Aceptado por el paciente al crear su cuenta',
    })));
  } catch (error) {
    // Sin registros a medias: se deshace lo que se alcanzó a crear
    await Promise.all([
      usuario && Usuario.deleteOne({ _id: usuario._id }),
      expediente && Expediente.deleteOne({ _id: expediente._id }),
      paciente && Consentimiento.deleteMany({ pacienteId: paciente._id }),
      paciente && Paciente.deleteOne({ _id: paciente._id }),
    ].filter(Boolean));
    if (error?.code === 11000) throw new ErrorHttp(409, 'Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo.', { correo: 'Correo ya registrado' });
    throw error;
  }

  const actor = { _id: usuario._id, nombre: usuario.nombre, rol: 'paciente' };
  registrarAuditoria(req, { accion: 'crear', entidad: 'Paciente', entidadId: paciente._id, pacienteId: paciente._id, usuario: actor, campos: ['registro en línea'] });
  registrarAuditoria(req, { accion: 'crear', entidad: 'Usuario', entidadId: usuario._id, pacienteId: paciente._id, usuario: actor, campos: ['rol:paciente', `nutriologo:${nombreNutriologo}`] });

  res.status(201).json({ mensaje: BIENVENIDA, correo: usuario.correo, nutriologo: { nombre: nombreNutriologo } });
});

module.exports = { registrarPaciente, BIENVENIDA };
