const mongoose = require('mongoose');
const Recordatorio = require('../Models/RecordatorioAlimentario');
const Consulta = require('../Models/Consulta');
const { TIEMPOS_COMIDA } = require('../Models/RecordatorioAlimentario');
const { registrarAuditoria } = require('../Services/auditoria');
const { exigirAccesoClinico } = require('../Services/seguridad/middleware');
const { tienePermiso } = require('../Services/seguridad/permisos');
const { ErrorHttp, exigirId, controlador } = require('../Services/http');

/* Límites del recordatorio (evitan documentos desmedidos) */
const MAX_COMIDAS = 12;
const MAX_RENGLONES = 30;

const exigirEscritura = (req) => {
  if (!tienePermiso(req.usuario, 'clinico:escribir')) throw new ErrorHttp(403, 'No tienes permiso para modificar la historia clínica');
};

/* Texto libre del cliente: solo cadenas, recortadas y con tope de longitud */
function texto(valor, campo, max) {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor !== 'string') throw new ErrorHttp(400, `El campo ${campo} debe ser texto`, { [campo]: 'Debe ser texto' });
  const limpio = valor.trim();
  if (limpio.length > max) throw new ErrorHttp(400, `El campo ${campo} no puede exceder ${max} caracteres`, { [campo]: `Máximo ${max} caracteres` });
  return limpio || undefined;
}

/* Renglones de alimentos o bebidas: se descartan los vacíos */
function renglones(lista, campo) {
  if (lista === undefined || lista === null) return [];
  if (!Array.isArray(lista)) throw new ErrorHttp(400, `${campo} debe ser una lista`);
  if (lista.length > MAX_RENGLONES) throw new ErrorHttp(400, `Máximo ${MAX_RENGLONES} renglones en ${campo}`);
  return lista
    .map((r) => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) throw new ErrorHttp(400, `Renglón no válido en ${campo}`);
      return { alimento: texto(r.alimento, 'alimento', 200), cantidad: texto(r.cantidad, 'cantidad', 60), porcion: texto(r.porcion, 'porcion', 60) };
    })
    .filter((r) => r.alimento || r.cantidad || r.porcion)
    .map((r) => {
      if (!r.alimento) throw new ErrorHttp(400, `Falta el nombre del alimento o bebida en ${campo}`, { alimento: 'Obligatorio' });
      return r;
    });
}

/* Solo se toman los campos conocidos; ningún valor del cliente llega a una consulta */
function prepararRecordatorio(body = {}) {
  const datos = {};
  if ('fechaRecordada' in body) {
    const f = texto(body.fechaRecordada, 'fechaRecordada', 30);
    const d = f ? new Date(f) : null;
    if (!d || Number.isNaN(d.getTime())) throw new ErrorHttp(400, 'Indica una fecha válida para el día recordado', { fechaRecordada: 'No válida' });
    datos.fechaRecordada = d;
  }
  if ('diaHabitual' in body) {
    if (typeof body.diaHabitual !== 'boolean') throw new ErrorHttp(400, 'diaHabitual debe ser sí o no');
    datos.diaHabitual = body.diaHabitual;
  }
  if ('observaciones' in body) datos.observaciones = texto(body.observaciones, 'observaciones', 1000);
  if ('comidas' in body) {
    if (!Array.isArray(body.comidas)) throw new ErrorHttp(400, 'comidas debe ser una lista');
    if (body.comidas.length > MAX_COMIDAS) throw new ErrorHttp(400, `Máximo ${MAX_COMIDAS} tiempos de comida`);
    datos.comidas = body.comidas.map((c) => {
      if (!c || typeof c !== 'object' || Array.isArray(c)) throw new ErrorHttp(400, 'Tiempo de comida no válido');
      if (typeof c.tiempo !== 'string' || !Object.hasOwn(TIEMPOS_COMIDA, c.tiempo)) throw new ErrorHttp(400, 'Tiempo de comida no válido', { tiempo: 'No válido' });
      return {
        tiempo: c.tiempo,
        hora: texto(c.hora, 'hora', 5),
        alimentos: renglones(c.alimentos, 'alimentos'),
        bebidas: renglones(c.bebidas, 'bebidas'),
        observaciones: texto(c.observaciones, 'observaciones', 500),
      };
    }).filter((c) => c.alimentos.length || c.bebidas.length || c.observaciones);
    // Un tiempo con hora pero sin nada registrado no aporta: se descarta
  }
  if ('consultaId' in body && body.consultaId) datos.consultaId = exigirId(body.consultaId, 'ID de consulta');
  return datos;
}

