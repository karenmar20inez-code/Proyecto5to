import { Plus, Trash2 } from 'lucide-react';
import './Recordatorio24h.css';

/* Tiempos de comida (mismo orden y claves que el modelo del backend) */
export const TIEMPOS_COMIDA = [
  ['desayuno', 'Desayuno'],
  ['colacion_matutina', 'Colación matutina'],
  ['comida', 'Comida'],
  ['colacion_vespertina', 'Colación vespertina'],
  ['cena', 'Cena'],
  ['otros', 'Otros'],
];
export const NOMBRE_TIEMPO = Object.fromEntries(TIEMPOS_COMIDA);

const RENGLON = { alimento: '', cantidad: '', porcion: '' };
const ayer = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Recordatorio en blanco (o a partir de uno guardado, para corregirlo) */
export function recordatorioInicial(guardado) {
  const porTiempo = Object.fromEntries((guardado?.comidas || []).map((c) => [c.tiempo, c]));
  return {
    fechaRecordada: guardado?.fechaRecordada ? String(guardado.fechaRecordada).slice(0, 10) : ayer(),
    diaHabitual: guardado ? guardado.diaHabitual !== false : true,
    observaciones: guardado?.observaciones || '',
    comidas: TIEMPOS_COMIDA.map(([tiempo]) => {
      const c = porTiempo[tiempo];
      return {
        tiempo,
        hora: c?.hora || '',
        alimentos: c?.alimentos?.length ? c.alimentos.map((a) => ({ ...RENGLON, ...a })) : [{ ...RENGLON }],
        bebidas: c?.bebidas?.length ? c.bebidas.map((a) => ({ ...RENGLON, ...a })) : [{ ...RENGLON }],
        observaciones: c?.observaciones || '',
      };
    }),
  };
}

const limpiar = (lista) => lista
  .map((r) => ({ alimento: r.alimento.trim(), cantidad: r.cantidad.trim(), porcion: r.porcion.trim() }))
  .filter((r) => r.alimento || r.cantidad || r.porcion);

/**
 * Datos listos para la API, o null si no se registró nada.
 * Lanza Error con un mensaje claro si hay un renglón incompleto.
 */
export function datosRecordatorio(r) {
  const comidas = r.comidas.map((c) => ({
    tiempo: c.tiempo, hora: c.hora || undefined, alimentos: limpiar(c.alimentos), bebidas: limpiar(c.bebidas),
    observaciones: c.observaciones.trim() || undefined,
  })).filter((c) => c.alimentos.length || c.bebidas.length || c.observaciones);
  if (!comidas.length && !r.observaciones.trim()) return null;
  comidas.forEach((c) => {
    if ([...c.alimentos, ...c.bebidas].some((x) => !x.alimento)) {
      throw new Error(`${NOMBRE_TIEMPO[c.tiempo]}: escribe el nombre del alimento o bebida en cada renglón con cantidad o porción.`);
    }
  });
  if (!comidas.length) throw new Error('Registra al menos un alimento o bebida en algún tiempo de comida.');
  if (!r.fechaRecordada) throw new Error('Indica el día que se recuerda.');
  return { fechaRecordada: r.fechaRecordada, diaHabitual: r.diaHabitual, observaciones: r.observaciones.trim() || undefined, comidas };
}

