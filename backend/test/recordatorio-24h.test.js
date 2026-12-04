/**
 * Recordatorio de 24 horas: modelo, cifrado y controlador.
 * Sin base de datos: los modelos se simulan reemplazando sus métodos estáticos (se restauran al terminar).
 * Datos ficticios de prueba.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');

process.env.CLAVE_CIFRADO = crypto.randomBytes(32).toString('base64');
mongoose.set('bufferCommands', false);

const Recordatorio = require('../src/Models/RecordatorioAlimentario');
const Consulta = require('../src/Models/Consulta');
const Expediente = require('../src/Models/Expediente');
const Auditoria = require('../src/Models/Auditoria');
const cifrado = require('../src/Services/seguridad/cifrado');
const controlador = require('../src/Controllers/recordatorioController');
const pacienteController = require('../src/Controllers/pacienteController');

const { prepararRecordatorio } = controlador;
const oid = () => new mongoose.Types.ObjectId();
const ID_PACIENTE = String(oid());

const usuarios = {
  nutriologo: { _id: oid(), nombre: 'Nutriólogo de Prueba', rol: 'nutriologo', activo: true },
  ajeno: { _id: oid(), nombre: 'Nutriólogo Ajeno de Prueba', rol: 'nutriologo', activo: true },
  recepcion: { _id: oid(), nombre: 'Recepción de Prueba', rol: 'administrativo', nivel: 'recepcion', activo: true },
  superusuario: { _id: oid(), nombre: 'Superusuario de Prueba', rol: 'superusuario', activo: true },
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

const AYER = new Date(Date.now() - 24 * 3600 * 1000);
const COMIDA_OK = { tiempo: 'desayuno', hora: '08:30', alimentos: [{ alimento: 'Huevo de prueba', cantidad: '2', porcion: 'piezas' }], bebidas: [{ alimento: 'Café', cantidad: '1', porcion: 'taza' }], observaciones: 'Sin azúcar' };
const BASE_MODELO = () => ({
  pacienteId: oid(), fechaRecordada: AYER, comidas: [JSON.parse(JSON.stringify(COMIDA_OK))],
  registradoPor: oid(), grupoId: oid(),
});
const errores = (datos) => new Recordatorio(datos).validateSync();

/* ---------- 1. modelo ---------- */
test('Modelo: un recordatorio válido pasa la validación con valores por defecto', () => {
  const r = new Recordatorio(BASE_MODELO());
  assert.equal(r.validateSync(), undefined);
  assert.equal(r.diaHabitual, true);
  assert.equal(r.version, 1);
  assert.equal(r.vigente, true);
});

test('Modelo: requiere fechaRecordada', () => {
  const d = BASE_MODELO(); delete d.fechaRecordada;
  assert.ok(errores(d).errors.fechaRecordada);
});

test('Modelo: requiere al menos una comida', () => {
  assert.ok(errores({ ...BASE_MODELO(), comidas: [] }).errors.comidas);
  const sin = BASE_MODELO(); delete sin.comidas;
  assert.ok(errores(sin).errors.comidas);
});

test('Modelo: tiempo obligatorio y dentro del enum', () => {
  const mal = BASE_MODELO(); mal.comidas[0].tiempo = 'brunch';
  assert.ok(errores(mal).errors['comidas.0.tiempo']);
  const falta = BASE_MODELO(); delete falta.comidas[0].tiempo;
  assert.ok(errores(falta).errors['comidas.0.tiempo']);
  for (const tiempo of Object.keys(Recordatorio.TIEMPOS_COMIDA)) {
    const ok = BASE_MODELO(); ok.comidas[0].tiempo = tiempo;
    assert.equal(errores(ok), undefined, tiempo);
  }
});

test('Modelo: hora con formato HH:MM (rechaza 25:00, abc, 8:30 y 12:60)', () => {
  for (const hora of ['25:00', 'abc', '8:30', '12:60']) {
    const d = BASE_MODELO(); d.comidas[0].hora = hora;
    assert.ok(errores(d).errors['comidas.0.hora'], hora);
  }
  for (const hora of ['00:00', '23:59', '08:05']) {
    const d = BASE_MODELO(); d.comidas[0].hora = hora;
    assert.equal(errores(d), undefined, hora);
  }
});

