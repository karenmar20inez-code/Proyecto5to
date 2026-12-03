/* Pruebas de la etapa 7: IMC del portal y motivo de la dieta automática · ejecutar con: npm test (backend)
   Sin base de datos: solo funciones puras (asignarDietaAutomatica necesita MongoDB y no se prueba aquí). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Paciente = require('../src/Models/Paciente');
const { imcPortal } = require('../src/Controllers/portalController');
const { kcalAsignacion, componerMotivo, KCAL_RESPALDO } = require('../src/Services/nutricion/asignacionDieta');

// Fórmula antigua del portal, copiada tal cual para comparar
const imcDe = (peso, estatura) => (peso && estatura ? Math.round((peso / ((estatura / 100) ** 2)) * 10) / 10 : null);

test('imcPortal: 70 kg y 175 cm → 70 / 3.0625 = 22.857 → 22.9', () => {
  assert.equal(imcPortal(70, 175), 22.9);
});

test('imcPortal: 55 kg y 160 cm → 55 / 2.56 = 21.484 → 21.5', () => {
  assert.equal(imcPortal(55, 160), 21.5);
});

test('imcPortal: igual que la fórmula antigua en toda la rejilla (35–200 kg, 140–200 cm)', () => {
  const diferencias = [];
  let casos = 0;
  for (let i = 0; 35 + i * 0.7 <= 200; i += 1) {
    const peso = Math.round((35 + i * 0.7) * 10) / 10;
    for (let j = 0; 140 + j * 1.5 <= 200; j += 1) {
      const estatura = 140 + j * 1.5;
      casos += 1;
      const nuevo = imcPortal(peso, estatura);
      const viejo = imcDe(peso, estatura);
      if (nuevo !== viejo) diferencias.push({ peso, estatura, nuevo, viejo });
    }
  }
  assert.ok(casos > 9000);
  assert.deepEqual(diferencias, []);
});

test('imcPortal: dato faltante o cero → null', () => {
  assert.equal(imcPortal(null, 170), null);
  assert.equal(imcPortal(70, null), null);
  assert.equal(imcPortal(0, 170), null);
});

test('imcPortal: datos fuera de rango → null sin lanzar', () => {
  assert.doesNotThrow(() => imcPortal(70, 900));
  assert.equal(imcPortal(70, 900), null);
  assert.doesNotThrow(() => imcPortal(500, 170));
  assert.equal(imcPortal(500, 170), null);
});

test('kcalAsignacion: 1800 con prescripción vigente', () => {
  assert.deepEqual(kcalAsignacion(1800, 'prescripción vigente'), { kcalReferencia: 1800, origenKcal: 'prescripción vigente' });
});

test('kcalAsignacion: 2150.6 con plan vigente redondea a 2151', () => {
  assert.deepEqual(kcalAsignacion(2150.6, 'plan nutricional vigente'), { kcalReferencia: 2151, origenKcal: 'plan nutricional vigente' });
});

test('kcalAsignacion: null, 0, -5 o texto → respaldo 2000', () => {
  for (const v of [null, 0, -5, 'abc']) {
    assert.deepEqual(kcalAsignacion(v, 'prescripción vigente'), { kcalReferencia: 2000, origenKcal: 'respaldo' });
  }
});

const FIN = 'Se excluyen tus alergias e intolerancias registradas.';

test('componerMotivo: una razón corta, texto exacto, sin kcal', () => {
  const m = componerMotivo(['alimentación omnívora']);
  assert.equal(m, `Asignada según tus preferencias: alimentación omnívora. ${FIN}`);
  assert.ok(!m.includes('kcal') && !m.includes('Requerimiento'));
});

test('componerMotivo: razones largas → ≤ 300, termina en el aviso y acorta con «…»', () => {
  const razones = ['alimentación pescetariana', 'sin gluten', 'sin lácteos', 'baja en sodio', 'sin azúcar añadida', 'incluye alimentos que te gustan'];
  const motivo = componerMotivo(razones);
  assert.ok(motivo.length <= 300, `longitud ${motivo.length}`);
  assert.ok(motivo.endsWith(FIN));
  assert.ok(!motivo.includes('kcal') && !motivo.includes('Requerimiento'));
  assert.ok(motivo.startsWith('Asignada según tus preferencias: '));
  // Con 40 razones sí debe acortarse
  const largo = componerMotivo(Array(40).fill('incluye alimentos que te gustan'));
  assert.ok(largo.length <= 300);
  assert.ok(largo.includes('…'));
  assert.ok(largo.endsWith(FIN));
});

test('componerMotivo: sin razones empieza con «Asignada según tus preferencias.»', () => {
  const motivo = componerMotivo([]);
  assert.ok(motivo.startsWith('Asignada según tus preferencias.'));
  assert.ok(motivo.endsWith(FIN));
});

const pacienteConAsignacion = (dietaAsignacion) => new Paciente({
  nombreCompleto: 'PRUEBA Paciente Asignacion', correo: 'asignacion@prueba.invalid', telefono: '5500000000',
  objetivo: 'Prueba', edad: 30, dietaAsignacion,
});

test('Paciente: dietaAsignacion acepta kcalReferencia 1800 con origenKcal «respaldo»', () => {
  const err = pacienteConAsignacion({ origen: 'automatica', motivo: 'x', kcalReferencia: 1800, origenKcal: 'respaldo' }).validateSync();
  assert.equal(err?.errors?.['dietaAsignacion.origenKcal'], undefined);
  assert.equal(err?.errors?.['dietaAsignacion.kcalReferencia'], undefined);
});

test('Paciente: dietaAsignacion rechaza origenKcal «otro»', () => {
  const err = pacienteConAsignacion({ origen: 'automatica', motivo: 'x', kcalReferencia: 1800, origenKcal: 'otro' }).validateSync();
  assert.ok(err?.errors?.['dietaAsignacion.origenKcal']);
});

test('KCAL_RESPALDO es 2000', () => {
  assert.equal(KCAL_RESPALDO, 2000);
});
