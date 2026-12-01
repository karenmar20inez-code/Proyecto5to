const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../src/Services/nutricion/generadorDietas');
const { enfoquesNecesarios } = require('../src/Services/nutricion/asignacionDieta');
const DIETAS = require('../src/data/dietas-base.json');
const PLATILLOS = new Map(require('../src/data/platillos-base.json').map((p) => [p.clave, p]));

const asignables = DIETAS.filter((d) => d.perfil?.asignable);
const ENFOQUE_A_PERFIL = {
  'sin-gluten': { alergias: [{ categoria: 'alergia', descripcion: 'gluten' }] },
  'sin-lacteos': { alergias: [{ categoria: 'intolerancia', descripcion: 'lactosa' }] },
  'bajo-sodio': { diagnosticos: [{ texto: 'hipertensión arterial' }] },
  'sin-azucar': { diagnosticos: [{ texto: 'diabetes tipo 2' }] },
};

test('Catálogo variado: 8 dietas asignables y distintas', () => {
  assert.equal(asignables.length, 8);
  assert.equal(new Set(asignables.map((d) => d.clave)).size, 8);
  const tipos = new Set(asignables.map((d) => d.perfil.tipoAlimentacion));
  ['omnivora', 'vegetariana', 'vegana', 'pescetariana'].forEach((t) => assert.ok(tipos.has(t), `falta ${t}`));
});

test('Catálogo variado: cada comida está ligada a un platillo del catálogo', () => {
  asignables.forEach((d) => {
    assert.equal(d.dias.length, 7, d.clave);
    d.dias.forEach((dia) => dia.comidas.forEach((c) => {
      const p = PLATILLOS.get(c.platilloClave);
      assert.ok(p, `${d.clave}: ${c.platillo} sin platillo del catálogo`);
      assert.equal(p.nombre, c.platillo);
    }));
  });
});

test('Catálogo variado: cada dieta cumple su propio perfil (mismo filtro que el generador)', () => {
  asignables.forEach((d) => {
    const extra = d.perfil.enfoques.reduce((t, e) => ({
      alergias: [...t.alergias, ...(ENFOQUE_A_PERFIL[e].alergias || [])],
      diagnosticos: [...t.diagnosticos, ...(ENFOQUE_A_PERFIL[e].diagnosticos || [])],
    }), { alergias: [], diagnosticos: [] });
    const perfil = g.construirPerfil({ kcal: 2000, preferencias: { tipoAlimentacion: d.perfil.tipoAlimentacion }, ...extra });
    d.dias.forEach((dia) => dia.comidas.forEach((c) => {
      assert.equal(g.motivoExclusion(PLATILLOS.get(c.platilloClave), perfil), null, `${d.clave}: ${c.platillo}`);
    }));
  });
});

test('Catálogo variado: la vegana no tiene nada de origen animal y la sin gluten no tiene gluten', () => {
  const vegana = asignables.find((d) => d.clave === 'vegana');
  vegana.dias.forEach((dia) => dia.comidas.forEach((c) => assert.ok(g.clasificar(PLATILLOS.get(c.platilloClave)).vegano, c.platillo)));
  const sinGluten = asignables.find((d) => d.clave === 'sin-gluten');
  sinGluten.dias.forEach((dia) => dia.comidas.forEach((c) => assert.ok(!(PLATILLOS.get(c.platilloClave).alergenos || []).includes('gluten'), c.platillo)));
});

test('Asignación: enfoques que necesita el paciente según alergias y diagnósticos', () => {
  const perfil = g.construirPerfil({
    kcal: 2000, preferencias: { tipoAlimentacion: 'omnivora' },
    alergias: [{ categoria: 'alergia', descripcion: 'Alergia al trigo' }], diagnosticos: [{ texto: 'Diabetes mellitus' }],
  });
  assert.deepEqual([...enfoquesNecesarios(perfil)].sort(), ['sin-azucar', 'sin-gluten']);
});