test('Modelo: alimento obligatorio en cada renglón de alimentos y bebidas', () => {
  const a = BASE_MODELO(); a.comidas[0].alimentos = [{ cantidad: '1' }];
  assert.ok(errores(a).errors['comidas.0.alimentos.0.alimento']);
  const b = BASE_MODELO(); b.comidas[0].bebidas = [{ porcion: 'vaso' }];
  assert.ok(errores(b).errors['comidas.0.bebidas.0.alimento']);
});

test('Modelo: límites de longitud (alimento 200, cantidad y porción 60, comida 500, generales 1000)', () => {
  const limites = (mutar, ruta, max) => {
    const justo = BASE_MODELO(); mutar(justo, 'x'.repeat(max));
    assert.equal(errores(justo), undefined, `${ruta} con ${max}`);
    const excede = BASE_MODELO(); mutar(excede, 'x'.repeat(max + 1));
    assert.ok(errores(excede).errors[ruta], `${ruta} con ${max + 1}`);
  };
  limites((d, v) => { d.comidas[0].alimentos[0].alimento = v; }, 'comidas.0.alimentos.0.alimento', 200);
  limites((d, v) => { d.comidas[0].alimentos[0].cantidad = v; }, 'comidas.0.alimentos.0.cantidad', 60);
  limites((d, v) => { d.comidas[0].alimentos[0].porcion = v; }, 'comidas.0.alimentos.0.porcion', 60);
  limites((d, v) => { d.comidas[0].observaciones = v; }, 'comidas.0.observaciones', 500);
  limites((d, v) => { d.observaciones = v; }, 'observaciones', 1000);
});

test('Modelo: una fecha futura es inválida (validación asíncrona; el hook pre("validate") no corre en validateSync)', async () => {
  const futura = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  await assert.rejects(new Recordatorio({ ...BASE_MODELO(), fechaRecordada: futura }).validate(), (e) => Boolean(e.errors.fechaRecordada));
  await new Recordatorio(BASE_MODELO()).validate(); // el día de ayer sí es válido
});

test('Modelo: requiere pacienteId, registradoPor y grupoId', () => {
  for (const campo of ['pacienteId', 'registradoPor', 'grupoId']) {
    const d = BASE_MODELO(); delete d[campo];
    assert.ok(errores(d).errors[campo], campo);
  }
});

test('Modelo: la colección se llama recordatorios24h', () => {
  assert.equal(Recordatorio.collection.name, 'recordatorios24h');
});

/* ---------- 2. cifrado ---------- */
/** Ejecuta los hooks pre('save') del esquema sobre el documento (sin base de datos). */
async function antesDeGuardar(doc) {
  await Recordatorio.schema.s.hooks.execPre('save', doc, []);
}

test('Cifrado: los hooks del plugin cifran las rutas sensibles del recordatorio', async () => {
  const doc = new Recordatorio(BASE_MODELO());
  await antesDeGuardar(doc);
  const guardado = doc._doc;
  const c = guardado.comidas[0];
  assert.ok(cifrado.estaCifrado(c.alimentos[0].alimento));
  assert.ok(cifrado.estaCifrado(c.alimentos[0].cantidad));
  assert.ok(cifrado.estaCifrado(c.alimentos[0].porcion));
  assert.ok(cifrado.estaCifrado(c.bebidas[0].alimento));
  assert.ok(cifrado.estaCifrado(c.bebidas[0].cantidad));
  assert.ok(cifrado.estaCifrado(c.observaciones));
  assert.equal(JSON.stringify(guardado).includes('Huevo de prueba'), false, 'el texto claro no debe quedar');
  // Campos no sensibles quedan en claro
  assert.equal(c.tiempo, 'desayuno');
  assert.equal(c.hora, '08:30');
});

test('Cifrado: cifra observaciones generales y se descifra igual (ida y vuelta)', async () => {
  const doc = new Recordatorio({ ...BASE_MODELO(), observaciones: 'Observación general de prueba' });
  await antesDeGuardar(doc);
  assert.ok(cifrado.estaCifrado(doc._doc.observaciones));
  const original = doc._doc.comidas[0].alimentos[0].alimento;
  // Descifrar con el mismo helper que usa el plugin al leer
  const rutas = ['comidas.alimentos.alimento', 'comidas.alimentos.cantidad', 'comidas.alimentos.porcion',
    'comidas.bebidas.alimento', 'comidas.bebidas.cantidad', 'comidas.bebidas.porcion', 'comidas.observaciones', 'observaciones', 'motivoCambio'];
  const lean = JSON.parse(JSON.stringify(doc._doc));
  cifrado.aplicarRutas(lean, rutas, cifrado.descifrar);
  assert.equal(lean.observaciones, 'Observación general de prueba');
  assert.equal(lean.comidas[0].alimentos[0].alimento, 'Huevo de prueba');
  assert.equal(lean.comidas[0].alimentos[0].cantidad, '2');
  assert.equal(lean.comidas[0].bebidas[0].cantidad, '1');
  assert.equal(lean.comidas[0].observaciones, 'Sin azúcar');
  assert.equal(cifrado.descifrar(original), 'Huevo de prueba');
});

