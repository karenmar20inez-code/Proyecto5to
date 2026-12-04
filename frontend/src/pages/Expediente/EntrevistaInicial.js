import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import FormPreferencias from '../../components/PlanAlimentario/FormPreferencias';
import EditorRecordatorio, { recordatorioInicial, datosRecordatorio } from '../../components/Recordatorio24h/EditorRecordatorio';
import { antecedentesApi, generadorApi, pacientesApi, recordatoriosApi } from '../../services/api';
import './EntrevistaInicial.css';

/* Campos de cada renglón: [clave, etiqueta, tipo, opciones?] */
const PARENTESCOS = ['Madre', 'Padre', 'Hermano/a', 'Abuelo/a materno', 'Abuelo/a paterno', 'Otro'];

/**
 * A. Antecedentes. Cada sección guarda en la categoría de antecedentes de siempre (cifrados y versionados).
 * `requerida`: hay que responder Sí o No si aún no hay nada registrado (seguridad del plan de alimentación).
 */
const SECCIONES = [
  {
    clave: 'personal_patologico', categorias: ['personal_patologico'], titulo: 'Antecedentes personales',
    pregunta: '¿Ha tenido enfermedades, cirugías o problemas de salud importantes?', placeholder: 'Ej. gastritis, anemia, apendicectomía',
    negacion: 'Niega antecedentes personales patológicos', campos: [],
  },
  {
    clave: 'heredofamiliar', categorias: ['heredofamiliar'], titulo: 'Antecedentes familiares',
    pregunta: '¿Algún familiar directo tiene diabetes, hipertensión, obesidad, cáncer u otra enfermedad?', placeholder: 'Ej. diabetes tipo 2',
    negacion: 'Niega antecedentes heredofamiliares', campos: [['parentesco', 'Parentesco', 'select', PARENTESCOS]],
  },
  {
    clave: 'enfermedad', categorias: ['enfermedad'], titulo: 'Patologías actuales',
    pregunta: '¿Tiene alguna enfermedad diagnosticada actualmente?', placeholder: 'Ej. hipertensión arterial',
    negacion: 'Niega enfermedades diagnosticadas', campos: [['tratamiento', 'Tratamiento actual', 'text']],
  },
  {
    clave: 'alergia', categorias: ['alergia', 'intolerancia'], titulo: 'Alergias e intolerancias', requerida: true,
    pregunta: '¿Tiene alguna alergia o intolerancia a algún alimento?', placeholder: 'Ej. cacahuate, lactosa, camarón',
    negacion: 'Niega alergias alimentarias', campos: [['tipo', 'Tipo', 'select', ['Alergia', 'Intolerancia']], ['reaccion', '¿Qué le pasa?', 'text']],
  },
  {
    clave: 'medicamento', categorias: ['medicamento'], titulo: 'Medicamentos actuales', requerida: true,
    pregunta: '¿Toma algún medicamento actualmente?', placeholder: 'Ej. metformina',
    negacion: 'Niega consumo de medicamentos', campos: [['dosis', 'Dosis', 'text'], ['frecuencia', 'Frecuencia', 'text']],
  },
  {
    clave: 'nutricional', categorias: ['nutricional'], titulo: 'Antecedentes nutricionales',
    pregunta: '¿Ha llevado dietas, tratamientos nutricionales o tenido cambios importantes de peso?', placeholder: 'Ej. dieta baja en sodio en 2024, bajó 10 kg',
    negacion: 'Niega antecedentes nutricionales relevantes', campos: [],
  },
];

/* C. Suplementación */
const SUPLEMENTO = {
  clave: 'suplemento', categorias: ['suplemento'], titulo: 'Suplementación', requerida: true,
  pregunta: '¿El paciente consume suplementos?', placeholder: 'Ej. proteína de suero, vitamina D, omega 3',
  negacion: 'Niega consumo de suplementos',
  campos: [['dosis', 'Dosis', 'text'], ['frecuencia', 'Frecuencia', 'text'], ['motivo', 'Motivo', 'text'], ['observaciones', 'Observaciones', 'text']],
};

const PASOS = ['Antecedentes', 'Recordatorio de 24 horas', 'Suplementación', 'Peso habitual y preferencias'];

const renglonVacio = (seccion) => ({ descripcion: '', ...Object.fromEntries(seccion.campos.map(([k, , tipo, ops]) => [k, tipo === 'select' && k === 'tipo' ? ops[0] : ''])) });
const respuestaVacia = (seccion) => ({ resp: '', filas: [renglonVacio(seccion)] });

