/**
 * Historial del objetivo general del paciente y edición de objetivos terapéuticos.
 * Sin base de datos: los modelos se simulan reemplazando sus métodos estáticos (se restauran al terminar).
 * Datos ficticios de prueba.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');

process.env.CLAVE_CIFRADO = crypto.randomBytes(32).toString('base64');
mongoose.set('bufferCommands', false);

const Paciente = require('../src/Models/Paciente');
const Expediente = require('../src/Models/Expediente');
const Usuario = require('../src/Models/Usuario');
const Objetivo = require('../src/Models/Objetivo');
const Auditoria = require('../src/Models/Auditoria');
const alertas = require('../src/Services/clinica/alertas');
alertas.evaluarEnSegundoPlano = () => {}; // sin evaluación de alertas (tocaría la base)
const { tienePermiso } = require('../src/Services/seguridad/permisos');
const fichaClinica = require('../src/Services/clinica/fichaClinica');
fichaClinica.datosLongitudinales = async () => ({ mediciones: [], evaluaciones: [], laboratorios: [], adherencia: [] }); // sin lecturas de mediciones (tocaría la base)
const pacienteController = require('../src/Controllers/pacienteController');
const planeacionController = require('../src/Controllers/planeacionController');

const oid = () => new mongoose.Types.ObjectId();
const ID_PACIENTE = String(oid());

const usuarios = {
  nutriologo: { _id: oid(), nombre: 'Nutriólogo de Prueba', rol: 'nutriologo', activo: true },
  superusuario: { _id: oid(), nombre: 'Superusuario de Prueba', rol: 'superusuario', activo: true },
  recepcion: { _id: oid(), nombre: 'Recepción de Prueba', rol: 'administrativo', nivel: 'recepcion', activo: true },
};

/* ---------- utilidades de simulación ---------- */
const guardados = [];
function simular(objeto, nombre, fn) {
  const tenia = Object.prototype.hasOwnProperty.call(objeto, nombre);
  const previo = objeto[nombre];
  objeto[nombre] = fn;
  guardados.push(() => { if (tenia) objeto[nombre] = previo; else delete objeto[nombre]; });
}
const cadena = (valor) => {
  const c = { select: () => c, sort: () => c, lean: () => c, then: (ok, ko) => Promise.resolve(valor).then(ok, ko) };
  return c;
};
test.afterEach(() => { while (guardados.length) guardados.pop()(); });

function res() {
  const r = { codigo: 200, cuerpo: undefined };
  r.status = (c) => { r.codigo = c; return r; };
  r.json = (b) => { r.cuerpo = b; return r; };
  return r;
}

/** Prepara los modelos simulados y devuelve lo que el controlador le pidió a la base. */
function prepararPacientes({ actual = { objetivo: '' }, usuario } = {}) {
  const llamadas = { creado: null, actualizacion: null, auditoria: [] };
  const doc = (obj) => ({ ...obj, toObject: () => ({ ...obj }) });
  simular(Auditoria, 'create', async (d) => { llamadas.auditoria.push(d); return d; });
  simular(Expediente, 'find', () => cadena([{ pacienteId: ID_PACIENTE }]));
  simular(Expediente, 'findOne', () => cadena({ folio: 'EXP-PRUEBA', estado: 'activo', responsableId: usuario._id }));
  simular(Expediente, 'create', async (d) => d);
  simular(Expediente, 'siguienteFolio', async () => 'EXP-PRUEBA');
  simular(Usuario, 'findOne', () => cadena({ _id: usuarios.nutriologo._id }));
  simular(Paciente, 'findById', () => cadena(actual));
  simular(Paciente, 'create', async (d) => { llamadas.creado = d; return doc({ _id: oid(), ...d }); });
  simular(Paciente, 'findByIdAndUpdate', async (id, cambios) => {
    llamadas.actualizacion = cambios;
    return doc({ _id: id, nombreCompleto: 'Paciente de Prueba', peso: 70, historialObjetivo: [{ nuevo: 'x' }], ...cambios.$set });
  });
  return llamadas;
}

