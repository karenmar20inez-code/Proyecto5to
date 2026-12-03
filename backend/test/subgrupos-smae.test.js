/* Pruebas de los subgrupos del SMAE (generador de dietas y modelo Platillo) · sin base de datos.
   Todos los datos son de prueba; el modelo solo se valida con validateSync(), sin conexión.

   Valores calculados a mano (kcal; P/L/HC en g):
   - huevos-a-la-mexicana {aoa:2, verduras:1, cereales:2, grasas:1}
       kcal 2*55 + 25 + 2*70 + 45 = 320 ; P 14+2+4+0 = 20 ; L 6+0+0+5 = 11 ; HC 0+4+30+0 = 34
   - con aoaModerado:2 en lugar de aoa:2
       kcal 2*75 + 25 + 140 + 45 = 360 (+40) ; P 20 ; L 10+0+0+5 = 15 ; HC 34
   - {lecheEntera:1, cerealesConGrasa:2, azucaresConGrasa:1}
       kcal 150 + 230 + 85 = 465 ; P 9+4+0 = 13 ; L 8+10+5 = 23 ; HC 12+30+10 = 52
   - {aoaAlto:0.5, frutas:1.5}
       kcal 50 + 90 = 140 ; P 3.5+0 = 3.5 ; L 4+0 = 4 ; HC 0+22.5 = 22.5 */
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../src/Services/nutricion/generadorDietas');
const Platillo = require('../src/Models/Platillo');
const base = require('../src/data/platillos-base.json');

const { KCAL_EQUIVALENTE, SUBGRUPOS_SMAE, SUBGRUPO_DE_GRUPO, SUBGRUPOS_NUEVOS, CLAVES_EQUIVALENTE } = G;

const platilloPrueba = (equivalentes, extra = {}) => ({
  clave: 'platillo-de-prueba',
  nombre: 'Platillo de prueba',
  tiempos: ['comida'],
  ingredientes: [{ alimento: 'Ingrediente de prueba', cantidad: '1 pieza' }],
  equivalentes,
  ...extra,
});

test('Compatibilidad: kcalPlatillo de cada platillo base = fórmula original con los 9 grupos', () => {
  assert.ok(base.length > 0);
  for (const p of base) {
    const original = Math.round(
      Object.keys(KCAL_EQUIVALENTE).reduce((t, g) => t + (Number(p.equivalentes?.[g]) || 0) * KCAL_EQUIVALENTE[g], 0)
    );
    assert.equal(G.kcalPlatillo(p), original, `kcal distintas en ${p.clave}`);
  }
});

test('Cada grupo anterior y su subgrupo alias dan las mismas kcal y macros', () => {
  for (const [grupo, sub] of Object.entries(SUBGRUPO_DE_GRUPO)) {
    const a = { equivalentes: { [grupo]: 1 } };
    const b = { equivalentes: { [sub]: 1 } };
    assert.equal(G.kcalPlatillo(a), G.kcalPlatillo(b), `kcal ${grupo}/${sub}`);
    assert.deepEqual(G.macrosPlatillo(a), G.macrosPlatillo(b), `macros ${grupo}/${sub}`);
  }
  assert.equal(G.kcalPlatillo({ equivalentes: { aoa: 1 } }), 55);
  assert.deepEqual(G.macrosPlatillo({ equivalentes: { aoaBajo: 1 } }), { proteina: 7, lipidos: 3, hidratos: 0 });
});

test('huevos-a-la-mexicana: 320 kcal; con aoaModerado:2 suben a 360 (+40)', () => {
  const huevos = base.find((p) => p.clave === 'huevos-a-la-mexicana');
  assert.ok(huevos, 'falta huevos-a-la-mexicana en el catálogo base');
  assert.deepEqual(
    { aoa: huevos.equivalentes.aoa, verduras: huevos.equivalentes.verduras, cereales: huevos.equivalentes.cereales, grasas: huevos.equivalentes.grasas },
    { aoa: 2, verduras: 1, cereales: 2, grasas: 1 }
  );
  assert.equal(G.kcalPlatillo(huevos), 320);
  assert.deepEqual(G.macrosPlatillo(huevos), { proteina: 20, lipidos: 11, hidratos: 34 });

  const { aoa, ...resto } = huevos.equivalentes;
  const moderado = { ...huevos, equivalentes: { ...resto, aoaModerado: 2 } };
  assert.equal(G.kcalPlatillo(moderado), 360);
  assert.equal(G.kcalPlatillo(moderado) - G.kcalPlatillo(huevos), 40);
  assert.deepEqual(G.macrosPlatillo(moderado), { proteina: 20, lipidos: 15, hidratos: 34 });
});

