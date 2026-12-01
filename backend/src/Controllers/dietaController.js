const Dieta = require('../Models/Dieta');
const DIETAS_BASE = require('../data/dietas-base.json');
const { controlador, tomarCampos, ErrorHttp } = require('../Services/http');
const { registrarAuditoria } = require('../Services/auditoria');

/* El frontend identifica cada dieta por `id` (= clave) */
const aCliente = (d) => ({ ...d, id: d.clave });

/** Convierte un nombre en clave: "Dieta semana 3" → "dieta-semana-3" */
function claveDesdeNombre(nombre = '') {
  return String(nombre).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'dieta';
}

/* Las dietas que antes vivían en el código del frontend se cargan una vez.
   $setOnInsert no sobrescribe una dieta ya editada en la base. */
let sembrado = null;
function sembrarBase() {
  if (!sembrado) {
    sembrado = Promise.all(DIETAS_BASE.map((d) => Dieta.updateOne(
      { clave: d.clave }, { $setOnInsert: { ...d, creadoPor: 'Catálogo inicial' } }, { upsert: true }
    ))).then(completarDiasVacios).catch((error) => { sembrado = null; throw error; });
  }
  return sembrado;
}

/* Las dietas del catálogo inicial cubren toda la semana. En la base solo se llenan los días (o comidas)
   que siguen VACÍOS con el contenido del catálogo; nunca se sobrescribe lo que el personal editó. */
async function completarDiasVacios() {
  for (const base of DIETAS_BASE) {
    // eslint-disable-next-line no-await-in-loop
    const dieta = await Dieta.findOne({ clave: base.clave });
    if (!dieta) continue; // eslint-disable-line no-continue
    let cambios = false;
    dieta.dias.forEach((dia) => {
      const delCatalogo = base.dias.find((b) => b.dia === dia.dia);
      if (!delCatalogo) return;
      if (!dia.comidas.length && delCatalogo.comidas.length) {
        dia.comidas = delCatalogo.comidas;
        dia.pendiente = undefined;
        cambios = true;
        return;
      }
      dia.comidas.forEach((c) => {
        const llena = !c.platillo && delCatalogo.comidas.find((b) => b.tiempo === c.tiempo && b.platillo);
        if (llena) { c.platillo = llena.platillo; c.ingredientes = llena.ingredientes; c.pendiente = undefined; cambios = true; }
      });
    });
    if (cambios) {
      dieta.actualizadoPor = 'Catálogo inicial (semana completa)';
      await dieta.save(); // eslint-disable-line no-await-in-loop
    }
  }
}

// GET /api/dietas?archivadas=1
const listar = controlador(async (req, res) => {
  await sembrarBase();
  const filtro = req.query.archivadas === '1' ? {} : { activa: true };
  const dietas = await Dieta.find(filtro).sort({ activa: -1, inicio: -1, nombre: 1 }).lean();
  res.json(dietas.map(aCliente));
});

// GET /api/dietas/:clave
const obtener = controlador(async (req, res) => {
  await sembrarBase();
  const dieta = await Dieta.findOne({ clave: String(req.params.clave).toLowerCase() }).lean();
  if (!dieta) throw new ErrorHttp(404, 'Dieta no encontrada');
  res.json(aCliente(dieta));
});

const CAMPOS = ['nombre', 'inicio', 'fin', 'nota', 'dias'];

/* Seguridad de la asignación automática: una comida conserva su vínculo con el platillo del catálogo
   (`platilloClave`) solo si sigue siendo ese platillo (mismo nombre y mismos alimentos). Si el personal la
   edita, el vínculo se quita y la dieta deja de asignarse automáticamente (no se puede verificar contra alergias). */
const PLATILLOS_BASE = require('../data/platillos-base.json');
const normalizarTexto = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const firma = (nombre, ingredientes = []) => `${normalizarTexto(nombre)}|${ingredientes.map((i) => normalizarTexto(i.alimento)).sort().join(',')}`;
async function verificarVinculos(dias) {
  if (!Array.isArray(dias)) return dias;
  const Platillo = require('../Models/Platillo'); // eslint-disable-line global-require
  const catalogo = new Map(PLATILLOS_BASE.map((p) => [p.clave, p]));
  (await Platillo.find({}).select('clave nombre ingredientes').lean()).forEach((p) => catalogo.set(p.clave, p));
  return dias.map((d) => ({
    ...d,
    comidas: (d.comidas || []).map((c) => {
      const p = c.platilloClave && catalogo.get(String(c.platilloClave).toLowerCase());
      if (!c.platilloClave || (p && firma(p.nombre, p.ingredientes) === firma(c.platillo, c.ingredientes))) return c;
      const { platilloClave, ...resto } = c; // eslint-disable-line no-unused-vars
      return resto;
    }),
  }));
}

// POST /api/dietas
const crear = controlador(async (req, res) => {
  const datos = tomarCampos(req.body, CAMPOS);
  if (datos.dias) datos.dias = await verificarVinculos(datos.dias);
  const base = claveDesdeNombre(datos.nombre);
  let clave = base;
  for (let n = 2; await Dieta.exists({ clave }); n += 1) clave = `${base}-${n}`;
  const dieta = await Dieta.create({ ...datos, clave, creadoPor: req.usuario?.nombre });
  registrarAuditoria(req, { accion: 'crear', entidad: 'Dieta', entidadId: dieta._id, campos: Object.keys(datos) });
  res.status(201).json(aCliente(dieta.toObject()));
});

// PUT /api/dietas/:clave   (la clave no cambia; `activa: false` archiva)
const actualizar = controlador(async (req, res) => {
  const dieta = await Dieta.findOne({ clave: String(req.params.clave).toLowerCase() });
  if (!dieta) throw new ErrorHttp(404, 'Dieta no encontrada');
  const cambios = tomarCampos(req.body, [...CAMPOS, 'activa']);
  if (req.body?.nota === '') cambios.nota = ''; // permite borrar la nota
  if (cambios.dias) cambios.dias = await verificarVinculos(cambios.dias);
  dieta.set({ ...cambios, actualizadoPor: req.usuario?.nombre });
  await dieta.save();
  registrarAuditoria(req, {
    accion: cambios.activa === false ? 'anular' : 'actualizar', entidad: 'Dieta', entidadId: dieta._id, campos: Object.keys(cambios),
  });
  res.json(aCliente(dieta.toObject()));
});

module.exports = { listar, obtener, crear, actualizar, claveDesdeNombre, sembrarBase };