const reqPaciente = (usuario, body, params = {}) => ({ usuario, body, params, ip: '127.0.0.1' });
const BASE = { nombreCompleto: 'Paciente de Prueba', correo: 'paciente.prueba@example.invalid', telefono: '5550000000', edad: 30 };

/* ---------- permisos de los roles usados ---------- */
test('Permisos: nutriólogo y superusuario escriben en clínica; recepción no', () => {
  assert.ok(tienePermiso(usuarios.nutriologo, 'clinico:escribir'));
  assert.ok(tienePermiso(usuarios.superusuario, 'clinico:escribir'));
  assert.ok(!tienePermiso(usuarios.recepcion, 'clinico:escribir'));
  assert.ok(!tienePermiso(usuarios.recepcion, 'clinico:leer'));
});

/* ---------- crear paciente ---------- */
test('crear: nutriólogo con objetivo genera historialObjetivo con una entrada', async () => {
  const llamadas = prepararPacientes({ usuario: usuarios.nutriologo });
  const r = res();
  await pacienteController.crearPaciente(reqPaciente(usuarios.nutriologo, { ...BASE, objetivo: 'Bajar de peso', motivoObjetivo: 'ignorado en alta' }), r);
  assert.equal(r.codigo, 201);
  assert.equal(llamadas.creado.objetivo, 'Bajar de peso');
  assert.equal(llamadas.creado.historialObjetivo.length, 1);
  const e = llamadas.creado.historialObjetivo[0];
  assert.equal(e.anterior, '');
  assert.equal(e.nuevo, 'Bajar de peso');
  assert.equal(e.usuario, usuarios.nutriologo.nombre);
  assert.equal(String(e.usuarioId), String(usuarios.nutriologo._id));
});

test('crear: superusuario también puede asignar objetivo', async () => {
  const llamadas = prepararPacientes({ usuario: usuarios.superusuario });
  const r = res();
  await pacienteController.crearPaciente(
    reqPaciente(usuarios.superusuario, { ...BASE, objetivo: 'Ganar masa', responsableId: String(usuarios.superusuario._id) }), r
  );
  assert.equal(r.codigo, 201);
  assert.equal(llamadas.creado.objetivo, 'Ganar masa');
  assert.equal(llamadas.creado.historialObjetivo[0].nuevo, 'Ganar masa');
});

test('crear: recepción no puede fijar objetivo (se descarta) ni historial', async () => {
  const llamadas = prepararPacientes({ usuario: usuarios.recepcion });
  const r = res();
  await pacienteController.crearPaciente(
    reqPaciente(usuarios.recepcion, { ...BASE, objetivo: 'Intento ajeno', historialObjetivo: [{ nuevo: 'falso' }], responsableId: String(usuarios.nutriologo._id) }), r
  );
  assert.equal(r.codigo, 201);
  assert.ok(llamadas.creado, 'se crea el paciente');
  assert.equal('objetivo' in llamadas.creado, false);
  assert.equal('historialObjetivo' in llamadas.creado, false);
  assert.equal('historialObjetivo' in r.cuerpo, false);
});

test('crear: nutriólogo sin objetivo no genera historial', async () => {
  const llamadas = prepararPacientes({ usuario: usuarios.nutriologo });
  const r = res();
  await pacienteController.crearPaciente(reqPaciente(usuarios.nutriologo, { ...BASE }), r);
  assert.equal(r.codigo, 201);
  assert.equal('historialObjetivo' in llamadas.creado, false);
});

/* ---------- actualizar paciente ---------- */
const actualizar = (usuario, body, actual) => {
  const llamadas = prepararPacientes({ usuario, actual });
  const r = res();
  return pacienteController.actualizarPaciente(reqPaciente(usuario, body, { id: ID_PACIENTE }), r).then(() => ({ r, llamadas }));
};

test('actualizar: objetivo distinto → $push con anterior, nuevo, motivo y usuario', async () => {
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { objetivo: 'Nuevo objetivo', motivoObjetivo: '  Cambio de meta  ' }, { objetivo: 'Objetivo previo' });
  assert.equal(r.codigo, 200);
  assert.equal(llamadas.actualizacion.$set.objetivo, 'Nuevo objetivo');
  const e = llamadas.actualizacion.$push.historialObjetivo;
  assert.equal(e.anterior, 'Objetivo previo');
  assert.equal(e.nuevo, 'Nuevo objetivo');
  assert.equal(e.motivo, 'Cambio de meta');
  assert.equal(e.usuario, usuarios.nutriologo.nombre);
  assert.equal(String(e.usuarioId), String(usuarios.nutriologo._id));
});

