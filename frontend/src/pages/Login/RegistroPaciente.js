import { useState } from 'react';
import { UserPlus, ArrowLeft, CheckCircle2, LogIn, Stethoscope } from 'lucide-react';
import { authApi } from '../../services/api';
import EnlaceAvisoPrivacidad from '../../components/Privacidad/AvisoPrivacidad';

const VACIO = { nombre: '', fechaNacimiento: '', correo: '', telefono: '', contrasena: '', confirmacion: '', mensaje: '', aceptaPrivacidad: false };
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^[0-9+()\-\s]{7,20}$/;
const EDAD_MINIMA = 18; // NUTRIONIX no es para menores de edad

/** Fecha (AAAA-MM-DD) en que hoy cumple 18 años alguien: la más reciente permitida */
const fechaMaxima = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - EDAD_MINIMA);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Mismas reglas que el servidor (el servidor vuelve a validar todo) */
function validar(f) {
  const e = {};
  if (f.nombre.trim().length < 3) e.nombre = 'Escribe tu nombre completo';
  if (!f.fechaNacimiento) e.fechaNacimiento = 'Indica tu fecha de nacimiento';
  else if (f.fechaNacimiento > fechaMaxima()) e.fechaNacimiento = 'NUTRIONIX es solo para personas mayores de 18 años';
  if (!CORREO.test(f.correo.trim())) e.correo = 'El correo electrónico no es válido';
  if (!TELEFONO.test(f.telefono.trim())) e.telefono = 'Teléfono no válido (7 a 20 caracteres: números, espacios, +, ( ) o -)';
  if (f.contrasena.length < 10 || !/[a-záéíóúñ]/i.test(f.contrasena) || !/\d/.test(f.contrasena)) e.contrasena = 'Mínimo 10 caracteres con letras y números';
  if (f.contrasena !== f.confirmacion) e.confirmacion = 'Las contraseñas no coinciden';
  if (!f.aceptaPrivacidad) e.aceptaPrivacidad = 'Debes aceptar el aviso de privacidad';
  return e;
}

/**
 * Registro autónomo para PACIENTES: la cuenta queda activa de inmediato (sin aprobación) y el servidor
 * le asigna un nutriólogo. El rol lo fija el servidor; este formulario no lo envía.
 * El personal (nutriólogos, administrativos, docentes) recibe su cuenta del administrador.
 */
