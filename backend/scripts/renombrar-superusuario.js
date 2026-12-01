/**
 * Actualiza al superusuario principal: nombre «María López» → «Lisette Correa» y, si se indica,
 * su correo de inicio de sesión. Segura e idempotente: modifica solo `nombre` (y `correo`) del MISMO registro.
 * Conserva la contraseña, el _id, el rol y los permisos. No crea cuentas ni toca ninguna otra.
 *
 *   npm run renombrar-superusuario                                   → solo MUESTRA lo que cambiaría (simulación)
 *   npm run renombrar-superusuario -- --aplicar                      → aplica el cambio de nombre
 *   npm run renombrar-superusuario -- --nuevo-correo nuevo@correo.com --aplicar
 *                                                                    → además cambia el correo (misma contraseña)
 *   ... -- --correo cuenta@actual.com                                → elige la cuenta si hubiera más de una coincidencia
 *
 * El correo nuevo se escribe al ejecutar el comando (no se guarda en el código). Si cambia el correo se cierran
 * las sesiones abiertas de esa cuenta; entra de nuevo con el correo nuevo y la contraseña de siempre.
 * Se recomienda `npm run respaldo` antes de aplicar. Cada cambio queda en la bitácora de auditoría.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const mongoose = require('mongoose');
const Usuario = require('../src/Models/Usuario');
const Auditoria = require('../src/Models/Auditoria');
const { revocarSesionesDe } = require('../src/Services/seguridad/sesiones');

const NOMBRE_ANTERIOR = 'María López';
const NOMBRE_NUEVO = 'Lisette Correa';
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const ocultar = (correo) => String(correo).replace(/(^.).*(@.*$)/, '$1***$2');
const argumento = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i > -1 ? String(process.argv[i + 1] || '').trim().toLowerCase() : null;
};

(async () => {
  const aplicar = process.argv.includes('--aplicar');
  const correo = argumento('--correo');
  const nuevoCorreo = argumento('--nuevo-correo');
  if (nuevoCorreo !== null && !CORREO_VALIDO.test(nuevoCorreo)) {
    console.log('El correo nuevo no es válido. Ejemplo: --nuevo-correo nombre@dominio.com');
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  console.log(`Base: ${mongoose.connection.name} · modo: ${aplicar ? 'APLICAR' : 'simulación (usa --aplicar para guardar)'}`);

  // La cuenta: el superusuario llamado «María López» o, si ya se renombró, «Lisette Correa»
  const superusuarios = await Usuario.find({ rol: 'superusuario', eliminado: { $ne: true } }).select('nombre correo').lean();
  const esAnterior = (u) => normalizar(u.nombre).includes('maria') && normalizar(u.nombre).includes('lopez');
  const esNuevo = (u) => normalizar(u.nombre) === normalizar(NOMBRE_NUEVO);
  let candidatas = superusuarios.filter((u) => esAnterior(u) || esNuevo(u));
  if (correo) candidatas = candidatas.filter((u) => u.correo === correo);

  console.log(`Superusuarios: ${superusuarios.length} · cuenta de «${NOMBRE_ANTERIOR}» / «${NOMBRE_NUEVO}»: ${candidatas.length}`);
  if (candidatas.length !== 1) {
    if (!candidatas.length) console.log(`No hay ningún superusuario llamado «${NOMBRE_ANTERIOR}» ni «${NOMBRE_NUEVO}». No se cambió nada.`);
    else {
      console.log('Hay más de una cuenta posible; indica cuál con --correo <correo actual>:');
      candidatas.forEach((u) => console.log(`  ${u.nombre} <${ocultar(u.correo)}>`));
      process.exitCode = 1;
    }
    await mongoose.disconnect();
    return;
  }

  const [cuenta] = candidatas;
  const cambios = {};
  if (!esNuevo(cuenta)) cambios.nombre = NOMBRE_NUEVO;
  if (nuevoCorreo && nuevoCorreo !== cuenta.correo) {
    const ocupado = await Usuario.findOne({ correo: nuevoCorreo, _id: { $ne: cuenta._id } }).select('_id').lean();
    if (ocupado) {
      console.log(`El correo ${ocultar(nuevoCorreo)} ya pertenece a otra cuenta. No se cambió nada.`);
      process.exitCode = 1;
      await mongoose.disconnect();
      return;
    }
    cambios.correo = nuevoCorreo;
  }

  if (!Object.keys(cambios).length) {
    console.log(`Nada que cambiar: la cuenta ${ocultar(cuenta.correo)} ya se llama «${NOMBRE_NUEVO}»${nuevoCorreo ? ' y usa ese correo' : ''}.`);
    await mongoose.disconnect();
    return;
  }
  console.log(`  ${cuenta.nombre} <${ocultar(cuenta.correo)}>`);
  if (cambios.nombre) console.log(`    nombre → «${cambios.nombre}»`);
  if (cambios.correo) console.log(`    correo → ${ocultar(cambios.correo)}`);
  console.log('    (mismo registro, misma contraseña y mismos permisos)');

  if (aplicar) {
    await Usuario.updateOne({ _id: cuenta._id, rol: 'superusuario' }, { $set: cambios });
    if (cambios.correo) await revocarSesionesDe(cuenta._id); // como al cambiar el correo desde Administración
    await Auditoria.create({
      accion: 'actualizar', entidad: 'Usuario', entidadId: cuenta._id, campos: Object.keys(cambios),
      responsable: 'Actualización del superusuario principal (script)', rol: 'sistema',
    });
    console.log(cambios.correo
      ? 'Listo. Inicia sesión con el correo nuevo y tu contraseña de siempre.'
      : 'Nombre actualizado. Cierra sesión y vuelve a entrar para verlo en la barra superior.');
  }
  await mongoose.disconnect();
})().catch((e) => { console.log('Error:', e.message.split('mongodb')[0]); process.exitCode = 1; });