/* Antecedente listo para la API a partir de un renglón */
function antecedenteDeRenglon(seccion, f) {
  const detalle = {};
  let categoria = seccion.categorias[0];
  let observaciones;
  seccion.campos.forEach(([k]) => {
    const v = String(f[k] || '').trim();
    if (!v) return;
    if (k === 'tipo') categoria = v === 'Intolerancia' ? 'intolerancia' : 'alergia';
    else if (k === 'observaciones') observaciones = v;
    else if (k === 'reaccion' && categoria === 'intolerancia') detalle.sintomas = v;
    else detalle[k] = v;
  });
  return { categoria, descripcion: f.descripcion.trim(), estado: 'activo', ...(Object.keys(detalle).length && { detalle }), ...(observaciones && { observaciones }) };
}

/* Pregunta Sí/No con renglones para registrar lo que refiere el paciente */
function Pregunta({ seccion, valor, onCambio, registrados }) {
  const activos = registrados.filter((a) => a.estado !== 'negado');
  const negado = registrados.some((a) => a.estado === 'negado');
  const obligatoria = seccion.requerida && !registrados.length;
  const cambiarFila = (i, campo, v) => onCambio({ ...valor, filas: valor.filas.map((f, j) => (j === i ? { ...f, [campo]: v } : f)) });
  const id = `hc-${seccion.clave}`;

  return (
    <section className="entrevista__paso" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>{seccion.titulo}</h3>
      {activos.length > 0 && <p className="aviso">Ya registrado: {activos.map((a) => a.descripcion).join(' · ')}. Puedes agregar más si el paciente menciona otros.</p>}
      {!activos.length && negado && <p className="aviso">Ya se registró que lo niega. Si ahora menciona alguno, agrégalo.</p>}
      <fieldset className="grupo-opciones">
        <legend>{seccion.pregunta}{obligatoria && ' *'}</legend>
        <div className="grupo-opciones__lista">
          {[['si', 'Sí'], ['no', registrados.length ? 'No tiene otros' : 'No']].map(([v, t]) => (
            <label key={v} className={`opcion-chip${valor.resp === v ? ' opcion-chip--activa' : ''}`}>
              <input type="radio" name={`${id}-resp`} value={v} checked={valor.resp === v} onChange={() => onCambio({ ...valor, resp: v })} />
              <span>{t}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {valor.resp === 'si' && (
        <div className="entrevista__alergias">
          {valor.filas.map((f, i) => (
            <div key={i} className={`entrevista__fila entrevista__fila--c${Math.min(seccion.campos.length + 1, 3)}`}>
              <div className="campo">
                <label htmlFor={`${id}-d-${i}`}>{seccion.clave === 'suplemento' ? 'Nombre del suplemento' : 'Descripción'}</label>
                <input id={`${id}-d-${i}`} value={f.descripcion} maxLength={200} placeholder={seccion.placeholder} onChange={(e) => cambiarFila(i, 'descripcion', e.target.value)} />
              </div>
              {seccion.campos.map(([k, etiqueta, tipo, opciones]) => (
                <div className="campo" key={k}>
                  <label htmlFor={`${id}-${k}-${i}`}>{etiqueta}</label>
                  {tipo === 'select' ? (
                    <select id={`${id}-${k}-${i}`} value={f[k]} onChange={(e) => cambiarFila(i, k, e.target.value)}>
                      {k !== 'tipo' && <option value="">—</option>}
                      {opciones.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input id={`${id}-${k}-${i}`} value={f[k]} maxLength={k === 'observaciones' ? 500 : 200} onChange={(e) => cambiarFila(i, k, e.target.value)} />
                  )}
                </div>
              ))}
              {valor.filas.length > 1 && (
                <button type="button" className="boton boton--fantasma boton--chico boton--icono entrevista__quitar" title="Quitar"
                  aria-label={`Quitar el renglón ${i + 1} de ${seccion.titulo.toLowerCase()}`}
                  onClick={() => onCambio({ ...valor, filas: valor.filas.filter((_, j) => j !== i) })}><Trash2 aria-hidden="true" /></button>
              )}
            </div>
          ))}
          <button type="button" className="boton boton--secundario boton--chico" onClick={() => onCambio({ ...valor, filas: [...valor.filas, renglonVacio(seccion)] })}>
            <Plus aria-hidden="true" /> Agregar otro
          </button>
        </div>
      )}
    </section>
  );
}

/* Valida una pregunta; devuelve el mensaje de error o '' */
function errorPregunta(seccion, valor, registrados) {
  if (seccion.requerida && !registrados.length && !valor.resp) return `${seccion.titulo}: responde Sí o No.`;
  if (valor.resp === 'si' && !valor.filas.some((f) => f.descripcion.trim())) return `${seccion.titulo}: escribe al menos uno o marca «No».`;
  if (valor.resp === 'si' && valor.filas.some((f) => !f.descripcion.trim() && Object.entries(f).some(([k, v]) => k !== 'descripcion' && k !== 'tipo' && String(v).trim()))) {
    return `${seccion.titulo}: falta la descripción en un renglón.`;
  }
  return '';
}

/**
 * Historia clínica nutricional (superusuario y nutriólogo, desde el expediente). Asistente por pasos:
 *  A. Antecedentes (personales, familiares, patologías, alergias e intolerancias, medicamentos, nutricionales)
 *  B. Recordatorio de 24 horas por tiempo de comida
 *  C. Suplementación (¿consume suplementos? → nombre, dosis, frecuencia, motivo y observaciones)
 *  D. Peso habitual y preferencias de alimentación y consulta (las mismas del portal)
 * Todo se guarda al final, cada respuesta en su lugar de siempre: antecedentes (cifrados y versionados),
 * recordatorio de 24 h (cifrado y versionado), peso habitual del paciente y preferencias.
 * "No" registra la negación explícita (p. ej. "Niega alergias alimentarias").
 */
function EntrevistaInicial({ abierto, onCerrar, pacienteId, pesoHabitualKg, onGuardado }) {
  const [paso, setPaso] = useState(0);
  const [info, setInfo] = useState(null);
  const [registrados, setRegistrados] = useState([]);
  const [respuestas, setRespuestas] = useState({});
  const [recordatorio, setRecordatorio] = useState(recordatorioInicial());
  const [peso, setPeso] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardado = useRef(new Set()); // lo ya guardado si un intento anterior falló a medias (no se duplica)

  useEffect(() => {
    if (!abierto) return;
    setPaso(0); setError(''); guardado.current = new Set();
    setRespuestas(Object.fromEntries([...SECCIONES, SUPLEMENTO].map((s) => [s.clave, respuestaVacia(s)])));
    setRecordatorio(recordatorioInicial());
    setPeso(pesoHabitualKg != null ? String(pesoHabitualKg) : '');
    setInfo(null);
    generadorApi.preferencias(pacienteId).then(setInfo).catch((e) => setError(e.message));
    antecedentesApi.listar(pacienteId).then((d) => setRegistrados(d.antecedentes || [])).catch((e) => setError(e.message));
  }, [abierto, pacienteId, pesoHabitualKg]);

  const deSeccion = (s) => registrados.filter((a) => s.categorias.includes(a.categoria));
  const cambiar = (clave) => (v) => setRespuestas((r) => ({ ...r, [clave]: v }));

  /* Validación del paso actual antes de avanzar */
  const validarPaso = (n) => {
    if (n === 0) return SECCIONES.map((s) => errorPregunta(s, respuestas[s.clave], deSeccion(s))).find(Boolean) || '';
    if (n === 1) { try { datosRecordatorio(recordatorio); return ''; } catch (e) { return e.message; } }
    if (n === 2) return errorPregunta(SUPLEMENTO, respuestas.suplemento, deSeccion(SUPLEMENTO));
    if (n === 3 && peso !== '' && !(Number(peso) >= 1 && Number(peso) <= 400)) return 'El peso habitual debe estar entre 1 y 400 kg.';
    return '';
  };
  const ir = (destino) => {
    if (destino > paso) {
      const msg = validarPaso(paso);
      if (msg) { setError(msg); return; }
    }
    setError(''); setPaso(destino);
  };

  /* Guarda una sola vez cada parte (si un intento falla a medias, al reintentar no se duplica) */
  const unaVez = async (clave, fn) => {
    if (guardado.current.has(clave)) return;
    await fn();
    guardado.current.add(clave);
  };

  const guardarSeccion = async (s) => {
    const v = respuestas[s.clave];
    const previos = deSeccion(s);
    if (v.resp === 'si') {
      const filas = v.filas.filter((f) => f.descripcion.trim());
      for (const [i, f] of filas.entries()) {
        // eslint-disable-next-line no-await-in-loop
        await unaVez(`${s.clave}-${i}`, () => antecedentesApi.crear(pacienteId, antecedenteDeRenglon(s, f)));
      }
    } else if (v.resp === 'no' && !previos.length) {
      await unaVez(`${s.clave}-no`, () => antecedentesApi.crear(pacienteId, { categoria: s.categorias[0], descripcion: s.negacion, estado: 'negado' }));
    }
  };

  const guardar = async (preferencias) => {
    const msg = [0, 1, 2, 3].map(validarPaso).find(Boolean);
    if (msg) { setError(msg); return; }
    setError(''); setGuardando(true);
    try {
      for (const s of [...SECCIONES, SUPLEMENTO]) await guardarSeccion(s); // eslint-disable-line no-await-in-loop
      const r24 = datosRecordatorio(recordatorio);
      if (r24) await unaVez('recordatorio', () => recordatoriosApi.crear(pacienteId, r24));
      const pesoActual = pesoHabitualKg != null ? String(pesoHabitualKg) : '';
      if (peso !== pesoActual) await unaVez('peso', () => pacientesApi.actualizar(pacienteId, { pesoHabitualKg: peso === '' ? null : Number(peso) }));
      await generadorApi.guardarPreferencias(pacienteId, preferencias);
      onGuardado?.();
      onCerrar();
    } catch (e) {
      setError(`${e.message} Lo que ya se guardó no se duplicará al reintentar.`);
    } finally {
      setGuardando(false);
    }
  };

  const anterior = paso > 0 && (
    <button type="button" className="boton boton--secundario" onClick={() => ir(paso - 1)}><ChevronLeft aria-hidden="true" /> Anterior</button>
  );

  return (
    <Modal abierto={abierto} titulo="Historia clínica nutricional" onCerrar={onCerrar} ancho={860} cerrarAlFondo={false}
      descripcion="Hazle estas preguntas al paciente. Todo se guarda en su expediente al terminar.">
      <ol className="asistente-pasos" aria-label="Pasos de la historia clínica">
        {PASOS.map((t, i) => (
          <li key={t} className={`asistente-pasos__paso${i === paso ? ' asistente-pasos__paso--activo' : ''}${i < paso ? ' asistente-pasos__paso--hecho' : ''}`}
            aria-current={i === paso ? 'step' : undefined}>
            <span className="entrevista__numero">{String.fromCharCode(65 + i)}</span> <span className="asistente-pasos__texto">{t}</span>
          </li>
        ))}
      </ol>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {paso === 0 && respuestas.alergia && SECCIONES.map((s) => (
        <Pregunta key={s.clave} seccion={s} valor={respuestas[s.clave]} onCambio={cambiar(s.clave)} registrados={deSeccion(s)} />
      ))}

      {paso === 1 && (
        <section className="entrevista__paso" aria-labelledby="hc-r24">
          <h3 id="hc-r24">Recordatorio de 24 horas</h3>
          <p className="campo__ayuda">Pregunta qué comió y bebió el paciente el día anterior, desde que despertó hasta que se durmió. Es opcional: si lo dejas vacío no se registra.
            Solo se guarda lo referido; no se calculan calorías.</p>
          <EditorRecordatorio valor={recordatorio} onCambio={setRecordatorio} idBase="hc-r24" />
        </section>
      )}

      {paso === 2 && respuestas.suplemento && (
        <Pregunta seccion={SUPLEMENTO} valor={respuestas.suplemento} onCambio={cambiar('suplemento')} registrados={deSeccion(SUPLEMENTO)} />
      )}

      {paso === 3 && (
        <>
          <section className="entrevista__paso" aria-labelledby="hc-peso">
            <h3 id="hc-peso">Peso habitual</h3>
            <div className="campo" style={{ maxWidth: 260 }}>
              <label htmlFor="hc-peso-kg">Peso habitual referido (kg)</label>
              <input id="hc-peso-kg" type="number" min="1" max="400" step="0.1" value={peso} onChange={(e) => setPeso(e.target.value)} />
              <span className="campo__ayuda">Opcional. Se usa para el porcentaje de pérdida de peso; el peso actual se mide en Antropometría.</span>
            </div>
          </section>
          <section className="entrevista__paso" aria-labelledby="hc-pref">
            <h3 id="hc-pref">Alimentación, restricciones y consultas</h3>
            {!info ? <div className="esqueleto" style={{ height: 200 }} /> : (
              <FormPreferencias key={info.preferencias?.updatedAt || 'nuevas'} valores={info.preferencias} catalogos={info.catalogos}
                guardando={guardando} onGuardar={guardar} textoGuardar="Guardar historia clínica" extraAcciones={() => anterior} />
            )}
          </section>
        </>
      )}

      {paso < 3 && (
        <div className="formulario-acciones">
          {anterior}
          <button type="button" className="boton boton--primario" onClick={() => ir(paso + 1)}>Siguiente <ChevronRight aria-hidden="true" /></button>
        </div>
      )}
    </Modal>
  );
}

export default EntrevistaInicial;