test('actualizar: objetivo igual al actual → sin $push', async () => {
  const { llamadas } = await actualizar(usuarios.nutriologo, { objetivo: 'Igual', peso: 70 }, { objetivo: 'Igual' });
  assert.equal(llamadas.actualizacion.$push, undefined);
});

test('actualizar: sin objetivo en el cuerpo → sin $push', async () => {
  const { llamadas } = await actualizar(usuarios.nutriologo, { peso: 71 }, { objetivo: 'X' });
  assert.equal(llamadas.actualizacion.$push, undefined);
});

for (const vacio of ['', null]) {
  test(`actualizar: objetivo ${JSON.stringify(vacio)} → $unset y entrada con nuevo ''`, async () => {
    const { llamadas } = await actualizar(usuarios.nutriologo, { objetivo: vacio, motivoObjetivo: 'Ya no aplica' }, { objetivo: 'Previo' });
    assert.ok('objetivo' in llamadas.actualizacion.$unset);
    assert.equal(llamadas.actualizacion.$set, undefined);
    const e = llamadas.actualizacion.$push.historialObjetivo;
    assert.equal(e.anterior, 'Previo');
    assert.equal(e.nuevo, '');
    assert.equal(e.motivo, 'Ya no aplica');
  });
}

test("actualizar: quitar un objetivo que ya estaba vacío → sin $push", async () => {
  const { llamadas } = await actualizar(usuarios.nutriologo, { objetivo: '' }, { objetivo: '' });
  assert.equal(llamadas.actualizacion.$push, undefined);
});

test('actualizar: motivoObjetivo se recorta a 300 caracteres y vacío queda undefined', async () => {
  const largo = await actualizar(usuarios.nutriologo, { objetivo: 'A', motivoObjetivo: 'm'.repeat(400) }, { objetivo: 'B' });
  assert.equal(largo.llamadas.actualizacion.$push.historialObjetivo.motivo.length, 300);
  const sin = await actualizar(usuarios.nutriologo, { objetivo: 'A', motivoObjetivo: '   ' }, { objetivo: 'B' });
  assert.equal(sin.llamadas.actualizacion.$push.historialObjetivo.motivo, undefined);
});

test('actualizar: recepción solo con objetivo → 400 (el objetivo se descarta) y no toca la base', async () => {
  const llamadas = prepararPacientes({ usuario: usuarios.recepcion });
  const r = res();
  await pacienteController.actualizarPaciente(reqPaciente(usuarios.recepcion, { objetivo: 'Intento ajeno' }, { id: ID_PACIENTE }), r);
  assert.equal(r.codigo, 400);
  assert.equal(llamadas.actualizacion, null);
});

test('actualizar: recepción con otros campos + objetivo → se actualizan los demás sin objetivo ni $push; respuesta sin historial', async () => {
  const { r, llamadas } = await actualizar(usuarios.recepcion, { telefono: '5551112222', objetivo: 'Intento ajeno', motivoObjetivo: 'x' }, { objetivo: 'Original' });
  assert.equal(r.codigo, 200);
  assert.equal(llamadas.actualizacion.$set.telefono, '5551112222');
  assert.equal('objetivo' in llamadas.actualizacion.$set, false);
  assert.equal(llamadas.actualizacion.$unset, undefined);
  assert.equal(llamadas.actualizacion.$push, undefined);
  for (const campo of ['historialObjetivo', 'peso', 'estatura', 'pesoHabitualKg', 'dietaId', 'dietaAsignacion']) {
    assert.equal(campo in r.cuerpo, false, `${campo} no debe salir para quien no tiene clinico:leer`);
  }
});

test('actualizar: nutriólogo recibe historialObjetivo en la respuesta', async () => {
  const { r } = await actualizar(usuarios.nutriologo, { telefono: '5551112222' }, { objetivo: 'X' });
  assert.ok(Array.isArray(r.cuerpo.historialObjetivo));
});

