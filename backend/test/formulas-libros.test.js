/* Pruebas de las fórmulas de libros (Harris-Benedict, FAO/OMS/UNU 1985, Durnin-Womersley, Siri, Brozek)
   Valores calculados a mano en los comentarios. Sin base de datos. */
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/Services/nutricion/formulas');
const { evaluarMedicion } = require('../src/Services/nutricion/evaluacion');

/* ---------- 1. Harris-Benedict ---------- */
test('Harris-Benedict hombre 70 kg, 175 cm, 30 años = 1702 kcal/día', () => {
  // 66.473 + 13.7516·70 (962.612) + 5.0033·175 (875.5775) − 6.755·30 (202.65) = 1702.01 → 1702
  const r = F.harrisBenedict({ pesoKg: 70, estaturaCm: 175, edad: 30, sexo: 'Masculino' });
  assert.equal(r.valor, 1702);
  assert.equal(r.unidad, 'kcal/día');
  assert.equal(r.tipo, 'estimado');
  assert.deepEqual(r.faltantes, []);
});

test('Harris-Benedict mujer 60 kg, 160 cm, 40 años = 1338 kcal/día', () => {
  // 655.0955 + 9.5634·60 (573.804) + 1.8496·160 (295.936) − 4.6756·40 (187.024) = 1337.81 → 1338
  const r = F.harrisBenedict({ pesoKg: 60, estaturaCm: 160, edad: 40, sexo: 'Femenino' });
  assert.equal(r.valor, 1338);
});

test('Harris-Benedict: sexo no binario → null con advertencia; sin sexo → faltante', () => {
  const r = F.harrisBenedict({ pesoKg: 70, estaturaCm: 175, edad: 30, sexo: 'Otro' });
  assert.equal(r.valor, null);
  assert.ok(r.faltantes.includes('sexo'));
  assert.ok(r.advertencias.length >= 1);
  const s = F.harrisBenedict({ pesoKg: 70, estaturaCm: 175, edad: 30 });
  assert.equal(s.valor, null);
  assert.ok(s.faltantes.includes('sexo'));
});

test('Harris-Benedict: menor de 18 años calcula pero advierte', () => {
  const r = F.harrisBenedict({ pesoKg: 55, estaturaCm: 165, edad: 15, sexo: 'Femenino' });
  // 655.0955 + 525.987 + 305.184 − 70.134 = 1416.1325 → 1416
  assert.equal(r.valor, 1416);
  assert.ok(r.advertencias.length >= 1);
});

/* ---------- 2. FAO/OMS/UNU 1985 ---------- */
// Peso 60 kg; edad dentro de cada grupo; valor = a·60 + b
const CASOS_FAO = [
  ['Masculino', 2, 3600],    // 60.9·60 − 54 = 3654 − 54
  ['Masculino', 5, 1857],    // 22.7·60 + 495 = 1362 + 495
  ['Masculino', 15, 1701],   // 17.5·60 + 651 = 1050 + 651
  ['Masculino', 25, 1597],   // 15.3·60 + 679 = 918 + 679
  ['Masculino', 45, 1575],   // 11.6·60 + 879 = 696 + 879
  ['Masculino', 70, 1297],   // 13.5·60 + 487 = 810 + 487
  ['Femenino', 2, 3609],     // 61.0·60 − 51 = 3660 − 51
  ['Femenino', 5, 1849],     // 22.5·60 + 499 = 1350 + 499
  ['Femenino', 15, 1478],    // 12.2·60 + 746 = 732 + 746
  ['Femenino', 25, 1378],    // 14.7·60 + 496 = 882 + 496
  ['Femenino', 45, 1351],    // 8.7·60 + 829 = 522 + 829
  ['Femenino', 70, 1226],    // 10.5·60 + 596 = 630 + 596
];
for (const [sexo, edad, esperado] of CASOS_FAO) {
  test(`FAO/OMS/UNU ${sexo} ${edad} años, 60 kg = ${esperado}`, () => {
    const r = F.faoOmsUnu({ pesoKg: 60, edad, sexo });
    assert.equal(r.valor, esperado);
    assert.equal(r.unidad, 'kcal/día');
    assert.equal(r.tipo, 'estimado');
    assert.ok(r.advertencias.length >= 1); // describe la ecuación usada
  });
}