test('Cifrado: motivoCambio se cifra y se descifra', async () => {
  const doc = new Recordatorio({ ...BASE_MODELO(), motivoCambio: 'Motivo de prueba' });
  await antesDeGuardar(doc);
  assert.ok(cifrado.estaCifrado(doc._doc.motivoCambio));
  assert.equal(JSON.stringify(doc._doc).includes('Motivo de prueba'), false);
  await Recordatorio.schema.s.hooks.execPost('init', doc, [doc]);
  assert.equal(doc._doc.motivoCambio, 'Motivo de prueba');
});

test('Modelo: índices únicos {grupoId, version} y parcial de vigente por grupo', () => {
  const indices = Recordatorio.schema.indexes();
  const porVersion = indices.find(([c]) => Object.keys(c).join() === 'grupoId,version');
  assert.ok(porVersion && porVersion[1].unique === true);
  const vigente = indices.find(([, o]) => o.name === 'grupo_vigente_unico');
  assert.ok(vigente);
  assert.deepEqual({ ...vigente[0] }, { grupoId: 1 });
  assert.equal(vigente[1].unique, true);
  assert.deepEqual({ ...vigente[1].partialFilterExpression }, { vigente: true });
});

test('Cifrado: cifrar es idempotente sobre texto ya cifrado y no cifra vacíos', () => {
  const uno = cifrado.cifrar('Manzana de prueba');
  assert.equal(cifrado.cifrar(uno), uno);
  assert.equal(cifrado.cifrar(''), '');
  assert.equal(cifrado.cifrar(undefined), undefined);
});

test('Cifrado: el hook post(init) descifra al cargar un documento', async () => {
  const doc = new Recordatorio(BASE_MODELO());
  await antesDeGuardar(doc);
  // Simula lo que haría "init" con el documento guardado
  await Recordatorio.schema.s.hooks.execPost('init', doc, [doc]);
  assert.equal(doc._doc.comidas[0].alimentos[0].alimento, 'Huevo de prueba');
  assert.equal(doc._doc.comidas[0].bebidas[0].cantidad, '1');
  assert.equal(doc._doc.comidas[0].observaciones, 'Sin azúcar');
});

/* ---------- 3. prepararRecordatorio ---------- */
const codigoDe = (fn) => { try { fn(); } catch (e) { return e.status; } return null; };
const comida = (extra = {}) => ({ ...COMIDA_OK, ...extra });

test('prepararRecordatorio: descarta campos desconocidos', () => {
  const d = prepararRecordatorio({
    comidas: [comida()], pacienteId: 'x', vigente: false, version: 9, grupoId: 'g', registradoPor: 'otro', _id: 'z', $set: { a: 1 }, extra: 1,
  });
  assert.deepEqual(Object.keys(d), ['comidas']);
  assert.equal(d.comidas[0].tiempo, 'desayuno');
});

test('prepararRecordatorio: texto no cadena (objeto o arreglo) → 400', () => {
  for (const valor of [{ a: 1 }, ['x'], 5, true]) {
    assert.equal(codigoDe(() => prepararRecordatorio({ observaciones: valor, comidas: [comida()] })), 400, 'observaciones');
    assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ observaciones: valor })] })), 400, 'obs de comida');
    assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: [{ alimento: valor }] })] })), 400, 'alimento');
    assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: [{ alimento: 'a', cantidad: valor }] })] })), 400, 'cantidad');
    assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ hora: valor })] })), 400, 'hora');
  }
});

test('prepararRecordatorio: comidas que no es arreglo → 400', () => {
  for (const comidas of ['desayuno', {}, 5, true]) assert.equal(codigoDe(() => prepararRecordatorio({ comidas })), 400);
});

