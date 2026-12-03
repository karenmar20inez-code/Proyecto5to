/**
 * Asignación automática de una dieta del catálogo según las preferencias del paciente.
 *
 * - Participan solo las dietas activas marcadas `perfil.asignable` con TODAS sus comidas ligadas a un
 *   platillo del catálogo (`platilloClave`). Cada platillo se revisa con el mismo filtro estricto del
 *   generador (motivoExclusion): alergias e intolerancias (antecedentes activos y las que reporta el
 *   paciente), alimentos que no quiere, tipo de alimentación, restricciones culturales/religiosas y
 *   diagnósticos (diabetes, hipertensión, celiaquía). Una dieta con un solo platillo no apto se descarta.
 * - Entre las aptas se elige la que mejor coincide: mismo tipo de alimentación, enfoques que necesita
 *   (sin gluten, sin lácteos, bajo en sodio, sin azúcar añadida) y platillos que le gustan.
 * - Nunca reemplaza una dieta elegida por el personal (`dietaAsignacion.origen = 'profesional'` o una
 *   dieta asignada antes de existir esta función). Si la dieta automática deja de ser apta (p. ej. una
 *   alergia nueva), se cambia por otra apta o se retira.
 * - El paciente la ve de inmediato en «Mi dieta» como orientativa hasta su consulta.
 */
const Paciente = require('../../Models/Paciente');
const Dieta = require('../../Models/Dieta');
const Platillo = require('../../Models/Platillo');
const g = require('./generadorDietas');
const PLATILLOS_BASE = require('../../data/platillos-base.json');

const NOMBRE_TIPO = { omnivora: 'omnívora', vegetariana: 'vegetariana', vegana: 'vegana', pescetariana: 'pescetariana' };
const NOMBRE_ENFOQUE = { 'sin-gluten': 'sin gluten', 'sin-lacteos': 'sin lácteos', 'bajo-sodio': 'baja en sodio', 'sin-azucar': 'sin azúcar añadida' };

/** Enfoques que el perfil del paciente necesita (por alergia o por diagnóstico) */
function enfoquesNecesarios(perfil) {
  const n = new Set();
  if (perfil.alergenos.includes('gluten')) n.add('sin-gluten');
  if (perfil.alergenos.includes('lacteos')) n.add('sin-lacteos');
  if (perfil.excluirEtiquetas.includes('alto-sodio')) n.add('bajo-sodio');
  if (perfil.excluirEtiquetas.includes('azucar-anadida')) n.add('sin-azucar');
  return n;
}

/** Platillos por clave: los del catálogo en la base (pueden estar editados) y, si no, los del catálogo inicial */
async function mapaPlatillos() {
  const mapa = new Map(PLATILLOS_BASE.map((p) => [p.clave, p]));
  (await Platillo.find({}).lean()).forEach((p) => mapa.set(p.clave, p));
  return mapa;
}

/**
 * Evalúa las dietas asignables contra el perfil. Devuelve las aptas ordenadas de mejor a peor.
 * @returns {{ aptas: Array<{dieta, puntaje, razones: string[]}>, descartadas: number }}
 */
async function evaluarDietas(perfil) {
  const [dietas, platillos] = await Promise.all([
    Dieta.find({ activa: true, 'perfil.asignable': true }).lean(),
    mapaPlatillos(),
  ]);
  const necesarios = enfoquesNecesarios(perfil);
  const aptas = [];
  let descartadas = 0;
  for (const dieta of dietas) {
    const comidas = dieta.dias.flatMap((d) => d.comidas).filter((c) => c.platillo);
    const apta = comidas.length > 0 && comidas.every((c) => {
      const p = c.platilloClave && platillos.get(c.platilloClave);
      return p && !g.motivoExclusion(p, perfil);
    });
    if (!apta) { descartadas += 1; continue; } // eslint-disable-line no-continue

    const enfoques = dieta.perfil?.enfoques || [];
    const razones = [];
    let puntaje = 0;
    if (dieta.perfil?.tipoAlimentacion === (perfil.tipoAlimentacion || 'omnivora')) {
      puntaje += 10;
      razones.push(`alimentación ${NOMBRE_TIPO[dieta.perfil.tipoAlimentacion]}`);
    }
    enfoques.forEach((e) => {
      if (necesarios.has(e)) { puntaje += 6; razones.push(NOMBRE_ENFOQUE[e]); } else puntaje -= 2;
    });
    if (perfil.gustos.length) {
      const texto = g.normalizar(comidas.map((c) => [c.platillo, ...(c.ingredientes || []).map((i) => i.alimento)].join(' ')).join(' '));
      const gustan = perfil.gustos.filter((x) => texto.includes(x));
      if (gustan.length) { puntaje += Math.min(4, gustan.length); razones.push('incluye alimentos que te gustan'); }
    }
    aptas.push({ dieta, puntaje, razones });
  }
  aptas.sort((a, b) => b.puntaje - a.puntaje || a.dieta.nombre.localeCompare(b.dieta.nombre));
  return { aptas, descartadas };
}

