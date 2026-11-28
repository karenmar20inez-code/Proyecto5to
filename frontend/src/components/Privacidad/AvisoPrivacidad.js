import { useState } from 'react';
import Modal from '../ui/Modal';
import { MARCA } from '../../config/marca';
import './Privacidad.css';

/**
 * Aviso de privacidad integral (estructura de la Ley Federal de Protección de Datos Personales
 * en Posesión de los Particulares). Los datos del responsable se configuran en config/marca.js.
 */
export function TextoAvisoPrivacidad() {
  const { responsable, domicilio, correo, actualizado } = MARCA.privacidad;
  const contacto = [`WhatsApp ${MARCA.whatsappVisible}`, correo && `correo ${correo}`].filter(Boolean).join(' o ');
  return (
    <div className="aviso-privacidad">
      <p className="campo__ayuda">Última actualización: {actualizado}.</p>

      <h3>1. Responsable</h3>
      <p>{responsable}{domicilio ? `, con domicilio en ${domicilio},` : ''} es responsable del tratamiento de tus datos personales. Puedes contactarnos por {contacto}.</p>

      <h3>2. Datos que recabamos</h3>
      <ul>
        <li><strong>Identificación y contacto:</strong> nombre, fecha de nacimiento, sexo, correo electrónico y teléfono.</li>
        <li><strong>Datos de salud (sensibles):</strong> antecedentes, alergias e intolerancias, diagnósticos, mediciones, resultados de laboratorio, notas de consulta, planes y preferencias alimentarias.</li>
        <li><strong>Datos de la cuenta:</strong> correo, contraseña (se guarda cifrada de forma irreversible) y registro de accesos y acciones (fecha y dirección IP) para seguridad.</li>
      </ul>

      <h3>3. Para qué los usamos</h3>
      <ul>
        <li>Brindarte atención nutricional y dar seguimiento a tu tratamiento.</li>
        <li>Integrar y resguardar tu expediente clínico conforme a la NOM-004-SSA3-2012.</li>
        <li>Agendar y administrar tus citas.</li>
        <li>Elaborar planes alimentarios, siempre revisados por un profesional.</li>
        <li>Proteger tu cuenta y llevar la bitácora de seguridad y auditoría.</li>
      </ul>
      <p>No usamos tus datos para publicidad ni los vendemos.</p>

      <h3>4. Datos sensibles</h3>
      <p>Tus datos de salud solo se tratan con tu consentimiento expreso. Se guardan con cifrado y solo los ve el personal autorizado que te atiende, según su rol.</p>

      <h3>5. Transferencias</h3>
      <p>No transferimos tus datos a terceros, salvo cuando lo exija una autoridad competente o lo permita la ley. Los servicios de alojamiento en la nube que usamos solo guardan la información por nuestra cuenta y no pueden usarla para otros fines.</p>

      <h3>6. Conservación</h3>
      <p>El expediente clínico se conserva al menos cinco años, como lo establece la NOM-004. Los pacientes con información clínica no se borran: se dan de baja.</p>

      <h3>7. Tus derechos (ARCO) y revocación del consentimiento</h3>
      <p>Puedes solicitar el Acceso, Rectificación, Cancelación u Oposición de tus datos, o revocar tu consentimiento, escribiendo por {contacto}. Indica tu nombre, un medio para responderte y lo que solicitas; te pediremos acreditar tu identidad. Responderemos en un máximo de 20 días hábiles. Si consideras que tu derecho no fue atendido, puedes acudir ante la autoridad de protección de datos personales.</p>

      <h3>8. Cookies y almacenamiento en tu navegador</h3>
      <p>{MARCA.nombre} no usa cookies de rastreo ni de publicidad. Solo guarda en tu navegador lo indispensable para funcionar: tu sesión (se borra al cerrar la pestaña) y preferencias de la interfaz, como el modo claro u oscuro. La tipografía se descarga de Google Fonts. Los enlaces a WhatsApp e Instagram te llevan a esos servicios, que tienen sus propias políticas de privacidad.</p>

      <h3>9. Cambios a este aviso</h3>
      <p>Cualquier cambio se publicará en este mismo aviso dentro de la aplicación, con su fecha de actualización.</p>
    </div>
  );
}

/** Enlace que abre el aviso de privacidad en una ventana (sirve con o sin sesión) */
function EnlaceAvisoPrivacidad({ className = 'boton boton--fantasma boton--chico', children = 'Aviso de privacidad' }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>{children}</button>
      <Modal abierto={abierto} titulo="Aviso de privacidad" descripcion={MARCA.nombreCompleto} onCerrar={() => setAbierto(false)} ancho={720}>
        <TextoAvisoPrivacidad />
        <div className="formulario-acciones">
          <button type="button" className="boton boton--primario" onClick={() => setAbierto(false)}>Entendido</button>
        </div>
      </Modal>
    </>
  );
}

export default EnlaceAvisoPrivacidad;
