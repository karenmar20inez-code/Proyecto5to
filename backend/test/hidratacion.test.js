/* Pruebas de la hidratación estimada (etapa 3) · ejecutar con: npm test (backend)
   Sin base de datos ni .env. Datos ficticios, solo de prueba. */
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/Services/nutricion/formulas');
const { evaluarMedicion, resultadosConAjustes } = require('../src/Services/nutricion/evaluacion');

const hayAdvertencia = (r, texto) => r.advertencias.some((a) => a.includes(texto));

test('Hidratación: compatibilidad 1.0.0 → 70 kg × 35 = 2450 ml/día con solo la advertencia general', () => {
  const r = F.hidratacionEstimada({ pesoKg: 70 });
  assert.equal(r.valor, 2450);
  assert.equal(r.unidad, 'ml/día');
  assert.equal(r.tipo, 'estimado');
  assert.equal(r.advertencias.length, 1);
  assert.ok(r.advertencias[0].includes('Estimación orientativa'));
});

test('Hidratación: mlPorKg 30 → 70 × 30 = 2100', () => {
  assert.equal(F.hidratacionEstimada({ pesoKg: 70, mlPorKg: 30 }).valor, 2100);
});

test('Hidratación: el peso de referencia sustituye al peso actual (72.7 × 35 = 2544.5 → 2545)', () => {
  const r = F.hidratacionEstimada({ pesoKg: 100, pesoReferenciaKg: 72.7 });
  assert.equal(r.valor, 2545);
  assert.ok(hayAdvertencia(r, 'Calculada con un peso de referencia de 72.7 kg'));
});

test('Hidratación: pesoReferenciaKg fuera de 1–400 lanza ErrorValidacion', () => {
  assert.throws(() => F.hidratacionEstimada({ pesoKg: 70, pesoReferenciaKg: 0.5 }), F.ErrorValidacion);
  assert.throws(() => F.hidratacionEstimada({ pesoKg: 70, pesoReferenciaKg: 401 }), F.ErrorValidacion);
});

test('Hidratación: advertencia EFSA según sexo, sin cambiar el valor', () => {
  const base = F.hidratacionEstimada({ pesoKg: 70 }).valor;
  const f = F.hidratacionEstimada({ pesoKg: 70, sexo: 'Femenino' });
  const m = F.hidratacionEstimada({ pesoKg: 70, sexo: 'Masculino' });
  assert.ok(hayAdvertencia(f, 'EFSA 2010'));
  assert.ok(hayAdvertencia(f, '2.0 L/día en mujeres adultas'));
  assert.ok(hayAdvertencia(m, 'EFSA 2010'));
  assert.ok(hayAdvertencia(m, '2.5 L/día en hombres adultos'));
  assert.ok(!hayAdvertencia(f, 'hombres adultos'));
  assert.ok(!hayAdvertencia(m, 'mujeres adultas'));
  assert.equal(f.valor, base);
  assert.equal(m.valor, base);
  for (const sexo of ['Otro', undefined, '']) {
    const r = F.hidratacionEstimada({ pesoKg: 70, sexo });
    assert.equal(r.advertencias.length, 1, `sexo ${JSON.stringify(sexo)} no agrega EFSA`);
    assert.ok(!hayAdvertencia(r, 'EFSA'));
    assert.equal(r.valor, base);
  }
});

test('evaluarMedicion: IMC < 30 → hidratación con peso actual, igual que 1.0.0', () => {
  // IMC = 70 / 1.71² = 23.9 ; 70 × 35 = 2450
  const r = evaluarMedicion({ paciente: { edad: 30, estatura: 171 }, medicion: { pesoKg: 70 } });
  assert.equal(r.imc.valor, 23.9);
  assert.equal(r.hidratacion.valor, 2450);
  assert.ok(!r.hidratacion.advertencias.some((a) => a.includes('IMC ≥ 30')));
});

test('evaluarMedicion: IMC ≥ 30 → hidratación con peso ajustado', () => {
  // IMC = 100 / 1.70² = 34.6 ; ideal 22 × 2.89 = 63.58 → 63.6 ; ajustado 63.6 + 0.25 × 36.4 = 72.7
  // agua = 72.7 × 35 = 2544.5 → 2545
  const r = evaluarMedicion({ paciente: { edad: 30, sexo: 'Femenino', estatura: 170 }, medicion: { pesoKg: 100 } });
  assert.equal(r.imc.valor, 34.6);
  assert.equal(r.pesoIdeal.valor, 63.6);
  assert.equal(r.pesoAjustado.valor, 72.7);
  assert.equal(r.hidratacion.valor, 2545);
  assert.ok(hayAdvertencia(r.hidratacion, 'IMC ≥ 30: se usó el peso ajustado (72.7 kg)'));
  assert.ok(hayAdvertencia(r.hidratacion, '2.0 L/día en mujeres adultas'));
});

// Caso 6 omitido: con IMC ≥ 30 el peso actual siempre supera al ideal (IMC objetivo 22), por lo que
// pesoAjustado nunca es null con entradas reales; la rama de reserva no se puede construir sin simular.

test('evaluarMedicion: prescripcion.aguaMlKg 30 con IMC ≥ 30 → 72.7 × 30 = 2181', () => {
  const r = evaluarMedicion({
    paciente: { edad: 30, sexo: 'Femenino', estatura: 170 },
    medicion: { pesoKg: 100 },
    prescripcion: { aguaMlKg: 30 },
  });
  assert.equal(r.hidratacion.valor, 2181);
});

test('resultadosConAjustes: ignora indicadores que no son clave propia (__proto__, constructor)', () => {
  const resultados = { get: { valor: 2000, unidad: 'kcal' } };
  const ajustes = [
    { indicador: '__proto__', valor: 1, motivo: 'prueba' },
    { indicador: 'constructor', valor: 2, motivo: 'prueba' },
    { indicador: 'get', valor: 2200, motivo: 'prueba', responsable: 'Prueba', fecha: '2026-01-01' },
  ];
  const r = resultadosConAjustes(resultados, ajustes);
  assert.equal(Object.getPrototypeOf(r), Object.prototype);
  assert.ok(!Object.prototype.hasOwnProperty.call(r, 'constructor'));
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(r.get.valor, 2200);
  assert.equal(r.get.valorOriginal, 2000);
  assert.equal(r.get.origen, 'ajustado');
});

test('resultadosConAjustes: no aplica ajustes a pesoIdeal, pesoAjustado ni adecuacionPeso', () => {
  const resultados = { pesoAjustado: { valor: 72.7 }, pesoIdeal: { valor: 63.6 }, adecuacionPeso: { valor: 157.2 } };
  const r = resultadosConAjustes(resultados, [
    { indicador: 'pesoAjustado', valor: 80 },
    { indicador: 'pesoIdeal', valor: 50 },
    { indicador: 'adecuacionPeso', valor: 100 },
  ]);
  assert.deepEqual(r, resultados);
});

test('REFERENCIAS.hidratacionEstimada cita EFSA 2010', () => {
  const ref = F.REFERENCIAS.hidratacionEstimada;
  assert.ok(ref.startsWith('EFSA Panel on Dietetic Products'));
  assert.ok(ref.includes('2010;8(3):1459'));
});
