/* ==========================================
   GRÁFICAS DE PROGRESO DEL PACIENTE
   Las mismas en el portal («Mi progreso») y en el expediente (Resumen):
   - Radar de apego a la dieta por tiempo de comida, contra la meta del 100 %.
   - Líneas de peso (eje izquierdo) e IMC (eje derecho).
========================================== */
import { Line, Radar } from 'react-chartjs-2';
import { opciones, opcionesRadar, linea, COLORES } from './graficas';
import { VALOR_CUMPLIMIENTO } from '../../context/NutriContext';
import './ProgresoPaciente.css';

/* Fecha AAAA-MM-DD local de hace `dias` días (los registros de cumplimiento usan fecha local) */
const fechaLocal = (dias = 0) => {
  const f = new Date();
  f.setDate(f.getDate() - dias);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
};

/** % de cumplimiento por tiempo de comida (cumplió 1, parcial 0.5, no 0); null si no hay registros */
export function apegoPorTiempo(tiempos, cumplimiento, desde = null) {
  return tiempos.map((tiempo) => {
    const registros = cumplimiento.filter((r) => r.tiempo === tiempo && VALOR_CUMPLIMIENTO[r.estado] != null && (!desde || r.fecha >= desde));
    const puntos = registros.reduce((t, r) => t + VALOR_CUMPLIMIENTO[r.estado], 0);
    return { tiempo, registros: registros.length, porcentaje: registros.length ? Math.round((puntos / registros.length) * 100) : null };
  });
}

/**
 * Radar: qué tanto se apega el paciente a su dieta en cada tiempo de comida, contra la meta del 100 %.
 * @param {string[]} tiempos       Tiempos de comida de la dieta, en orden
 * @param {object[]} cumplimiento  Registros { fecha: 'AAAA-MM-DD', tiempo, estado }
 */
export function RadarApego({ tiempos, cumplimiento, titulo = '¿Me estoy apegando a mi dieta?', nota, sinRegistros }) {
  const total = apegoPorTiempo(tiempos, cumplimiento);
  const semana = apegoPorTiempo(tiempos, cumplimiento, fechaLocal(6));
  const conRegistros = total.filter((t) => t.porcentaje != null);
  const sinRegistro = total.filter((t) => t.porcentaje == null).map((t) => t.tiempo);
  const haySemana = semana.some((t) => t.porcentaje != null);
  const promedio = conRegistros.length ? Math.round(conRegistros.reduce((s, t) => s + t.porcentaje, 0) / conRegistros.length) : null;

  return (
    <section className="panel">
      <h2>{titulo}</h2>
      <p className="mi-progreso__nota">
        {nota || 'Cada eje es un tiempo de comida. La línea punteada es la meta (100 %); mientras más se acerque tu área a ella, más te estás apegando a tu plan.'}
      </p>
      {!total.length ? <p className="vacio">La dieta aún no tiene comidas asignadas.</p>
        : !conRegistros.length ? <p className="vacio">{sinRegistros || 'Aún no hay comidas registradas. Tu avance aparecerá aquí cuando se registre si cumpliste cada comida.'}</p>
          : (
            <>
              <div className="mi-progreso__grafica" role="img"
                aria-label={`Apego por tiempo de comida: ${conRegistros.map((t) => `${t.tiempo} ${t.porcentaje} %`).join(', ')}`}>
                <Radar options={opcionesRadar({ unidad: '%', max: 100 })} data={{
                  labels: total.map((t) => t.tiempo),
                  datasets: [
                    { ...linea('Meta', total.map(() => 100), COLORES.arena), borderDash: [6, 5], pointRadius: 0, fill: false, tension: 0 },
                    { ...linea('Todo el periodo', total.map((t) => t.porcentaje), COLORES.blanco), fill: true, backgroundColor: COLORES.blancoSuave, pointRadius: 3, tension: 0 },
                    ...(haySemana
                      ? [{ ...linea('Últimos 7 días', semana.map((t) => t.porcentaje), COLORES.verdeClaro), fill: true, backgroundColor: COLORES.verdeSuave, pointRadius: 3, tension: 0 }]
                      : []),
                  ],
                }} />
              </div>
              <div className="mi-progreso__resumen">
                <span className="insignia">Promedio de apego: {promedio} %</span>
                {total.map((t) => (
                  <span key={t.tiempo} className="insignia">{t.tiempo}: {t.porcentaje == null ? 'sin registro' : `${t.porcentaje} % (${t.registros})`}</span>
                ))}
              </div>
              {sinRegistro.length > 0 && <p className="mi-progreso__nota">Sin registros todavía: {sinRegistro.join(', ')}.</p>}
            </>
          )}
    </section>
  );
}

/**
 * Líneas de peso (eje izquierdo) e IMC (eje derecho) en cada medición.
 * @param {object[]} puntos  [{ fecha, pesoKg, imc }]
 */
export function LineasPesoImc({ puntos: todos, titulo = 'Peso e IMC', nota }) {
  const puntos = todos.filter((m) => m.pesoKg != null || m.imc != null);
  const fechaEje = (f) => new Date(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
  const base = opciones({ unidad: '' });
  const eje = (texto, posicion, extra = {}) => ({
    position: posicion, ticks: { color: COLORES.texto }, grid: { color: COLORES.rejilla, ...extra },
    title: { display: Boolean(texto), text: texto, color: COLORES.texto },
  });
  return (
    <section className="panel">
      <h2>{titulo}</h2>
      <p className="mi-progreso__nota">{nota || 'Tu evolución en cada consulta: peso en el eje izquierdo e índice de masa corporal en el derecho.'}</p>
      {!puntos.length ? <p className="vacio">Aún no hay mediciones de peso registradas.</p> : (
        <div className="mi-progreso__grafica" role="img"
          aria-label={`Peso e IMC: ${puntos.map((m) => `${fechaEje(m.fecha)} ${m.pesoKg ?? '—'} kg, IMC ${m.imc ?? '—'}`).join('; ')}`}>
          <Line
            options={{
              ...base,
              plugins: {
                ...base.plugins,
                tooltip: { ...base.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label}: ${c.formattedValue} ${c.dataset.yAxisID === 'y' ? 'kg' : 'kg/m²'}` } },
              },
              scales: { x: eje('', 'bottom'), y: eje('Peso (kg)', 'left'), y2: eje('IMC (kg/m²)', 'right', { drawOnChartArea: false }) },
            }}
            data={{
              labels: puntos.map((m) => fechaEje(m.fecha)),
              datasets: [
                { ...linea('Peso', puntos.map((m) => m.pesoKg ?? null), COLORES.blanco), yAxisID: 'y' },
                { ...linea('IMC', puntos.map((m) => m.imc ?? null), COLORES.arena), yAxisID: 'y2' },
              ],
            }} />
        </div>
      )}
    </section>
  );
}
