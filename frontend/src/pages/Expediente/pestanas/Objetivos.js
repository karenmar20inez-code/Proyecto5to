import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, ClipboardCheck, Pencil, Target } from 'lucide-react';
import { useFicha } from '../FichaPaciente';
import Modal from '../../../components/ui/Modal';
import { GraficaObjetivos } from '../../../components/Graficas/GraficasClinicas';
import { planeacionApi, laboratorioApi, pacientesApi } from '../../../services/api';
import { formatoFecha, fechaISO, useNutri } from '../../../context/NutriContext';
import { useAuth } from '../../../context/AuthContext';
import { useTema } from '../../../context/TemaContext';

const fecha = (f) => (f ? formatoFecha(fechaISO(f)) : '—');
const ESTADOS = { activo: ['Activo', 'info'], logrado: ['Logrado', 'ok'], no_logrado: ['No logrado', 'aviso'], suspendido: ['Suspendido', ''] };
const DIA = 86400000;

/* Objetivos generales sugeridos (el nutriólogo puede escribir otro) */
const OBJETIVOS_GENERALES = [
  'Reducción de peso',
  'Aumento de masa muscular',
  'Control de glucosa',
  'Control de presión arterial',
  'Alimentación saludable',
  'Rendimiento deportivo',
];
const NOMBRE_CAMPO = { descripcion: 'Descripción', valorMeta: 'Meta', fin: 'Fin del periodo', frecuenciaRevisionDias: 'Revisión (días)' };
const valorLegible = (campo, v) => (v === null || v === undefined || v === '' ? '—' : campo === 'fin' ? fecha(v) : String(v));