test('FAO/OMS/UNU: límites de grupo de edad', () => {
  // Hombre 29.99 → grupo 18–30: 1597; hombre 30 → grupo 30–60: 1575
  assert.equal(F.faoOmsUnu({ pesoKg: 60, edad: 29.99, sexo: 'Masculino' }).valor, 1597);
  assert.equal(F.faoOmsUnu({ pesoKg: 60, edad: 30, sexo: 'Masculino' }).valor, 1575);
  // Mujer 59 → grupo 30–60: 1351; mujer 60 → grupo ≥60: 1226
  assert.equal(F.faoOmsUnu({ pesoKg: 60, edad: 59, sexo: 'Femenino' }).valor, 1351);
  assert.equal(F.faoOmsUnu({ pesoKg: 60, edad: 60, sexo: 'Femenino' }).valor, 1226);
  // 18 años usa 18–30 (no 10–18): hombre 1597, mujer 1378
  assert.equal(F.faoOmsUnu({ pesoKg: 60, edad: 18, sexo: 'Masculino' }).valor, 1597);
  assert.equal(F.faoOmsUnu({ pesoKg: 60, edad: 18, sexo: 'Femenino' }).valor, 1378);
});

test('FAO/OMS/UNU: sexo no binario → null; tabla exportada con 6 grupos por sexo', () => {
  const r = F.faoOmsUnu({ pesoKg: 60, edad: 30, sexo: 'Otro' });
  assert.equal(r.valor, null);
  assert.ok(r.faltantes.includes('sexo'));
  assert.equal(F.FAO_OMS_UNU_1985.Masculino.length, 6);
  assert.equal(F.FAO_OMS_UNU_1985.Femenino.length, 6);
});

/* ---------- 3. Durnin-Womersley ---------- */
// Suma de 40 mm en las 10 filas; log10(40) = 1.60206; D = c − m·1.60206
const CASOS_DW = [
  ['Masculino', 18, 1.0611],  // 1.1620 − 0.0630·1.60206 = 1.061070
  ['Masculino', 25, 1.0619],  // 1.1631 − 0.0632·1.60206 = 1.061850 (1.06185)
  ['Masculino', 35, 1.055],   // 1.1422 − 0.0544·1.60206 = 1.055048
  ['Masculino', 45, 1.0499],  // 1.1620 − 0.0700·1.60206 = 1.049856
  ['Masculino', 55, 1.0467],  // 1.1715 − 0.0779·1.60206 = 1.046700
  ['Femenino', 18, 1.0463],   // 1.1549 − 0.0678·1.60206 = 1.046280
  ['Femenino', 25, 1.045],    // 1.1599 − 0.0717·1.60206 = 1.045032
  ['Femenino', 35, 1.0411],   // 1.1423 − 0.0632·1.60206 = 1.041050
  ['Femenino', 45, 1.0353],   // 1.1333 − 0.0612·1.60206 = 1.035254
  ['Femenino', 55, 1.0306],   // 1.1339 − 0.0645·1.60206 = 1.030567
];
for (const [sexo, edad, esperado] of CASOS_DW) {
  test(`Durnin-Womersley ${sexo} ${edad} años, suma 40 mm ≈ ${esperado}`, () => {
    const r = F.densidadDurninWomersley({ sumaPlieguesMm: 40, edad, sexo });
    assert.equal(r.unidad, 'g/cm³');
    assert.equal(r.tipo, 'estimado');
    // tolerancia por el redondeo a mano de los comentarios
    assert.ok(Math.abs(r.valor - esperado) <= 0.0001, `valor ${r.valor}`);
  });
}

test('Durnin-Womersley: ejemplos exactos del enunciado', () => {
  // Hombre 55 años, suma 44: 1.1715 − 0.0779·1.64345 = 1.0435
  assert.equal(F.densidadDurninWomersley({ sumaPlieguesMm: 44, edad: 55, sexo: 'Masculino' }).valor, 1.0435);
  // Mujer 25 años, suma 51: 1.1599 − 0.0717·1.70757 = 1.0375
  assert.equal(F.densidadDurninWomersley({ sumaPlieguesMm: 51, edad: 25, sexo: 'Femenino' }).valor, 1.0375);
});