function RegistroPaciente({ onVolver, onEntrar }) {
  const [f, setF] = useState(VACIO);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [creada, setCreada] = useState(null);
  const [entrando, setEntrando] = useState(false);

  const cambiar = (campo, valor) => {
    setF((x) => ({ ...x, [campo]: valor }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: '' }));
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    const locales = validar(f);
    setErrores(locales);
    if (Object.keys(locales).length) return;
    setEnviando(true);
    try {
      const r = await authApi.registrarPaciente({
        nombre: f.nombre.trim(), fechaNacimiento: f.fechaNacimiento, correo: f.correo.trim(), telefono: f.telefono.trim(),
        contrasena: f.contrasena, confirmacion: f.confirmacion, mensaje: f.mensaje.trim(), aceptaPrivacidad: true,
      });
      setCreada(r);
    } catch (err) {
      setError(err.message);
      setErrores(err.errores || {});
    } finally {
      setEnviando(false);
    }
  };

  const entrar = async () => {
    setEntrando(true); setError('');
    try {
      await onEntrar(creada.correo, f.contrasena);
    } catch (err) {
      setError(err.message);
      setEntrando(false);
    }
  };

  const errorDe = (c) => (errores[c] ? <small className="campo__error">{errores[c]}</small> : null);

  if (creada) {
    return (
      <div className="login__enviada" role="status">
        <CheckCircle2 aria-hidden="true" />
        <h2>¡Bienvenido(a) a NUTRIONIX!</h2>
        <p>{creada.mensaje}</p>
        {creada.nutriologo?.nombre && (
          <p className="login__nutriologo">
            <Stethoscope aria-hidden="true" /> Tu nutriólogo asignado: <strong>{creada.nutriologo.nombre}</strong>
          </p>
        )}
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <button type="button" className="boton boton--primario login__boton" onClick={entrar} disabled={entrando}>
          <LogIn aria-hidden="true" /> {entrando ? 'Entrando…' : 'Entrar a mi espacio'}
        </button>
        <button type="button" className="boton boton--fantasma login__boton" onClick={onVolver}>
          <ArrowLeft aria-hidden="true" /> Volver a iniciar sesión
        </button>
      </div>
    );
  }

  return (
    <form className="login__formulario" onSubmit={enviar} noValidate>
      <h2 className="login__subtitulo">Crear cuenta</h2>
      <p className="campo__ayuda" style={{ marginTop: -8 }}>
        Registro exclusivo para pacientes <strong>mayores de 18 años</strong>. Tu cuenta queda lista al instante y se te asigna un nutriólogo.
      </p>
      <div className="campo">
        <label htmlFor="reg-nombre">Nombre completo *</label>
        <input id="reg-nombre" value={f.nombre} required minLength={3} maxLength={120} autoComplete="name" onChange={(e) => cambiar('nombre', e.target.value)} autoFocus />
        {errorDe('nombre')}
      </div>
      <div className="campo">
        <label htmlFor="reg-nacimiento">Fecha de nacimiento *</label>
        <input id="reg-nacimiento" type="date" value={f.fechaNacimiento} required min="1900-01-01" max={fechaMaxima()} autoComplete="bday"
          aria-describedby="reg-nacimiento-ayuda" onChange={(e) => cambiar('fechaNacimiento', e.target.value)} />
        <span className="campo__ayuda" id="reg-nacimiento-ayuda">NUTRIONIX no es para menores de edad.</span>
        {errorDe('fechaNacimiento')}
      </div>
      <div className="campo">
        <label htmlFor="reg-correo">Correo electrónico *</label>
        <input id="reg-correo" type="email" value={f.correo} required maxLength={254} autoComplete="email" onChange={(e) => cambiar('correo', e.target.value)} />
        {errorDe('correo')}
      </div>
      <div className="campo">
        <label htmlFor="reg-tel">Teléfono *</label>
        <input id="reg-tel" type="tel" value={f.telefono} required autoComplete="tel" maxLength={20} onChange={(e) => cambiar('telefono', e.target.value)} />
        {errorDe('telefono')}
      </div>
      <div className="campo">
        <label htmlFor="reg-pass">Contraseña *</label>
        <input id="reg-pass" type="password" value={f.contrasena} required minLength={10} autoComplete="new-password" onChange={(e) => cambiar('contrasena', e.target.value)} />
        <span className="campo__ayuda">Mínimo 10 caracteres con letras y números.</span>
        {errorDe('contrasena')}
      </div>
      <div className="campo">
        <label htmlFor="reg-pass2">Confirma la contraseña *</label>
        <input id="reg-pass2" type="password" value={f.confirmacion} required autoComplete="new-password" onChange={(e) => cambiar('confirmacion', e.target.value)} />
        {errorDe('confirmacion')}
      </div>
      <div className="campo">
        <label htmlFor="reg-msg">Mensaje para el consultorio (opcional)</label>
        <input id="reg-msg" value={f.mensaje} maxLength={500} placeholder="Ej. Me gustaría mejorar mi alimentación" onChange={(e) => cambiar('mensaje', e.target.value)} />
        {errorDe('mensaje')}
      </div>
      <div className="campo login__consentimiento">
        <label className="login__consentimiento-etiqueta">
          <input type="checkbox" required checked={f.aceptaPrivacidad} onChange={(e) => cambiar('aceptaPrivacidad', e.target.checked)} />
          <span>He leído el aviso de privacidad y doy mi consentimiento expreso para el tratamiento de mis datos personales, incluidos los de salud. *</span>
        </label>
        <EnlaceAvisoPrivacidad>Leer el aviso de privacidad</EnlaceAvisoPrivacidad>
        {errorDe('aceptaPrivacidad')}
      </div>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      <button className="boton boton--primario login__boton" type="submit" disabled={enviando || !f.aceptaPrivacidad}>
        <UserPlus aria-hidden="true" /> {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
      </button>
      <button type="button" className="boton boton--fantasma login__boton" onClick={onVolver}>
        <ArrowLeft aria-hidden="true" /> Ya tengo cuenta
      </button>
    </form>
  );
}

export default RegistroPaciente;
