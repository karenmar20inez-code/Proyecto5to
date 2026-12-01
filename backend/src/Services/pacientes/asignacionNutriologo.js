/**
 * Asignación automática de nutriólogo a los pacientes que crean su propia cuenta.
 *
 * - Se sortea en el servidor (crypto.randomInt) entre los nombres AUTORIZADOS; nunca se toma del cliente.
 * - Se guarda en Paciente.nutriologoAsignado y no vuelve a cambiar (ni al iniciar sesión ni al recargar).
 * - Si existe una cuenta activa de nutriólogo con ese nombre, queda como responsable del expediente
 *   (acceso clínico). Si todavía no existe, el paciente conserva el nombre asignado y el expediente se
 *   vincula solo en cuanto se cree o reactive la cuenta de ese nutriólogo (ver vincularPendientes).
 */
const crypto = require('crypto');

const NUTRIOLOGOS_AUTORIZADOS = ['Axel Ponce', 'Julio Cadena', 'Luis Mata'];

/* Comparación sin distinguir mayúsculas, acentos ni espacios repetidos */
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const nombreAutorizado = (nombre) => NUTRIOLOGOS_AUTORIZADOS.find((n) => normalizar(n) === normalizar(nombre)) || null;

/** Uno de los nombres autorizados, al azar */
const sortearNutriologo = () => NUTRIOLOGOS_AUTORIZADOS[crypto.randomInt(NUTRIOLOGOS_AUTORIZADOS.length)];

/** Cuenta activa de nutriólogo con ese nombre (o null) */
async function cuentaDe(nombre) {
  const Usuario = require('../../Models/Usuario'); // eslint-disable-line global-require
  const candidatas = await Usuario.find({ rol: 'nutriologo', activo: true, eliminado: { $ne: true } })
    .select('nombre consultorioId').lean();
  return candidatas.find((u) => normalizar(u.nombre) === normalizar(nombre)) || null;
}

/**
 * Cuando existe (o se reactiva) la cuenta de un nutriólogo autorizado, se vuelve responsable de los
 * expedientes de los pacientes que lo tenían asignado y aún no tenían responsable. No toca expedientes
 * que ya tienen responsable (las asignaciones existentes se conservan).
 */
async function vincularPendientes(usuario) {
  const nombre = nombreAutorizado(usuario?.nombre);
  if (!nombre || usuario.rol !== 'nutriologo' || usuario.activo === false || usuario.eliminado) return 0;
  const Paciente = require('../../Models/Paciente'); // eslint-disable-line global-require
  const Expediente = require('../../Models/Expediente'); // eslint-disable-line global-require
  const pacientes = await Paciente.find({ 'nutriologoAsignado.nombre': nombre, 'nutriologoAsignado.usuarioId': { $exists: false } })
    .select('_id').lean();
  if (!pacientes.length) return 0;
  const ids = pacientes.map((p) => p._id);
  const r = await Expediente.updateMany(
    { pacienteId: { $in: ids }, $or: [{ responsableId: null }, { responsableId: { $exists: false } }] },
    { $set: { responsableId: usuario._id } },
  );
  await Paciente.updateMany({ _id: { $in: ids } }, { $set: { 'nutriologoAsignado.usuarioId': usuario._id } });
  return r.modifiedCount || 0;
}

module.exports = { NUTRIOLOGOS_AUTORIZADOS, sortearNutriologo, cuentaDe, vincularPendientes, nombreAutorizado };