const KCAL_RESPALDO = 2000;

/**
 * kcal usadas al asignar y su origen. Se guardan aparte del motivo (`dietaAsignacion.kcalReferencia` y
 * `origenKcal`), solo para el personal: el motivo lo ve el paciente y las kcal de la prescripción no se le
 * muestran si el nutriólogo no las comparte. Las dietas del catálogo no guardan kcal y la selección no
 * depende de ellas.
 */
function kcalAsignacion(kcal, origen) {
  if (Number(kcal) > 0) return { kcalReferencia: Math.round(Number(kcal)), origenKcal: origen || 'prescripción vigente' };
  return { kcalReferencia: KCAL_RESPALDO, origenKcal: 'respaldo' };
}

const MAX_MOTIVO = 300; // Paciente.dietaAsignacion.motivo

/** Motivo de la asignación (≤ 300 caracteres): si no cabe, se acorta la lista de razones, nunca el aviso final */
function componerMotivo(razones = [], frase = '') {
  const fin = `Se excluyen tus alergias e intolerancias registradas. ${frase}`.trim();
  let inicio = `Asignada según tus preferencias${razones.length ? `: ${razones.join(', ')}` : ''}.`;
  const disponible = MAX_MOTIVO - fin.length - 1;
  if (inicio.length > disponible) inicio = `${inicio.slice(0, Math.max(0, disponible - 2)).trimEnd()}….`;
  return `${inicio} ${fin}`;
}

/**
 * Asigna (o reevalúa) la dieta automática del paciente.
 * @param {object} ctx  Contexto de generadorController.contextoPaciente (preferencias, alergias, diagnósticos)
 * @returns {Promise<{estado: string, dieta?: {clave, nombre}, motivo?: string}>}
 *   estado: 'asignada' | 'sin-cambio' | 'profesional' | 'sin-preferencias' | 'sin-coincidencias' | 'retirada'
 */
async function asignarDietaAutomatica(pacienteId, ctx) {
  const paciente = await Paciente.findById(pacienteId).select('dietaId dietaAsignacion').lean();
  if (!paciente) return { estado: 'sin-paciente' };
  const origen = paciente.dietaAsignacion?.origen;
  const automatica = origen === 'automatica';
  // Dieta elegida (o retirada) por el personal, o asignada antes de existir esta función: nunca se reemplaza
  if (origen === 'profesional' || (paciente.dietaId && !origen)) return { estado: 'profesional' };
  if (!ctx?.preferencias?.tipoAlimentacion) return { estado: 'sin-preferencias' };

  const { sembrarBase } = require('../../Controllers/dietaController'); // eslint-disable-line global-require
  await sembrarBase(); // el catálogo variado existe aunque nadie haya abierto Dietas
  // kcal de la prescripción o del plan vigente; 2000 solo como respaldo (no influye en la selección)
  const usadas = kcalAsignacion(ctx.kcal, ctx.origenKcal);
  const perfil = g.construirPerfil({ kcal: usadas.kcalReferencia, preferencias: ctx.preferencias, alergias: ctx.alergias, diagnosticos: ctx.diagnosticos });
  const { aptas } = await evaluarDietas(perfil);
  const actual = aptas.find((a) => a.dieta.clave === paciente.dietaId);
  const mejor = aptas[0];

  if (!mejor) {
    const sinDieta = { origen: 'automatica', fecha: new Date(), motivo: 'Ninguna dieta del catálogo es compatible con tus preferencias y alergias actuales; tu nutriólogo preparará una para ti.' };
    await Paciente.updateOne({ _id: pacienteId }, { $set: { dietaId: '', dietaAsignacion: sinDieta } });
    return { estado: paciente.dietaId && automatica ? 'retirada' : 'sin-coincidencias' };
  }
  // Si la dieta automática actual sigue siendo apta y es tan buena como la mejor, no se cambia
  if (actual && actual.puntaje >= mejor.puntaje) return { estado: 'sin-cambio', dieta: { clave: actual.dieta.clave, nombre: actual.dieta.nombre } };

  const motivo = componerMotivo(mejor.razones);
  await Paciente.updateOne({ _id: pacienteId }, {
    $set: { dietaId: mejor.dieta.clave, dietaAsignacion: { origen: 'automatica', fecha: new Date(), motivo: motivo.slice(0, 300), ...usadas } },
  });
  return { estado: 'asignada', dieta: { clave: mejor.dieta.clave, nombre: mejor.dieta.nombre }, motivo };
}

module.exports = { evaluarDietas, asignarDietaAutomatica, enfoquesNecesarios, kcalAsignacion, componerMotivo, KCAL_RESPALDO };