test('prepararRecordatorio: tiempo inválido → 400', () => {
  for (const tiempo of ['brunch', 5, undefined, null, ['desayuno'], '']) {
    assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ tiempo })] })), 400, String(tiempo));
  }
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: ['desayuno'] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [null] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [[comida()]] })), 400);
});

// El controlador usa Object.hasOwn: las claves heredadas del prototipo no son tiempos válidos.
test('prepararRecordatorio: tiempo con clave de prototipo (toString, __proto__, constructor) → 400', () => {
  for (const tiempo of ['toString', '__proto__', 'constructor']) {
    assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ tiempo })] })), 400, tiempo);
  }
});

test('Modelo: el enum de tiempo rechaza claves de prototipo (red de seguridad del error anterior)', () => {
  for (const tiempo of ['toString', 'constructor']) {
    const d = BASE_MODELO(); d.comidas[0].tiempo = tiempo;
    assert.ok(errores(d).errors['comidas.0.tiempo'], tiempo);
  }
});

test('prepararRecordatorio: más de 12 comidas o más de 30 renglones → 400', () => {
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: Array.from({ length: 12 }, () => comida()) })), null);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: Array.from({ length: 13 }, () => comida()) })), 400);
  const renglon = { alimento: 'Agua de prueba' };
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: Array.from({ length: 30 }, () => renglon) })] })), null);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: Array.from({ length: 31 }, () => renglon) })] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ bebidas: Array.from({ length: 31 }, () => renglon) })] })), 400);
});

test('prepararRecordatorio: renglón con cantidad o porción pero sin alimento → 400', () => {
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: [{ cantidad: '2' }] })] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ bebidas: [{ porcion: 'vaso' }] })] })), 400);
});

test('prepararRecordatorio: alimentos o bebidas que no son lista, o renglón no objeto → 400', () => {
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: 'pan' })] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: ['pan'] })] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ bebidas: [[]] })] })), 400);
});

test('prepararRecordatorio: diaHabitual debe ser booleano', () => {
  for (const v of ['true', 1, 0, null, {}]) assert.equal(codigoDe(() => prepararRecordatorio({ diaHabitual: v })), 400, String(v));
  assert.equal(prepararRecordatorio({ diaHabitual: false }).diaHabitual, false);
  assert.equal(prepararRecordatorio({ diaHabitual: true }).diaHabitual, true);
});

test('prepararRecordatorio: fecha inválida → 400; fecha válida se convierte a Date', () => {
  for (const v of ['no-es-fecha', '', null, 12345, { a: 1 }]) assert.equal(codigoDe(() => prepararRecordatorio({ fechaRecordada: v })), 400, String(v));
  const d = prepararRecordatorio({ fechaRecordada: '2026-03-10' });
  assert.ok(d.fechaRecordada instanceof Date);
  assert.equal(d.fechaRecordada.toISOString().slice(0, 10), '2026-03-10');
});

test('prepararRecordatorio: textos con límite excedido → 400 y se recortan espacios', () => {
  assert.equal(codigoDe(() => prepararRecordatorio({ observaciones: 'x'.repeat(1001) })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ observaciones: 'x'.repeat(501) })] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: [{ alimento: 'x'.repeat(201) }] })] })), 400);
  assert.equal(codigoDe(() => prepararRecordatorio({ comidas: [comida({ alimentos: [{ alimento: 'a', cantidad: 'x'.repeat(61) }] })] })), 400);
  assert.equal(prepararRecordatorio({ observaciones: '  hola  ' }).observaciones, 'hola');
});

test('prepararRecordatorio: descarta renglones vacíos y tiempos sin contenido', () => {
  const d = prepararRecordatorio({
    comidas: [
      { tiempo: 'desayuno', hora: '08:00', alimentos: [{ alimento: '  ' }, {}, { alimento: 'Pan de prueba' }], bebidas: [{ alimento: '', cantidad: '' }] },
      { tiempo: 'comida', hora: '14:00', alimentos: [], bebidas: [] },
      { tiempo: 'cena', alimentos: [{ alimento: '' }] },
      { tiempo: 'otros', observaciones: 'Solo nota' },
    ],
  });
  assert.equal(d.comidas.length, 2);
  assert.deepEqual(d.comidas.map((c) => c.tiempo), ['desayuno', 'otros']);
  assert.equal(d.comidas[0].alimentos.length, 1);
  assert.equal(d.comidas[0].alimentos[0].alimento, 'Pan de prueba');
  assert.deepEqual(d.comidas[0].bebidas, []);
});

