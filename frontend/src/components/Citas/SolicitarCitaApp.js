import { useState } from 'react';
import { CalendarPlus, Clock } from 'lucide-react';
import { portalApi } from '../../services/api';
import '../WhatsApp/AgendarWhatsApp.css'; // estilos del panel de agendar (encabezado con icono)

const MOTIVOS = [['seguimiento', 'Seguimiento'], ['revision', 'Revisión de mi plan'], ['primera', 'Valoración'], ['otro', 'Otro']];
const fechaHoraLarga = (f) => new Date(f).toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Solicitudes de cita que el paciente ya envió y aún no se confirman */
export function SolicitudesPendientes({ solicitudes = [] }) {
  if (!solicitudes.length) return null;
  return (
    <ul className="lista-registros" aria-label="Solicitudes de cita pendientes">
      {solicitudes.map((s) => (
        <li key={s._id}>
          <div>
            <div className="lista-registros__titulo">{fechaHoraLarga(s.fechaHora)}</div>
            <div className="lista-registros__meta">{s.motivo} · {s.modalidad === 'videollamada' ? 'Videollamada' : 'Presencial'}</div>
          </div>
          <span className="insignia insignia--aviso"><Clock size={12} aria-hidden="true" /> Por confirmar</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Portal del paciente: solicitar una cita dentro de NUTRIONIX.
 * La cita queda «solicitada» hasta que el consultorio la confirma o la rechaza en la Agenda.
 */
function SolicitarCitaApp({ motivoInicial = 'seguimiento', solicitudes = [], onEnviada, enPanel = true }) {
  const manana = new Date(); manana.setDate(manana.getDate() + 1);
  const limite = new Date(); limite.setDate(limite.getDate() + 180);
  const [form, setForm] = useState({ motivo: motivoInicial, modalidad: 'presencial', fecha: isoLocal(manana), hora: '10:00' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [enviada, setEnviada] = useState(null);
  const campo = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const enviar = async (e) => {
    e.preventDefault();
    setError(''); setEnviando(true);
    try {
      const fechaHora = new Date(`${form.fecha}T${form.hora}`);
      const cita = await portalApi.solicitarCita({ fechaHora: fechaHora.toISOString(), motivo: form.motivo, modalidad: form.modalidad });
      setEnviada(cita);
      onEnviada?.(cita);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const contenido = (
    <>
      <p className="panel-descripcion">Elige el día y la hora que prefieres. El consultorio revisará tu solicitud y te la confirmará.</p>
      {enviada && (
        <p className="aviso aviso--exito" role="status">
          Enviamos tu solicitud. El consultorio revisará y confirmará tu cita del {fechaHoraLarga(enviada.fechaHora)}
        </p>
      )}
      <SolicitudesPendientes solicitudes={solicitudes} />
      <form className="formulario" onSubmit={enviar}>
        {error && <p className="aviso aviso--error campo--completo" role="alert">{error}</p>}
        <div className="campo">
          <label htmlFor="sc-motivo">Motivo</label>
          <select id="sc-motivo" value={form.motivo} onChange={campo('motivo')}>
            {MOTIVOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="sc-modalidad">¿Cómo quieres tu consulta?</label>
          <select id="sc-modalidad" value={form.modalidad} onChange={campo('modalidad')}>
            <option value="presencial">Presencial</option>
            <option value="videollamada">En línea (videollamada)</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="sc-fecha">Fecha</label>
          <input id="sc-fecha" type="date" required min={isoLocal(manana)} max={isoLocal(limite)} value={form.fecha} onChange={campo('fecha')} />
        </div>
        <div className="campo">
          <label htmlFor="sc-hora">Hora</label>
          <input id="sc-hora" type="time" required min="07:00" max="21:00" value={form.hora} onChange={campo('hora')} />
        </div>
        <div className="formulario-acciones">
          <button type="submit" className="boton boton--primario" disabled={enviando}>
            <CalendarPlus aria-hidden="true" /> {enviando ? 'Enviando…' : 'Solicitar cita'}
          </button>
        </div>
      </form>
    </>
  );

  if (!enPanel) return contenido;
  return (
    <section className="panel agendar-whatsapp" aria-labelledby="t-solicitar-cita">
      <h2 id="t-solicitar-cita"><CalendarPlus aria-hidden="true" /> Solicitar cita en la app</h2>
      {contenido}
    </section>
  );
}

export default SolicitarCitaApp;