test('actualizar: se audita el cambio de objetivo', async () => {
  const { llamadas } = await actualizar(usuarios.nutriologo, { objetivo: 'Nuevo' }, { objetivo: 'Previo' });
  assert.ok(llamadas.auditoria.some((a) => a.accion === 'actualizar' && a.entidad === 'Paciente' && a.campos.includes('objetivo')));
});

/* ---------- modelo Paciente ---------- */
test('Paciente: historialObjetivo válido, sin _id propio, y anterior/nuevo de 201 caracteres fallan', () => {
  const ok = new Paciente({ ...BASE, historialObjetivo: [{ anterior: '', nuevo: 'Objetivo', motivo: 'Prueba', usuario: 'Prueba' }] });
  assert.equal(ok.validateSync(), undefined);
  assert.equal(ok.historialObjetivo[0]._id, undefined);
  assert.ok(ok.historialObjetivo[0].fecha instanceof Date);
  const largo = new Paciente({ ...BASE, historialObjetivo: [{ anterior: 'a'.repeat(201), nuevo: 'b'.repeat(201), motivo: 'm'.repeat(301) }] }).validateSync();
  assert.ok(largo.errors['historialObjetivo.0.anterior']);
  assert.ok(largo.errors['historialObjetivo.0.nuevo']);
  assert.ok(largo.errors['historialObjetivo.0.motivo']);
});

test('Paciente: objetivo ya no es obligatorio', () => {
  assert.equal(new Paciente({ ...BASE }).validateSync(), undefined);
});

/* ---------- modelo Objetivo.cambios ---------- */
const OBJETIVO_BASE = {
  pacienteId: oid(), descripcion: 'Objetivo de prueba', indicador: 'pesoKg', valorMeta: 65,
  periodo: { inicio: new Date('2026-01-01') }, profesionalId: oid(),
};

test('Objetivo: cambios admite campos con valores mixtos y exige motivo', () => {
  const ok = new Objetivo({ ...OBJETIVO_BASE, cambios: [{ motivo: 'Ajuste', campos: [{ campo: 'valorMeta', anterior: 65, nuevo: 62 }, { campo: 'fin', anterior: null, nuevo: '2026-06-01' }] }] });
  assert.equal(ok.validateSync(), undefined);
  assert.equal(ok.cambios[0].campos[0].anterior, 65);
  assert.equal(ok.cambios[0].campos[1].nuevo, '2026-06-01');
  assert.equal(ok.cambios[0].campos[0]._id, undefined);
  const sinMotivo = new Objetivo({ ...OBJETIVO_BASE, cambios: [{ campos: [] }] }).validateSync();
  assert.ok(sinMotivo.errors['cambios.0.motivo']);
  const largo = new Objetivo({ ...OBJETIVO_BASE, cambios: [{ motivo: 'm'.repeat(501), campos: [] }] }).validateSync();
  assert.ok(largo.errors['cambios.0.motivo']);
});

/* ---------- editarObjetivo ---------- */
function prepararObjetivo(usuario, extra = {}) {
  const o = new Objetivo({ ...OBJETIVO_BASE, pacienteId: ID_PACIENTE, descripcion: 'Perder peso', valorMeta: 65, frecuenciaRevisionDias: 30, periodo: { inicio: new Date('2026-01-01'), fin: new Date('2026-06-01') }, ...extra });
  const llamadas = { guardado: 0, auditoria: [] };
  simular(Auditoria, 'create', async (d) => { llamadas.auditoria.push(d); return d; });
  simular(Expediente, 'findOne', () => cadena({ folio: 'EXP-PRUEBA', responsableId: usuario._id }));
  simular(Objetivo, 'findById', async () => o);
  simular(o, 'save', async function guardar() { llamadas.guardado += 1; return this; });
  return { o, llamadas };
}
const editar = async (usuario, body, extra) => {
  const { o, llamadas } = prepararObjetivo(usuario, extra);
  const r = res();
  await planeacionController.editarObjetivo({ usuario, body, params: { id: String(oid()) }, ip: '127.0.0.1' }, r);
  return { r, o, llamadas };
};