test('prepararRecordatorio: consultaId inválido → 400', () => {
  assert.equal(codigoDe(() => prepararRecordatorio({ consultaId: 'abc' })), 400);
  const id = String(oid());
  assert.equal(prepararRecordatorio({ consultaId: id }).consultaId, id);
});

/* ---------- controlador ---------- */
function prepararControlador({ usuario, existente, carrera = false, falloCreate = null } = {}) {
  const llamadas = { creado: null, intentosCrear: 0, tomas: [], auditoria: [], actualizaciones: [], expedienteConsultado: 0, consultas: 0 };
  simular(Auditoria, 'create', async (d) => { llamadas.auditoria.push(d); return d; });
  simular(Expediente, 'findOne', () => {
    llamadas.expedienteConsultado += 1;
    return cadena({ folio: 'EXP-PRUEBA', estado: 'activo', responsableId: usuarios.nutriologo._id });
  });
  simular(Consulta, 'exists', async () => { llamadas.consultas += 1; return null; });
  simular(Recordatorio, 'create', async (d) => {
    llamadas.intentosCrear += 1;
    if (falloCreate) throw falloCreate;
    llamadas.creado = d; return { _id: oid(), ...d };
  });
  simular(Recordatorio, 'findOneAndUpdate', async (filtro, cambio, opciones) => {
    llamadas.tomas.push({ filtro, cambio, opciones });
    return carrera ? null : { _id: filtro._id };
  });
  simular(Recordatorio, 'findById', () => cadena(existente ?? null));
  simular(Recordatorio, 'updateOne', async (filtro, cambio) => { llamadas.actualizaciones.push({ filtro, cambio }); return {}; });
  return llamadas;
}
const reqDe = (usuario, body, params = {}) => ({ usuario, body, params, query: {}, ip: '127.0.0.1' });
const registroExistente = (extra = {}) => {
  const datos = {
    _id: oid(), pacienteId: ID_PACIENTE, grupoId: oid(), version: 1, vigente: true,
    fechaRecordada: AYER, diaHabitual: true, observaciones: 'Original de prueba',
    comidas: [{ tiempo: 'comida', hora: '14:00', alimentos: [{ alimento: 'Sopa de prueba', cantidad: '1', porcion: 'plato' }], bebidas: [] }],
    ...extra,
  };
  return { ...datos, toObject: () => ({ ...datos }) };
};
const llamar = async (fn, req) => { const r = res(); await fn(req, r); return r; };

/* ---------- 4. crear ---------- */
test('crear: rol administrativo sin clinico:escribir → 403 y no crea', async () => {
  const llamadas = prepararControlador();
  const r = await llamar(controlador.crear, reqDe(usuarios.recepcion, { comidas: [COMIDA_OK] }, { pacienteId: ID_PACIENTE }));
  assert.equal(r.codigo, 403);
  assert.equal(llamadas.creado, null);
  assert.equal(llamadas.auditoria.length, 0);
});

test('crear: sin comidas con contenido → 400', async () => {
  const llamadas = prepararControlador();
  for (const body of [{}, { comidas: [] }, { comidas: [{ tiempo: 'desayuno', hora: '08:00', alimentos: [] }] }, { comidas: [{ tiempo: 'cena', alimentos: [{ alimento: '' }] }] }]) {
    const r = await llamar(controlador.crear, reqDe(usuarios.nutriologo, body, { pacienteId: ID_PACIENTE }));
    assert.equal(r.codigo, 400, JSON.stringify(body));
  }
  assert.equal(llamadas.creado, null);
});

test('crear: caso válido crea versión 1 con grupoId, registradoPor y audita', async () => {
  const llamadas = prepararControlador();
  const r = await llamar(controlador.crear, reqDe(usuarios.nutriologo, {
    fechaRecordada: AYER.toISOString(), diaHabitual: false, comidas: [COMIDA_OK], observaciones: 'General de prueba',
    vigente: false, version: 7, registradoPor: 'suplantado', grupoId: 'falso',
  }, { pacienteId: ID_PACIENTE }));
  assert.equal(r.codigo, 201, JSON.stringify(r.cuerpo));
  const c = llamadas.creado;
  assert.equal(c.version, 1);
  assert.ok(c.grupoId instanceof mongoose.Types.ObjectId);
  assert.equal(String(c.registradoPor), String(usuarios.nutriologo._id));
  assert.equal(c.registradoPorNombre, usuarios.nutriologo.nombre);
  assert.equal(c.pacienteId, ID_PACIENTE);
  assert.equal(c.diaHabitual, false);
  assert.equal('vigente' in c, false, 'vigente no viene del cliente');
  const a = llamadas.auditoria.find((x) => x.accion === 'crear' && x.entidad === 'RecordatorioAlimentario');
  assert.ok(a, 'se audita la creación');
  assert.equal(String(a.pacienteId), ID_PACIENTE);
  assert.ok(a.campos.includes('comidas'));
});

