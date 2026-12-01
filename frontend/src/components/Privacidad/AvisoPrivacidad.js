import { useState } from 'react';
import Modal from '../ui/Modal';
import { MARCA } from '../../config/marca';
import './Privacidad.css';

/**
 * Aviso de privacidad integral conforme a la legislación mexicana vigente en 2025–2026:
 * artículos 6 y 16 constitucionales, Ley Federal de Protección de Datos Personales en Posesión de los
 * Particulares (DOF 20-03-2025), Ley General de Salud, NOM-004-SSA3-2012 y NOM-024-SSA3-2012.
 * El INAI se extinguió en 2025; la autoridad para particulares es la Secretaría Anticorrupción y Buen Gobierno.
 * Los datos del responsable (domicilio y correo) se configuran en config/marca.js → privacidad.
 * Debe revisarlo un abogado antes de considerarlo definitivo.
 */
export function TextoAvisoPrivacidad() {
  const { responsable, domicilio, correo, actualizado } = MARCA.privacidad;
  // Medio de contacto del responsable (configúralo en config/marca.js → privacidad.correo)
  const contacto = correo ? `el correo ${correo}` : 'medio de tu consultorio o de tu nutriólogo';
  return (
    <div className="aviso-privacidad">
      <p className="campo__ayuda">Última actualización: {actualizado}.</p>
      <p>
        En {MARCA.nombre} protegemos tus datos personales y de salud. Este aviso explica qué datos recabamos, para qué los
        usamos, cómo los protegemos (con cifrado AES-256) y cómo puedes ejercer tus derechos, conforme al artículo 16 de la
        Constitución y a las leyes mexicanas vigentes.
      </p>

      <h3>1. Responsable</h3>
      <p>
        {responsable}{domicilio ? `, con domicilio en ${domicilio},` : ''} es responsable del tratamiento de tus datos
        personales en la plataforma digital {MARCA.nombre}. Puedes contactarnos por {contacto}.
      </p>

      <h3>2. Fundamento legal</h3>
      <ul>
        <li><strong>Constitución, artículo 16, párrafo segundo:</strong> toda persona tiene derecho a la protección de sus datos personales y al acceso, rectificación, cancelación y oposición (ARCO). El artículo 6 protege la información de la vida privada.</li>
        <li><strong>Ley Federal de Protección de Datos Personales en Posesión de los Particulares</strong> (publicada en el DOF el 20 de marzo de 2025): principios, consentimiento, aviso de privacidad, derechos ARCO, transferencias y medidas de seguridad. Su reglamento anterior aplica en lo que no la contradiga.</li>
        <li><strong>Ley General de Salud:</strong> confidencialidad de la información de quienes reciben servicios de salud.</li>
        <li><strong>NOM-004-SSA3-2012, del expediente clínico:</strong> integración, confidencialidad y conservación del expediente.</li>
        <li><strong>NOM-024-SSA3-2012, sistemas de registro electrónico para la salud:</strong> seguridad, integridad y trazabilidad de la información clínica electrónica.</li>
      </ul>

      <h3>3. Datos que recabamos</h3>
      <ul>
        <li><strong>Identificación y contacto:</strong> nombre, fecha de nacimiento, sexo, correo electrónico, teléfono y, en su caso, domicilio y contacto de emergencia.</li>
        <li><strong>Datos de salud (sensibles):</strong> antecedentes clínicos, alergias e intolerancias, diagnósticos nutricionales, mediciones (peso, estatura, circunferencias, composición corporal), resultados de laboratorio, notas de consulta, hábitos y preferencias alimentarias, actividad física, planes de alimentación y registro de apego a tu dieta.</li>
        <li><strong>Datos de la cuenta y uso:</strong> correo, contraseña (se guarda transformada de forma irreversible, nadie puede conocerla) y registro de accesos y acciones (fecha, hora y dirección IP) para la bitácora de seguridad.</li>
      </ul>

      <h3>4. Para qué los usamos</h3>
      <p><strong>Finalidades primarias</strong> (necesarias para atenderte):</p>
      <ul>
        <li>Brindarte atención nutricional y dar seguimiento a tu tratamiento y progreso.</li>
        <li>Integrar y resguardar tu expediente clínico conforme a la NOM-004-SSA3-2012.</li>
        <li>Realizar evaluaciones y cálculos nutricionales, y elaborar o asignar tu plan de alimentación según tus preferencias y alergias.</li>
        <li>Agendar y administrar tus citas.</li>
        <li>Proteger tu cuenta, llevar la bitácora de auditoría y cumplir obligaciones legales y sanitarias.</li>
      </ul>
      <p><strong>Finalidades secundarias</strong> (puedes negarte sin que se afecte tu atención):</p>
      <ul>
        <li>Enviarte recordatorios y contenido informativo sobre nutrición.</li>
        <li>Elaborar estadísticas o trabajos académicos y de investigación con datos disociados, es decir, sin que se te pueda identificar.</li>
      </ul>
      <p>No usamos tus datos para publicidad de terceros ni los vendemos.</p>

      <h3>5. Datos sensibles y consentimiento expreso</h3>
      <p>
        Tus datos de salud son sensibles. Solo los tratamos con tu consentimiento expreso y por escrito, que otorgas al crear tu
        cuenta y aceptar este aviso; queda registrado con su fecha. Solo los ve el personal autorizado que te atiende, según su rol:
        cada nutriólogo ve únicamente los expedientes que tiene asignados.
      </p>

      <h3>6. Seguridad y cifrado AES-256</h3>
      <p>
        La principal medida técnica que protege tu información es el <strong>Estándar de Cifrado Avanzado de 256 bits
        (AES-256)</strong>, adoptado por el Instituto Nacional de Estándares y Tecnología de Estados Unidos (NIST, norma FIPS 197)
        y usado por gobiernos y bancos para proteger información confidencial.
      </p>
      <p><strong>6.1 Qué es AES-256</strong></p>
      <ul>
        <li><strong>Cifrado simétrico por bloques:</strong> convierte tu información en un texto ilegible que solo se recupera con la misma clave.</li>
        <li><strong>Clave de 256 bits:</strong> admite 2<sup>256</sup> combinaciones posibles (un número de 78 cifras), por lo que es inviable descifrar los datos probando claves, incluso con equipos de cómputo muy potentes.</li>
      </ul>
      <p><strong>6.2 Cómo lo aplicamos en {MARCA.nombre}</strong></p>
      <ul>
        <li><strong>Modo autenticado (GCM):</strong> además de ocultar el contenido, añade una etiqueta que verifica su integridad; si alguien altera un dato cifrado, el sistema lo detecta y se niega a descifrarlo.</li>
        <li><strong>Un valor aleatorio por dato:</strong> cada dato se cifra con su propio vector de inicialización de 96 bits, así el mismo texto nunca produce el mismo resultado cifrado y no se pueden comparar registros.</li>
        <li><strong>Clave resguardada:</strong> la clave de 256 bits se guarda fuera de la base de datos y del código fuente, en la configuración protegida del servidor. Quien obtuviera una copia de la base de datos solo vería texto cifrado.</li>
        <li><strong>Descifrado controlado:</strong> la información se descifra únicamente dentro de {MARCA.nombre}, para el personal autorizado y según su rol; cada consulta queda en la bitácora de auditoría.</li>
      </ul>
      <p><strong>6.3 Qué se protege y con qué capa</strong></p>
      <ul>
        <li><strong>Campos sensibles, cifrados con AES-256 antes de guardarse:</strong> tu teléfono, domicilio y contacto de emergencia; la descripción y observaciones de tus antecedentes clínicos (alergias, enfermedades, medicamentos); las notas de tus consultas y sus adendas; y las alergias y notas de tus preferencias alimentarias. En la base de datos solo existe el texto cifrado.</li>
        <li><strong>Toda la base de datos:</strong> el almacenamiento está cifrado en reposo por el proveedor de la base de datos (MongoDB Atlas), incluidas tus mediciones, diagnósticos y resultados de laboratorio.</li>
        <li><strong>Respaldos:</strong> cada copia de seguridad se cifra completa con AES-256 en modo GCM y se verifica que pueda leerse.</li>
        <li><strong>Conexión:</strong> la comunicación entre tu navegador, nuestros servidores y la base de datos viaja cifrada (HTTPS/TLS).</li>
        <li><strong>Contraseña:</strong> no se cifra, se transforma de forma irreversible con la función scrypt y un valor aleatorio propio; nadie, ni el personal de {MARCA.nombre}, puede conocerla.</li>
      </ul>
      <p><strong>6.4 Otras medidas de seguridad</strong></p>
      <ul>
        <li>Control de acceso por rol y por expediente.</li>
        <li>Bloqueo de la cuenta durante 15 minutos tras 5 intentos fallidos de inicio de sesión.</li>
        <li>Cierre de la sesión por inactividad.</li>
        <li>Bitácora de auditoría de toda acción clínica y administrativa.</li>
        <li>Respaldos cifrados periódicos.</li>
      </ul>

      <h3>7. Remisiones y transferencias</h3>
      <p>
        Usamos proveedores de alojamiento en la nube y de base de datos que guardan la información por nuestra cuenta, obligados a
        la misma confidencialidad; sus servidores pueden ubicarse fuera de México. No transferimos tus datos a terceros sin tu
        consentimiento, salvo en los casos que permite la ley, como el requerimiento de una autoridad competente o la atención de una
        emergencia médica.
      </p>

      <h3>8. Conservación</h3>
      <p>
        El expediente clínico se conserva al menos cinco años a partir del último acto médico, como lo establece la NOM-004-SSA3-2012.
        Durante ese plazo los datos clínicos no se borran, aunque cierres tu cuenta: el expediente se da de baja. Después se bloquean y
        se suprimen de forma segura.
      </p>

      <h3>9. Tus derechos (ARCO) y revocación del consentimiento</h3>
      <p>
        Puedes solicitar el Acceso, Rectificación, Cancelación u Oposición al tratamiento de tus datos, revocar tu consentimiento o
        negarte a las finalidades secundarias por {contacto}. Indica tu nombre, un medio para responderte y lo que solicitas; te
        pediremos acreditar tu identidad. Responderemos en un máximo de 20 días hábiles y, si procede, lo haremos efectivo dentro de
        los 15 días hábiles siguientes. La cancelación de datos clínicos está sujeta al plazo de conservación del punto 8.
      </p>

      <h3>10. Vulneraciones de seguridad</h3>
      <p>
        Si ocurre un incidente que afecte de forma significativa tus derechos, te lo informaremos sin demora, con lo ocurrido, los datos
        comprometidos, las medidas que tomamos y lo que puedes hacer para protegerte.
      </p>

      <h3>11. Solo para mayores de edad</h3>
      <p>
        {MARCA.nombre} no está dirigido a menores de edad. Solo pueden registrarse y recibir atención en la plataforma personas de
        18 años o más: al crear tu cuenta te pedimos tu fecha de nacimiento y no se permite el registro si eres menor. No recabamos de
        forma intencional datos de menores de edad; si detectamos una cuenta de una persona menor, la desactivaremos y suprimiremos sus
        datos, salvo los que la ley nos obligue a conservar.
      </p>

      <h3>12. Cookies y almacenamiento en tu navegador</h3>
      <p>{MARCA.nombre} no usa cookies de rastreo ni de publicidad. Solo guarda en tu navegador lo indispensable para funcionar: tu sesión (se borra al cerrar la pestaña) y preferencias de la interfaz, como el modo claro u oscuro. La tipografía se descarga de Google Fonts.</p>

      <h3>13. Autoridad</h3>
      <p>
        Si consideras que tu derecho a la protección de datos personales fue vulnerado, puedes acudir a la Secretaría Anticorrupción y
        Buen Gobierno, autoridad que asumió en 2025 las atribuciones del extinto INAI en materia de datos personales en posesión de
        particulares.
      </p>

      <h3>14. Cambios a este aviso</h3>
      <p>Cualquier cambio se publicará en este mismo aviso dentro de la aplicación, con su fecha de actualización, antes de que surta efecto.</p>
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
