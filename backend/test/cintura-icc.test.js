/* Pruebas de categorías de ICC y circunferencia de cintura (etapa 6) · ejecutar con: npm test (backend) */
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/Services/nutricion/formulas');
const { evaluarMedicion, resultadosConAjustes } =require('../src/Services/nutricion/evaluacion');

/* ICC: hombres ≥ 0.90, mujeres ≥ 0.85 */
test('categoriaIcc hombres: 0.89 sin riesgo, 0.90 riesgo aumentado', () => {
  assert.equal(F.categoriaIcc(0.89, 'Masculino').categoria, 'Sin riesgo aumentado');
  assert.equal(F.categoriaIcc(0.90, 'Masculino').categoria, 'Riesgo aumentado');
});

test('categoriaIcc mujeres: 0.84 sin riesgo, 0.85 riesgo aumentado', () => {
  assert.equal(F.categoriaIcc(0.84, 'Femenino').categoria, 'Sin riesgo aumentado');
  assert.equal(F.categoriaIcc(0.85, 'Femenino').categoria, 'Riesgo aumentado');
});

test('categoriaIcc: sexo Otro, vacío o ausente → categoria null y 1 advertencia', () => {
  for (const sexo of ['Otro', '', undefined]) {
    const r = F.categoriaIcc(0.95, sexo);
    assert.equal(r.categoria, null, String(sexo));
    assert.equal(r.advertencias.length, 1, String(sexo));
  }
});

test('categoriaIcc: valor vacío → categoria null sin advertencias', () => {
  assert.deepEqual(F.categoriaIcc(null, 'Masculino'), { categoria: null, advertencias: [] });
});

/* Cintura IDF 2006: hombres ≥ 90, mujeres ≥ 80 */
test('categoriaCintura IDF (por omisión): hombres 89.9 / 90', () => {
  const a = F.categoriaCintura(89.9, 'Masculino');
  assert.equal(a.categoria, 'Sin obesidad abdominal');
  assert.equal(a.criterio, 'IDF 2006');
  assert.equal(F.categoriaCintura(90, 'Masculino').categoria, 'Obesidad abdominal');
});

test('categoriaCintura IDF: mujeres 79.9 / 80', () => {
  assert.equal(F.categoriaCintura(79.9, 'Femenino', 'IDF2006').categoria, 'Sin obesidad abdominal');
  assert.equal(F.categoriaCintura(80, 'Femenino', 'IDF2006').categoria, 'Obesidad abdominal');
});

/* Cintura OMS 2008: hombres 94 / 102, mujeres 80 / 88 */
test('categoriaCintura OMS: hombres 93.9, 94, 101.9, 102', () => {
  const c = (v) => F.categoriaCintura(v, 'Masculino', 'OMS2008');
  assert.equal(c(93.9).categoria, 'Sin riesgo aumentado');
  assert.equal(c(94).categoria, 'Riesgo aumentado');
  assert.equal(c(101.9).categoria, 'Riesgo aumentado');
  assert.equal(c(102).categoria, 'Riesgo sustancialmente aumentado');
  assert.equal(c(94).criterio, 'OMS 2008');
});

test('categoriaCintura OMS: mujeres 79.9, 80, 87.9, 88', () => {
  const c = (v) => F.categoriaCintura(v, 'Femenino', 'OMS2008');
  assert.equal(c(79.9).categoria, 'Sin riesgo aumentado');
  assert.equal(c(80).categoria, 'Riesgo aumentado');
  assert.equal(c(87.9).categoria, 'Riesgo aumentado');
  assert.equal(c(88).categoria, 'Riesgo sustancialmente aumentado');
});

test('categoriaCintura: criterio desconocido lanza ErrorValidacion', () => {
  assert.throws(() => F.categoriaCintura(90, 'Masculino', 'XYZ'), F.ErrorValidacion);
});

test('categoriaCintura: sexo Otro o vacío → categoria null y 1 advertencia (ambos criterios)', () => {
  for (const criterio of ['IDF2006', 'OMS2008']) {
    for (const sexo of ['Otro', '', undefined]) {
      const r = F.categoriaCintura(95, sexo, criterio);
      assert.equal(r.categoria, null, `${criterio} ${String(sexo)}`);
      assert.equal(r.advertencias.length, 1, `${criterio} ${String(sexo)}`);
    }
  }
});

/* circunferenciaCintura */
test('circunferenciaCintura: valor medido en cm con categoría y criterio', () => {
  const r = F.circunferenciaCintura({ cinturaCm: 92, sexo: 'Masculino' });
  assert.equal(r.valor, 92);
  assert.equal(r.unidad, 'cm');
  assert.equal(r.tipo, 'medido');
  assert.equal(r.categoriaReferencia, 'Obesidad abdominal');
  assert.equal(r.criterio, 'IDF 2006');
  // OMS 2008, hombre: 92 < 94 → sin riesgo; 96 ≥ 94 → riesgo aumentado
  assert.equal(F.circunferenciaCintura({ cinturaCm: 92, sexo: 'Masculino', criterio: 'OMS2008' }).categoriaReferencia, 'Sin riesgo aumentado');
  const o = F.circunferenciaCintura({ cinturaCm: 96, sexo: 'Masculino', criterio: 'OMS2008' });
  assert.equal(o.categoriaReferencia, 'Riesgo aumentado');
  assert.equal(o.criterio, 'OMS 2008');
});

