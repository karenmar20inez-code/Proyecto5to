import { useMemo, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { MARCA } from '../../config/marca';
import './AgendarWhatsApp.css';

const MOTIVOS = { seguimiento: 'seguimiento', revision: 'revisión de mi plan', primera: 'valoración', otro: 'consulta' };

/* Quita emojis y espacios repetidos: el mensaje debe ser texto simple */
const limpiar = (t) => String(t || '').replace(/\p{Extended_Pictographic}|️|‍/gu, '').replace(/\s+/g, ' ').trim();
const fechaLarga = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });

/** Mensaje corto y sin emojis para agendar una cita */
export function mensajeCita({ nombre, folio, motivo = 'seguimiento', modalidad = 'presencial', fecha, hora }) {
  const partes = [`Hola, soy ${limpiar(nombre)}`];
  if (folio) partes[0] += `, expediente ${limpiar(folio)}`;
  let pedido = `Quiero agendar una cita ${modalidad === 'videollamada' ? 'por videollamada' : 'presencial'} de ${MOTIVOS[motivo] || MOTIVOS.seguimiento}`;
  if (fecha) pedido += ` el ${fechaLarga(fecha)}`;
  if (hora) pedido += ` a las ${hora}`;
  return `${partes[0]}. ${pedido}.`;
}

/**
 * Portal del paciente: abre un chat de WhatsApp con el número predeterminado de la clínica
 * (MARCA.whatsapp) y el mensaje para agendar ya escrito. No envía nada por sí solo:
 * el paciente revisa el mensaje y lo manda desde su WhatsApp.
 */
function AgendarWhatsApp({ paciente, folio }) {
  const [motivo, setMotivo] = useState('seguimiento');
  const [modalidad, setModalidad] = useState('presencial');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const hoy = new Date().toISOString().slice(0, 10);
  const texto = useMemo(() => mensajeCita({ nombre: paciente.nombreCompleto, folio, motivo, modalidad, fecha, hora }),
    [paciente.nombreCompleto, folio, motivo, modalidad, fecha, hora]);

  return (
    <section className="panel agendar-whatsapp" aria-labelledby="t-agendar-wa">
      <h2 id="t-agendar-wa"><MessageCircle aria-hidden="true" /> Agendar cita por WhatsApp</h2>
      <p className="panel-descripcion">Elige lo que necesitas; se abrirá el chat de WhatsApp de {MARCA.nombre} ({MARCA.whatsappVisible}) con tu mensaje ya escrito. Solo tienes que enviarlo.</p>
          <div className="formulario">
            <div className="campo">
              <label htmlFor="wa-motivo">Motivo</label>
              <select id="wa-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                <option value="seguimiento">Seguimiento</option>
                <option value="revision">Revisión de mi plan</option>
                <option value="primera">Valoración</option>
                <option value="otro">Otro</option>
              </select>
            </div>
            <div className="campo">
              <label htmlFor="wa-modalidad">¿Cómo quieres tu consulta?</label>
              <select id="wa-modalidad" value={modalidad} onChange={(e) => setModalidad(e.target.value)}>
                <option value="presencial">Presencial</option>
                <option value="videollamada">En línea (videollamada)</option>
              </select>
            </div>
            <div className="campo">
              <label htmlFor="wa-fecha">Fecha preferida (opcional)</label>
              <input id="wa-fecha" type="date" min={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="wa-hora">Hora preferida (opcional)</label>
              <input id="wa-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
            <div className="campo campo--completo">
              <span className="campo__ayuda">Mensaje que se enviará:</span>
              <p className="agendar-whatsapp__vista" aria-live="polite">{texto}</p>
            </div>
            <div className="formulario-acciones">
              <a className="boton boton--primario" href={`https://wa.me/${MARCA.whatsapp}?text=${encodeURIComponent(texto)}`}
                target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden="true" /> Enviar por WhatsApp
              </a>
            </div>
          </div>
    </section>
  );
}

export default AgendarWhatsApp;