test('Durnin-Womersley: hombres ≥ 50 usan la constante 1.1715', () => {
  assert.equal(F.DURNIN_WOMERSLEY.Masculino[4][2], 1.1715);
  assert.equal(F.DURNIN_WOMERSLEY.Masculino[4][3], 0.0779);
});

test('Durnin-Womersley: hombre de 16 años → null con advertencia; mujer de 16 → con valor', () => {
  const h = F.densidadDurninWomersley({ sumaPlieguesMm: 40, edad: 16, sexo: 'Masculino' });
  assert.equal(h.valor, null);
  assert.ok(h.advertencias.length >= 1);
  // Mujer 16 años: 1.1549 − 0.0678·1.60206 = 1.0463
  const m = F.densidadDurninWomersley({ sumaPlieguesMm: 40, edad: 16, sexo: 'Femenino' });
  assert.equal(m.valor, 1.0463);
});

test('Durnin-Womersley: suma fuera de 4–400 lanza ErrorValidacion', () => {
  assert.throws(() => F.densidadDurninWomersley({ sumaPlieguesMm: 3, edad: 30, sexo: 'Masculino' }), F.ErrorValidacion);
  assert.throws(() => F.densidadDurninWomersley({ sumaPlieguesMm: 401, edad: 30, sexo: 'Masculino' }), F.ErrorValidacion);
});

/* ---------- 4. Siri y Brozek ---------- */
test('Siri y Brozek con D = 1.0435', () => {
  // Siri: 495/1.0435 − 450 = 24.365 → 24.4
  const s = F.grasaSiri(1.0435);
  assert.equal(s.valor, 24.4);
  assert.equal(s.unidad, '%');
  assert.equal(s.tipo, 'estimado');
  // Brozek: 457/1.0435 − 414.2 = 23.749 → Math.round(237.49)/10 = 23.7 (no 23.8)
  const x = 457 / 1.0435 - 414.2;
  assert.equal(Math.round(x * 10) / 10, 23.7);
  assert.equal(F.grasaBrozek(1.0435).valor, 23.7);
});

test('Siri y Brozek con D = 1.1', () => {
  // Siri: 495/1.1 − 450 = 0 (con ruido de punto flotante ≈ −5.7e-14)
  assert.ok(Math.abs(F.grasaSiri(1.1).valor) === 0);
  // Brozek: 457/1.1 − 414.2 = 1.2545 → 1.3 según Math.round(12.545)/10
  assert.equal(F.grasaBrozek(1.1).valor, Math.round((457 / 1.1 - 414.2) * 10) / 10);
});

test('Siri y Brozek: densidad fuera de 0.9–1.2 lanza ErrorValidacion; null → faltante', () => {
  for (const fn of [F.grasaSiri, F.grasaBrozek]) {
    assert.throws(() => fn(0.5), F.ErrorValidacion);
    assert.throws(() => fn(1.5), F.ErrorValidacion);
    const r = fn(null);
    assert.equal(r.valor, null);
    assert.deepEqual(r.faltantes, ['densidad']);
  }
});

/* ---------- 5. evaluarMedicion no cambia ---------- */
test('evaluarMedicion conserva exactamente las mismas 17 claves', () => {
  const ev = evaluarMedicion({ paciente: { edad: 30, sexo: 'Masculino', estatura: 175 }, medicion: { pesoKg: 70 } });
  assert.deepEqual(Object.keys(ev).sort(), [
    'adecuacionPeso', 'balanceEnergetico', 'cambioPeso', 'cintura', 'composicion', 'get',
    'hidratacion', 'imc', 'macronutrientes', 'perdidaPesoHabitual', 'pesoAjustado', 'pesoIdeal',
    'progresoPeso', 'relacionCinturaCadera', 'relacionCinturaEstatura', 'requerimientoProteico', 'tmr',
  ].sort());
  assert.equal(Object.keys(ev).length, 17);
});

/* ---------- 6. Referencias ---------- */
test('REFERENCIAS incluye las cinco fórmulas nuevas', () => {
  for (const k of ['harrisBenedict', 'faoOmsUnu', 'densidadDurninWomersley', 'grasaSiri', 'grasaBrozek']) {
    assert.equal(typeof F.REFERENCIAS[k], 'string', k);
    assert.ok(F.REFERENCIAS[k].trim().length > 0, k);
  }
});
