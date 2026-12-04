/**
 * Portal del paciente (/api/portal). Solo para cuentas con rol paciente.
 *
 * Aislamiento: el paciente SIEMPRE se toma de la sesión (req.usuario.pacienteId), nunca de la URL
 * ni del cuerpo, así que no hay forma de pedir datos de otro paciente.
 * Solo se entrega lo que su nutriólogo autorizó en el expediente (expediente.portal) y nunca
 * notas clínicas, diagnósticos, antecedentes, laboratorios ni comentarios internos.
 */
const Paciente = require('../Models/Paciente');
const Expediente = require('../Models/Expediente');
const Usuario = require('../Models/Usuario');
const Consultorio = require('../Models/Consultorio');
const Cita = require('../Models/Cita');
const Medicion = require('../Models/Medicion');
const PlanNutricional = require('../Models/PlanNutricional');
const Adherencia = require('../Models/Adherencia');
const Dieta = require('../Models/Dieta');
const Consulta = require('../Models/Consulta');
const PreferenciasAlimentarias = require('../Models/PreferenciasAlimentarias');
const { sembrarBase } = require('./dietaController');
const { registrarAuditoria } = require('../Services/auditoria');
const { ErrorHttp, controlador } = require('../Services/http');
const F = require('../Services/nutricion/formulas');

const ANTROPOMETRIA = ['pesoKg', 'estaturaCm', 'cinturaCm', 'caderaCm', 'grasaPorcentaje', 'masaMuscularKg'];
const CLINICOS = ['presionSistolica', 'presionDiastolica', 'glucosaMgDl', 'colesterolTotalMgDl', 'hdlMgDl', 'ldlMgDl', 'trigliceridosMgDl', 'hba1cPct'];

/** Nombre del nutriólogo del paciente: el responsable del expediente o, si aún no tiene cuenta, el asignado al registrarse */
const nombreNutriologo = (paciente, responsable) => responsable?.nombre || paciente?.nutriologoAsignado?.nombre || null;

/** Tiempos de comida con platillo de una dieta, sin repetir y en orden de aparición */
const tiemposDe = (dieta) => [...new Set((dieta.dias || []).flatMap((d) => (d.comidas || []).filter((c) => c.platillo).map((c) => c.tiempo)))];

/* IMC del portal con el motor de fórmulas (mismo redondeo a 1 decimal que antes).
   Un dato faltante o fuera de rango da null: el portal nunca falla por un valor capturado. */
/* Privacidad del plan: el paciente ve su menú, nunca el nombre ni la clasificación de la dieta del catálogo
   (nombre, clave, perfil ni quién la creó). La clave se sustituye por un identificador fijo. */
const ID_PLAN_PORTAL = 'mi-plan';
const dietaParaPaciente = (dieta) => dieta && ({
  id: ID_PLAN_PORTAL,
  inicio: dieta.inicio,
  fin: dieta.fin,
  nota: dieta.nota, // «Nota para el paciente» del editor de dietas
  dias: (dieta.dias || []).map((d) => ({
    dia: d.dia, fecha: d.fecha, pendiente: d.pendiente,
    comidas: (d.comidas || []).map((c) => ({
      tiempo: c.tiempo, platillo: c.platillo, pendiente: c.pendiente,
      ingredientes: (c.ingredientes || []).map((i) => ({ alimento: i.alimento, cantidad: i.cantidad })),
    })),
  })),
});

/* Cómo se asignó su plan, sin las razones de clasificación que el motivo guardado puede incluir */
const MOTIVO_PORTAL = {
  automatica: 'Asignado según tus preferencias. Se excluyen tus alergias e intolerancias registradas.',
  sinDieta: 'Ningún plan del catálogo es compatible con tus preferencias y alergias actuales; tu nutriólogo preparará uno para ti.',
  profesional: 'Tu nutriólogo eligió este plan para ti.',
};
const asignacionParaPaciente = (asignacion, tieneDieta) => {
  if (!asignacion?.origen) return null;
  const clave = asignacion.origen === 'automatica' && !tieneDieta ? 'sinDieta' : asignacion.origen;
  return { origen: asignacion.origen, motivo: MOTIVO_PORTAL[clave] || null };
};

const imcPortal = (peso, estatura) => {
  if (!peso || !estatura) return null;
  try { return F.imc({ pesoKg: peso, estaturaCm: estatura }).valor; } catch (e) { return null; }
};

