import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, Utensils, TrendingUp, UserRound, RefreshCw, Lock, Salad } from 'lucide-react';
import Layout from '../../components/Layout/Layout';
import { SerieTemporal } from '../../components/Graficas/GraficasClinicas';
import { RadarApego, LineasPesoImc } from '../../components/Graficas/ProgresoPaciente';
import { portalApi } from '../../services/api';
import { formatoFecha, resumenCumplimiento } from '../../context/NutriContext';
import { comidasEvaluables } from '../../data/dietas';
import '../Dietas/Dietas.css';
import './MiEspacio.css';
import { useTema } from '../../context/TemaContext';
import { MARCA } from '../../config/marca';
import MiPlanAlimentario from './MiPlanAlimentario';
import SolicitarCitaApp, { SolicitudesPendientes } from '../../components/Citas/SolicitarCitaApp';
import Modal from '../../components/ui/Modal';

const fechaHora = (f) => new Date(f).toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const ESTADO_CITA = { programada: ['Programada', 'info'], realizada: ['Realizada', 'ok'], cancelada: ['Cancelada', 'no'], no_asistio: ['No asistió', 'no'], solicitada: ['Por confirmar', 'aviso'] };
const SECCIONES = [
  ['', 'Inicio', UserRound],
  ['dieta', 'Mi dieta', Utensils],
  ['plan', 'Mi plan alimentario', Salad],
  ['citas', 'Mis citas', CalendarDays],
  ['progreso', 'Mi progreso', TrendingUp],
];
const INDICADORES = [
  ['pesoKg', 'Peso', 'kg'], ['imc', 'IMC', 'kg/m²'], ['cinturaCm', 'Cintura', 'cm'], ['grasaPorcentaje', 'Grasa corporal', '%'],
  ['masaMuscularKg', 'Masa muscular', 'kg'], ['presionSistolica', 'Presión sistólica', 'mmHg'], ['glucosaMgDl', 'Glucosa', 'mg/dL'],
  ['colesterolTotalMgDl', 'Colesterol total', 'mg/dL'], ['trigliceridosMgDl', 'Triglicéridos', 'mg/dL'], ['hba1cPct', 'HbA1c', '%'],
];

/* Aviso cuando el nutriólogo aún no comparte una sección */
const NoCompartido = ({ que }) => (
  <section className="panel vacio mi-espacio__bloqueado">
    <Lock aria-hidden="true" />
    <p>Tu nutriólogo aún no ha compartido {que} contigo. Puedes pedírselo en tu próxima consulta.</p>
  </section>
);

/* El paciente nunca ve el nombre ni la clasificación de la dieta del catálogo (el backend ya no los envía) */
const NOMBRE_PLAN = 'Tu plan de alimentación';