test('crear: consulta que no pertenece al paciente → 400', async () => {
  const llamadas = prepararControlador();
  const r = await llamar(controlador.crear, reqDe(usuarios.nutriologo, { comidas: [COMIDA_OK], consultaId: String(oid()) }, { pacienteId: ID_PACIENTE }));
  assert.equal(r.codigo, 400);
  assert.equal(llamadas.consultas, 1);
  assert.equal(llamadas.creado, null);
});

/* ---------- 5. actualizar ---------- */
const actualizar = (usuario, body, existente, id = String(oid()), opciones = {}) => {
  const llamadas = prepararControlador({ usuario, existente, ...opciones });
  return llamar(controlador.actualizar, reqDe(usuario, body, { id })).then((r) => ({ r, llamadas }));
};

test('actualizar: sin permiso de escritura → 403', async () => {
  const { r, llamadas } = await actualizar(usuarios.recepcion, { observaciones: 'x', motivoCambio: 'Corrección' }, registroExistente());
  assert.equal(r.codigo, 403);
  assert.equal(llamadas.creado, null);
});

test('actualizar: ID inválido → 400', async () => {
  const { r } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: 'c' }, registroExistente(), 'no-es-id');
  assert.equal(r.codigo, 400);
});

test('actualizar: no existe → 404', async () => {
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: 'c' }, null);
  assert.equal(r.codigo, 404);
  assert.equal(llamadas.creado, null);
});

test('actualizar: versión no vigente → 409', async () => {
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: 'c' }, registroExistente({ vigente: false }));
  assert.equal(r.codigo, 409);
  assert.equal(llamadas.creado, null);
  assert.equal(llamadas.actualizaciones.length, 0);
});

test('actualizar: sin motivoCambio (vacío, espacios) → 400', async () => {
  for (const motivoCambio of [undefined, '', '   ']) {
    const { r, llamadas } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio }, registroExistente());
    assert.equal(r.codigo, 400);
    assert.ok(r.cuerpo.errores.motivoCambio);
    assert.equal(llamadas.creado, null);
  }
});

test('actualizar: motivoCambio como objeto → 400', async () => {
  const { r } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: { a: 1 } }, registroExistente());
  assert.equal(r.codigo, 400);
});

test('actualizar: sin cambios o comidas sin contenido → 400', async () => {
  const sin = await actualizar(usuarios.nutriologo, { motivoCambio: 'Solo motivo' }, registroExistente());
  assert.equal(sin.r.codigo, 400);
  const vacias = await actualizar(usuarios.nutriologo, { comidas: [{ tiempo: 'cena', alimentos: [] }], motivoCambio: 'Vaciar' }, registroExistente());
  assert.equal(vacias.r.codigo, 400);
  assert.equal(vacias.llamadas.creado, null);
});

test('actualizar: caso válido crea versión+1, conserva campos no enviados, marca la anterior no vigente y audita', async () => {
  const existente = registroExistente();
  const { r, llamadas } = await actualizar(usuarios.nutriologo, {
    observaciones: 'Observación corregida', motivoCambio: ' Corrección de prueba ', vigente: false, version: 99, grupoId: 'falso',
  }, existente);
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const n = llamadas.creado;
  assert.equal(n.version, 2);
  assert.equal(String(n.grupoId), String(existente.grupoId));
  assert.equal(n.observaciones, 'Observación corregida');
  assert.equal(n.motivoCambio, 'Corrección de prueba');
  assert.equal(n.pacienteId, ID_PACIENTE);
  assert.equal(String(n.registradoPor), String(usuarios.nutriologo._id));
  // Campos no enviados se conservan
  assert.equal(n.diaHabitual, true);
  assert.equal(n.fechaRecordada, existente.fechaRecordada);
  assert.equal(n.comidas[0].alimentos[0].alimento, 'Sopa de prueba');
  assert.equal('vigente' in n, false);
  // La vigencia se toma de forma atómica antes de crear; no hay updateOne posterior
  assert.equal(llamadas.tomas.length, 1);
  assert.equal(String(llamadas.tomas[0].filtro._id), String(existente._id));
  assert.equal(llamadas.tomas[0].filtro.vigente, true);
  assert.deepEqual(llamadas.tomas[0].cambio, { $set: { vigente: false } });
  assert.equal(llamadas.actualizaciones.length, 0);
  const a = llamadas.auditoria.find((x) => x.accion === 'actualizar' && x.entidad === 'RecordatorioAlimentario');
  assert.ok(a);
  assert.deepEqual([...a.campos], ['observaciones']);
});

