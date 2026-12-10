import { useState } from 'react';
import Modal from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import './Ayuda.css';

/* Video del recorrido por el portal del paciente (frontend/public/manual). Usa datos ficticios.
   Es material de ayuda para cuentas de paciente: se muestra solo a ellas porque su contenido es del
   portal, no por control de acceso (el archivo es público, igual que los manuales en PDF). */
export const VIDEO_PORTAL = `${process.env.PUBLIC_URL || ''}/manual/VIDEO_PORTAL_PACIENTE_NUTRIONIX.mp4`;

export const esPaciente = (usuario) => usuario?.rol === 'paciente';

/* Ventana con el reproductor. El video solo se descarga al abrirla. */
export function ModalVideoPortal({ abierto, onCerrar }) {
  return (
    <Modal abierto={abierto} titulo="Video: cómo usar tu portal" descripcion="Recorrido de 2 minutos por Mi espacio, con subtítulos."
      onCerrar={onCerrar} ancho={880}>
      <video className="video-ayuda" src={VIDEO_PORTAL} controls autoPlay playsInline preload="metadata">
        Tu navegador no puede reproducir el video. <a href={VIDEO_PORTAL} target="_blank" rel="noopener noreferrer">Ábrelo aquí</a>.
      </video>
      <p className="campo__ayuda">
        Las pantallas usan datos de ejemplo. Si prefieres leer, abre «Manual de usuario» en el menú.{' '}
        <a href={VIDEO_PORTAL} target="_blank" rel="noopener noreferrer">Ver el video en otra pestaña</a>.
      </p>
      <div className="formulario-acciones">
        <button type="button" className="boton boton--primario" onClick={onCerrar}>Cerrar</button>
      </div>
    </Modal>
  );
}

/* Botón con su propia ventana (menú lateral). No dibuja nada para el personal. */
function EnlaceVideoPortal({ className, children = 'Video del portal' }) {
  const { usuario } = useAuth();
  const [abierto, setAbierto] = useState(false);
  if (!esPaciente(usuario)) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>{children}</button>
      <ModalVideoPortal abierto={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}

export default EnlaceVideoPortal;
