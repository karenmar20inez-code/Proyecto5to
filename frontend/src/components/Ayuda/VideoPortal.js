import { useState } from 'react';
import Modal from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import './Ayuda.css';

/* Videos de ayuda (frontend/public/manual). Usan datos ficticios.
   Pacientes: recorrido de su portal. Personal: recorrido clínico (igual que el manual en PDF).
   Superusuario: ambos, para revisar lo que ve cada tipo de cuenta.
   La elección es solo de contenido, no de acceso: los archivos son públicos, como los manuales. */
const VIDEOS = {
  personal: {
    archivo: 'VIDEO_MANUAL_PERSONAL_NUTRIONIX.mp4',
    etiqueta: 'Video manual nutriólogo',
    titulo: 'Video: recorrido por NUTRIONIX',
    descripcion: 'Recorrido de 3 minutos por las funciones del personal clínico, con subtítulos.',
  },
  paciente: {
    archivo: 'VIDEO_PORTAL_PACIENTE_NUTRIONIX.mp4',
    etiqueta: 'Video manual paciente',
    titulo: 'Video: cómo usar tu portal',
    descripcion: 'Recorrido de 2 minutos por Mi espacio, con subtítulos.',
  },
};

const url = (archivo) => `${process.env.PUBLIC_URL || ''}/manual/${archivo}`;

/** Videos que corresponden a la cuenta: [{ clave, etiqueta, titulo, descripcion, url }] */
export function videosDe(usuario) {
  if (!usuario) return [];
  const claves = usuario.rol === 'paciente' ? ['paciente']
    : usuario.rol === 'superusuario' ? ['personal', 'paciente']
      : ['personal'];
  return claves.map((clave) => ({ clave, ...VIDEOS[clave], url: url(VIDEOS[clave].archivo) }));
}

/* Ventana con el reproductor. `clave`: 'personal' | 'paciente' | null (cerrada). El video solo se descarga al abrirla. */
export function ModalVideoPortal({ clave, onCerrar }) {
  const v = clave ? VIDEOS[clave] : null;
  if (!v) return null;
  const src = url(v.archivo);
  return (
    <Modal abierto titulo={v.titulo} descripcion={v.descripcion} onCerrar={onCerrar} ancho={880}>
      <video key={clave} className="video-ayuda" src={src} controls autoPlay playsInline preload="metadata">
        Tu navegador no puede reproducir el video. <a href={src} target="_blank" rel="noopener noreferrer">Ábrelo aquí</a>.
      </video>
      <p className="campo__ayuda">
        Las pantallas usan datos de ejemplo. Si prefieres leer, abre «Manual de usuario» en el menú.{' '}
        <a href={src} target="_blank" rel="noopener noreferrer">Ver el video en otra pestaña</a>.
      </p>
      <div className="formulario-acciones">
        <button type="button" className="boton boton--primario" onClick={onCerrar}>Cerrar</button>
      </div>
    </Modal>
  );
}

/* Un botón por video, con su propia ventana (menú lateral) */
function EnlaceVideoPortal({ className }) {
  const { usuario } = useAuth();
  const [abierto, setAbierto] = useState(null);
  return (
    <>
      {videosDe(usuario).map((v) => (
        <button key={v.clave} type="button" className={className} onClick={() => setAbierto(v.clave)}>{v.etiqueta}</button>
      ))}
      <ModalVideoPortal clave={abierto} onCerrar={() => setAbierto(null)} />
    </>
  );
}

export default EnlaceVideoPortal;