test('editarObjetivo: sin escritura clínica → 403', async () => {
  const { r, llamadas } = await editar(usuarios.recepcion, { valorMeta: 60, motivo: 'x' });
  assert.equal(r.codigo, 403);
  assert.equal(llamadas.guardado, 0);
});

test('editarObjetivo: sin motivo (o en blanco) → 400', async () => {
  for (const motivo of [undefined, '', '   ']) {
    const { r, llamadas } = await editar(usuarios.nutriologo, { valorMeta: 60, motivo });
    assert.equal(r.codigo, 400);
    assert.ok(r.cuerpo.errores.motivo);
    assert.equal(llamadas.guardado, 0);
  }
});

test('editarObjetivo: indicador o analito → 400 y no guarda', async () => {
  for (const campo of ['indicador', 'analito']) {
    const { r, llamadas } = await editar(usuarios.nutriologo, { [campo]: 'imc', motivo: 'x' });
    assert.equal(r.codigo, 400);
    assert.ok(r.cuerpo.errores.indicador);
    assert.equal(llamadas.guardado, 0);
  }
});

test('editarObjetivo: sin cambios reales → 400 "No hay cambios que guardar"', async () => {
  const { r, llamadas } = await editar(usuarios.nutriologo, { descripcion: 'Perder peso', valorMeta: 65, fin: '2026-06-01', frecuenciaRevisionDias: 30, motivo: 'x' });
  assert.equal(r.codigo, 400);
  assert.equal(r.cuerpo.mensaje, 'No hay cambios que guardar');
  assert.equal(llamadas.guardado, 0);
});

test('editarObjetivo: solo motivo → 400 sin cambios', async () => {
  const { r } = await editar(usuarios.nutriologo, { motivo: 'x' });
  assert.equal(r.codigo, 400);
  assert.equal(r.cuerpo.mensaje, 'No hay cambios que guardar');
});

test('editarObjetivo: meta no numérica → 400', async () => {
  const { r, llamadas } = await editar(usuarios.nutriologo, { valorMeta: 'abc', motivo: 'x' });
  assert.equal(r.codigo, 400);
  assert.ok(r.cuerpo.errores.valorMeta);
  assert.equal(llamadas.guardado, 0);
});

test('editarObjetivo: fecha de fin inválida → 400', async () => {
  const { r, llamadas } = await editar(usuarios.nutriologo, { fin: 'no-es-fecha', motivo: 'x' });
  assert.equal(r.codigo, 400);
  assert.ok(r.cuerpo.errores.fin);
  assert.equal(llamadas.guardado, 0);
});

test('editarObjetivo: cambio válido registra entrada en cambios con anterior/nuevo, guarda y audita', async () => {
  const { r, o, llamadas } = await editar(usuarios.nutriologo, { valorMeta: '62', descripcion: '  Perder 3 kg  ', motivo: ' Meta más realista ' });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(llamadas.guardado, 1);
  assert.equal(o.valorMeta, 62);
  assert.equal(o.descripcion, 'Perder 3 kg');
  assert.equal(o.cambios.length, 1);
  const c = o.cambios[0];
  assert.equal(c.motivo, 'Meta más realista');
  assert.equal(c.usuario, usuarios.nutriologo.nombre);
  assert.deepEqual(c.campos.map((x) => ({ campo: x.campo, anterior: x.anterior, nuevo: x.nuevo })), [
    { campo: 'descripcion', anterior: 'Perder peso', nuevo: 'Perder 3 kg' },
    { campo: 'valorMeta', anterior: 65, nuevo: 62 },
  ]);
  assert.ok(llamadas.auditoria.some((a) => a.accion === 'actualizar' && a.entidad === 'Objetivo' && a.campos.includes('valorMeta')));
});

test('editarObjetivo: cambiar fin y frecuencia actualiza periodo.fin y frecuenciaRevisionDias', async () => {
  const { r, o } = await editar(usuarios.nutriologo, { fin: '2026-09-15', frecuenciaRevisionDias: 14, motivo: 'Reprogramación' });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(o.periodo.fin.toISOString().slice(0, 10), '2026-09-15');
  assert.equal(o.frecuenciaRevisionDias, 14);
  const fin = o.cambios[0].campos.find((x) => x.campo === 'fin');
  assert.equal(fin.anterior, '2026-06-01');
  assert.equal(fin.nuevo, '2026-09-15');
});