test('circunferenciaCintura: sin cintura → valor null y faltantes [cinturaCm]', () => {
  const r = F.circunferenciaCintura({ sexo: 'Femenino' });
  assert.equal(r.valor, null);
  assert.deepEqual(r.faltantes, ['cinturaCm']);
});

test('circunferenciaCintura: 5 cm (fuera de 20–300) lanza ErrorValidacion', () => {
  assert.throws(() => F.circunferenciaCintura({ cinturaCm: 5, sexo: 'Masculino' }), F.ErrorValidacion);
});

/* Constantes y referencias */
test('Constantes: CRITERIO_CINTURA, CRITERIOS_CINTURA y referencias', () => {
  assert.equal(F.CRITERIO_CINTURA, 'IDF2006');
  assert.ok('IDF2006' in F.CRITERIOS_CINTURA);
  assert.ok('OMS2008' in F.CRITERIOS_CINTURA);
  assert.equal(typeof F.REFERENCIAS.categoriaIcc, 'string');
  assert.match(F.REFERENCIAS.categoriaCintura, /Alberti/);
  assert.match(F.REFERENCIAS.categoriaCintura, /Diabet Med\. 2006/);
});

/* evaluarMedicion */
test('evaluarMedicion hombre (cintura 92, cadera 100): ICC 0.92 riesgo; cintura obesidad abdominal IDF', () => {
  const ev = evaluarMedicion({
    paciente: { sexo: 'Masculino', estatura: 175, edad: 30 },
    medicion: { pesoKg: 80, cinturaCm: 92, caderaCm: 100 },
  });
  // 92 / 100 = 0.92 ≥ 0.90
  assert.equal(ev.relacionCinturaCadera.valor, 0.92);
  assert.equal(ev.relacionCinturaCadera.categoriaReferencia, 'Riesgo aumentado');
  assert.equal(ev.cintura.valor, 92);
  assert.equal(ev.cintura.categoriaReferencia, 'Obesidad abdominal');
  assert.equal(ev.cintura.criterio, 'IDF 2006');
  assert.equal(ev.cintura.tipo, 'medido');
});

test('evaluarMedicion mujer (cintura 78, cadera 100): ICC 0.78 sin riesgo; sin obesidad abdominal', () => {
  const ev = evaluarMedicion({
    paciente: { sexo: 'Femenino', estatura: 165, edad: 30 },
    medicion: { pesoKg: 60, cinturaCm: 78, caderaCm: 100 },
  });
  // 78 / 100 = 0.78 < 0.85; 78 < 80
  assert.equal(ev.relacionCinturaCadera.valor, 0.78);
  assert.equal(ev.relacionCinturaCadera.categoriaReferencia, 'Sin riesgo aumentado');
  assert.equal(ev.cintura.categoriaReferencia, 'Sin obesidad abdominal');
});

test('evaluarMedicion sexo Otro: categorías null con advertencia y el valor del ICC no cambia', () => {
  const ev = evaluarMedicion({
    paciente: { sexo: 'Otro', estatura: 175, edad: 30 },
    medicion: { pesoKg: 80, cinturaCm: 92, caderaCm: 100 },
  });
  assert.equal(ev.relacionCinturaCadera.valor, 0.92);
  assert.equal(ev.relacionCinturaCadera.categoriaReferencia, null);
  assert.ok(ev.relacionCinturaCadera.advertencias.length >= 1);
  assert.equal(ev.cintura.valor, 92);
  assert.equal(ev.cintura.categoriaReferencia, null);
  assert.ok(ev.cintura.advertencias.length >= 1);
});

test('Compatibilidad: relacionCinturaCadera de evaluarMedicion coincide con F.relacionCinturaCadera', () => {
  const ev = evaluarMedicion({
    paciente: { sexo: 'Masculino', estatura: 175, edad: 30 },
    medicion: { pesoKg: 80, cinturaCm: 92, caderaCm: 100 },
  });
  const directo = F.relacionCinturaCadera({ cinturaCm: 92, caderaCm: 100 });
  assert.equal(ev.relacionCinturaCadera.valor, directo.valor);
});

test('resultadosConAjustes ignora un ajuste de "cintura" (valor medido)', () => {
  const ev = evaluarMedicion({
    paciente: { sexo: 'Masculino', estatura: 175, edad: 30 },
    medicion: { pesoKg: 80, cinturaCm: 92, caderaCm: 100 },
  });
  const fin = resultadosConAjustes(ev, [{ indicador: 'cintura', valor: 70, motivo: 'Ajuste de prueba' }]);
  assert.equal(fin.cintura.valor, 92);
  assert.equal(fin.cintura.categoriaReferencia, 'Obesidad abdominal');
  assert.notEqual(fin.cintura.origen, 'ajustado');
  assert.equal(fin.cintura.valorOriginal, undefined);
});
