/**
 * Pruebas de la interpretación de resultados: funciones nuevas de formulas.js, interpretacion.js y el
 * endpoint de comparación (modelos simulados, sin base de datos). Datos ficticios de prueba.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const F = require('../src/Services/nutricion/formulas');
const I = require('../src/Services/nutricion/interpretacion');

const fila = (filas, clave) => filas.find((f) => f.clave === clave);

/* ---------- formulas.js ---------- */

test('categoriaIce: cortes de Ashwell', () => {
  assert.equal(F.categoriaIce(0.49), 'Sin riesgo aumentado');
  assert.equal(F.categoriaIce(0.5), 'Riesgo aumentado');
  assert.equal(F.categoriaIce(0.59), 'Riesgo aumentado');
  assert.equal(F.categoriaIce(0.6), 'Riesgo alto');
  assert.equal(F.categoriaIce(null), null);
});

test('categoriaAdecuacionPeso: cortes de Blackburn', () => {
  assert.match(F.categoriaAdecuacionPeso(69.9), /grave/);
  assert.match(F.categoriaAdecuacionPeso(70), /moderada/);
  assert.match(F.categoriaAdecuacionPeso(79.9), /moderada/);
  assert.match(F.categoriaAdecuacionPeso(80), /leve/);
  assert.match(F.categoriaAdecuacionPeso(90), /leve/);
  assert.equal(F.categoriaAdecuacionPeso(90.1), 'Sin déficit por este criterio');
  assert.equal(F.categoriaAdecuacionPeso(130), 'Sin déficit por este criterio');
  assert.equal(F.categoriaAdecuacionPeso(null), null);
});

test('esTallaBaja: cortes por sexo y casos sin dato', () => {
  assert.equal(F.esTallaBaja(149.9, 'Femenino'), true);
  assert.equal(F.esTallaBaja(150, 'Femenino'), false);
  assert.equal(F.esTallaBaja(159.9, 'Masculino'), true);
  assert.equal(F.esTallaBaja(160, 'Masculino'), false);
  assert.equal(F.esTallaBaja(150, 'Otro'), null);
  assert.equal(F.esTallaBaja(null, 'Femenino'), null);
  assert.equal(F.esTallaBaja('', 'Femenino'), null);
  assert.equal(F.esTallaBaja(undefined, 'Masculino'), null);
});

test('categoriaImcTallaBaja: NOM-008', () => {
  assert.equal(F.categoriaImcTallaBaja(22.9), 'Sin sobrepeso');
  assert.equal(F.categoriaImcTallaBaja(23), 'Sobrepeso');
  assert.equal(F.categoriaImcTallaBaja(24.9), 'Sobrepeso');
  assert.equal(F.categoriaImcTallaBaja(25), 'Obesidad');
});

test('REFERENCIAS incluye las nuevas fuentes y VERSION_FORMULAS no cambia', () => {
  ['categoriaIce', 'categoriaAdecuacionPeso', 'categoriaImcTallaBaja'].forEach((k) => {
    assert.equal(typeof F.REFERENCIAS[k], 'string');
    assert.ok(F.REFERENCIAS[k].length > 0, k);
  });
  assert.equal(F.VERSION_FORMULAS, '1.1.0');
});

/* ---------- interpretar ---------- */

const base = (extra = {}) => ({
  resultados: { imc: { valor: 27 } },
  medicion: {},
  paciente: { edad: 40, sexo: 'Femenino', estatura: 165 },
  entradas: {},
  ...extra,
});

test('interpretar: IMC con categoría OMS y sin Lipschitz ni NOM-008 por omisión', () => {
  const imc = fila(I.interpretar(base()), 'imc');
  assert.equal(imc.valor, 27);
  assert.equal(imc.categorias.length, 1);
  assert.equal(imc.categorias[0].criterio, 'OMS');
  assert.equal(imc.categorias[0].categoria, 'Sobrepeso');
  assert.equal(imc.categorias[0].nivel, 'atencion');
  assert.equal(imc.nivel, 'atencion');
  assert.equal(imc.fuente, F.REFERENCIAS.imc);
});

test('interpretar: Lipschitz solo con edad >= 65', () => {
  const con = fila(I.interpretar(base({ entradas: { edad: 65 } })), 'imc');
  assert.equal(con.categorias.length, 2);
  assert.match(con.categorias[1].criterio, /Lipschitz/);
  assert.ok(con.fuente.includes(F.REFERENCIAS.categoriaImcAdultoMayor));
  const sin = fila(I.interpretar(base({ entradas: { edad: 64 } })), 'imc');
  assert.equal(sin.categorias.length, 1);
});