test('editarObjetivo: edita dos veces y el historial conserva ambas entradas', async () => {
  const { o, llamadas } = prepararObjetivo(usuarios.nutriologo);
  const llamar = (body) => planeacionController.editarObjetivo({ usuario: usuarios.nutriologo, body, params: { id: String(oid()) }, ip: '127.0.0.1' }, res());
  await llamar({ valorMeta: 63, motivo: 'Uno' });
  await llamar({ valorMeta: 60, motivo: 'Dos' });
  assert.equal(llamadas.guardado, 2);
  assert.deepEqual(o.cambios.map((c) => c.motivo), ['Uno', 'Dos']);
  assert.equal(o.cambios[1].campos[0].anterior, 63);
});

/* ---------- correcciones de la revisión de seguridad ---------- */
test('editarObjetivo: motivo o descripcion como objeto/arreglo → 400 "debe ser texto"', async () => {
  for (const valor of [{ a: 1 }, ['x']]) {
    const a = await editar(usuarios.nutriologo, { valorMeta: 60, motivo: valor });
    assert.equal(a.r.codigo, 400);
    assert.match(a.r.cuerpo.mensaje, /debe ser texto/);
    assert.equal(a.llamadas.guardado, 0);
    const b = await editar(usuarios.nutriologo, { descripcion: valor, motivo: 'x' });
    assert.equal(b.r.codigo, 400);
    assert.match(b.r.cuerpo.mensaje, /debe ser texto/);
    assert.equal(b.llamadas.guardado, 0);
  }
});

test('editarObjetivo: motivo de más de 500 caracteres → 400', async () => {
  const { r, llamadas } = await editar(usuarios.nutriologo, { valorMeta: 60, motivo: 'm'.repeat(501) });
  assert.equal(r.codigo, 400);
  assert.equal(llamadas.guardado, 0);
});

test('editarObjetivo: valorMeta " ", true o [] → 400 "La meta debe ser numérica"', async () => {
  for (const valorMeta of [' ', true, []]) {
    const { r, llamadas } = await editar(usuarios.nutriologo, { valorMeta, motivo: 'x' });
    assert.equal(r.codigo, 400, JSON.stringify(valorMeta));
    assert.equal(r.cuerpo.mensaje, 'La meta debe ser numérica');
    assert.equal(llamadas.guardado, 0);
  }
});

test('editarObjetivo: frecuenciaRevisionDias "abc" o null → 400', async () => {
  for (const frecuenciaRevisionDias of ['abc', null]) {
    const { r, llamadas } = await editar(usuarios.nutriologo, { frecuenciaRevisionDias, motivo: 'x' });
    assert.equal(r.codigo, 400, String(frecuenciaRevisionDias));
    assert.equal(llamadas.guardado, 0);
  }
});

test('editarObjetivo: descripcion vacía → 400 "Describe el objetivo"', async () => {
  const { r, llamadas } = await editar(usuarios.nutriologo, { descripcion: '', motivo: 'x' });
  assert.equal(r.codigo, 400);
  assert.equal(r.cuerpo.mensaje, 'Describe el objetivo');
  assert.equal(llamadas.guardado, 0);
});

test('editarObjetivo: objetivo no activo → 409 sin guardar', async () => {
  for (const estado of ['logrado', 'no_logrado', 'suspendido']) {
    const { r, llamadas } = await editar(usuarios.nutriologo, { valorMeta: 60, motivo: 'x' }, { estado });
    assert.equal(r.codigo, 409, estado);
    assert.equal(llamadas.guardado, 0);
  }
});

/* revisarObjetivo */
const revisar = async (body, extra) => {
  const { o, llamadas } = prepararObjetivo(usuarios.nutriologo, extra);
  const r = res();
  await planeacionController.revisarObjetivo({ usuario: usuarios.nutriologo, body, params: { id: String(oid()) }, ip: '127.0.0.1' }, r);
  return { r, o, llamadas };
};

