/* Pruebas del peso de referencia, peso ajustado y adecuación del peso · ejecutar con: npm test (backend) */
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/Services/nutricion/formulas');
const { evaluarMedicion } = require('../src/Services/nutricion/evaluacion');

const esErrorValidacion = (e) => e instanceof F.ErrorValidacion;

/* 1. Peso ideal por IMC */
test('Peso ideal IMC: 165 cm con IMC 22 → 22 × 2.7225 = 59.895 → 59.9 kg', () => {
  const r = F.pesoIdealImc({ estaturaCm: 165 });
  assert.equal(r.valor, 59.9);
  assert.equal(r.unidad, 'kg');
  assert.equal(r.tipo, 'estimado');
  assert.deepEqual(r.faltantes, []);
  assert.equal(r.advertencias.length, 1);
  assert.equal(r.advertencias[0], 'Peso de referencia con IMC 22; no es una meta clínica.');
});

test('Peso ideal IMC: 180 cm con IMC 25 → 25 × 3.24 = 81 kg', () => {
  assert.equal(F.pesoIdealImc({ estaturaCm: 180, imcObjetivo: 25 }).valor, 81);
});

test('Peso ideal IMC: IMC objetivo fuera de 18.5–30 lanza ErrorValidacion', () => {
  assert.throws(() => F.pesoIdealImc({ estaturaCm: 165, imcObjetivo: 17 }), esErrorValidacion);
  assert.throws(() => F.pesoIdealImc({ estaturaCm: 165, imcObjetivo: 31 }), esErrorValidacion);
});

test('Peso ideal IMC: en menores de 18 agrega una segunda advertencia', () => {
  const r = F.pesoIdealImc({ estaturaCm: 165, edad: 15 });
  assert.equal(r.advertencias.length, 2);
  assert.equal(F.pesoIdealImc({ estaturaCm: 165, edad: 30 }).advertencias.length, 1);
});

/* 2. Peso ajustado */
test('Peso ajustado: 90 kg e ideal 59.9 → 59.9 + 0.25 × 30.1 = 67.425 → 67.4 kg', () => {
  const r = F.pesoAjustado({ pesoKg: 90, pesoIdealKg: 59.9 });
  assert.equal(r.valor, 67.4);
  assert.equal(r.unidad, 'kg');
  assert.equal(r.tipo, 'estimado');
  assert.deepEqual(r.faltantes, []);
});

test('Peso ajustado: factor 0.5 → 59.9 + 0.5 × 30.1 = 74.95 → 75 (Math.round(n*10)/10)', () => {
  const esperado = Math.round((59.9 + 0.5 * (90 - 59.9)) * 10) / 10;
  const r = F.pesoAjustado({ pesoKg: 90, pesoIdealKg: 59.9, factor: 0.5 });
  assert.equal(r.valor, esperado);
  assert.equal(r.valor, 75);
});

test('Peso ajustado: peso menor o igual al ideal → null, sin faltantes y con advertencia', () => {
  const bajo = F.pesoAjustado({ pesoKg: 50, pesoIdealKg: 59.9 });
  assert.equal(bajo.valor, null);
  assert.deepEqual(bajo.faltantes, []);
  assert.equal(bajo.advertencias.length, 1);
  const igual = F.pesoAjustado({ pesoKg: 59.9, pesoIdealKg: 59.9 });
  assert.equal(igual.valor, null);
  assert.deepEqual(igual.faltantes, []);
});

test('Peso ajustado: factor fuera de 0–1 lanza ErrorValidacion', () => {
  assert.throws(() => F.pesoAjustado({ pesoKg: 90, pesoIdealKg: 59.9, factor: 1.5 }), esErrorValidacion);
  assert.throws(() => F.pesoAjustado({ pesoKg: 90, pesoIdealKg: 59.9, factor: -0.1 }), esErrorValidacion);
});

/* 3. Adecuación */
test('Adecuación del peso: 90 / 59.9 × 100 = 150.25 → 150.3 %', () => {
  const r = F.porcentajeAdecuacionPeso({ pesoKg: 90, pesoIdealKg: 59.9 });
  assert.equal(r.valor, 150.3);
  assert.equal(r.unidad, '%');
  assert.equal(r.tipo, 'calculado');
});

test('Adecuación del peso: peso igual al ideal → 100 %', () => {
  assert.equal(F.porcentajeAdecuacionPeso({ pesoKg: 59.9, pesoIdealKg: 59.9 }).valor, 100);
});

/* 4. Faltantes */
test('Faltantes: pesoIdealImc sin estatura', () => {
  const r = F.pesoIdealImc({});
  assert.equal(r.valor, null);
  assert.deepEqual(r.faltantes, ['estaturaCm']);
});

test('Faltantes: pesoAjustado sin peso, sin ideal o sin ambos', () => {
  const a = F.pesoAjustado({ pesoIdealKg: 59.9 });
  assert.equal(a.valor, null);
  assert.deepEqual(a.faltantes, ['pesoKg']);
  const b = F.pesoAjustado({ pesoKg: 90 });
  assert.equal(b.valor, null);
  assert.deepEqual(b.faltantes, ['pesoIdealKg']);
  assert.deepEqual(F.pesoAjustado({}).faltantes, ['pesoKg', 'pesoIdealKg']);
});

test('Faltantes: porcentajeAdecuacionPeso sin peso o sin ideal', () => {
  const a = F.porcentajeAdecuacionPeso({ pesoIdealKg: 59.9 });
  assert.equal(a.valor, null);
  assert.deepEqual(a.faltantes, ['pesoKg']);
  const b = F.porcentajeAdecuacionPeso({ pesoKg: 90 });
  assert.equal(b.valor, null);
  assert.deepEqual(b.faltantes, ['pesoIdealKg']);
});

