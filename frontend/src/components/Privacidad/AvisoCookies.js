import { useState } from 'react';
import { Cookie } from 'lucide-react';
import EnlaceAvisoPrivacidad from './AvisoPrivacidad';
import './Privacidad.css';

const CLAVE = 'nutriva:aviso-cookies';
const yaVisto = () => { try { return window.localStorage.getItem(CLAVE) === '1'; } catch { return false; } };

/**
 * Aviso informativo de cookies (la primera vez). La aplicación no usa cookies de rastreo:
 * solo almacenamiento técnico indispensable, por eso basta con informar y no hay opciones que aceptar o rechazar.
 */
function AvisoCookies() {
  const [visible, setVisible] = useState(() => !yaVisto());
  if (!visible) return null;
  const cerrar = () => { try { window.localStorage.setItem(CLAVE, '1'); } catch { /* sin almacenamiento */ } setVisible(false); };
  return (
    <div className="aviso-cookies no-imprimir" role="region" aria-label="Aviso de cookies">
      <Cookie aria-hidden="true" className="aviso-cookies__icono" />
      <p>
        Usamos solo almacenamiento técnico indispensable (tu sesión y tus preferencias de la interfaz).
        No usamos cookies de rastreo ni de publicidad.
      </p>
      <div className="aviso-cookies__acciones">
        <EnlaceAvisoPrivacidad className="boton boton--fantasma boton--chico">Aviso de privacidad</EnlaceAvisoPrivacidad>
        <button type="button" className="boton boton--primario boton--chico" onClick={cerrar}>Entendido</button>
      </div>
    </div>
  );
}

export default AvisoCookies;