test('interpretar: NOM-008 solo con talla baja, con respaldo en medicion y paciente', () => {
  const porEntradas = fila(I.interpretar(base({ entradas: { estaturaCm: 149, sexo: 'Femenino' } })), 'imc');
  assert.equal(porEntradas.categorias.length, 2);
  assert.match(porEntradas.categorias[1].criterio, /NOM-008/);
  assert.equal(porEntradas.categorias[1].categoria, 'Obesidad');
  assert.equal(porEntradas.nivel, 'alto'); // el nivel de la fila es el más alto

  const porMedicion = fila(I.interpretar(base({ medicion: { estaturaCm: 149 } })), 'imc');
  assert.equal(porMedicion.categorias.length, 2);

  const porPaciente = fila(I.interpretar(base({ paciente: { sexo: 'Femenino', estatura: 149 } })), 'imc');
  assert.equal(porPaciente.categorias.length, 2);

  const noBaja = fila(I.interpretar(base({ entradas: { estaturaCm: 150, sexo: 'Femenino' } })), 'imc');
  assert.equal(noBaja.categorias.length, 1);
  assert.ok(!noBaja.fuente.includes(F.REFERENCIAS.categoriaImcTallaBaja));
});

test('interpretar: cintura con criterio IDF 2006 y sin categoría si sexo Otro', () => {
  const m = base({ resultados: {}, medicion: { cinturaCm: 100 }, paciente: { sexo: 'Masculino' } });
  const cint = fila(I.interpretar(m), 'cinturaCm');
  assert.equal(cint.categorias.length, 1);
  assert.match(cint.categorias[0].criterio, /IDF/);
  assert.match(cint.categorias[0].criterio, /2006/);
  assert.equal(cint.categorias[0].categoria, 'Obesidad abdominal');
  assert.equal(cint.nivel, 'atencion');

  const otro = fila(I.interpretar(base({ resultados: {}, medicion: { cinturaCm: 100 }, paciente: { sexo: 'Otro' } })), 'cinturaCm');
  assert.deepEqual(otro.categorias, []);
  assert.equal(otro.nivel, null);
  assert.equal(otro.interpretacion, 'La clasificación usa cortes por sexo Femenino o Masculino.');
});

test('interpretar: grasa y masa muscular sin categorías y con rango "Sin rango"', () => {
  const filas = I.interpretar(base({ resultados: {}, medicion: { grasaPorcentaje: 30, masaMuscularKg: 25 } }));
  ['grasaPorcentaje', 'masaMuscularKg'].forEach((k) => {
    const f = fila(filas, k);
    assert.deepEqual(f.categorias, []);
    assert.match(f.rango, /^Sin rango/);
    assert.equal(f.nivel, null);
  });
});

test('interpretar: TMR y GET dicen "No aplica"', () => {
  const filas = I.interpretar(base({ resultados: { tmr: { valor: 1500 }, get: { valor: 2000 } } }));
  assert.match(fila(filas, 'tmr').rango, /^No aplica/);
  assert.match(fila(filas, 'get').rango, /^No aplica/);
  assert.equal(fila(filas, 'tmr').fuente, F.REFERENCIAS.tmrMifflinStJeor);
  assert.equal(fila(filas, 'get').fuente, F.REFERENCIAS.gastoEnergeticoTotal);
});

test('interpretar: filas sin valor dicen "Sin dato en esta evaluación."', () => {
  const filas = I.interpretar(base({ resultados: {} }));
  const imc = fila(filas, 'imc');
  assert.equal(imc.valor, null);
  assert.equal(imc.interpretacion, 'Sin dato en esta evaluación.');
  assert.deepEqual(imc.categorias, []);
  assert.equal(imc.origen, null);
});

test('interpretar: fuentes tomadas de REFERENCIAS', () => {
  const filas = I.interpretar(base({ resultados: { relacionCinturaEstatura: { valor: 0.55 }, adecuacionPeso: { valor: 85 } } }));
  assert.equal(fila(filas, 'relacionCinturaEstatura').fuente, F.REFERENCIAS.categoriaIce);
  assert.equal(fila(filas, 'relacionCinturaEstatura').categorias[0].categoria, 'Riesgo aumentado');
  assert.equal(fila(filas, 'adecuacionPeso').fuente, F.REFERENCIAS.categoriaAdecuacionPeso);
});

/* ---------- compararEvaluaciones ---------- */

