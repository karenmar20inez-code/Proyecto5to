/**
 * Registro autónomo de pacientes (etapa 1): cerrado por omisión (403) salvo REGISTRO_PACIENTES=abierto,
 * y `objetivo` ya no es obligatorio en el modelo Paciente. No requiere base de datos:
 * todas las respuestas se deciden antes de tocar MongoDB. Datos ficticios de prueba.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');

process.env.CLAVE_CIFRADO = crypto.randomBytes(32).toString('base64');
mongoose.set('bufferCommands', false);

const app = require('../src/app');
const Paciente = require('../src/Models/Paciente');

const MENSAJE = 'El registro de pacientes lo realiza tu consultorio. Pide a tu nutriólogo que cree tu cuenta.';
const CUERPO_VALIDO = {
  nombre: 'Paciente de Prueba',
  fechaNacimiento: '1990-05-10',
  correo: 'paciente.prueba@example.invalid',
  telefono: '5550000000',
  contrasena: 'ClavePrueba#2026-xyz',
  confirmacion: 'ClavePrueba#2026-xyz',
  aceptaPrivacidad: true,
};

let servidor;
let base;
const original = process.env.REGISTRO_PACIENTES;
const restaurar = () => {
  if (original === undefined) delete process.env.REGISTRO_PACIENTES;
  else process.env.REGISTRO_PACIENTES = original;
};

test.before(async () => {
  await new Promise((ok) => { servidor = app.listen(0, ok); });
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.after(() => { restaurar(); servidor.close(); });
test.afterEach(restaurar);

async function registrar(cuerpo) {
  const r = await fetch(`${base}/api/auth/registro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* texto plano */ }
  return { status: r.status, json, texto };
}

test('Sin REGISTRO_PACIENTES: cuerpo válido → 403 con el mensaje exacto', async () => {
  delete process.env.REGISTRO_PACIENTES;
  const r = await registrar(CUERPO_VALIDO);
  assert.equal(r.status, 403);
  assert.ok(r.texto.includes(MENSAJE), r.texto);
});

test('Sin REGISTRO_PACIENTES: cuerpo vacío → 403 con el mensaje exacto', async () => {
  delete process.env.REGISTRO_PACIENTES;
  const r = await registrar({});
  assert.equal(r.status, 403);
  assert.ok(r.texto.includes(MENSAJE), r.texto);
});

for (const valor of ['cerrado', 'ABIERTO', 'true', '']) {
  test(`REGISTRO_PACIENTES=${JSON.stringify(valor)} → 403`, async () => {
    process.env.REGISTRO_PACIENTES = valor;
    const r = await registrar(CUERPO_VALIDO);
    assert.equal(r.status, 403);
    assert.ok(r.texto.includes(MENSAJE), r.texto);
  });
}

test("REGISTRO_PACIENTES='abierto' y cuerpo vacío → 400 de validación (sin base de datos)", async () => {
  process.env.REGISTRO_PACIENTES = 'abierto';
  const r = await registrar({});
  assert.equal(r.status, 400);
  assert.ok(!r.texto.includes(MENSAJE));
});

test("REGISTRO_PACIENTES='abierto' se lee en cada petición (cerrar de nuevo vuelve a dar 403)", async () => {
  process.env.REGISTRO_PACIENTES = 'abierto';
  assert.equal((await registrar({})).status, 400);
  delete process.env.REGISTRO_PACIENTES;
  assert.equal((await registrar({})).status, 403);
});

test('Paciente: sin objetivo no hay error en objetivo', () => {
  const p = new Paciente({
    nombreCompleto: 'Paciente de Prueba',
    correo: 'paciente.prueba@example.invalid',
    telefono: '5550000000',
    edad: 30,
  });
  const error = p.validateSync();
  assert.equal(error?.errors?.objetivo, undefined);
  assert.equal(error, undefined);
});

test('Paciente: objetivo de 201 caracteres falla; de 200 es válido', () => {
  const base = {
    nombreCompleto: 'Paciente de Prueba',
    correo: 'paciente.prueba@example.invalid',
    telefono: '5550000000',
    edad: 30,
  };
  const largo = new Paciente({ ...base, objetivo: 'a'.repeat(201) }).validateSync();
  assert.ok(largo?.errors?.objetivo, 'debe fallar con 201 caracteres');
  const justo = new Paciente({ ...base, objetivo: 'a'.repeat(200) }).validateSync();
  assert.equal(justo?.errors?.objetivo, undefined);
});

/* POST /api/auth/solicitar-acceso (límite por IP: 5 por hora en memoria; aquí se usan 2 peticiones) */
async function solicitar(cuerpo) {
  const r = await fetch(`${base}/api/auth/solicitar-acceso`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  return { status: r.status, texto };
}

test('solicitar-acceso: rolSolicitado paciente sin REGISTRO_PACIENTES → 403 con el mensaje exacto', async () => {
  delete process.env.REGISTRO_PACIENTES;
  const r = await solicitar({ nombre: 'Paciente de Prueba', correo: 'paciente.prueba@example.invalid', rolSolicitado: 'paciente' });
  assert.equal(r.status, 403);
  assert.ok(r.texto.includes(MENSAJE), r.texto);
});

test('solicitar-acceso: rolSolicitado nutriologo con cuerpo incompleto → no es 403 (400 de validación)', async () => {
  delete process.env.REGISTRO_PACIENTES;
  const r = await solicitar({ rolSolicitado: 'nutriologo' });
  assert.notEqual(r.status, 403);
  assert.equal(r.status, 400); // la política de contraseña se evalúa antes de tocar la base
  assert.ok(!r.texto.includes(MENSAJE));
});
