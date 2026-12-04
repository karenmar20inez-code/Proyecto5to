import { Origen } from '../Indicador/Indicador';
import './TablaInterpretacion.css';

/* Nivel de la categoría → color de la insignia (tokens del sistema) */
const INSIGNIA = { sin_riesgo: 'ok', atencion: 'aviso', alto: 'peligro' };
const TENDENCIA = { se_acerca: ['Se acerca a la meta', 'ok'], se_aleja: ['Se aleja de la meta', 'peligro'], sin_cambio: ['Sin cambio', ''] };

const numero = (v, d = 1) => (typeof v === 'number' ? v.toLocaleString('es-MX', { maximumFractionDigits: d }) : '—');
const conSigno = (v, d) => (typeof v === 'number' ? `${v > 0 ? '+' : ''}${numero(v, d)}` : null);

/* Relación del indicador con los objetivos activos del paciente */
function Objetivos({ lista, unidad, decimales }) {
  if (!lista?.length) return <span className="campo__ayuda">—</span>;
  return (
    <ul className="interpretacion__objetivos">
      {lista.map((o) => {
        const [texto, tono] = o.alcanzada ? ['Meta alcanzada', 'ok'] : (TENDENCIA[o.tendencia] || ['Sin evaluación anterior', '']);
        return (
          <li key={String(o.objetivoId)}>
            <span className={`insignia${tono ? ` insignia--${tono}` : ''}`}>{texto}</span>
            <small> Meta {numero(o.meta, decimales)} {o.unidad || unidad}{!o.alcanzada && typeof o.faltante === 'number' ? ` · faltan ${numero(Math.abs(o.faltante), decimales)}` : ''} · {o.descripcion}</small>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Interpretación de resultados: resultado, rango de referencia, interpretación orientativa, comparación con
 * la evaluación anterior, relación con los objetivos activos y fuente. Apoyo a la decisión, no diagnóstico.
 * @param {object} props.datos respuesta de expedienteApi.comparacion (interpretacion, avisoInterpretacion, actual, anterior)
 */
function TablaInterpretacion({ datos, fecha }) {
  const filas = datos?.interpretacion || [];
  if (!datos?.actual) return <p className="vacio">Sin mediciones para interpretar.</p>;
  if (!filas.length) return <p className="vacio">La medición no tiene resultados para interpretar.</p>;
  const hayAnterior = Boolean(datos.anterior);

  return (
    <>
      <p className="aviso interpretacion__aviso" role="note">{datos.avisoInterpretacion}</p>
      <div className="tabla-scroll">
        <table className="tabla interpretacion">
          <thead>
            <tr>
              <th>Indicador</th>
              <th className="celda-num">Resultado</th>
              <th>Rango de referencia</th>
              <th>Interpretación</th>
              <th className="celda-num">{hayAnterior ? `Cambio vs. ${fecha(datos.anterior.fecha)}` : 'Cambio'}</th>
              <th>Objetivo</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.clave}>
                <td className="celda-fuerte">
                  {f.nombre}
                  {f.fuente && <small className="interpretacion__fuente" title={f.fuente}>Fuente: {f.fuente}</small>}
                </td>
                <td className="celda-num celda-fuerte">
                  {numero(f.valor, f.decimales)}{f.valor !== null && f.unidad ? ` ${f.unidad}` : ''}
                  {f.origen && <div><Origen origen={f.origen} /></div>}
                </td>
                <td><small>{f.rango}</small></td>
                <td>
                  {f.categorias.length ? f.categorias.map((c) => (
                    <div key={c.criterio}>
                      <span className={`insignia${INSIGNIA[c.nivel] ? ` insignia--${INSIGNIA[c.nivel]}` : ''}`}>{c.categoria}</span>
                      <small> {c.criterio}</small>
                    </div>
                  )) : <small>{f.interpretacion}</small>}
                </td>
                <td className="celda-num">
                  {f.delta !== null ? `${conSigno(f.delta, f.decimales)}${f.unidad ? ` ${f.unidad}` : ''}` : (hayAnterior ? <small>Dato faltante</small> : <small>Sin evaluación anterior</small>)}
                  {f.anterior && <div><small>Antes: {numero(f.anterior.valor, f.decimales)}</small></div>}
                  {f.cambioCategoria && <div><small className="interpretacion__cambio">{f.cambioCategoria}</small></div>}
                </td>
                <td><Objetivos lista={f.objetivos} unidad={f.unidad} decimales={f.decimales} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default TablaInterpretacion;