/* Objetivo nutricional general del paciente: lo asigna o cambia el nutriólogo, con historial */
function ObjetivoGeneral({ paciente, puedeEditar, onGuardado }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({ objetivo: '', motivo: '' });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const historial = [...(paciente.historialObjetivo || [])].reverse();

  const abrir = () => { setF({ objetivo: paciente.objetivo || '', motivo: '' }); setError(''); setEditando(true); };
  const guardar = async (e) => {
    e.preventDefault();
    const objetivo = f.objetivo.trim();
    if (!objetivo) { setError('Escribe el objetivo nutricional.'); return; }
    if (objetivo === (paciente.objetivo || '')) { setError('El objetivo es igual al actual.'); return; }
    setGuardando(true); setError('');
    try {
      await pacientesApi.actualizar(paciente._id, { objetivo, motivoObjetivo: f.motivo.trim() || undefined });
      setEditando(false);
      await onGuardado();
    } catch (err) { setError(err.message); } finally { setGuardando(false); }
  };

  return (
    <section className="panel" aria-labelledby="t-obj-general">
      <div className="panel-encabezado">
        <div>
          <h2 id="t-obj-general"><Target size={18} aria-hidden="true" /> Objetivo nutricional general</h2>
          <p className="panel-descripcion">Lo asigna el nutriólogo. Orienta los objetivos específicos y el seguimiento.</p>
        </div>
        {puedeEditar && (
          <button type="button" className="boton boton--secundario" onClick={abrir}>
            <Pencil aria-hidden="true" /> {paciente.objetivo ? 'Cambiar objetivo' : 'Asignar objetivo'}
          </button>
        )}
      </div>
      <p className="lista-registros__titulo">{paciente.objetivo || 'Sin objetivo asignado'}</p>
      {historial.length > 0 && (
        <details>
          <summary>Historial de cambios ({historial.length})</summary>
          <ul className="lista-registros">
            {historial.map((h, i) => (
              <li key={`${h.fecha}-${i}`} style={{ display: 'block' }}>
                <div className="lista-registros__meta">
                  {fecha(h.fecha)} · {h.usuario || 'Sin registro'}: {h.anterior ? `«${h.anterior}» → ` : ''}«{h.nuevo || 'sin objetivo'}»{h.motivo ? ` · ${h.motivo}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Modal abierto={editando} titulo={paciente.objetivo ? 'Cambiar objetivo nutricional' : 'Asignar objetivo nutricional'} onCerrar={() => setEditando(false)}>
        <form className="formulario" onSubmit={guardar}>
          <div className="campo campo--completo">
            <label htmlFor="og-objetivo">Objetivo nutricional *</label>
            <input id="og-objetivo" list="og-sugeridos" value={f.objetivo} onChange={(e) => setF({ ...f, objetivo: e.target.value })} required maxLength={200} placeholder="Ej. Reducción de peso" />
            <datalist id="og-sugeridos">{OBJETIVOS_GENERALES.map((o) => <option key={o} value={o} />)}</datalist>
          </div>
          {paciente.objetivo && (
            <div className="campo campo--completo">
              <label htmlFor="og-motivo">Motivo del cambio</label>
              <input id="og-motivo" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} maxLength={300} placeholder="Ej. Revaloración en consulta de seguimiento" />
            </div>
          )}
          {error && <p className="aviso aviso--error campo--completo" role="alert">{error}</p>}
          <div className="formulario-acciones">
            <button type="button" className="boton boton--secundario" onClick={() => setEditando(false)} disabled={guardando}>Cancelar</button>
            <button type="submit" className="boton boton--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar objetivo'}</button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

/* Edición de un objetivo específico: solo campos editables y motivo obligatorio (queda en el historial) */
function FormEditarObjetivo({ objetivo, onGuardar, onCancelar }) {
  const cualitativo = objetivo.indicador === 'cualitativo';
  const inicial = {
    descripcion: objetivo.descripcion || '',
    valorMeta: objetivo.valorMeta ?? '',
    fin: objetivo.periodo?.fin ? fechaISO(objetivo.periodo.fin) : '',
    frecuenciaRevisionDias: objetivo.frecuenciaRevisionDias ?? 30,
  };
  const [f, setF] = useState({ ...inicial, motivo: '' });
  const [error, setError] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const cambios = {};
    if (f.descripcion.trim() !== inicial.descripcion) cambios.descripcion = f.descripcion.trim();
    if (!cualitativo && String(f.valorMeta) !== String(inicial.valorMeta)) cambios.valorMeta = Number(f.valorMeta);
    if (f.fin !== inicial.fin) cambios.fin = f.fin || null;
    if (Number(f.frecuenciaRevisionDias) !== Number(inicial.frecuenciaRevisionDias)) cambios.frecuenciaRevisionDias = Number(f.frecuenciaRevisionDias);
    if (!Object.keys(cambios).length) { setError('No hay cambios que guardar.'); return; }
    if (!f.motivo.trim()) { setError('Indica el motivo del cambio.'); return; }
    try { await onGuardar({ ...cambios, motivo: f.motivo.trim() }); } catch (err) { setError(err.message); }
  };
  const c = (k) => ({ id: `oe-${k}`, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="formulario" onSubmit={enviar}>
      <p className="campo--completo panel-descripcion">El indicador no se cambia: si necesitas otro, crea un objetivo nuevo. El estado se cambia con «Revisar».</p>
      <div className="campo campo--completo"><label htmlFor="oe-descripcion">Objetivo *</label><input {...c('descripcion')} required maxLength={300} /></div>
      {!cualitativo && <div className="campo"><label htmlFor="oe-valorMeta">Valor meta *</label><input type="number" step="any" {...c('valorMeta')} required /></div>}
      <div className="campo"><label htmlFor="oe-fin">Fin del periodo</label><input type="date" {...c('fin')} /></div>
      <div className="campo"><label htmlFor="oe-frecuenciaRevisionDias">Revisar cada (días)</label><input type="number" min="1" max="365" {...c('frecuenciaRevisionDias')} /></div>
      <div className="campo campo--completo"><label htmlFor="oe-motivo">Motivo del cambio *</label><input {...c('motivo')} required maxLength={500} placeholder="Ej. Ajuste de meta tras la valoración de laboratorio" /></div>
      {error && <p className="aviso aviso--error campo--completo" role="alert">{error}</p>}
      <div className="formulario-acciones">
        <button type="button" className="boton boton--secundario" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="boton boton--primario">Guardar cambios</button>
      </div>
    </form>
  );
}

function FormObjetivo({ indicadores, diagnosticos, analitos, onGuardar, onCancelar }) {
  const [f, setF] = useState({ descripcion: '', indicador: 'pesoKg', analito: '', valorInicial: '', valorMeta: '', unidad: '', inicio: new Date().toISOString().slice(0, 10), fin: '', frecuenciaRevisionDias: 30, diagnosticoId: diagnosticos[0]?._id || '' });
  const [error, setError] = useState('');
  const cualitativo = f.indicador === 'cualitativo';
  const enviar = async (e) => {
    e.preventDefault();
    try {
      await onGuardar({
        descripcion: f.descripcion, indicador: f.indicador, analito: f.indicador === 'laboratorio' ? f.analito : undefined,
        valorInicial: f.valorInicial === '' ? undefined : Number(f.valorInicial), valorMeta: cualitativo ? undefined : Number(f.valorMeta),
        unidad: f.unidad || (f.indicador === 'laboratorio' ? analitos[f.analito]?.unidad : indicadores[f.indicador]?.unidad),
        periodo: { inicio: f.inicio, fin: f.fin || undefined }, frecuenciaRevisionDias: Number(f.frecuenciaRevisionDias), diagnosticoId: f.diagnosticoId || undefined,
      });
    } catch (err) { setError(err.message); }
  };
  const c = (k) => ({ id: `ob-${k}`, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="formulario" onSubmit={enviar}>
      <div className="campo campo--completo"><label htmlFor="ob-descripcion">Objetivo *</label><input {...c('descripcion')} required maxLength={300} placeholder="Ej. Reducir la circunferencia de cintura a 88 cm" /></div>
      <div className="campo"><label htmlFor="ob-diagnosticoId">Diagnóstico relacionado</label>
        <select {...c('diagnosticoId')}><option value="">Sin vincular</option>{diagnosticos.map((d) => <option key={d._id} value={d._id}>{d.problema}</option>)}</select></div>
      <div className="campo"><label htmlFor="ob-indicador">Indicador *</label>
        <select {...c('indicador')}>{Object.entries(indicadores).map(([k, v]) => <option key={k} value={k}>{v.nombre}{v.unidad ? ` (${v.unidad})` : ''}</option>)}</select></div>
      {f.indicador === 'laboratorio' && (
        <div className="campo"><label htmlFor="ob-analito">Estudio *</label>
          <select {...c('analito')} required><option value="">—</option>{Object.entries(analitos).map(([k, a]) => <option key={k} value={k}>{a.nombre}</option>)}</select></div>
      )}
      {!cualitativo && (
        <>
          <div className="campo"><label htmlFor="ob-valorInicial">Valor inicial</label><input type="number" step="any" {...c('valorInicial')} />
            <span className="campo__ayuda">Vacío = último registro real del indicador.</span></div>
          <div className="campo"><label htmlFor="ob-valorMeta">Valor meta *</label><input type="number" step="any" {...c('valorMeta')} required /></div>
        </>
      )}
      <div className="campo"><label htmlFor="ob-inicio">Inicio *</label><input type="date" {...c('inicio')} required /></div>
      <div className="campo"><label htmlFor="ob-fin">Fin del periodo</label><input type="date" {...c('fin')} min={f.inicio} /></div>
      <div className="campo"><label htmlFor="ob-frecuenciaRevisionDias">Revisar cada (días)</label><input type="number" min="1" max="365" {...c('frecuenciaRevisionDias')} /></div>
      {error && <p className="aviso aviso--error campo--completo" role="alert">{error}</p>}
      <div className="formulario-acciones">
        <button type="button" className="boton boton--secundario" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="boton boton--primario">Registrar objetivo</button>
      </div>
    </form>
  );
}

function Objetivos() {
  useTema(); // al cambiar de modo claro/oscuro se vuelven a dibujar las gráficas con los colores del tema
  const { pacienteId, ficha, recargar } = useFicha();
  const { puede } = useAuth();
  const { recargarPacientes } = useNutri();
  const [params] = useSearchParams();
  const [datos, setDatos] = useState(null);
  const [analitos, setAnalitos] = useState({});
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState(null);
  const [revisando, setRevisando] = useState(null);
  const [rev, setRev] = useState({ comentario: '', avance: '', estado: '' });

  const cargar = useCallback(() => planeacionApi.objetivos(pacienteId).then(setDatos).catch(() => setDatos({ indicadores: {}, objetivos: [] })), [pacienteId]);
  useEffect(() => { cargar(); laboratorioApi.analitos().then(setAnalitos).catch(() => {}); }, [cargar]);

  const revisar = async (e) => {
    e.preventDefault();
    await planeacionApi.revisarObjetivo(revisando._id, { comentario: rev.comentario, avance: rev.avance === '' ? undefined : Number(rev.avance), estado: rev.estado || undefined })
      .catch((err) => window.alert(err.message));
    setRevisando(null); setRev({ comentario: '', avance: '', estado: '' }); cargar(); recargar();
  };

  return (
    <div className="pila">
      <ObjetivoGeneral paciente={ficha.paciente} puedeEditar={puede('clinico:escribir')}
        onGuardado={async () => { await recargar(); recargarPacientes(); }} />
      <section className="panel" aria-labelledby="t-obj">
        <div className="panel-encabezado">
          <div><h2 id="t-obj">Objetivos</h2><p className="panel-descripcion">Avance calculado con registros reales: (inicial − actual) / (inicial − meta).</p></div>
          {puede('clinico:escribir') && <button className="boton boton--primario" onClick={() => setNuevo(true)}><Plus aria-hidden="true" /> Nuevo objetivo</button>}
        </div>
        {!datos ? <div className="esqueleto" style={{ height: 160 }} /> : datos.objetivos.length === 0 ? <p className="vacio">Sin objetivos registrados.</p> : (
          <ul className="lista-registros">
            {datos.objetivos.map((o) => {
              const ultima = o.revisiones?.[o.revisiones.length - 1];
              const vencida = o.estado === 'activo' && Date.now() - new Date(ultima?.fecha || o.createdAt).getTime() > (o.frecuenciaRevisionDias || 30) * DIA;
              return (
                <li key={o._id} className={params.get('registro') === o._id ? 'registro--resaltado' : undefined} style={{ display: 'block' }}>
                  <div className="panel-encabezado" style={{ marginBottom: 6 }}>
                    <div>
                      <div className="lista-registros__titulo">{o.descripcion} <span className={`insignia insignia--${ESTADOS[o.estado][1]}`}>{ESTADOS[o.estado][0]}</span>
                        {vencida && <span className="insignia insignia--aviso"> Revisión pendiente</span>}</div>
                      <div className="lista-registros__meta">
                        {datos.indicadores[o.indicador]?.nombre}{o.analito ? ` (${analitos[o.analito]?.nombre || o.analito})` : ''} ·
                        inicial {o.valorInicial ?? '—'} → meta {o.valorMeta ?? '—'} {o.unidad} · actual {o.valorActual ?? 'sin dato'}{o.fechaValorActual ? ` (${fecha(o.fechaValorActual)})` : ''}
                        {' · '}periodo {fecha(o.periodo?.inicio)}{o.periodo?.fin ? ` – ${fecha(o.periodo.fin)}` : ''}
                        {o.diagnosticoId && ' · ligado a diagnóstico'}
                      </div>
                    </div>
                    {puede('clinico:escribir') && o.estado === 'activo' && (
                      <div className="formulario-acciones" style={{ margin: 0 }}>
                        <button className="boton boton--secundario boton--chico" onClick={() => setEditando(o)}><Pencil aria-hidden="true" /> Editar</button>
                        <button className="boton boton--secundario boton--chico" onClick={() => setRevisando(o)}><ClipboardCheck aria-hidden="true" /> Revisar</button>
                      </div>
                    )}
                  </div>
                  {o.progreso != null && (
                    <div className="progreso" role="progressbar" aria-label={`Avance: ${o.progreso} %`} aria-valuenow={Math.round(Math.max(0, Math.min(100, o.progreso)))} aria-valuemin={0} aria-valuemax={100}>
                      <span style={{ width: `${Math.max(0, Math.min(100, o.progreso))}%` }} />
                    </div>
                  )}
                  <div className="lista-registros__meta">{o.progreso != null ? `Avance ${o.progreso} %` : 'Avance no calculable todavía'}{ultima && ` · última revisión ${fecha(ultima.fecha)} por ${ultima.usuario}${ultima.estadoNuevo ? ` (estado: ${ESTADOS[ultima.estadoAnterior]?.[0] || ultima.estadoAnterior} → ${ESTADOS[ultima.estadoNuevo]?.[0] || ultima.estadoNuevo})` : ''}${ultima.comentario ? `: ${ultima.comentario}` : ''}`}</div>
                  {o.cambios?.length > 0 && (
                    <details>
                      <summary>Historial de cambios ({o.cambios.length})</summary>
                      <ul className="lista-registros">
                        {[...o.cambios].reverse().map((cm) => (
                          <li key={cm._id || cm.fecha} style={{ display: 'block' }}>
                            <div className="lista-registros__meta">
                              {fecha(cm.fecha)} · {cm.usuario}: {(cm.campos || []).map((x) => `${NOMBRE_CAMPO[x.campo] || x.campo} ${valorLegible(x.campo, x.anterior)} → ${valorLegible(x.campo, x.nuevo)}`).join('; ')} · Motivo: {cm.motivo}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {datos?.objetivos.length > 0 && (
        <section className="panel" aria-labelledby="t-obj-g"><h2 id="t-obj-g">Cumplimiento de objetivos</h2><p className="panel-descripcion">Objetivos con avance medible.</p>
          <GraficaObjetivos objetivos={datos.objetivos.filter((o) => o.estado === 'activo')} /></section>
      )}

      <Modal abierto={nuevo} titulo="Nuevo objetivo" onCerrar={() => setNuevo(false)} ancho={720}>
        {nuevo && datos && <FormObjetivo indicadores={datos.indicadores} diagnosticos={ficha.ficha.diagnosticos} analitos={analitos}
          onCancelar={() => setNuevo(false)} onGuardar={async (d) => { await planeacionApi.crearObjetivo(pacienteId, d); setNuevo(false); cargar(); recargar(); }} />}
      </Modal>
      <Modal abierto={!!editando} titulo={`Editar objetivo: ${editando?.descripcion || ''}`} onCerrar={() => setEditando(null)} ancho={720}>
        {editando && <FormEditarObjetivo objetivo={editando} onCancelar={() => setEditando(null)}
          onGuardar={async (d) => { await planeacionApi.editarObjetivo(editando._id, d); setEditando(null); cargar(); recargar(); }} />}
      </Modal>
      <Modal abierto={!!revisando} titulo={`Revisión: ${revisando?.descripcion || ''}`} onCerrar={() => setRevisando(null)}>
        <form className="formulario" onSubmit={revisar}>
          <p className="campo--completo panel-descripcion">Valor actual registrado: {revisando?.valorActual ?? 'sin dato'} {revisando?.unidad} · avance calculado: {revisando?.progreso ?? '—'} %</p>
          {revisando?.indicador === 'cualitativo' && (
            <div className="campo"><label htmlFor="rv-avance">Avance valorado (0–100 %) *</label><input id="rv-avance" type="number" min="0" max="100" required value={rev.avance} onChange={(e) => setRev({ ...rev, avance: e.target.value })} /></div>
          )}
          <div className="campo"><label htmlFor="rv-estado">Cambiar estado</label>
            <select id="rv-estado" value={rev.estado} onChange={(e) => setRev({ ...rev, estado: e.target.value })}>
              <option value="">Mantener activo</option><option value="logrado">Logrado</option><option value="no_logrado">No logrado</option><option value="suspendido">Suspendido</option>
            </select></div>
          <div className="campo campo--completo"><label htmlFor="rv-com">Comentario</label><textarea id="rv-com" value={rev.comentario} onChange={(e) => setRev({ ...rev, comentario: e.target.value })} maxLength={1000} /></div>
          <div className="formulario-acciones">
            <button type="button" className="boton boton--secundario" onClick={() => setRevisando(null)}>Cancelar</button>
            <button type="submit" className="boton boton--primario">Registrar revisión</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default Objetivos;
