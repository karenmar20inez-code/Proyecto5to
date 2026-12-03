/**
 * Aplica el motor de fórmulas a una medición del expediente.
 * No accede a la base de datos: recibe los datos ya cargados.
 *
 * Cada indicador queda con su `origen`:
 *   - 'medido'    → valor capturado directamente
 *   - 'calculado' → operación aritmética sobre datos medidos
 *   - 'estimado'  → ecuación predictiva (ajustable por el nutriólogo)
 *   - 'prescrito' → definido por el nutriólogo en la prescripción
 */
const F = require('./formulas');

/* Ejecuta una fórmula sin romper la evaluación completa si un dato es inválido */
function seguro(fn, ...args) {
  try {
    const r = fn(...args);
    return { ...r, origen: r.tipo };
  } catch (error) {
    if (error instanceof F.ErrorValidacion) {
      return { valor: null, origen: 'error', error: error.message, campo: error.campo, faltantes: [], advertencias: [] };
    }
    throw error;
  }
}

/**
 * @param {object} p
 * @param {object} p.paciente      Documento de paciente (edad, sexo, estatura, peso inicial)
 * @param {object} p.medicion      Medición a evaluar
 * @param {object} [p.prescripcion] Prescripción vigente a la fecha de la medición
 * @param {number} [p.pesoInicialKg] Peso de referencia inicial (primera medición o registro)
 */
function evaluarMedicion({ paciente = {}, medicion = {}, prescripcion = null, pesoInicialKg = null }) {
  const estaturaCm = medicion.estaturaCm ?? paciente.estatura ?? null;
  const pesoKg = medicion.pesoKg ?? null;
  const pr = prescripcion || {};

  const imc = seguro(F.imc, { pesoKg, estaturaCm, edad: paciente.edad });
  if (imc.valor !== null) imc.categoriaReferencia = F.categoriaImcOMS(imc.valor);
  // Adulto mayor (≥ 65 años): categoría de Lipschitz además de la OMS (no la sustituye)
  if (imc.valor !== null && paciente.edad != null && Number(paciente.edad) >= F.EDAD_ADULTO_MAYOR) {
    imc.categoriaAdultoMayor = F.categoriaImcAdultoMayor(imc.valor);
  }

  const tmr = seguro(F.tmrMifflinStJeor, { pesoKg, estaturaCm, edad: paciente.edad, sexo: paciente.sexo });
  const get = seguro(F.gastoEnergeticoTotal, { tmrKcal: tmr.valor, factorActividad: pr.factorActividad });

  // Pesos de referencia (v1.1.0): IMC objetivo 22 por omisión, definido por la coordinación
  const pesoIdeal = seguro(F.pesoIdealImc, { estaturaCm, edad: paciente.edad });
  const pesoAjustado = seguro(F.pesoAjustado, { pesoKg, pesoIdealKg: pesoIdeal.valor });
  const adecuacionPeso = seguro(F.porcentajeAdecuacionPeso, { pesoKg, pesoIdealKg: pesoIdeal.valor });

  // Hidratación: con IMC ≥ 30 se calcula con el peso ajustado (si existe); con IMC < 30, igual que en 1.0.0
  const conPesoAjustado = imc.valor !== null && imc.valor >= 30 && pesoAjustado.valor !== null;
  const hidratacion = seguro(F.hidratacionEstimada, {
    pesoKg,
    mlPorKg: pr.aguaMlKg ?? 35,
    sexo: paciente.sexo,
    pesoReferenciaKg: conPesoAjustado ? pesoAjustado.valor : undefined,
  });
  if (conPesoAjustado && hidratacion.valor !== null) {
    hidratacion.advertencias = [...(hidratacion.advertencias || []),
      `IMC ≥ 30: se usó el peso ajustado (${pesoAjustado.valor} kg) para no sobreestimar el agua con el peso actual.`];
  }

  // Índice cintura-cadera con su categoría de referencia por sexo (OMS 2008); el valor no cambia
  const relacionCinturaCadera = seguro(F.relacionCinturaCadera, { cinturaCm: medicion.cinturaCm, caderaCm: medicion.caderaCm });
  if (relacionCinturaCadera.valor !== null) {
    const cat = F.categoriaIcc(relacionCinturaCadera.valor, paciente.sexo);
    relacionCinturaCadera.categoriaReferencia = cat.categoria;
    if (cat.advertencias.length) relacionCinturaCadera.advertencias = [...(relacionCinturaCadera.advertencias || []), ...cat.advertencias];
  }

  return {
    imc,
    tmr,
    get,
    balanceEnergetico: seguro(F.balanceEnergetico, { consumoKcal: medicion.consumoKcal, gastoKcal: get.valor }),
    cambioPeso: seguro(F.cambioPesoPorcentual, { pesoInicialKg, pesoActualKg: pesoKg }),
    relacionCinturaCadera,
    relacionCinturaEstatura: seguro(F.relacionCinturaEstatura, { cinturaCm: medicion.cinturaCm, estaturaCm }),
    composicion: seguro(F.composicionCorporal, { pesoKg, grasaPorcentaje: medicion.grasaPorcentaje }),
    macronutrientes: seguro(F.distribucionMacronutrientes, {
      kcal: pr.kcalObjetivo,
      proteinasPct: pr.proteinasPct,
      carbohidratosPct: pr.carbohidratosPct,
      grasasPct: pr.grasasPct,
    }),
    requerimientoProteico: seguro(F.requerimientoProteico, { pesoKg, gramosPorKg: pr.proteinaGKg }),
    hidratacion,
    progresoPeso: seguro(F.progresoHaciaObjetivo, {
      valorInicial: pesoInicialKg,
      valorActual: pesoKg,
      valorObjetivo: pr.pesoObjetivoKg,
    }),
    pesoIdeal,
    pesoAjustado,
    adecuacionPeso,
    cintura: seguro(F.circunferenciaCintura, { cinturaCm: medicion.cinturaCm, sexo: paciente.sexo }),
    perdidaPesoHabitual: seguro(F.perdidaPesoHabitual, { pesoHabitualKg: paciente.pesoHabitualKg, pesoActualKg: pesoKg }),
  };
}

