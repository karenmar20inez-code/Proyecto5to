/* Pruebas del IMC en adulto mayor (Lipschitz) · ejecutar con: npm test (backend) */
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/Services/nutricion/formulas');
const { evaluarMedicion } = require('../src/Services/nutricion/evaluacion');

const ADVERTENCIA_AM = 'En adultos de 65 años o más los cortes de IMC del adulto pueden no aplicar; consulta la categoría de adulto mayor.';

test('EDAD_ADULTO_MAYOR es 65 y la referencia cita a Lipschitz', () => {
  assert.equal(F.EDAD_ADULTO_MAYOR, 65);
  if (F.REFERENCIAS && F.REFERENCIAS.categoriaImcAdultoMayor) {
    assert.match(String(F.REFERENCIAS.categoriaImcAdultoMayor), /Lipschitz/);
  } else {
    assert.fail('REFERENCIAS.categoriaImcAdultoMayor no existe');
  }
});

test('categoriaImcAdultoMayor: límites 22 y 27 (inclusive) y vacíos', () => {
  assert.equal(F.categoriaImcAdultoMayor(21.9), 'Bajo peso');
  assert.equal(F.categoriaImcAdultoMayor(22), 'Normal');
  assert.equal(F.categoriaImcAdultoMayor(27), 'Normal');
  assert.equal(F.categoriaImcAdultoMayor(27.1), 'Sobrepeso');
  assert.equal(F.categoriaImcAdultoMayor(null), null);
  assert.equal(F.categoriaImcAdultoMayor(undefined), null);
  assert.equal(F.categoriaImcAdultoMayor(''), null);
});

test('imc(): advertencia de adulto mayor solo desde los 65 años y una sola vez', () => {
  // 55 / (1.60)^2 = 55 / 2.56 = 21.48 → 21.5
  const sinEdad = F.imc({ pesoKg: 55, estaturaCm: 160 });
  const e64 = F.imc({ pesoKg: 55, estaturaCm: 160, edad: 64 });
  const e65 = F.imc({ pesoKg: 55, estaturaCm: 160, edad: 65 });
  const e80 = F.imc({ pesoKg: 55, estaturaCm: 160, edad: 80 });
  assert.equal(e64.advertencias.includes(ADVERTENCIA_AM), false);
  for (const r of [e65, e80]) {
    assert.equal(r.advertencias.filter((a) => a === ADVERTENCIA_AM).length, 1);
  }
  for (const r of [sinEdad, e64, e65, e80]) assert.equal(r.valor, 21.5);
});

test('evaluarMedicion: edad 65, 55 kg, 160 cm → OMS Normal y Lipschitz Bajo peso', () => {
  const ev = evaluarMedicion({ paciente: { edad: 65, sexo: 'Femenino' }, medicion: { pesoKg: 55, estaturaCm: 160 } });
  assert.equal(ev.imc.valor, 21.5);
  assert.equal(ev.imc.categoriaReferencia, 'Normal');
  assert.equal(ev.imc.categoriaAdultoMayor, 'Bajo peso');
});

test('evaluarMedicion: con edad 64 o sin edad no existe categoriaAdultoMayor', () => {
  const e64 = evaluarMedicion({ paciente: { edad: 64, sexo: 'Femenino' }, medicion: { pesoKg: 55, estaturaCm: 160 } });
  assert.equal('categoriaAdultoMayor' in e64.imc, false);
  assert.equal(e64.imc.categoriaReferencia, 'Normal');
  const sin = evaluarMedicion({ paciente: { sexo: 'Femenino' }, medicion: { pesoKg: 55, estaturaCm: 160 } });
  assert.equal('categoriaAdultoMayor' in sin.imc, false);
});

test('evaluarMedicion: adulto mayor con sobrepeso y caso donde difieren OMS y Lipschitz', () => {
  // 75 / 2.56 = 29.30 → 29.3: OMS Sobrepeso (25–29.9), Lipschitz Sobrepeso (> 27)
  const a = evaluarMedicion({ paciente: { edad: 70, sexo: 'Masculino' }, medicion: { pesoKg: 75, estaturaCm: 160 } });
  assert.equal(a.imc.valor, 29.3);
  assert.equal(a.imc.categoriaReferencia, 'Sobrepeso');
  assert.equal(a.imc.categoriaAdultoMayor, 'Sobrepeso');
  // 66.6 / 2.56 = 26.02 → 26.0: OMS Sobrepeso (≥ 25), Lipschitz Normal (22–27)
  const b = evaluarMedicion({ paciente: { edad: 70, sexo: 'Masculino' }, medicion: { pesoKg: 66.6, estaturaCm: 160 } });
  assert.equal(b.imc.valor, 26.0);
  assert.equal(b.imc.categoriaReferencia, 'Sobrepeso');
  assert.equal(b.imc.categoriaAdultoMayor, 'Normal');
});

test('evaluarMedicion: las demás claves no cambian entre 30 y 70 años (salvo las que usan la edad)', () => {
  const medicion = { pesoKg: 70, estaturaCm: 170 };
  const j = evaluarMedicion({ paciente: { edad: 30, sexo: 'Femenino' }, medicion });
  const m = evaluarMedicion({ paciente: { edad: 70, sexo: 'Femenino' }, medicion });
  assert.deepEqual(Object.keys(m), Object.keys(j));
  // tmr usa la edad; get y balanceEnergetico dependen de tmr; imc se compara aparte
  const dependientes = ['tmr', 'get', 'balanceEnergetico', 'imc'];
  for (const clave of Object.keys(j)) {
    if (dependientes.includes(clave)) continue;
    assert.deepEqual(m[clave], j[clave], `la clave ${clave} cambió con la edad`);
  }
  assert.equal(m.imc.valor, j.imc.valor);
  assert.equal(m.imc.categoriaReferencia, j.imc.categoriaReferencia);
  assert.equal('categoriaAdultoMayor' in j.imc, false);
  assert.equal('categoriaAdultoMayor' in m.imc, true);
});
