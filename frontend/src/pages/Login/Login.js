import { useState } from 'react';
import { Eye, EyeOff, LogIn, MessageCircle, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { MARCA } from '../../config/marca';
import LogoNutriva from '../../components/Marca/LogoNutriva';
import SelectorTema from '../../components/Tema/SelectorTema';
import EnlaceAvisoPrivacidad from '../../components/Privacidad/AvisoPrivacidad';
import IconoInstagram from '../../components/Marca/IconoInstagram';
import IconoWhatsApp from '../../components/Marca/IconoWhatsApp';
import RegistroPaciente from './RegistroPaciente';
import './Login.css';

function Login() {
  const { iniciar, aviso } = useAuth();
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [verContrasena, setVerContrasena] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [solicitando, setSolicitando] = useState(false); // formulario «Crear cuenta» (pacientes)

  const enviar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      await iniciar(correo, contrasena);
    } catch (err) {
      setError(err.message);
      setContrasena('');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="login" style={{ '--login-fondo': `url(${MARCA.ilustracion})` }}>
      <SelectorTema className="login__tema" />
      <section className="login__tarjeta" aria-labelledby="titulo-login">
        {/* Jerarquía de marca: nombre (protagonista) → eslogan → descriptor */}
        <div className="login__marca">
          <LogoNutriva tamano={60} className="login__logo" />
          <div className="login__identidad">
            <h1 id="titulo-login">{MARCA.nombre}</h1>
            <p className="login__eslogan">{MARCA.eslogan}</p>
            <p className="login__descriptor">{MARCA.descriptor}</p>
          </div>
        </div>

        {aviso && !solicitando && <p className="aviso" role="status">{aviso}</p>}

        {solicitando ? <RegistroPaciente onVolver={() => setSolicitando(false)} onEntrar={iniciar} /> : (
        <>
        <form className="login__formulario" onSubmit={enviar} noValidate>
          <div className="campo">
            <label htmlFor="login-correo">Correo electrónico</label>
            <input id="login-correo" type="email" autoComplete="username" value={correo}
              onChange={(e) => setCorreo(e.target.value)} required autoFocus />
          </div>
          <div className="campo">
            <label htmlFor="login-contrasena">Contraseña</label>
            <div className="login__contrasena">
              <input id="login-contrasena" type={verContrasena ? 'text' : 'password'} autoComplete="current-password" value={contrasena}
                onChange={(e) => setContrasena(e.target.value)} required />
              <button type="button" className="login__ver" onClick={() => setVerContrasena((v) => !v)}
                aria-controls="login-contrasena" aria-pressed={verContrasena}
                aria-label={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                title={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                {verContrasena ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
          </div>
          {error && <p className="aviso aviso--error" role="alert">{error}</p>}
          <button className="boton boton--primario login__boton" type="submit" disabled={enviando || !correo || !contrasena}>
            <LogIn aria-hidden="true" /> {enviando ? 'Verificando…' : 'Iniciar sesión'}
          </button>
        </form>
        <p className="login__registro">
          ¿Eres paciente y no tienes cuenta?{' '}
          <button type="button" className="boton boton--fantasma boton--chico" onClick={() => { setError(''); setSolicitando(true); }}>
            <UserPlus aria-hidden="true" /> Crear cuenta
          </button>
        </p>
        {/* Agendar cita sin iniciar sesión: abre el chat de WhatsApp de la clínica con un mensaje corto */}
        <a className="boton boton--secundario login__boton login__whatsapp" target="_blank" rel="noopener noreferrer"
          href={`https://wa.me/${MARCA.whatsapp}?text=${encodeURIComponent(`Hola, quiero agendar una cita en ${MARCA.nombre}.`)}`}>
          <MessageCircle aria-hidden="true" /> Agendar cita por WhatsApp
        </a>
        </>
        )}

        <p className="login__pie">
          <ShieldCheck aria-hidden="true" /> Acceso restringido a personal autorizado. Las acciones quedan registradas en la bitácora de auditoría.
        </p>
        <div className="login__legal">
          <EnlaceAvisoPrivacidad />
          <span className="login__contacto">
            Contáctanos
            <a className="login__red login__red--whatsapp" href={`https://wa.me/${MARCA.whatsapp}?text=${encodeURIComponent(`Hola, quiero agendar una cita en ${MARCA.nombre}.`)}`}
              target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${MARCA.whatsappVisible}`} title={`WhatsApp ${MARCA.whatsappVisible}`}>
              <IconoWhatsApp size={20} aria-hidden="true" />
            </a>
            <a className="login__red login__instagram" href={MARCA.instagram} target="_blank" rel="noopener noreferrer"
              aria-label={`Instagram ${MARCA.instagramUsuario}`} title={`Instagram ${MARCA.instagramUsuario}`}>
              <IconoInstagram size={18} aria-hidden="true" />
            </a>
          </span>
        </div>
      </section>
    </main>
  );
}

export default Login;