/* 5. Evaluación integral con las claves nuevas */
test('Evaluación: pesoIdeal, pesoAjustado y adecuacionPeso (paciente de prueba)', () => {
  const ev = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Femenino', estatura: 165 },
    medicion: { pesoKg: 90 },
  });
  assert.equal(ev.pesoIdeal.valor, 59.9);
  assert.equal(ev.pesoIdeal.origen, 'estimado');
  assert.equal(ev.pesoAjustado.valor, 67.4);
  assert.equal(ev.pesoAjustado.origen, 'estimado');
  assert.equal(ev.adecuacionPeso.valor, 150.3);
  assert.equal(ev.adecuacionPeso.origen, 'calculado');
});

test('Evaluación: sin estatura las tres claves nuevas dan valor null', () => {
  const ev = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Femenino' },
    medicion: { pesoKg: 90 },
  });
  assert.equal(ev.pesoIdeal.valor, null);
  assert.equal(ev.pesoAjustado.valor, null);
  assert.equal(ev.adecuacionPeso.valor, null);
});

test('Evaluación: estatura inválida no rompe la evaluación; origen "error"', () => {
  const ev = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Femenino', estatura: 165 },
    medicion: { pesoKg: 90, estaturaCm: 900 },
  });
  assert.equal(ev.pesoIdeal.origen, 'error');
  assert.ok(ev.pesoAjustado);
  assert.ok(ev.adecuacionPeso);
  assert.ok(ev.tmr);
});

/* 6. Compatibilidad con las 12 claves anteriores */
test('Compatibilidad: las 12 claves anteriores conservan sus valores y hay 17 claves', () => {
  const ev = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Masculino', estatura: 175 },
    medicion: { pesoKg: 76, cinturaCm: 85, caderaCm: 100, grasaPorcentaje: 25, consumoKcal: 2000 },
    prescripcion: { factorActividad: 1.55, pesoObjetivoKg: 70, kcalObjetivo: 2000, proteinasPct: 20, carbohidratosPct: 50, grasasPct: 30, proteinaGKg: 1.2 },
    pesoInicialKg: 80,
  });
  assert.equal(ev.imc.valor, 24.8);
  assert.equal(ev.tmr.valor, 1709);
  assert.equal(ev.get.valor, 2649);
  assert.equal(ev.balanceEnergetico.valor, -649);
  assert.equal(ev.cambioPeso.valor, -5);
  assert.equal(ev.progresoPeso.valor, 40);
  assert.equal(ev.composicion.valor.masaGrasaKg, 19);
  assert.equal(ev.requerimientoProteico.valor, 91.2);
  assert.deepEqual(Object.keys(ev).sort(), [
    'adecuacionPeso', 'balanceEnergetico', 'cambioPeso', 'cintura', 'composicion', 'get', 'hidratacion',
    'imc', 'macronutrientes', 'perdidaPesoHabitual', 'pesoAjustado', 'pesoIdeal', 'progresoPeso',
    'relacionCinturaCadera', 'relacionCinturaEstatura', 'requerimientoProteico', 'tmr',
  ]);
});

/* 7. Versión y referencias */
test('VERSION_FORMULAS es 1.1.0 y las referencias nuevas existen', () => {
  assert.equal(F.VERSION_FORMULAS, '1.1.0');
  for (const clave of ['pesoIdealImc', 'pesoAjustado', 'porcentajeAdecuacionPeso']) {
    assert.equal(typeof F.REFERENCIAS[clave], 'string', clave);
    assert.ok(F.REFERENCIAS[clave].trim().length > 0, clave);
  }
});

/* 8. Pesos de referencia no ajustables a mano */
const { esAjustable, NO_AJUSTABLES, resultadosConAjustes } = require('../src/Services/nutricion/evaluacion');

test('esAjustable: false para los pesos de referencia y valores que no son texto', () => {
  for (const v of ['pesoIdeal', 'pesoAjustado', 'adecuacionPeso', undefined, null, 123]) {
    assert.equal(esAjustable(v), false, String(v));
  }
  assert.equal(esAjustable('cintura'), false); // valor medido: se corrige con una medición nueva
});

test('esAjustable: true para los indicadores que ofrece la pantalla de ajuste', () => {
  for (const v of ['tmr', 'get', 'hidratacion', 'requerimientoProteico', 'imc', 'relacionCinturaCadera', 'relacionCinturaEstatura']) {
    assert.equal(esAjustable(v), true, v);
  }
});

test('NO_AJUSTABLES contiene exactamente las cuatro claves y existen en evaluarMedicion', () => {
  assert.deepEqual([...NO_AJUSTABLES].sort(), ['adecuacionPeso', 'cintura', 'pesoAjustado', 'pesoIdeal']);
  const ev = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Femenino', estatura: 165 },
    medicion: { pesoKg: 90 },
  });
  for (const clave of NO_AJUSTABLES) assert.ok(clave in ev, clave);
});

test('resultadosConAjustes: un ajuste de "get" sigue aplicándose', () => {
  const ev = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Masculino', estatura: 175 },
    medicion: { pesoKg: 76 },
    prescripcion: { factorActividad: 1.55 },
  });
  const original = ev.get.valor;
  const fin = resultadosConAjustes(ev, [{ indicador: 'get', valor: 2500, motivo: 'Ajuste de prueba' }]);
  assert.equal(fin.get.valor, 2500);
  assert.equal(fin.get.valorOriginal, original);
  assert.equal(fin.get.origen, 'ajustado');
});