// GET /api/portal  → toda la información visible para el paciente que inició sesión
const miEspacio = controlador(async (req, res) => {
  const pacienteId = req.usuario.pacienteId;
  if (req.usuario.rol !== 'paciente' || !pacienteId) {
    throw new ErrorHttp(404, 'Tu cuenta no está ligada a un paciente. El portal es solo para cuentas de paciente.');
  }
  const [paciente, expediente] = await Promise.all([
    Paciente.findById(pacienteId).lean(),
    Expediente.findOne({ pacienteId }).lean(),
  ]);
  if (!paciente || !expediente) throw new ErrorHttp(404, 'No encontramos tu expediente. Comunícate con tu consultorio.');
  // Su progreso siempre es visible; el resto, solo lo autorizado expresamente por su nutriólogo
  // (lo no definido cuenta como no autorizado)
  const portal = Object.fromEntries(Expediente.CLAVES_PORTAL.map((k) => [
    k, Expediente.SIEMPRE_VISIBLES_PORTAL.includes(k) || expediente.portal?.[k] === true,
  ]));

  const ahora = new Date();
  // La dieta se lee si se comparte o para el apego por tiempo de comida (Mi progreso)
  const leerDieta = Boolean(paciente.dietaId && (portal.dieta || portal.cumplimiento));
  if (leerDieta) await sembrarBase(); // el catálogo inicial existe aunque nadie haya abierto Dietas
  const [responsable, consultorio, citas, mediciones, plan, dieta, consultas, solicitudes, preferencias] = await Promise.all([
    expediente.responsableId ? Usuario.findById(expediente.responsableId).select('nombre cedulaProfesional especialidad correo telefono').lean() : null,
    paciente.consultorioId ? Consultorio.findById(paciente.consultorioId).select('nombre direccion telefono').lean() : null,
    portal.citas ? Cita.find({ pacienteId }).select('fechaHora duracionMin motivo estado').sort({ fechaHora: -1 }).limit(50).lean() : [],
    portal.progreso || portal.indicadoresClinicos
      ? Medicion.find({ pacienteId, vigente: true, anulada: { $ne: true } }).sort({ fecha: 1 }).lean()
      : [],
    portal.recomendaciones ? PlanNutricional.findOne({ pacienteId, estado: 'vigente' }).select('vigencia recomendaciones').sort({ updatedAt: -1 }).lean() : null,
    leerDieta ? Dieta.findOne({ clave: paciente.dietaId }).lean() : null,
    // Solo si ya tuvo alguna consulta (para orientar al paciente en «Mi progreso»); no se envía su contenido
    Consulta.countDocuments({ pacienteId }),
    // Sus propias solicitudes de cita pendientes: siempre las ve, aunque las citas no estén compartidas
    Cita.find({ pacienteId, estado: 'solicitada', fechaHora: { $gte: new Date(Date.now() - 864e5) } })
      .select('fechaHora motivo modalidad estado').sort({ fechaHora: 1 }).lean(),
    // Días en que quiere llevar su dieta (solo ese campo; no se envían notas ni alergias)
    PreferenciasAlimentarias.findOne({ pacienteId }).select('diasDieta').lean(),
  ]);

  // Mediciones: solo los campos autorizados (nunca notas, responsable ni versiones)
  const campos = [...(portal.progreso ? ANTROPOMETRIA : []), ...(portal.indicadoresClinicos ? CLINICOS : [])];
  let estatura = paciente.estatura || null;
  const progreso = mediciones.map((m) => {
    if (m.estaturaCm) estatura = m.estaturaCm;
    const fila = { fecha: m.fecha };
    campos.forEach((c) => { if (m[c] != null) fila[c] = m[c]; });
    if (portal.progreso && m.pesoKg) fila.imc = imcPortal(m.pesoKg, estatura);
    return fila;
  }).filter((f) => Object.keys(f).length > 1);

  const cumplimiento = portal.cumplimiento && dieta
    ? await Adherencia.find({ pacienteId, dietaId: dieta.clave, estado: { $ne: null } }).select('fecha tiempo estado').lean()
    : [];

  registrarAuditoria(req, { accion: 'consultar', entidad: 'PortalPaciente', pacienteId });

  res.json({
    paciente: {
      nombreCompleto: paciente.nombreCompleto, fechaNacimiento: paciente.fechaNacimiento,
      edad: paciente.fechaNacimiento ? Paciente.edadEnFecha(paciente.fechaNacimiento, ahora) : paciente.edad,
      sexo: paciente.sexo, correo: paciente.correo, telefono: paciente.telefono,
      // El objetivo general lo asigna el nutriólogo y solo se muestra si lo comparte
      objetivo: portal.objetivo ? (paciente.objetivo || null) : undefined,
      estado: paciente.estado, fechaRegistro: paciente.fechaRegistro,
    },
    expediente: { folio: expediente.folio, estado: expediente.estado },
    responsable: responsable && {
      nombre: responsable.nombre, cedulaProfesional: responsable.cedulaProfesional, especialidad: responsable.especialidad,
    },
    // Su nutriólogo asignado (solo consulta: el paciente no puede cambiarlo)
    nutriologoAsignado: nombreNutriologo(paciente, responsable),
    consultorio,
    portal,
    citas: citas.map((c) => ({ ...c, _id: String(c._id) })),
    proximaCita: citas.filter((c) => c.estado === 'programada' && new Date(c.fechaHora) >= ahora).sort((a, b) => new Date(a.fechaHora) - new Date(b.fechaHora))[0] || null,
    progreso,
    // Sin consultas ni mediciones aún no hay progreso que mostrar
    tieneConsultas: consultas > 0 || mediciones.length > 0,
    solicitudesCita: solicitudes.map((c) => ({ ...c, _id: String(c._id) })),
    // Sin el nombre del plan nutricional (puede delatar la clasificación)
    plan: plan && { vigencia: plan.vigencia, recomendaciones: portal.recomendaciones ? plan.recomendaciones : undefined },
    // Días elegidos para llevar la dieta (vacío = toda la semana)
    diasDieta: preferencias?.diasDieta?.length ? preferencias.diasDieta : [],
    // Cómo se asignó su dieta (automática según sus preferencias o elegida por su nutriólogo)
    dietaAsignacion: asignacionParaPaciente(paciente.dietaAsignacion, Boolean(paciente.dietaId)),
    // El menú, sin nombre ni clasificación de la dieta del catálogo
    dieta: portal.dieta && dieta ? dietaParaPaciente(dieta) : null,
    // Para el radar de apego basta con los nombres de los tiempos de comida (sin platillos)
    tiemposDieta: portal.cumplimiento && dieta ? tiemposDe(dieta) : [],
    cumplimiento,
  });
});

