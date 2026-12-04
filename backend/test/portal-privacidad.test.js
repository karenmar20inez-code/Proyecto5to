/* Pruebas de la etapa 5 de privacidad del portal del paciente · ejecutar con: npm test (backend)
   Sin base de datos: los modelos se simulan reemplazando sus métodos y se restauran en finally.
   Todos los datos son ficticios (PRUEBA). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Paciente = require('../src/Models/Paciente');
const Expediente = require('../src/Models/Expediente');
const Usuario = require('../src/Models/Usuario');
const Consultorio = require('../src/Models/Consultorio');
const Cita = require('../src/Models/Cita');
const Medicion = require('../src/Models/Medicion');
const PlanNutricional = require('../src/Models/PlanNutricional');
const Adherencia = require('../src/Models/Adherencia');
const Dieta = require('../src/Models/Dieta');
const Consulta = require('../src/Models/Consulta');
const PreferenciasAlimentarias = require('../src/Models/PreferenciasAlimentarias');
const Auditoria = require('../src/Models/Auditoria');
const {
  miEspacio, dietaParaPaciente, asignacionParaPaciente, MOTIVO_PORTAL,
} = require('../src/Controllers/portalController');

const NOMBRE_DIETA = 'Dieta PRUEBA Vegetariana Sin Gluten';

const dietaCompleta = () => ({
  _id: 'oid-dieta-prueba',
  clave: 'vegetariana-sin-gluten',
  nombre: NOMBRE_DIETA,
  perfil: { tipoAlimentacion: 'vegetariana', enfoques: ['sin gluten'], asignable: true },
  creadoPor: 'Nutriólogo PRUEBA',
  actualizadoPor: 'Nutriólogo PRUEBA 2',
  inicio: '2026-01-05',
  fin: '2026-01-11',
  nota: 'Nota de prueba para el paciente',
  dias: [{
    _id: 'oid-dia', dia: 'Lunes', fecha: '2026-01-05', pendiente: false,
    comidas: [{
      _id: 'oid-comida', tiempo: 'Desayuno', platillo: 'Avena PRUEBA', platilloClave: 'avena-prueba', pendiente: false,
      ingredientes: [{ _id: 'oid-ing', alimento: 'Avena', cantidad: '1 taza', grupo: 'cereales', kcal: 150 }],
    }],
  }],
});

test('dietaParaPaciente: solo expone id fijo, fechas, nota y menú', () => {
  const r = dietaParaPaciente(dietaCompleta());
  assert.deepEqual(r, {
    id: 'mi-plan',
    inicio: '2026-01-05',
    fin: '2026-01-11',
    nota: 'Nota de prueba para el paciente',
    dias: [{
      dia: 'Lunes', fecha: '2026-01-05', pendiente: false,
      comidas: [{
        tiempo: 'Desayuno', platillo: 'Avena PRUEBA', pendiente: false,
        ingredientes: [{ alimento: 'Avena', cantidad: '1 taza' }],
      }],
    }],
  });
});

test('dietaParaPaciente: sin rastro de nombre, clave, perfil, creador ni platilloClave', () => {
  const r = dietaParaPaciente(dietaCompleta());
  for (const k of ['nombre', 'clave', 'perfil', 'creadoPor', 'actualizadoPor', '_id']) assert.ok(!(k in r), k);
  const texto = JSON.stringify(r);
  for (const prohibido of ['vegetariana', 'Vegetariana', NOMBRE_DIETA, 'perfil', 'creadoPor', 'platilloClave', 'avena-prueba', 'sin gluten', 'oid-']) {
    assert.ok(!texto.includes(prohibido), `no debe aparecer ${prohibido}`);
  }
});

test('dietaParaPaciente: null/undefined → falsy y dieta sin días no falla', () => {
  assert.equal(dietaParaPaciente(null), null);
  assert.deepEqual(dietaParaPaciente({ clave: 'x' }).dias, []);
});

test('asignacionParaPaciente: automática con dieta → texto fijo sin las razones guardadas', () => {
  const r = asignacionParaPaciente({ origen: 'automatica', motivo: 'Asignada según tus preferencias: alimentación vegetariana, sin gluten.' }, true);
  assert.deepEqual(r, { origen: 'automatica', motivo: MOTIVO_PORTAL.automatica });
  assert.ok(!r.motivo.includes('vegetariana') && !r.motivo.includes('gluten'));
});

test('asignacionParaPaciente: automática sin dieta → MOTIVO_PORTAL.sinDieta', () => {
  assert.deepEqual(asignacionParaPaciente({ origen: 'automatica', motivo: 'razón interna' }, false),
    { origen: 'automatica', motivo: MOTIVO_PORTAL.sinDieta });
});

test('asignacionParaPaciente: profesional → texto fijo sin nombre del nutriólogo', () => {
  const r = asignacionParaPaciente({ origen: 'profesional', motivo: 'Elegida por Nutriólogo PRUEBA', asignadoPor: 'Nutriólogo PRUEBA' }, true);
  assert.deepEqual(r, { origen: 'profesional', motivo: MOTIVO_PORTAL.profesional });
  assert.ok(!JSON.stringify(r).includes('PRUEBA'));
});

test('asignacionParaPaciente: sin origen o sin asignación → null', () => {
  assert.equal(asignacionParaPaciente({}, true), null);
  assert.equal(asignacionParaPaciente(null, true), null);
  assert.equal(asignacionParaPaciente(undefined, false), null);
});

test('Expediente.CLAVES_PORTAL incluye objetivo', () => {
  assert.ok(Expediente.CLAVES_PORTAL.includes('objetivo'));
});

/* ---------- miEspacio con modelos simulados ---------- */

