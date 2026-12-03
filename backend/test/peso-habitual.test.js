/* Etapa 5 · pérdida de peso respecto al peso habitual (Blackburn 1977). Datos ficticios de prueba. */
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/Services/nutricion/formulas');
const { evaluarMedicion } = require('../src/Services/nutricion/evaluacion');
const { REGLAS, REGLAS_POR_OMISION, evaluarReglas } = require('../src/Services/clinica/reglasAlerta');
const { AlertaRegla } = require('../src/Models/Alerta');
const Paciente = require('../src/Models/Paciente');

/* ---------- Fórmula ---------- */
test('perdidaPesoHabitual: 80 → 72 = (80−72)/80×100 = 10 %', () => {
  const r = F.perdidaPesoHabitual({ pesoHabitualKg: 80, pesoActualKg: 72 });
  assert.equal(r.valor, 10);
  assert.equal(r.unidad, '%');
  assert.equal(r.tipo, 'calculado');
  assert.deepEqual(r.faltantes, []);
  assert.equal(r.advertencias.length, 1);
  assert.match(r.advertencias[0], /Blackburn/);
});

test('perdidaPesoHabitual: ganancia 80 → 84 = (80−84)/80×100 = −5 %', () => {
  assert.equal(F.perdidaPesoHabitual({ pesoHabitualKg: 80, pesoActualKg: 84 }).valor, -5);
});

test('perdidaPesoHabitual: 70 → 63.7 = 6.3/70×100 = 9 %', () => {
  assert.equal(F.perdidaPesoHabitual({ pesoHabitualKg: 70, pesoActualKg: 63.7 }).valor, 9);
});

test('perdidaPesoHabitual: faltantes si falta alguno, sin inventar', () => {
  const a = F.perdidaPesoHabitual({ pesoActualKg: 70 });
  assert.equal(a.valor, null);
  assert.deepEqual(a.faltantes, ['pesoHabitualKg']);
  const b = F.perdidaPesoHabitual({ pesoHabitualKg: 70 });
  assert.equal(b.valor, null);
  assert.deepEqual(b.faltantes, ['pesoActualKg']);
});

test('perdidaPesoHabitual: fuera de rango (0 o 401) lanza ErrorValidacion', () => {
  assert.throws(() => F.perdidaPesoHabitual({ pesoHabitualKg: 0, pesoActualKg: 70 }), F.ErrorValidacion);
  assert.throws(() => F.perdidaPesoHabitual({ pesoHabitualKg: 401, pesoActualKg: 70 }), F.ErrorValidacion);
  assert.throws(() => F.perdidaPesoHabitual({ pesoHabitualKg: 80, pesoActualKg: 0 }), F.ErrorValidacion);
  assert.throws(() => F.perdidaPesoHabitual({ pesoHabitualKg: 80, pesoActualKg: 401 }), F.ErrorValidacion);
});

test('REFERENCIAS.perdidaPesoHabitual cita Blackburn 1977', () => {
  assert.match(F.REFERENCIAS.perdidaPesoHabitual, /Blackburn/);
  assert.match(F.REFERENCIAS.perdidaPesoHabitual, /1977/);
});

/* ---------- evaluarMedicion ---------- */
test('evaluarMedicion: perdidaPesoHabitual con peso habitual 80 y peso 72 = 10, calculado', () => {
  const ev = evaluarMedicion({ paciente: { pesoHabitualKg: 80 }, medicion: { pesoKg: 72 } });
  assert.equal(ev.perdidaPesoHabitual.valor, 10);
  assert.equal(ev.perdidaPesoHabitual.origen, 'calculado');
});

test('evaluarMedicion: sin pesoHabitualKg → null con faltantes', () => {
  const ev = evaluarMedicion({ paciente: {}, medicion: { pesoKg: 72 } });
  assert.equal(ev.perdidaPesoHabitual.valor, null);
  assert.deepEqual(ev.perdidaPesoHabitual.faltantes, ['pesoHabitualKg']);
});

test('evaluarMedicion: cambioPeso no cambia (inicial 80, actual 72 → −10)', () => {
  const ev = evaluarMedicion({ paciente: { pesoHabitualKg: 90 }, medicion: { pesoKg: 72 }, pesoInicialKg: 80 });
  assert.equal(ev.cambioPeso.valor, -10);
});

/* ---------- Regla de alerta perdida_peso_habitual ---------- */
const regla = { codigo: 'PESO-HABITUAL', parametros: { porcentaje: 10 } };
const med = (id, fecha, pesoKg) => ({ _id: id, fecha, pesoKg });

test('regla peso habitual: dispara con 80 → 72 (10 %); llave y origen correctos', () => {
  const r = REGLAS.perdida_peso_habitual(regla, {
    paciente: { pesoHabitualKg: 80 },
    mediciones: [med('m1', '2026-01-01', 78), med('m2', '2026-03-01', 72)],
  });
  assert.equal(r.length, 1);
  assert.equal(r[0].llave, 'PESO-HABITUAL|m2');
  assert.equal(r[0].origen.pestana, 'antropometria');
  assert.equal(r[0].origen.id, 'm2');
});

test('regla peso habitual: no dispara con 72.1 kg (9.9 %)', () => {
  const r = REGLAS.perdida_peso_habitual(regla, { paciente: { pesoHabitualKg: 80 }, mediciones: [med('m1', '2026-01-01', 72.1)] });
  assert.deepEqual(r, []);
});