/* Indicadores que no admiten ajuste manual: el peso ajustado y la adecuación dependen del peso ideal,
   y ajustar uno solo dejaría los demás incoherentes. Si hace falta otro peso de referencia, se cambia
   la prescripción o la medición y se genera una evaluación nueva. */
// `cintura` es un valor medido: se corrige con una nueva versión de la medición, no con un ajuste.
const NO_AJUSTABLES = ['pesoIdeal', 'pesoAjustado', 'adecuacionPeso', 'cintura'];
const esAjustable = (indicador) => typeof indicador === 'string' && !NO_AJUSTABLES.includes(indicador);

/** Aplica los ajustes manuales del nutriólogo sin perder el valor original. */
function resultadosConAjustes(resultados = {}, ajustes = []) {
  const finales = JSON.parse(JSON.stringify(resultados));
  ajustes
    .filter((a) => a.vigente !== false && esAjustable(a.indicador)) // un ajuste de un peso de referencia no se aplica (queda en el historial)
    .forEach((a) => {
      if (!Object.prototype.hasOwnProperty.call(finales, a.indicador) || !finales[a.indicador]) return;
      finales[a.indicador] = {
        ...finales[a.indicador],
        valorOriginal: finales[a.indicador].valor,
        valor: a.valor,
        origen: 'ajustado',
        ajuste: { motivo: a.motivo, responsable: a.responsable, fecha: a.fecha },
      };
    });
  return finales;
}

module.exports = { evaluarMedicion, resultadosConAjustes, esAjustable, NO_AJUSTABLES };
