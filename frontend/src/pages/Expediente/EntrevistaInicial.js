import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import FormPreferencias from '../../components/PlanAlimentario/FormPreferencias';
import { antecedentesApi, generadorApi } from '../../services/api';
import './EntrevistaInicial.css';

const FILA_VACIA = { categoria: 'alergia', descripcion: '', reaccion: '' };

/**
 * Entrevista inicial del paciente (superusuario y nutriólogo, desde el expediente).
 * Hace las preguntas en orden y guarda cada respuesta en su lugar de siempre:
 *  - Alergias e intolerancias → antecedentes de la Historia clínica (cifrados y versionados);
 *    si no tiene, se registra la negación explícita ("Niega alergias alimentarias").
 *  - Alimentación, restricciones religiosas, gustos, comidas al día y modalidad de consulta
 *    → preferencias del paciente (las mismas que edita él en su portal).
 */
function EntrevistaInicial({ abierto, onCerrar, pacienteId, alergiasRegistradas = [], alergiasNegadas = false, onGuardado }) {
  const [info, setInfo] = useState(null);
  const [tiene, setTiene] = useState('');
  const [filas, setFilas] = useState([{ ...FILA_VACIA }]);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const yaRegistradas = alergiasRegistradas.length > 0;

  useEffect(() => {
    if (!abierto) return;
    setError(''); setTiene(''); setFilas([{ ...FILA_VACIA }]);
    generadorApi.preferencias(pacienteId).then(setInfo).catch((e) => setError(e.message));
  }, [abierto, pacienteId]);

  const cambiarFila = (i, campo, valor) => setFilas((l) => l.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));

  const guardar = async (preferencias) => {
    setError('');
    // 1) Validar la pregunta de alergias antes de guardar nada
    const nuevas = filas.filter((f) => f.descripcion.trim());
    if (!yaRegistradas && !alergiasNegadas && !tiene) { setError('Responde si el paciente tiene alergias o intolerancias.'); return; }
    if (tiene === 'si' && nuevas.length === 0) { setError('Escribe al menos una alergia o intolerancia, o marca que no tiene.'); return; }
    setGuardando(true);
    try {
      // 2) Alergias → Historia clínica
      if (tiene === 'si') {
        for (const f of nuevas) {
          // eslint-disable-next-line no-await-in-loop
          await antecedentesApi.crear(pacienteId, {
            categoria: f.categoria, descripcion: f.descripcion.trim(), estado: 'activo',
            ...(f.reaccion.trim() ? { detalle: { reaccion: f.reaccion.trim() } } : {}),
          });
        }
      } else if (tiene === 'no' && !yaRegistradas && !alergiasNegadas) {
        await antecedentesApi.crear(pacienteId, { categoria: 'alergia', descripcion: 'Niega alergias alimentarias', estado: 'negado' });
      }
      // 3) Preferencias (alimentación, restricciones, gustos, comidas, modalidad)
      await generadorApi.guardarPreferencias(pacienteId, preferencias);
      onGuardado?.();
      onCerrar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal abierto={abierto} titulo="Entrevista inicial" onCerrar={onCerrar} ancho={760} cerrarAlFondo={false}
      descripcion="Hazle estas preguntas al paciente. Las respuestas se guardan en su expediente.">
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <section className="entrevista__paso" aria-labelledby="ent-alergias">
        <h3 id="ent-alergias"><span className="entrevista__numero">1</span> Alergias e intolerancias</h3>
        {yaRegistradas && (
          <p className="aviso">Ya registradas: {alergiasRegistradas.map((a) => a.descripcion).join(' · ')}. Puedes agregar otras si el paciente menciona más.</p>
        )}
        {!yaRegistradas && alergiasNegadas && <p className="aviso">El paciente ya negó tener alergias. Si ahora menciona alguna, agrégala.</p>}
        <fieldset className="grupo-opciones">
          <legend>¿Tiene alguna alergia o intolerancia a algún alimento?{!yaRegistradas && !alergiasNegadas && ' *'}</legend>
          <div className="grupo-opciones__lista">
            {[['si', 'Sí'], ['no', yaRegistradas || alergiasNegadas ? 'No tiene otras' : 'No']].map(([v, t]) => (
              <label key={v} className={`opcion-chip${tiene === v ? ' opcion-chip--activa' : ''}`}>
                <input type="radio" name="ent-tiene" value={v} checked={tiene === v} onChange={() => setTiene(v)} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {tiene === 'si' && (
          <div className="entrevista__alergias">
            {filas.map((f, i) => (
              <div key={i} className="entrevista__fila">
                <div className="campo">
                  <label htmlFor={`ent-tipo-${i}`}>Tipo</label>
                  <select id={`ent-tipo-${i}`} value={f.categoria} onChange={(e) => cambiarFila(i, 'categoria', e.target.value)}>
                    <option value="alergia">Alergia</option>
                    <option value="intolerancia">Intolerancia</option>
                  </select>
                </div>
                <div className="campo">
                  <label htmlFor={`ent-desc-${i}`}>¿A qué alimento?</label>
                  <input id={`ent-desc-${i}`} value={f.descripcion} maxLength={200} placeholder="Ej. cacahuate, lactosa, camarón" onChange={(e) => cambiarFila(i, 'descripcion', e.target.value)} />
                </div>
                <div className="campo">
                  <label htmlFor={`ent-reac-${i}`}>¿Qué le pasa? (opcional)</label>
                  <input id={`ent-reac-${i}`} value={f.reaccion} maxLength={200} placeholder="Ej. urticaria, inflamación" onChange={(e) => cambiarFila(i, 'reaccion', e.target.value)} />
                </div>
                {filas.length > 1 && (
                  <button type="button" className="boton boton--fantasma boton--chico boton--icono entrevista__quitar" onClick={() => setFilas((l) => l.filter((_, j) => j !== i))}
                    aria-label={`Quitar la alergia ${i + 1}`} title="Quitar"><Trash2 aria-hidden="true" /></button>
                )}
              </div>
            ))}
            <button type="button" className="boton boton--secundario boton--chico" onClick={() => setFilas((l) => [...l, { ...FILA_VACIA }])}>
              <Plus aria-hidden="true" /> Agregar otra
            </button>
          </div>
        )}
      </section>

      <section className="entrevista__paso" aria-labelledby="ent-preferencias">
        <h3 id="ent-preferencias"><span className="entrevista__numero">2</span> Alimentación, restricciones y consultas</h3>
        {!info ? <div className="esqueleto" style={{ height: 200 }} /> : (
          <FormPreferencias key={info.preferencias?.updatedAt || 'nuevas'} valores={info.preferencias} catalogos={info.catalogos}
            guardando={guardando} onGuardar={guardar} textoGuardar="Guardar entrevista" />
        )}
      </section>
    </Modal>
  );
}

export default EntrevistaInicial;