test('Varios subgrupos nuevos: leche entera + cereales con grasa x2 + azúcares con grasa = 465 kcal', () => {
  const p = { equivalentes: { lecheEntera: 1, cerealesConGrasa: 2, azucaresConGrasa: 1 } };
  assert.equal(G.kcalPlatillo(p), 465);
  assert.deepEqual(G.macrosPlatillo(p), { proteina: 13, lipidos: 23, hidratos: 52 });
});

test('Decimales: aoaAlto 0.5 + frutas 1.5 = 140 kcal; P 3.5, L 4, HC 22.5', () => {
  const p = { equivalentes: { aoaAlto: 0.5, frutas: 1.5 } };
  assert.equal(G.kcalPlatillo(p), 140);
  assert.deepEqual(G.macrosPlatillo(p), { proteina: 3.5, lipidos: 4, hidratos: 22.5 });
});

test('Equivalentes vacíos o ausentes: 0 kcal y macros en 0', () => {
  const ceros = { proteina: 0, lipidos: 0, hidratos: 0 };
  for (const p of [{ equivalentes: {} }, {}, { equivalentes: undefined }]) {
    assert.equal(G.kcalPlatillo(p), 0);
    assert.deepEqual(G.macrosPlatillo(p), ceros);
  }
});

test('equivalentesDuplicados detecta grupo + subgrupo alias y no marca falsos positivos', () => {
  assert.deepEqual(G.equivalentesDuplicados({ aoa: 1, aoaBajo: 1 }), ['aoa/aoaBajo']);
  assert.deepEqual(G.equivalentesDuplicados({ cereales: 2, cerealesSinGrasa: 1 }), ['cereales/cerealesSinGrasa']);
  assert.deepEqual(G.equivalentesDuplicados({ aoa: 1, aoaModerado: 1 }), []);
  assert.deepEqual(G.equivalentesDuplicados({ verduras: 3 }), []);
  assert.deepEqual(G.equivalentesDuplicados({}), []);
  assert.deepEqual(G.equivalentesDuplicados(), []);
});

test('Modelo Platillo: platillo válido solo con subgrupos nuevos', () => {
  const err = new Platillo(platilloPrueba({ aoaModerado: 2, lecheEntera: 1 })).validateSync();
  assert.equal(err, undefined);
});

test('Modelo Platillo: aoa + aoaBajo falla en equivalentes', () => {
  const err = new Platillo(platilloPrueba({ aoa: 1, aoaBajo: 1 })).validateSync();
  assert.ok(err);
  assert.ok(err.errors.equivalentes, 'el error debe estar en equivalentes');
});

test('Modelo Platillo: todos los equivalentes en 0 falla', () => {
  const err = new Platillo(platilloPrueba({ aoa: 0, verduras: 0, aoaModerado: 0 })).validateSync();
  assert.ok(err);
  assert.ok(err.errors.equivalentes);
  const vacio = new Platillo(platilloPrueba({})).validateSync();
  assert.ok(vacio?.errors.equivalentes);
});

test('Modelo Platillo: un platillo base casteado no trae claves de subgrupo nuevas (sin default)', () => {
  const doc = new Platillo(base[0]);
  assert.equal(doc.validateSync(), undefined);
  const claves = Object.keys(doc.toObject().equivalentes);
  for (const s of SUBGRUPOS_NUEVOS) assert.ok(!claves.includes(s), `no debe existir ${s}`);
  // Los 9 anteriores conservan default 0
  for (const g of Object.keys(KCAL_EQUIVALENTE)) assert.equal(typeof doc.equivalentes[g], 'number');
});

test('SUBGRUPOS_SMAE: kcal de cada alias = KCAL_EQUIVALENTE del grupo anterior; 17 subgrupos y 14 nuevos', () => {
  for (const [grupo, sub] of Object.entries(SUBGRUPO_DE_GRUPO)) {
    assert.equal(SUBGRUPOS_SMAE[sub].kcal, KCAL_EQUIVALENTE[grupo], `${grupo} -> ${sub}`);
  }
  assert.equal(Object.keys(SUBGRUPOS_SMAE).length, 17);
  assert.equal(SUBGRUPOS_NUEVOS.length, 14);
  assert.equal(CLAVES_EQUIVALENTE.length, 23);
});