/* Renglones de alimentos o bebidas de un tiempo de comida */
function Renglones({ titulo, lista, prefijo, onCambio }) {
  const cambiar = (i, campo, valor) => onCambio(lista.map((r, j) => (j === i ? { ...r, [campo]: valor } : r)));
  return (
    <div className="recordatorio__renglones">
      <span className="recordatorio__subtitulo">{titulo}</span>
      {lista.map((r, i) => (
        <div key={i} className="recordatorio__renglon">
          <input aria-label={`${titulo}: nombre ${i + 1}`} id={`${prefijo}-${i}-a`} value={r.alimento} maxLength={200}
            placeholder={titulo === 'Bebidas' ? 'Ej. café con leche' : 'Ej. huevo revuelto'} onChange={(e) => cambiar(i, 'alimento', e.target.value)} />
          <input aria-label={`${titulo}: cantidad ${i + 1}`} value={r.cantidad} maxLength={60} placeholder="Cantidad"
            onChange={(e) => cambiar(i, 'cantidad', e.target.value)} />
          <input aria-label={`${titulo}: porción o medida ${i + 1}`} value={r.porcion} maxLength={60} placeholder="Porción / medida"
            onChange={(e) => cambiar(i, 'porcion', e.target.value)} />
          {lista.length > 1 ? (
            <button type="button" className="boton boton--fantasma boton--chico boton--icono" title="Quitar"
              aria-label={`Quitar renglón ${i + 1} de ${titulo.toLowerCase()}`} onClick={() => onCambio(lista.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden="true" />
            </button>
          ) : <span aria-hidden="true" />}
        </div>
      ))}
      <button type="button" className="boton boton--fantasma boton--chico" onClick={() => onCambio([...lista, { ...RENGLON }])}>
        <Plus aria-hidden="true" /> Agregar renglón
      </button>
    </div>
  );
}

/**
 * Captura del recordatorio de 24 horas por tiempo de comida: hora, alimentos y bebidas
 * (cantidad y porción tal como las refiere el paciente) y observaciones.
 * Solo registra; no calcula energía ni equivalentes.
 */
function EditorRecordatorio({ valor, onCambio, idBase = 'r24' }) {
  const cambiarComida = (i, cambios) => onCambio({ ...valor, comidas: valor.comidas.map((c, j) => (j === i ? { ...c, ...cambios } : c)) });

  return (
    <div className="recordatorio">
      <div className="formulario recordatorio__general">
        <div className="campo">
          <label htmlFor={`${idBase}-fecha`}>Día que se recuerda *</label>
          <input id={`${idBase}-fecha`} type="date" value={valor.fechaRecordada} max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => onCambio({ ...valor, fechaRecordada: e.target.value })} />
        </div>
        <fieldset className="grupo-opciones">
          <legend>¿Fue un día habitual?</legend>
          <div className="grupo-opciones__lista">
            {[[true, 'Sí'], [false, 'No (fiesta, viaje, enfermedad…)']].map(([v, t]) => (
              <label key={String(v)} className={`opcion-chip${valor.diaHabitual === v ? ' opcion-chip--activa' : ''}`}>
                <input type="radio" name={`${idBase}-habitual`} checked={valor.diaHabitual === v} onChange={() => onCambio({ ...valor, diaHabitual: v })} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {valor.comidas.map((c, i) => (
        <details key={c.tiempo} className="recordatorio__tiempo" open={i === 0 || c.alimentos.some((a) => a.alimento) || c.bebidas.some((a) => a.alimento)}>
          <summary>
            {NOMBRE_TIEMPO[c.tiempo]}
            {(c.alimentos.some((a) => a.alimento) || c.bebidas.some((a) => a.alimento)) && (
              <span className="insignia insignia--info">{[...c.alimentos, ...c.bebidas].filter((a) => a.alimento).length} registrado(s)</span>
            )}
          </summary>
          <div className="recordatorio__cuerpo">
            <div className="campo recordatorio__hora">
              <label htmlFor={`${idBase}-${c.tiempo}-hora`}>Hora</label>
              <input id={`${idBase}-${c.tiempo}-hora`} type="time" value={c.hora} onChange={(e) => cambiarComida(i, { hora: e.target.value })} />
            </div>
            <Renglones titulo="Alimentos" lista={c.alimentos} prefijo={`${idBase}-${c.tiempo}-al`} onCambio={(alimentos) => cambiarComida(i, { alimentos })} />
            <Renglones titulo="Bebidas" lista={c.bebidas} prefijo={`${idBase}-${c.tiempo}-be`} onCambio={(bebidas) => cambiarComida(i, { bebidas })} />
            <div className="campo">
              <label htmlFor={`${idBase}-${c.tiempo}-obs`}>Observaciones</label>
              <input id={`${idBase}-${c.tiempo}-obs`} value={c.observaciones} maxLength={500} placeholder="Ej. comió fuera de casa, preparación con aceite"
                onChange={(e) => cambiarComida(i, { observaciones: e.target.value })} />
            </div>
          </div>
        </details>
      ))}

      <div className="campo">
        <label htmlFor={`${idBase}-obs`}>Observaciones generales</label>
        <textarea id={`${idBase}-obs`} value={valor.observaciones} maxLength={1000} onChange={(e) => onCambio({ ...valor, observaciones: e.target.value })} />
      </div>
    </div>
  );
}

export default EditorRecordatorio;