function Inicio({ datos, recargar }) {
  const { paciente, responsable, consultorio, proximaCita, progreso, dieta, portal, plan, cumplimiento } = datos;
  const ultimo = [...progreso].reverse().find((m) => m.pesoKg);
  const primero = progreso.find((m) => m.pesoKg);
  const cambio = ultimo && primero && ultimo !== primero ? Math.round((ultimo.pesoKg - primero.pesoKg) * 10) / 10 : null;
  const resumen = dieta && portal.cumplimiento ? resumenCumplimiento(
    Object.fromEntries(cumplimiento.map((r) => [`yo|${dieta.id}|${r.fecha}|${r.tiempo}`, r.estado])), 'yo', dieta,
  ) : null;

  return (
    <>
      <div className="rejilla-kpi">
        <div className="kpi"><span>Próxima cita</span><strong className="mi-espacio__kpi-texto">{proximaCita ? fechaHora(proximaCita.fechaHora) : 'Sin cita programada'}</strong></div>
        <div className="kpi"><span>Peso actual</span><strong>{ultimo ? `${ultimo.pesoKg} kg` : '—'}</strong>{cambio != null && <span className="indicador__pie">{cambio > 0 ? '+' : ''}{cambio} kg desde tu primera medición</span>}</div>
        <div className="kpi"><span>Mi plan</span><strong className="mi-espacio__kpi-texto">{dieta ? NOMBRE_PLAN : (portal.dieta ? 'Sin plan asignado' : 'No compartido')}</strong></div>
        <div className="kpi"><span>Cumplimiento</span><strong>{resumen?.porcentaje != null ? `${resumen.porcentaje}%` : '—'}</strong>{resumen && <span className="indicador__pie">{resumen.registrados} de {resumen.posibles} comidas registradas</span>}</div>
      </div>

      <SolicitarCitaApp solicitudes={datos.solicitudesCita} onEnviada={recargar} />

      <div className="rejilla-aurea">
        <section className="panel">
          <h2>Mis datos</h2>
          <p className="panel-descripcion">Si algún dato no es correcto, avisa a tu consultorio para corregirlo.</p>
          <dl className="datos">
            <dt>Nombre</dt><dd>{paciente.nombreCompleto}</dd>
            <dt>Fecha de nacimiento</dt><dd>{paciente.fechaNacimiento ? formatoFecha(String(paciente.fechaNacimiento).slice(0, 10)) : '—'}{paciente.edad != null && ` · ${paciente.edad} años`}</dd>
            <dt>Correo</dt><dd>{paciente.correo}</dd>
            <dt>Teléfono</dt><dd>{paciente.telefono}</dd>
            {portal.objetivo && <><dt>Mi objetivo</dt><dd>{paciente.objetivo || 'Tu nutriólogo aún no lo define'}</dd></>}
            <dt>Expediente</dt><dd>{datos.expediente.folio}</dd>
          </dl>
        </section>
        <div className="pila">
          <section className="panel">
            <h2>Mi nutriólogo asignado</h2>
            {responsable || datos.nutriologoAsignado ? (
              <dl className="datos">
                <dt>Nombre</dt><dd>{responsable?.nombre || datos.nutriologoAsignado}</dd>
                {responsable?.cedulaProfesional && <><dt>Cédula</dt><dd>{responsable.cedulaProfesional}</dd></>}
                {responsable?.especialidad && <><dt>Especialidad</dt><dd>{responsable.especialidad}</dd></>}
                {consultorio && <><dt>Consultorio</dt><dd>{consultorio.nombre}{consultorio.telefono ? ` · ${consultorio.telefono}` : ''}</dd></>}
              </dl>
            ) : <p className="vacio">Aún no tienes un nutriólogo asignado.</p>}
          </section>
          {portal.recomendaciones && plan?.recomendaciones && (
            <section className="panel">
              <h2>Recomendaciones</h2>
              <p className="mi-espacio__texto">{plan.recomendaciones}</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function MiDieta({ datos }) {
  const { dieta, portal, plan, cumplimiento } = datos;
  const [diaActivo, setDiaActivo] = useState('');
  const registros = useMemo(() => Object.fromEntries((cumplimiento || []).map((r) => [`${r.fecha}|${r.tiempo}`, r.estado])), [cumplimiento]);
  if (!portal.dieta) return <NoCompartido que="tu dieta" />;
  if (!dieta) {
    return (
      <section className="panel vacio">
        <p>Aún no tienes una dieta asignada.</p>
        {datos.dietaAsignacion?.motivo
          ? <p className="campo__ayuda">{datos.dietaAsignacion.motivo}</p>
          : <p className="campo__ayuda">Llena tus preferencias en <Link to="/mi-espacio/plan">«Mi plan alimentario»</Link> y te asignaremos una dieta según tus gustos y alergias.</p>}
      </section>
    );
  }
  // Solo los días que el paciente eligió para llevar su dieta (sin elegir = toda la semana)
  const elegidos = datos.diasDieta?.length ? datos.diasDieta : null;
  const diasVisibles = elegidos ? dieta.dias.filter((d) => elegidos.includes(d.dia)) : dieta.dias;
  const libres = elegidos ? dieta.dias.filter((d) => !elegidos.includes(d.dia)).map((d) => d.dia) : [];
  const dia = diasVisibles.find((d) => d.fecha === diaActivo) || diasVisibles[0] || dieta.dias[0];
  const ETIQUETA = { cumplio: ['Cumplida', 'ok'], parcial: ['Parcial', 'medio'], no: ['No cumplida', 'no'] };

  return (
    <div className="pila">
      <section className="panel">
        <div className="panel-encabezado">
          <div>
            <h2>{NOMBRE_PLAN}</h2>
            <p className="panel-descripcion">
              {formatoFecha(dieta.inicio, { weekday: 'long', day: 'numeric', month: 'long' })} – {formatoFecha(dieta.fin, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <button className="boton boton--secundario no-imprimir" onClick={() => window.print()}>Imprimir</button>
        </div>
        {datos.dietaAsignacion?.origen === 'automatica' && (
          <p className="aviso no-imprimir" role="note" style={{ margin: '0 0 var(--e3)' }}>
            {datos.dietaAsignacion.motivo} Es orientativa hasta tu consulta: tu nutriólogo puede ajustarla.
          </p>
        )}
        {libres.length > 0 && (
          <p className="campo__ayuda no-imprimir" style={{ margin: '0 0 var(--e2)' }}>
            Llevas tu dieta {diasVisibles.length} día(s) a la semana. Días libres: {libres.join(', ')}. Puedes cambiarlo en <Link to="/mi-espacio/plan">«Mi plan alimentario»</Link>.
          </p>
        )}
        <div className="pestanas" role="tablist">
          {diasVisibles.map((d) => (
            <button key={d.fecha} role="tab" aria-selected={d.fecha === dia.fecha}
              className={`pestana${d.fecha === dia.fecha ? ' pestana--activa' : ''}`} onClick={() => setDiaActivo(d.fecha)}>
              {d.dia} <small>{formatoFecha(d.fecha, { day: 'numeric' })}</small>
            </button>
          ))}
        </div>
        {comidasEvaluables(dia).length === 0 ? (
          <div className="comida comida--pendiente vacio">{dia.pendiente || 'Este día aún no tiene comidas en tu dieta. Pídele a tu nutriólogo que lo complete.'}</div>
        ) : (
          <div className="comidas-grid">
            {comidasEvaluables(dia).map((c, n) => {
              const estado = portal.cumplimiento ? ETIQUETA[registros[`${dia.fecha}|${c.tiempo}`]] : null;
              return (
                <article key={`${c.tiempo}-${n}`} className="comida">
                  <span className="comida__tiempo">{c.tiempo}{estado && <span className={`insignia insignia--${estado[1]}`} style={{ marginLeft: 8 }}>{estado[0]}</span>}</span>
                  <h3>{c.platillo}</h3>
                  <ul>
                    {c.ingredientes.map((ing, k) => <li key={k}><span>{ing.alimento}</span><span>{ing.cantidad || 'Al gusto'}</span></li>)}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
        {dieta.nota && <p className="aviso"><strong>Nota:</strong> {dieta.nota}</p>}
      </section>
      {portal.recomendaciones && plan?.recomendaciones && (
        <section className="panel">
          <h2>Recomendaciones de tu plan</h2>
          <p className="mi-espacio__texto">{plan.recomendaciones}</p>
        </section>
      )}
    </div>
  );
}

function MisCitas({ datos, recargar }) {
  // Las citas se solicitan dentro de la app
  const agendar = <SolicitarCitaApp solicitudes={datos.solicitudesCita} onEnviada={recargar} />;
  if (!datos.portal.citas) return <div className="pila">{agendar}<NoCompartido que="tus citas" /></div>;
  const ahora = Date.now();
  const proximas = datos.citas.filter((c) => new Date(c.fechaHora) >= ahora).sort((a, b) => new Date(a.fechaHora) - new Date(b.fechaHora));
  const pasadas = datos.citas.filter((c) => new Date(c.fechaHora) < ahora);
  const Lista = ({ citas, vacio }) => (citas.length ? (
    <ul className="lista-registros">
      {citas.map((c) => (
        <li key={c._id}>
          <div>
            <div className="lista-registros__titulo">{fechaHora(c.fechaHora)}</div>
            <div className="lista-registros__meta">{c.motivo || 'Consulta de seguimiento'} · {c.duracionMin} min</div>
          </div>
          <span className={`insignia insignia--${ESTADO_CITA[c.estado]?.[1] || ''}`}>{ESTADO_CITA[c.estado]?.[0] || c.estado}</span>
        </li>
      ))}
    </ul>
  ) : <p className="vacio">{vacio}</p>);
  return (
    <div className="pila">
      {agendar}
      <div className="rejilla-2">
        <section className="panel"><h2>Próximas citas</h2><Lista citas={proximas} vacio="No tienes citas programadas." /></section>
        <section className="panel"><h2>Citas anteriores</h2><Lista citas={pasadas} vacio="Aún no hay citas anteriores." /></section>
      </div>
    </div>
  );
}

/** Mi progreso sin ninguna consulta: invita a solicitar la primera cita en la app */
function SinConsultas({ datos, recargar }) {
  const [solicitar, setSolicitar] = useState(false);
  const pendientes = datos.solicitudesCita || [];
  return (
    <section className="panel mi-progreso__sin-consultas">
      <TrendingUp className="mi-progreso__icono" aria-hidden="true" />
      <h2>Tu progreso empieza con tu primera consulta</h2>
      <p>Cuando tengas tu primera consulta, tu nutriólogo registrará tus medidas y aquí verás cómo avanzas: tu peso, tu IMC y qué tanto te apegas a tu dieta.</p>
      {pendientes.length > 0 && (
        <div className="mi-progreso__pendientes">
          <p className="mi-progreso__nota">Ya solicitaste tu cita; el consultorio te la confirmará pronto:</p>
          <SolicitudesPendientes solicitudes={pendientes} />
        </div>
      )}
      <div className="encabezado-acciones mi-progreso__acciones">
        <button type="button" className="boton boton--primario" onClick={() => setSolicitar(true)}>
          <CalendarDays aria-hidden="true" /> Solicitar cita
        </button>
      </div>
      <Modal abierto={solicitar} titulo="Solicitar cita" onCerrar={() => setSolicitar(false)} cerrarAlFondo={false}>
        <SolicitarCitaApp enPanel={false} motivoInicial="primera" onEnviada={recargar} />
      </Modal>
    </section>
  );
}

function MiProgreso({ datos, recargar }) {
  const { portal, progreso, dieta, cumplimiento } = datos;
  if (datos.tieneConsultas === false) return <SinConsultas datos={datos} recargar={recargar} />;
  // Tiempos de comida de su dieta (el servidor los envía aunque el menú no esté compartido)
  const tiempos = datos.tiemposDieta?.length ? datos.tiemposDieta
    : [...new Set((dieta?.dias || []).flatMap((d) => comidasEvaluables(d).map((c) => c.tiempo)))];
  const verApego = Boolean(portal.cumplimiento && tiempos.length);
  const verMediciones = portal.progreso || portal.indicadoresClinicos;
  if (!verApego && !verMediciones) return <NoCompartido que="tu progreso" />;
  const conPesoImc = portal.progreso && progreso.some((m) => m.pesoKg != null);
  // Peso e IMC van juntos en la gráfica de líneas; el resto de indicadores conserva su tarjeta
  const disponibles = INDICADORES.filter(([c]) => progreso.some((m) => m[c] != null) && !(conPesoImc && (c === 'pesoKg' || c === 'imc')));
  return (
    <div className="mi-espacio__progreso">
      <div className="rejilla-2">
        {verApego && <RadarApego tiempos={tiempos} cumplimiento={cumplimiento || []} />}
        {conPesoImc && <LineasPesoImc puntos={progreso} />}
      </div>
      {verMediciones && !conPesoImc && !disponibles.length && <section className="panel vacio">Aún no hay mediciones registradas.</section>}
      {disponibles.length > 0 && (
        <div className="rejilla-2">
          {disponibles.map(([campo, nombre, unidad]) => (
            <section key={campo} className="panel">
              <h2>{nombre}</h2>
              <SerieTemporal unidad={unidad} alto={220}
                series={[{ nombre, puntos: progreso.filter((m) => m[campo] != null).map((m) => ({ t: new Date(m.fecha).getTime(), valor: m[campo] })) }]} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** Espacio propio del paciente: solo su información y lo que su nutriólogo autorizó */
function MiEspacio() {
  useTema(); // al cambiar de modo claro/oscuro se vuelven a dibujar las gráficas con los colores del tema
  const { seccion = '' } = useParams();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const cargar = () => { setError(''); portalApi.miEspacio().then(setDatos).catch((e) => setError(e.message)); };
  useEffect(cargar, []);

  const Contenido = { '': Inicio, dieta: MiDieta, plan: MiPlanAlimentario, citas: MisCitas, progreso: MiProgreso }[seccion] || Inicio;
  const titulo = SECCIONES.find(([k]) => k === seccion)?.[1] || 'Inicio';

  return (
    <Layout titulo={seccion ? titulo : `Hola${datos ? `, ${datos.paciente.nombreCompleto.split(' ')[0]}` : ''}`}
      subtitulo={`Tu espacio personal en ${MARCA.nombre}. Solo tú puedes ver esta información.`}>
      <div className="pestanas no-imprimir" role="tablist" aria-label="Secciones de mi espacio">
        {SECCIONES.map(([k, t, Icono]) => (
          <Link key={k || 'inicio'} to={`/mi-espacio${k ? `/${k}` : ''}`} role="tab" aria-selected={seccion === k}
            className={`pestana${seccion === k ? ' pestana--activa' : ''}`} style={{ textDecoration: 'none' }}>
            <Icono size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> {t}
          </Link>
        ))}
      </div>
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error} <button className="boton boton--secundario boton--chico" onClick={cargar}><RefreshCw aria-hidden="true" /> Reintentar</button>
        </p>
      )}
      {!datos && !error && <div className="esqueleto" style={{ height: 320 }} />}
      {datos && <Contenido datos={datos} recargar={cargar} />}
    </Layout>
  );
}

export default MiEspacio;