test('actualizar: carrera (findOneAndUpdate devuelve null) → 409 sin crear ni revertir', async () => {
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: 'c' }, registroExistente(), String(oid()), { carrera: true });
  assert.equal(r.codigo, 409);
  assert.match(r.cuerpo.mensaje, /cambió mientras lo editabas/);
  assert.equal(llamadas.tomas.length, 1);
  assert.equal(llamadas.intentosCrear, 0);
  assert.equal(llamadas.actualizaciones.length, 0);
  assert.equal(llamadas.auditoria.filter((a) => a.accion === 'actualizar').length, 0);
});

test('actualizar: si create falla, revierte con updateOne vigente:true y la petición falla', async () => {
  const existente = registroExistente();
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: 'c' }, existente, String(oid()), { falloCreate: new Error('fallo simulado de prueba') });
  assert.ok(r.codigo >= 400, `código ${r.codigo}`);
  assert.equal(llamadas.intentosCrear, 1);
  assert.equal(llamadas.actualizaciones.length, 1);
  assert.equal(String(llamadas.actualizaciones[0].filtro._id), String(existente._id));
  assert.deepEqual(llamadas.actualizaciones[0].cambio, { $set: { vigente: true } });
  assert.equal(llamadas.auditoria.filter((a) => a.accion === 'actualizar').length, 0);
});

test('actualizar: enviar comidas reemplaza solo las comidas', async () => {
  const { r, llamadas } = await actualizar(usuarios.nutriologo, { comidas: [COMIDA_OK], motivoCambio: 'Nuevo detalle' }, registroExistente());
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(llamadas.creado.comidas.length, 1);
  assert.equal(llamadas.creado.comidas[0].tiempo, 'desayuno');
  assert.equal(llamadas.creado.observaciones, 'Original de prueba');
});

test('actualizar: verifica acceso clínico al expediente (consulta Expediente y rechaza a quien no tiene acceso)', async () => {
  const permitido = await actualizar(usuarios.nutriologo, { observaciones: 'x', motivoCambio: 'c' }, registroExistente());
  assert.equal(permitido.r.codigo, 200);
  assert.ok(permitido.llamadas.expedienteConsultado >= 1, 'consulta el expediente del paciente');
  // Nutriólogo que no es responsable ni del equipo
  const ajeno = await actualizar(usuarios.ajeno, { observaciones: 'x', motivoCambio: 'c' }, registroExistente());
  assert.equal(ajeno.r.codigo, 403);
  assert.equal(ajeno.llamadas.creado, null);
  assert.equal(ajeno.llamadas.actualizaciones.length, 0);
});

/* ---------- 6. versiones y listar ---------- */
test('versiones: devuelve las versiones del grupo ordenadas por versión y verifica acceso', async () => {
  const llamadas = prepararControlador({ existente: { grupoId: oid(), pacienteId: ID_PACIENTE } });
  const ordenes = [];
  const lista = [{ version: 1 }, { version: 2 }];
  simular(Recordatorio, 'find', (filtro) => {
    const c = cadena(lista);
    c.sort = (o) => { ordenes.push({ filtro, o }); return c; };
    return c;
  });
  const r = await llamar(controlador.versiones, reqDe(usuarios.nutriologo, {}, { id: String(oid()) }));
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.cuerpo, lista);
  assert.deepEqual(ordenes[0].o, { version: 1 });
  assert.ok(ordenes[0].filtro.grupoId);
  assert.ok(llamadas.expedienteConsultado >= 1);
});