test('revisarObjetivo: cambio de estado guarda estadoAnterior/estadoNuevo, cambia el estado y audita campos ["estado"]', async () => {
  const { r, o, llamadas } = await revisar({ estado: 'logrado', comentario: 'Meta alcanzada' }, { indicador: 'pesoKg' });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(o.estado, 'logrado');
  assert.equal(o.revisiones.length, 1);
  assert.equal(o.revisiones[0].estadoAnterior, 'activo');
  assert.equal(o.revisiones[0].estadoNuevo, 'logrado');
  assert.equal(llamadas.guardado, 1);
  const a = llamadas.auditoria.find((x) => x.accion === 'revisar');
  assert.deepEqual([...a.campos], ['estado']);
});

test('revisarObjetivo: mismo estado o sin estado → sin estadoAnterior ni campos', async () => {
  for (const body of [{ estado: 'activo' }, { comentario: 'Seguimiento' }]) {
    const { r, o, llamadas } = await revisar(body);
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    assert.equal(o.estado, 'activo');
    assert.equal(o.revisiones[0].estadoAnterior, undefined);
    assert.equal(o.revisiones[0].estadoNuevo, undefined);
    assert.deepEqual([...llamadas.auditoria.find((x) => x.accion === 'revisar').campos], []);
  }
});

test('revisarObjetivo: comentario como objeto → 400 sin guardar', async () => {
  const { r, llamadas } = await revisar({ comentario: { a: 1 } });
  assert.equal(r.codigo, 400);
  assert.equal(llamadas.guardado, 0);
});

test('Objetivo: revisiones.estadoAnterior/estadoNuevo validan el enum', () => {
  const ok = new Objetivo({ ...OBJETIVO_BASE, revisiones: [{ estadoAnterior: 'activo', estadoNuevo: 'logrado' }] });
  assert.equal(ok.validateSync(), undefined);
  const mal = new Objetivo({ ...OBJETIVO_BASE, revisiones: [{ estadoAnterior: 'inventado', estadoNuevo: 'otro' }] }).validateSync();
  assert.ok(mal.errors['revisiones.0.estadoAnterior']);
  assert.ok(mal.errors['revisiones.0.estadoNuevo']);
});

/* pacienteController */
test('pacientes: objetivo como objeto (nutriólogo) → 400 "El objetivo debe ser texto" en crear y actualizar', async () => {
  const llamadas = prepararPacientes({ usuario: usuarios.nutriologo });
  const a = res();
  await pacienteController.crearPaciente(reqPaciente(usuarios.nutriologo, { ...BASE, objetivo: { x: 1 } }), a);
  assert.equal(a.codigo, 400);
  assert.equal(a.cuerpo.mensaje, 'El objetivo debe ser texto');
  assert.equal(llamadas.creado, null);
  const b = res();
  await pacienteController.actualizarPaciente(reqPaciente(usuarios.nutriologo, { objetivo: ['x'] }, { id: ID_PACIENTE }), b);
  assert.equal(b.codigo, 400);
  assert.equal(llamadas.actualizacion, null);
});

test('pacientes: motivoObjetivo como objeto → 400 y no actualiza', async () => {
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { objetivo: 'Nuevo', motivoObjetivo: { a: 1 } }, { objetivo: 'Previo' });
  assert.equal(r.codigo, 400);
  assert.equal(llamadas.actualizacion, null);
});

test('pacientes: obtenerPacientes excluye historialObjetivo con select("-historialObjetivo")', async () => {
  prepararPacientes({ usuario: usuarios.superusuario });
  const selects = [];
  simular(Paciente, 'find', () => {
    const c = cadena([{ _id: oid(), nombreCompleto: 'Paciente de Prueba' }]);
    c.select = (s) => { selects.push(s); return c; };
    return c;
  });
  const r = res();
  await pacienteController.obtenerPacientes({ usuario: usuarios.superusuario, body: {}, params: {}, ip: '127.0.0.1' }, r);
  assert.equal(r.codigo, 200);
  assert.deepEqual(selects, ['-historialObjetivo']);
});
