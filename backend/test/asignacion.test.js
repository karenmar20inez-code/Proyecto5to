const test = require('node:test');
const assert = require('node:assert/strict');
const {
  NUTRIOLOGOS_AUTORIZADOS, sortearNutriologo, nombreAutorizado,
} = require('../src/Services/pacientes/asignacionNutriologo');

test('Asignación: solo los tres nutriólogos autorizados', () => {
  assert.deepEqual(NUTRIOLOGOS_AUTORIZADOS, ['Axel Ponce', 'Julio Cadena', 'Luis Mata']);
});

test('Asignación: el sorteo solo devuelve nombres autorizados y es aleatorio', () => {
  const vistos = new Set();
  for (let i = 0; i < 300; i += 1) {
    const n = sortearNutriologo();
    assert.ok(NUTRIOLOGOS_AUTORIZADOS.includes(n), `nombre no autorizado: ${n}`);
    vistos.add(n);
  }
  assert.equal(vistos.size, 3, 'en 300 sorteos salen los tres');
});

test('Asignación: reconoce la cuenta sin importar mayúsculas, acentos ni espacios', () => {
  assert.equal(nombreAutorizado('  axel   PONCE '), 'Axel Ponce');
  assert.equal(nombreAutorizado('Luis Matá'), 'Luis Mata');
  assert.equal(nombreAutorizado('Julio Cadenas'), null);
  assert.equal(nombreAutorizado('María López'), null);
});