const encadenable = (valor) => {
  const c = { select: () => c, sort: () => c, limit: () => c, lean: async () => valor, then: (ok, ko) => Promise.resolve(valor).then(ok, ko) };
  return c;
};

/** Reemplaza métodos de modelos y devuelve la función que los restaura */
function simular({ paciente, portal, rol = 'paciente' }) {
  const originales = [];
  const poner = (obj, nombre, fn) => { originales.push([obj, nombre, obj[nombre]]); obj[nombre] = fn; };
  const dieta = dietaCompleta();
  poner(Paciente, 'findById', () => encadenable(paciente));
  poner(Expediente, 'findOne', () => encadenable({ folio: 'EXP-PRUEBA', estado: 'activo', responsableId: 'resp-1', portal }));
  poner(Usuario, 'findById', () => encadenable({ nombre: 'Nutriólogo PRUEBA' }));
  poner(Consultorio, 'findById', () => encadenable({ nombre: 'Consultorio PRUEBA' }));
  poner(Cita, 'find', () => encadenable([]));
  poner(Medicion, 'find', () => encadenable([]));
  poner(PlanNutricional, 'findOne', () => encadenable({
    nombre: 'Plan PRUEBA hipocalórico', vigencia: { desde: '2026-01-01' }, recomendaciones: ['Beber agua'],
  }));
  poner(Adherencia, 'find', () => encadenable([]));
  // sembrarBase (updateOne + findOne sin lean → null) y lectura de la dieta (con lean)
  poner(Dieta, 'updateOne', async () => ({}));
  poner(Dieta, 'findOne', () => ({ lean: async () => dieta, then: (ok, ko) => Promise.resolve(null).then(ok, ko) }));
  poner(Consulta, 'countDocuments', async () => 1);
  poner(PreferenciasAlimentarias, 'findOne', () => encadenable({ diasDieta: ['Lunes'] }));
  poner(Auditoria, 'create', async () => ({}));
  const req = { usuario: { rol, pacienteId: rol === 'paciente' ? 'pac-1' : undefined, nombre: 'Paciente PRUEBA' }, ip: '127.0.0.1' };
  const restaurar = () => originales.reverse().forEach(([obj, nombre, fn]) => { obj[nombre] = fn; });
  return { req, restaurar };
}

const pacientePrueba = () => ({
  nombreCompleto: 'Paciente PRUEBA', sexo: 'F', estado: 'activo', objetivo: 'Objetivo clínico de prueba',
  dietaId: 'vegetariana-sin-gluten',
  dietaAsignacion: { origen: 'automatica', motivo: 'Asignada según tus preferencias: vegetariana, sin gluten.' },
});

async function ejecutar(opciones) {
  const { req, restaurar } = simular(opciones);
  const res = { cuerpo: null, json(c) { this.cuerpo = c; return this; }, status() { return this; } };
  try {
    await miEspacio(req, res);
  } finally {
    restaurar();
  }
  return res.cuerpo;
}

test('miEspacio: sin portal.objetivo, paciente no trae objetivo', async () => {
  const r = await ejecutar({ paciente: pacientePrueba(), portal: { objetivo: false } });
  assert.equal(r.portal.objetivo, false);
  assert.ok(!('objetivo' in JSON.parse(JSON.stringify(r.paciente))));
  assert.ok(!JSON.stringify(r).includes('Objetivo clínico de prueba'));
});

test('miEspacio: con portal.objetivo true, paciente trae el objetivo', async () => {
  const r = await ejecutar({ paciente: pacientePrueba(), portal: { objetivo: true } });
  assert.equal(r.portal.objetivo, true);
  assert.equal(r.paciente.objetivo, 'Objetivo clínico de prueba');
});

test('miEspacio: plan sin nombre, dieta sin nombre ni clasificación, motivo fijo', async () => {
  const r = await ejecutar({ paciente: pacientePrueba(), portal: { recomendaciones: true } });
  assert.ok(r.plan);
  assert.ok(!('nombre' in r.plan));
  assert.deepEqual(r.plan.recomendaciones, ['Beber agua']);
  assert.ok(r.dieta);
  assert.equal(r.dieta.id, 'mi-plan');
  assert.ok(!('nombre' in r.dieta) && !('clave' in r.dieta) && !('perfil' in r.dieta));
  assert.deepEqual(r.dietaAsignacion, { origen: 'automatica', motivo: MOTIVO_PORTAL.automatica });
  const texto = JSON.stringify(r);
  for (const prohibido of [NOMBRE_DIETA, 'vegetariana', 'Plan PRUEBA hipocalórico', 'gluten', 'platilloClave']) {
    assert.ok(!texto.includes(prohibido), `no debe aparecer ${prohibido}`);
  }
});

test('miEspacio: usuario que no es paciente → 404', async () => {
  const { req, restaurar } = simular({ paciente: pacientePrueba(), portal: {}, rol: 'nutriologo' });
  const res = { estado: null, cuerpo: null, status(s) { this.estado = s; return this; }, json(c) { this.cuerpo = c; return this; } };
  try {
    await miEspacio(req, res);
  } finally {
    restaurar();
  }
  assert.equal(res.estado, 404);
});

// portalPreferencias (generadorController) no se prueba: depende de guardarPreferencias, contextoPaciente,
// revisarPlanAprobado y reevaluarDieta, funciones internas con acceso a base de datos que no se pueden simular de forma razonable.