async function validarConsulta(consultaId, pacienteId) {
  if (!consultaId) return;
  if (!(await Consulta.exists({ _id: consultaId, pacienteId }))) throw new ErrorHttp(400, 'La consulta no pertenece a este paciente');
}

// GET /api/pacientes/:pacienteId/recordatorios?historico=1
const listar = controlador(async (req, res) => {
  const filtro = { pacienteId: req.params.pacienteId };
  if (!['1', 'true'].includes(String(req.query.historico))) filtro.vigente = true;
  const lista = await Recordatorio.find(filtro).sort({ fechaRecordada: -1, version: -1 }).lean();
  res.json({ tiempos: TIEMPOS_COMIDA, recordatorios: lista });
});

// POST /api/pacientes/:pacienteId/recordatorios
const crear = controlador(async (req, res) => {
  exigirEscritura(req);
  const { pacienteId } = req.params;
  const datos = prepararRecordatorio(req.body || {});
  if (!datos.comidas?.length) throw new ErrorHttp(400, 'Registra al menos un alimento o bebida en algún tiempo de comida', { comidas: 'Obligatorio' });
  await validarConsulta(datos.consultaId, pacienteId);
  const r = await Recordatorio.create({
    ...datos, pacienteId, registradoPor: req.usuario._id, registradoPorNombre: req.usuario.nombre,
    grupoId: new mongoose.Types.ObjectId(), version: 1,
  });
  registrarAuditoria(req, { accion: 'crear', entidad: 'RecordatorioAlimentario', entidadId: r._id, pacienteId, campos: Object.keys(datos) });
  res.status(201).json(r);
});

// PUT /api/recordatorios/:id  → nueva versión (la anterior se conserva)
const actualizar = controlador(async (req, res) => {
  exigirEscritura(req);
  exigirId(req.params.id, 'ID de recordatorio');
  const anterior = await Recordatorio.findById(req.params.id);
  if (!anterior) throw new ErrorHttp(404, 'Recordatorio no encontrado');
  await exigirAccesoClinico(req, anterior.pacienteId);
  if (!anterior.vigente) throw new ErrorHttp(409, 'Solo se actualiza la versión vigente');

  const motivoCambio = texto(req.body?.motivoCambio, 'motivoCambio', 500);
  if (!motivoCambio) throw new ErrorHttp(400, 'Indica el motivo de la corrección', { motivoCambio: 'Obligatorio' });
  const cambios = prepararRecordatorio(req.body || {});
  if (!Object.keys(cambios).length) throw new ErrorHttp(400, 'No se enviaron cambios');
  if ('comidas' in cambios && !cambios.comidas.length) throw new ErrorHttp(400, 'Registra al menos un alimento o bebida', { comidas: 'Obligatorio' });
  await validarConsulta(cambios.consultaId, anterior.pacienteId);

  // Se toma la vigencia de forma atómica: si dos correcciones llegan a la vez, solo una crea la versión nueva
  const tomada = await Recordatorio.findOneAndUpdate({ _id: anterior._id, vigente: true }, { $set: { vigente: false } }, { projection: { _id: 1 } });
  if (!tomada) throw new ErrorHttp(409, 'El recordatorio cambió mientras lo editabas; recarga y vuelve a intentarlo');

  const base = anterior.toObject();
  let nueva;
  try {
    nueva = await Recordatorio.create({
      consultaId: base.consultaId, fechaRecordada: base.fechaRecordada, diaHabitual: base.diaHabitual,
      comidas: base.comidas, observaciones: base.observaciones,
      ...cambios,
      pacienteId: anterior.pacienteId,
      grupoId: anterior.grupoId,
      version: anterior.version + 1,
      registradoPor: req.usuario._id,
      registradoPorNombre: req.usuario.nombre,
      motivoCambio,
    });
  } catch (error) {
    await Recordatorio.updateOne({ _id: anterior._id }, { $set: { vigente: true } }); // la versión anterior sigue vigente
    throw error;
  }
  registrarAuditoria(req, { accion: 'actualizar', entidad: 'RecordatorioAlimentario', entidadId: nueva._id, pacienteId: anterior.pacienteId, campos: Object.keys(cambios) });
  res.json(nueva);
});

// GET /api/recordatorios/:id/versiones
const versiones = controlador(async (req, res) => {
  exigirId(req.params.id, 'ID de recordatorio');
  const r = await Recordatorio.findById(req.params.id).select('grupoId pacienteId').lean();
  if (!r) throw new ErrorHttp(404, 'Recordatorio no encontrado');
  await exigirAccesoClinico(req, r.pacienteId);
  res.json(await Recordatorio.find({ grupoId: r.grupoId }).sort({ version: 1 }).lean());
});

module.exports = { listar, crear, actualizar, versiones, prepararRecordatorio };
