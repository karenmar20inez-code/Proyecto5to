/**
 * Agrega la regla de alerta «Pérdida respecto al peso habitual» (PESO-HABITUAL) a una instalación
 * que ya tiene reglas. Las instalaciones nuevas la reciben con la siembra normal.
 * Segura e idempotente: solo INSERTA la regla si no existe; no modifica ni borra ninguna otra,
 * y la regla llega DESACTIVADA (el administrador la activa y ajusta su umbral).
 *
 *   npm run agregar-regla-peso-habitual               → simulación (no guarda nada)
 *   npm run agregar-regla-peso-habitual -- --simular  → simulación explícita
 *   npm run agregar-regla-peso-habitual -- --aplicar  → inserta la regla
 *
 * El alta queda en la bitácora de auditoría. Se recomienda `npm run respaldo` antes.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const mongoose = require('mongoose');
const { AlertaRegla } = require('../src/Models/Alerta');
const Auditoria = require('../src/Models/Auditoria');
const { REGLAS_POR_OMISION } = require('../src/Services/clinica/reglasAlerta');

const CODIGO = 'PESO-HABITUAL';

(async () => {
  const aplicar = process.argv.includes('--aplicar') && !process.argv.includes('--simular');
  const regla = REGLAS_POR_OMISION.find((r) => r.codigo === CODIGO);
  if (!regla) throw new Error(`No existe la regla ${CODIGO} en REGLAS_POR_OMISION`);

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  console.log(`Base: ${mongoose.connection.name} · modo: ${aplicar ? 'APLICAR' : 'simulación (usa --aplicar para guardar)'}`);

  const existente = await AlertaRegla.findOne({ codigo: CODIGO }).select('codigo activa').lean();
  if (existente) {
    console.log(`La regla ${CODIGO} ya existe (activa: ${existente.activa}). No se cambia nada.`);
  } else if (!aplicar) {
    console.log(`Se agregaría la regla ${CODIGO} «${regla.nombre}», desactivada, con umbral ${regla.parametros.porcentaje} %.`);
  } else {
    const creada = await AlertaRegla.create({ ...regla, activa: false, actualizadoPor: 'Script agregar-regla-peso-habitual' });
    await Auditoria.create({
      accion: 'crear', entidad: 'AlertaRegla', entidadId: creada._id, campos: ['codigo', 'tipo', 'parametros', 'activa'],
      responsable: 'Alta de regla PESO-HABITUAL (script)', rol: 'sistema',
    });
    console.log(`Regla ${CODIGO} agregada, desactivada.`);
  }
  await mongoose.disconnect();
})().catch((e) => { console.log('Error:', e.message.split('mongodb')[0]); process.exitCode = 1; });
