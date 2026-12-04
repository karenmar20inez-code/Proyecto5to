import { useAuth } from '../../context/AuthContext';

/* Manual de usuario en PDF (frontend/public/manual). No contiene datos reales: sus pantallas usan datos ficticios.
   Los pacientes reciben la guía de su espacio personal; el personal, el manual completo (con la Parte II clínica).
   La elección del archivo es solo de contenido, no de acceso. */
const MANUALES = {
  paciente: { archivo: 'GUIA_DEL_PACIENTE_NUTRIONIX.pdf', titulo: 'Guía del paciente (PDF)' },
  personal: { archivo: 'MANUAL_DE_USUARIO_NUTRIONIX.pdf', titulo: 'Manual de usuario (PDF)' },
};

export function manualDe(usuario) {
  const m = usuario?.rol === 'paciente' ? MANUALES.paciente : MANUALES.personal;
  return { ...m, url: `${process.env.PUBLIC_URL || ''}/manual/${m.archivo}` };
}

/* Enlace que abre el manual en una pestaña nueva */
function EnlaceManual({ className, children = 'Manual de usuario', onClick, ...resto }) {
  const { usuario } = useAuth();
  const { url, titulo } = manualDe(usuario);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className} title={titulo} onClick={onClick} {...resto}>
      {children}
    </a>
  );
}

export default EnlaceManual;