// GET /api/portal/nutriologo  → { nombre } de su nutriólogo asignado (para «Mi perfil»)
const miNutriologo = controlador(async (req, res) => {
  const pacienteId = req.usuario.pacienteId;
  if (req.usuario.rol !== 'paciente' || !pacienteId) {
    throw new ErrorHttp(404, 'Tu cuenta no está ligada a un paciente. El portal es solo para cuentas de paciente.');
  }
  const [paciente, expediente] = await Promise.all([
    Paciente.findById(pacienteId).select('nutriologoAsignado').lean(),
    Expediente.findOne({ pacienteId }).select('responsableId').lean(),
  ]);
  const responsable = expediente?.responsableId ? await Usuario.findById(expediente.responsableId).select('nombre').lean() : null;
  res.json({ nombre: nombreNutriologo(paciente, responsable) });
});

const MOTIVOS_SOLICITUD = { seguimiento: 'Seguimiento', revision: 'Revisión de mi plan', primera: 'Valoración', otro: 'Consulta' };
const MAX_SOLICITUDES_PENDIENTES = 3;
const DIAS_MAX_SOLICITUD = 180;

// POST /api/portal/citas  { fechaHora (ISO), motivo, modalidad }
// El paciente solicita una cita; queda «solicitada» hasta que el personal la confirme o la rechace.
const solicitarCita = controlador(async (req, res) => {
  const pacienteId = req.usuario.pacienteId;
  if (req.usuario.rol !== 'paciente' || !pacienteId) {
    throw new ErrorHttp(404, 'Tu cuenta no está ligada a un paciente. El portal es solo para cuentas de paciente.');
  }
  const { fechaHora, motivo = 'seguimiento', modalidad = 'presencial' } = req.body || {};
  const fecha = new Date(fechaHora);
  const ahora = Date.now();
  if (!fechaHora || Number.isNaN(fecha.getTime())) throw new ErrorHttp(400, 'Indica la fecha y la hora que prefieres');
  if (fecha.getTime() <= ahora) throw new ErrorHttp(400, 'Elige una fecha y hora futuras');
  if (fecha.getTime() > ahora + DIAS_MAX_SOLICITUD * 864e5) throw new ErrorHttp(400, `Elige una fecha dentro de los próximos ${DIAS_MAX_SOLICITUD} días`);
  if (!MOTIVOS_SOLICITUD[motivo]) throw new ErrorHttp(400, 'Motivo no válido');
  if (!Cita.MODALIDADES_CITA.includes(modalidad)) throw new ErrorHttp(400, 'Modalidad no válida');
  if (!(await Paciente.exists({ _id: pacienteId }))) throw new ErrorHttp(404, 'No encontramos tu expediente. Comunícate con tu consultorio.');

  const pendientes = await Cita.countDocuments({ pacienteId, estado: 'solicitada', fechaHora: { $gte: new Date(ahora) } });
  if (pendientes >= MAX_SOLICITUDES_PENDIENTES) {
    throw new ErrorHttp(409, `Ya tienes ${pendientes} solicitudes pendientes. Espera a que el consultorio las confirme.`);
  }

  const responsable = 'Paciente (portal)';
  const cita = await Cita.create({
    pacienteId, fechaHora: fecha, motivo: MOTIVOS_SOLICITUD[motivo], modalidad, estado: 'solicitada', origen: 'portal',
    responsable, historialEstados: [{ estado: 'solicitada', responsable, motivo: 'Solicitud desde el portal del paciente' }],
  });
  registrarAuditoria(req, { accion: 'crear', entidad: 'Cita', entidadId: cita._id, pacienteId, campos: ['fechaHora', 'motivo', 'modalidad'] });
  res.status(201).json({ _id: String(cita._id), fechaHora: cita.fechaHora, motivo: cita.motivo, modalidad: cita.modalidad, estado: cita.estado });
});

module.exports = { miEspacio, solicitarCita, miNutriologo, imcPortal, dietaParaPaciente, asignacionParaPaciente, MOTIVO_PORTAL };