test('versiones: 404 si no existe, 400 con ID inválido y 403 sin acceso al expediente', async () => {
  prepararControlador({ existente: null });
  assert.equal((await llamar(controlador.versiones, reqDe(usuarios.nutriologo, {}, { id: String(oid()) }))).codigo, 404);
  assert.equal((await llamar(controlador.versiones, reqDe(usuarios.nutriologo, {}, { id: 'xx' }))).codigo, 400);
  const llamadas = prepararControlador({ existente: { grupoId: oid(), pacienteId: ID_PACIENTE } });
  const r = await llamar(controlador.versiones, reqDe(usuarios.ajeno, {}, { id: String(oid()) }));
  assert.equal(r.codigo, 403);
  assert.equal(llamadas.creado, null);
});

test('listar: por defecto solo vigentes; con ?historico=1 incluye todas', async () => {
  const filtros = [];
  simular(Recordatorio, 'find', (f) => { filtros.push(f); return cadena([]); });
  const a = res();
  await controlador.listar({ usuario: usuarios.nutriologo, params: { pacienteId: ID_PACIENTE }, query: {}, body: {} }, a);
  const b = res();
  await controlador.listar({ usuario: usuarios.nutriologo, params: { pacienteId: ID_PACIENTE }, query: { historico: '1' }, body: {} }, b);
  assert.equal(filtros[0].vigente, true);
  assert.equal('vigente' in filtros[1], false);
  assert.ok(a.cuerpo.tiempos.desayuno);
});

/* ---------- 7. pacienteController: eliminar con recordatorio ---------- */
function simularBaseDeDatos(coleccionesConDatos) {
  const consultadas = [];
  const previo = Object.getOwnPropertyDescriptor(mongoose.connection, 'db');
  Object.defineProperty(mongoose.connection, 'db', {
    configurable: true,
    get: () => ({
      collection: (nombre) => ({
        countDocuments: async () => { consultadas.push(nombre); return coleccionesConDatos.includes(nombre) ? 1 : 0; },
      }),
    }),
  });
  guardados.push(() => {
    if (previo) Object.defineProperty(mongoose.connection, 'db', previo); else delete mongoose.connection.db;
  });
  return consultadas;
}

test('eliminarPaciente: con recordatorio de 24 h → 409 y no borra', async () => {
  const consultadas = simularBaseDeDatos(['recordatorios24h']);
  const Paciente = require('../src/Models/Paciente');
  let borrado = false;
  simular(Paciente, 'findByIdAndDelete', async () => { borrado = true; return null; });
  const r = await llamar(pacienteController.eliminarPaciente, reqDe(usuarios.superusuario, {}, { id: ID_PACIENTE }));
  assert.equal(r.codigo, 409);
  assert.ok(consultadas.includes('recordatorios24h'), 'revisa la colección recordatorios24h');
  assert.equal(borrado, false);
});

test('eliminarPaciente: sin permiso de administración → 403', async () => {
  simularBaseDeDatos(['recordatorios24h']);
  const r = await llamar(pacienteController.eliminarPaciente, reqDe(usuarios.nutriologo, {}, { id: ID_PACIENTE }));
  assert.equal(r.codigo, 403);
});

/* ---------- ruta de versiones ---------- */
test('Ruta GET /api/recordatorios/:id/versiones lleva un middleware de permiso antes del controlador', () => {
  const { recordatorios } = require('../src/Routes/expedienteRoutes');
  const capa = recordatorios.stack.find((l) => l.route && l.route.path === '/:id/versiones' && l.route.methods.get);
  assert.ok(capa, 'existe la ruta');
  const pila = capa.route.stack.map((l) => l.handle);
  assert.equal(pila.length, 2, 'permiso + controlador');
  assert.equal(pila[1], controlador.versiones);
  assert.notEqual(pila[0], controlador.versiones);
});

test('Ruta versiones: exigirPermiso("clinico:leer") rechaza con 403 a quien no lo tiene', async () => {
  const { recordatorios } = require('../src/Routes/expedienteRoutes');
  const capa = recordatorios.stack.find((l) => l.route && l.route.path === '/:id/versiones');
  const permiso = capa.route.stack[0].handle;
  const r = res();
  let siguio = false;
  await permiso({ usuario: usuarios.recepcion, params: {}, body: {} }, r, () => { siguio = true; });
  assert.equal(r.codigo, 403);
  assert.equal(siguio, false);
});