test('regla peso habitual: usa la medición MÁS RECIENTE aunque venga desordenada', () => {
  const desordenadas = [med('nueva', '2026-05-01', 72), med('vieja', '2026-01-01', 90), med('media', '2026-03-01', 85)];
  const r = REGLAS.perdida_peso_habitual(regla, { paciente: { pesoHabitualKg: 80 }, mediciones: desordenadas });
  assert.equal(r.length, 1);
  assert.equal(r[0].llave, 'PESO-HABITUAL|nueva');
  // y si la más reciente no alcanza el umbral, no dispara aunque una anterior sí
  const r2 = REGLAS.perdida_peso_habitual(regla, {
    paciente: { pesoHabitualKg: 80 },
    mediciones: [med('nueva', '2026-05-01', 79), med('vieja', '2026-01-01', 60)],
  });
  assert.deepEqual(r2, []);
});

test('regla peso habitual: sin pesoHabitualKg o sin mediciones con peso no dispara', () => {
  assert.deepEqual(REGLAS.perdida_peso_habitual(regla, { paciente: {}, mediciones: [med('m1', '2026-01-01', 60)] }), []);
  assert.deepEqual(REGLAS.perdida_peso_habitual(regla, { paciente: { pesoHabitualKg: 80 }, mediciones: [] }), []);
  assert.deepEqual(REGLAS.perdida_peso_habitual(regla, { paciente: { pesoHabitualKg: 80 }, mediciones: [{ _id: 'x', fecha: '2026-01-01' }] }), []);
});

test('regla peso habitual: no dispara con ganancia (80 → 84)', () => {
  const r = REGLAS.perdida_peso_habitual(regla, { paciente: { pesoHabitualKg: 80 }, mediciones: [med('m1', '2026-01-01', 84)] });
  assert.deepEqual(r, []);
});

test('regla peso habitual: sin parametros usa 10 %', () => {
  const sinParametros = { codigo: 'PESO-HABITUAL' };
  const ctx = (kg) => ({ paciente: { pesoHabitualKg: 80 }, mediciones: [med('m1', '2026-01-01', kg)] });
  assert.equal(REGLAS.perdida_peso_habitual(sinParametros, ctx(72)).length, 1);
  assert.equal(REGLAS.perdida_peso_habitual(sinParametros, ctx(72.1)).length, 0);
});

/* ---------- Reglas por omisión y evaluarReglas ---------- */
test('REGLAS_POR_OMISION: PESO-HABITUAL existe, desactivada, umbral 10', () => {
  const r = REGLAS_POR_OMISION.find((x) => x.codigo === 'PESO-HABITUAL');
  assert.ok(r);
  assert.equal(r.activa, false);
  assert.equal(r.tipo, 'perdida_peso_habitual');
  assert.equal(r.parametros.porcentaje, 10);
});

test('evaluarReglas: no evalúa PESO-HABITUAL si activa=false y sí si activa=true', () => {
  const base = REGLAS_POR_OMISION.find((x) => x.codigo === 'PESO-HABITUAL');
  const contexto = { paciente: { pesoHabitualKg: 80 }, mediciones: [med('m1', '2026-01-01', 72)] };
  assert.equal(evaluarReglas([{ ...base, activa: false }], contexto).length, 0);
  const activas = evaluarReglas([{ ...base, activa: true }], contexto);
  assert.equal(activas.length, 1);
  assert.equal(activas[0].regla.codigo, 'PESO-HABITUAL');
});

/* ---------- cambio_peso sin cambios ---------- */
test('cambio_peso: 80 → 74 en 90 días con umbral 5 % = −7.5 % (1 alerta)', () => {
  // (74 − 80) / 80 × 100 = −7.5
  const r = REGLAS.cambio_peso({ codigo: 'PESO-CAMBIO', parametros: { porcentaje: 5, dias: 180 } }, {
    mediciones: [med('a', '2026-01-01', 80), med('b', '2026-04-01', 74)],
  });
  assert.equal(r.length, 1);
  assert.equal(r[0].llave, 'PESO-CAMBIO|b');
  assert.match(r[0].motivo, /-7\.5 %/);
});

/* ---------- Modelos (sin conexión) ---------- */
test('AlertaRegla acepta el tipo perdida_peso_habitual y rechaza uno desconocido', () => {
  const ok = new AlertaRegla({ codigo: 'PRUEBA-PH', tipo: 'perdida_peso_habitual', nombre: 'Prueba' });
  assert.equal(ok.validateSync(), undefined);
  const mal = new AlertaRegla({ codigo: 'PRUEBA-X', tipo: 'tipo_inexistente', nombre: 'Prueba' });
  assert.ok(mal.validateSync().errors.tipo);
});

const pacientePrueba = (extra = {}) => new Paciente({
  nombreCompleto: 'Paciente de Prueba',
  correo: 'prueba@ejemplo.invalid',
  telefono: '5550000000',
  objetivo: 'Objetivo de prueba',
  ...extra,
});

test('Paciente: pesoHabitualKg 70 válido; 0 y 401 rechazados; sin campo no hay default', () => {
  assert.equal(pacientePrueba({ pesoHabitualKg: 70 }).validateSync(), undefined);
  assert.ok(pacientePrueba({ pesoHabitualKg: 0 }).validateSync().errors.pesoHabitualKg);
  assert.ok(pacientePrueba({ pesoHabitualKg: 401 }).validateSync().errors.pesoHabitualKg);
  const sin = pacientePrueba();
  assert.equal(sin.validateSync(), undefined);
  assert.equal(sin.pesoHabitualKg, undefined);
  assert.equal(Paciente.schema.path('pesoHabitualKg').options.default, undefined);
});