test('compararEvaluaciones: delta, anterior y cambioCategoria solo cuando cambia', () => {
  const actual = base({ resultados: { imc: { valor: 24.2 } }, medicion: { pesoKg: 70.456 } });
  const anterior = base({ resultados: { imc: { valor: 26.1 } }, medicion: { pesoKg: 75 } });
  const filas = I.compararEvaluaciones({ actual, anterior });
  const imc = fila(filas, 'imc');
  assert.equal(imc.delta, -1.9);
  assert.equal(imc.anterior.valor, 26.1);
  assert.equal(imc.cambioCategoria, 'Sobrepeso → Normal');
  const peso = fila(filas, 'pesoKg');
  assert.equal(peso.delta, -4.54); // redondeado a 2 decimales
  assert.equal(peso.cambioCategoria, null);

  const igual = I.compararEvaluaciones({ actual, anterior: base({ resultados: { imc: { valor: 23 } } }) });
  assert.equal(fila(igual, 'imc').cambioCategoria, null);
});

test('compararEvaluaciones: omite filas sin valor ni anterior; conserva las que solo tienen anterior', () => {
  const filas = I.compararEvaluaciones({ actual: base({ resultados: {} }), anterior: base({ resultados: { imc: { valor: 30 } } }) });
  assert.deepEqual(filas.map((f) => f.clave), ['imc']);
  assert.equal(filas[0].valor, null);
  assert.equal(filas[0].anterior.valor, 30);
  assert.equal(filas[0].delta, null);

  assert.deepEqual(I.compararEvaluaciones({ actual: base({ resultados: {} }) }), []);
});

test('compararEvaluaciones: funciona sin anterior', () => {
  const filas = I.compararEvaluaciones({ actual: base() });
  const imc = fila(filas, 'imc');
  assert.equal(imc.anterior, null);
  assert.equal(imc.delta, null);
  assert.equal(imc.cambioCategoria, null);
});

test('compararEvaluaciones: objetivos solo activos y del mismo indicador', () => {
  const objetivos = [
    { _id: 'o1', indicador: 'imc', estado: 'activo', valorInicial: 30, valorMeta: 25, descripcion: 'Prueba IMC' },
    { _id: 'o2', indicador: 'imc', estado: 'cumplido', valorInicial: 30, valorMeta: 25 },
    { _id: 'o3', indicador: 'pesoKg', estado: 'activo', valorInicial: 80, valorMeta: 70 },
  ];
  const filas = I.compararEvaluaciones({ actual: base({ resultados: { imc: { valor: 27 } } }), objetivos });
  const imc = fila(filas, 'imc');
  assert.equal(imc.objetivos.length, 1);
  assert.equal(imc.objetivos[0].objetivoId, 'o1');
  assert.equal(fila(filas, 'pesoKg'), undefined); // sin valor ni anterior: se omite, y su objetivo no se mezcla con el IMC
});

/* ---------- relacionObjetivo ---------- */

test('relacionObjetivo: tendencia se_acerca / se_aleja / sin_cambio', () => {
  const o = { _id: 'x', valorInicial: 30, valorMeta: 25 };
  assert.equal(I.relacionObjetivo(o, 28, 29).tendencia, 'se_acerca');
  assert.equal(I.relacionObjetivo(o, 29, 28).tendencia, 'se_aleja');
  assert.equal(I.relacionObjetivo(o, 28, 28).tendencia, 'sin_cambio');
  assert.equal(I.relacionObjetivo(o, 28, null).tendencia, null);
});

test('relacionObjetivo: alcanzada según la dirección', () => {
  const baja = { valorInicial: 30, valorMeta: 25 };
  assert.equal(I.relacionObjetivo(baja, 25, null).alcanzada, true);
  assert.equal(I.relacionObjetivo(baja, 24, null).alcanzada, true);
  assert.equal(I.relacionObjetivo(baja, 26, null).alcanzada, false);
  const sube = { valorInicial: 20, valorMeta: 25 };
  assert.equal(I.relacionObjetivo(sube, 25, null).alcanzada, true);
  assert.equal(I.relacionObjetivo(sube, 26, null).alcanzada, true);
  assert.equal(I.relacionObjetivo(sube, 24, null).alcanzada, false);
});

test('relacionObjetivo: faltante y metas no numéricas', () => {
  const baja = { valorInicial: 30, valorMeta: 25 };
  assert.equal(I.relacionObjetivo(baja, 27.5, null).faltante, -2.5);
  assert.equal(I.relacionObjetivo(baja, 24, null).faltante, 0);
  assert.equal(I.relacionObjetivo({ valorInicial: 30, valorMeta: 'bajar' }, 27, null), null);
  assert.equal(I.relacionObjetivo({ valorInicial: 30 }, 27, null), null);
  assert.equal(I.relacionObjetivo(baja, null, null), null);
});

/* ---------- expedienteController.comparacion (modelos simulados) ---------- */

const Medicion = require('../src/Models/Medicion');
const ResultadoLaboratorio = require('../src/Models/ResultadoLaboratorio');
const Evaluacion = require('../src/Models/Evaluacion');
const Paciente = require('../src/Models/Paciente');
const Objetivo = require('../src/Models/Objetivo');
const { comparacion } = require('../src/Controllers/expedienteController');

/* Simula una cadena de Mongoose (.sort/.select/.lean) que resuelve a `datos` */
const cadena = (datos, registro) => {
  const c = {
    sort: () => c, select: () => c, lean: () => c,
    then: (ok, ko) => Promise.resolve(datos).then(ok, ko),
  };
  return c;
};

async function ejecutar({ mediciones = [], evaluaciones = [], paciente = null, objetivos = [] }) {
  const originales = {
    m: Medicion.find, l: ResultadoLaboratorio.find, e: Evaluacion.find, p: Paciente.findById, o: Objetivo.find,
  };
  const consultas = {};
  Medicion.find = () => cadena(mediciones);
  ResultadoLaboratorio.find = () => cadena([]);
  Evaluacion.find = (f) => { consultas.evaluacion = f; return cadena(evaluaciones); };
  Paciente.findById = () => cadena(paciente);
  Objetivo.find = (f) => { consultas.objetivo = f; return cadena(objetivos); };
  try {
    let cuerpo; let estado = 200;
    const res = { status(s) { estado = s; return this; }, json(b) { cuerpo = b; return this; } };
    await comparacion({ params: { pacienteId: 'paciente-prueba' }, query: {} }, res);
    return { cuerpo, estado, consultas };
  } finally {
    Medicion.find = originales.m; ResultadoLaboratorio.find = originales.l; Evaluacion.find = originales.e;
    Paciente.findById = originales.p; Objetivo.find = originales.o;
  }
}

test('comparacion: sin mediciones devuelve interpretacion [] y los avisos', async () => {
  const { cuerpo, consultas } = await ejecutar({});
  assert.deepEqual(cuerpo.interpretacion, []);
  assert.equal(cuerpo.avisoInterpretacion, I.AVISO);
  assert.equal(cuerpo.versionInterpretacion, I.VERSION_INTERPRETACION);
  assert.equal(consultas.objetivo, undefined); // no consulta objetivos si no hay medición
});

test('comparacion: interpreta con ajustes vigentes y consulta objetivos activos', async () => {
  const mediciones = [
    { _id: 'm1', fecha: '2026-01-01', consultaId: 'c1', pesoKg: 80 },
    { _id: 'm2', fecha: '2026-02-01', consultaId: 'c2', pesoKg: 75 },
  ];
  const evaluaciones = [
    { medicionId: 'm1', resultados: { imc: { valor: 31 } }, ajustes: [], entradas: {} },
    {
      medicionId: 'm2',
      resultados: { imc: { valor: 27 } },
      // ajuste vigente (se aplica) y uno no vigente (se ignora)
      ajustes: [
        { indicador: 'imc', valor: 24, motivo: 'Prueba', vigente: true },
        { indicador: 'imc', valor: 99, motivo: 'Prueba anulada', vigente: false },
      ],
      entradas: {},
    },
  ];
  const objetivos = [{ _id: 'o1', indicador: 'imc', estado: 'activo', valorInicial: 31, valorMeta: 25 }];
  const { cuerpo, consultas } = await ejecutar({
    mediciones, evaluaciones, objetivos, paciente: { edad: 40, sexo: 'Femenino', estatura: 165 },
  });

  assert.equal(cuerpo.actual._id, 'm2');
  assert.equal(cuerpo.anterior._id, 'm1');
  assert.equal(cuerpo.avisoInterpretacion, I.AVISO);
  assert.equal(cuerpo.versionInterpretacion, I.VERSION_INTERPRETACION);

  const imc = fila(cuerpo.interpretacion, 'imc');
  assert.equal(imc.valor, 24); // ajuste del nutriólogo aplicado antes de interpretar
  assert.equal(imc.origen, 'ajustado');
  assert.equal(imc.categorias[0].categoria, 'Normal');
  assert.equal(imc.anterior.valor, 31);
  assert.equal(imc.delta, -7);
  assert.equal(imc.objetivos.length, 1);
  assert.equal(imc.objetivos[0].alcanzada, true);

  assert.equal(consultas.objetivo.estado, 'activo');
  assert.deepEqual(consultas.evaluacion.medicionId.$in, ['m2', 'm1']);
});
