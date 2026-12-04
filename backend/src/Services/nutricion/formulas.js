/**
 * ============================================================
 *  LA NUTRIA · MOTOR DE CÁLCULOS NUTRICIONALES
 * ============================================================
 *  Funciones puras e independientes (sin acceso a BD ni a HTTP).
 *
 *  Todas devuelven un objeto `Resultado`:
 *    {
 *      valor:        number | object | null,
 *      unidad:       string,
 *      tipo:         'calculado' | 'estimado',
 *      formula:      identificador de la fórmula,
 *      faltantes:    string[]  (datos requeridos ausentes),
 *      advertencias: string[]  (restricciones de aplicación)
 *    }
 *
 *  - 'calculado': operación aritmética directa sobre datos medidos.
 *  - 'estimado':  ecuación predictiva poblacional; el profesional puede
 *                 ajustarla o sustituirla. Nunca es un diagnóstico.
 *
 *  Si falta un dato obligatorio NO se inventa: `valor` es null y el
 *  campo se lista en `faltantes`. Si un dato está fuera de rango
 *  fisiológico se lanza `ErrorValidacion`.
 *
 *  Unidades de entrada: kg, cm, años, kcal, %, ml.
 * ============================================================
 */

/* 1.1.0: pesos de referencia (peso ideal por IMC, peso ajustado, % de adecuación).
   Las evaluaciones guardadas conservan la versión con la que se calcularon. */
const VERSION_FORMULAS = '1.1.0';

class ErrorValidacion extends Error {
  constructor(campo, mensaje) {
    super(mensaje);
    this.name = 'ErrorValidacion';
    this.campo = campo;
  }
}

/* ---------- utilidades internas ---------- */

const esVacio = (v) => v === undefined || v === null || v === '' || Number.isNaN(v);

/** Convierte a número; '' / null / undefined → null. Lanza si no es numérico. */
function numero(campo, v, { min = -Infinity, max = Infinity } = {}) {
  if (esVacio(v)) return null;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) throw new ErrorValidacion(campo, `${campo} debe ser numérico`);
  if (n < min || n > max) {
    throw new ErrorValidacion(campo, `${campo} fuera de rango (${min} – ${max})`);
  }
  return n;
}

const redondear = (n, decimales = 2) =>
  n === null ? null : Math.round(n * 10 ** decimales) / 10 ** decimales;

function resultado(formula, unidad, tipo, valor, faltantes = [], advertencias = []) {
  return { valor: faltantes.length ? null : valor, unidad, tipo, formula, faltantes, advertencias };
}

function faltan(datos) {
  return Object.entries(datos).filter(([, v]) => v === null).map(([k]) => k);
}

/* Edad a partir de la cual se agrega la interpretación de IMC para adulto mayor */
const EDAD_ADULTO_MAYOR = 65;

/* Rangos fisiológicos aceptados (validación de captura, no de normalidad) */
const RANGOS = {
  pesoKg: { min: 1, max: 400 },
  estaturaCm: { min: 30, max: 250 },
  edad: { min: 0, max: 120 },
  cinturaCm: { min: 20, max: 300 },
  caderaCm: { min: 20, max: 300 },
  porcentaje: { min: 0, max: 100 },
  kcal: { min: 0, max: 15000 },
};

/* ============================================================
 * 1. ÍNDICE DE MASA CORPORAL
 * IMC = peso (kg) / estatura (m)²
 * Ref.: OMS. Obesity: preventing and managing the global epidemic. TRS 894, 2000.
 * Restricción: puntos de corte válidos para adultos (≥ 18 años).
 * ============================================================ */
function imc({ pesoKg, estaturaCm, edad } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const estatura = numero('estaturaCm', estaturaCm, RANGOS.estaturaCm);
  const años = numero('edad', edad, RANGOS.edad);
  const adv = [];
  if (años !== null && años < 18) {
    adv.push('En menores de 18 años el IMC debe interpretarse con percentiles por edad y sexo (OMS/CDC).');
  }
  if (años !== null && años >= EDAD_ADULTO_MAYOR) {
    adv.push('En adultos de 65 años o más los cortes de IMC del adulto pueden no aplicar; consulta la categoría de adulto mayor.');
  }
  const f = faltan({ pesoKg: peso, estaturaCm: estatura });
  const valor = f.length ? null : redondear(peso / (estatura / 100) ** 2, 1);
  return resultado('IMC', 'kg/m²', 'calculado', valor, f, adv);
}

/**
 * Categoría de referencia para adultos de 65 años o más (clasificación, no diagnóstico).
 * < 22 bajo peso · 22–27 normal · > 27 sobrepeso.
 * Ref.: Lipschitz DA. Screening for nutritional status in the elderly. Prim Care. 1994;21(1):55-67.
 */
function categoriaImcAdultoMayor(valorImc) {
  if (esVacio(valorImc)) return null;
  if (valorImc < CORTES.imcAdultoMayor.bajoPeso) return 'Bajo peso';
  if (valorImc <= CORTES.imcAdultoMayor.sobrepeso) return 'Normal';
  return 'Sobrepeso';
}

/** Categoría de referencia OMS para adultos (clasificación, no diagnóstico). */
function categoriaImcOMS(valorImc) {
  if (esVacio(valorImc)) return null;
  const c = CORTES.imcOms;
  if (valorImc < c.bajoPeso) return 'Bajo peso';
  if (valorImc < c.sobrepeso) return 'Normal';
  if (valorImc < c.obesidad) return 'Sobrepeso';
  if (valorImc < c.obesidad2) return 'Obesidad grado I';
  if (valorImc < c.obesidad3) return 'Obesidad grado II';
  return 'Obesidad grado III';
}

/* Cortes de clasificación (única fuente): los usan las funciones de categoría y los textos de rango de
   interpretacion.js, para que el rango mostrado nunca difiera del que clasifica. */
const CORTES = {
  imcOms: { bajoPeso: 18.5, sobrepeso: 25, obesidad: 30, obesidad2: 35, obesidad3: 40 },
  imcAdultoMayor: { bajoPeso: 22, sobrepeso: 27 }, // Lipschitz: < 22 bajo peso · 22–27 normal · > 27 sobrepeso
  imcTallaBaja: { sobrepeso: 23, obesidad: 25 }, // NOM-008: pendiente de confirmación por la coordinación
  icc: { Masculino: 0.90, Femenino: 0.85 },
  ice: { aumentado: 0.5, alto: 0.6 },
  adecuacion: { grave: 70, moderada: 80, leve: 90 }, // Blackburn: < 70 grave · 70–79 moderada · 80–90 leve
};

/* Talla baja en adultos (NOM-008): mujeres < 150 cm, hombres < 160 cm */
const TALLA_BAJA_CM = { Femenino: 150, Masculino: 160 };

/**
 * ¿Talla baja según la NOM-008? Devuelve null si falta la estatura o el sexo no es Femenino/Masculino.
 */
function esTallaBaja(estaturaCm, sexo) {
  if (esVacio(estaturaCm)) return null;
  const s = sexoBinario(sexo);
  if (!s) return null;
  return Number(estaturaCm) < TALLA_BAJA_CM[s];
}

/**
 * Categoría de IMC para adultos de talla baja (clasificación, no diagnóstico). Se muestra además de la OMS.
 * Sobrepeso IMC ≥ 23 y < 25 · Obesidad IMC ≥ 25.
 * Ref.: NOM-008-SSA3-2017, Para el tratamiento integral del sobrepeso y la obesidad (DOF 18/05/2018).
 *       Cortes pendientes de confirmación por la coordinación.
 */
function categoriaImcTallaBaja(valorImc) {
  if (esVacio(valorImc)) return null;
  if (valorImc >= CORTES.imcTallaBaja.obesidad) return 'Obesidad';
  if (valorImc >= CORTES.imcTallaBaja.sobrepeso) return 'Sobrepeso';
  return 'Sin sobrepeso';
}

/* ============================================================
 * 2. TASA METABÓLICA EN REPOSO · Mifflin-St Jeor
 * Hombres: 10·peso + 6.25·estatura − 5·edad + 5
 * Mujeres: 10·peso + 6.25·estatura − 5·edad − 161
 * Ref.: Mifflin MD, St Jeor ST, et al. Am J Clin Nutr. 1990;51(2):241-247.
 * Restricción: adultos 19–78 años de la muestra original. Si el sexo
 * no es Femenino/Masculino no se elige una ecuación automáticamente.
 * ============================================================ */
function tmrMifflinStJeor({ pesoKg, estaturaCm, edad, sexo } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const estatura = numero('estaturaCm', estaturaCm, RANGOS.estaturaCm);
  const años = numero('edad', edad, RANGOS.edad);
  const s = sexo === 'Masculino' || sexo === 'Femenino' ? sexo : null;
  const adv = [];
  if (!esVacio(sexo) && !s) {
    adv.push('La ecuación requiere sexo biológico Femenino o Masculino; el profesional debe definir el valor.');
  }
  if (años !== null && (años < 18 || años > 80)) {
    adv.push('Ecuación validada en adultos; fuera de ese rango la estimación es menos precisa.');
  }
  const f = faltan({ pesoKg: peso, estaturaCm: estatura, edad: años, sexo: s });
  let valor = null;
  if (!f.length) {
    valor = 10 * peso + 6.25 * estatura - 5 * años + (s === 'Masculino' ? 5 : -161);
    valor = redondear(valor, 0);
  }
  return resultado('Mifflin-St Jeor', 'kcal/día', 'estimado', valor, f, adv);
}

/* ============================================================
 * 3. GASTO ENERGÉTICO TOTAL estimado
 * GET = TMR × factor de actividad física
 * Ref.: FAO/OMS/UNU. Human energy requirements. 2004 (PAL 1.40 – 2.40).
 * El factor lo prescribe el nutriólogo.
 * Si el factor es un PAL de FAO/OMS/UNU 2004, ya incluye el efecto térmico de los
 * alimentos (ETA): no se suma un 10 % adicional de ETA sobre este resultado, sea cual
 * sea la ecuación del gasto basal (Mifflin-St Jeor, Harris-Benedict, FAO/OMS/UNU…).
 * ============================================================ */
function gastoEnergeticoTotal({ tmrKcal, factorActividad } = {}) {
  const tmr = numero('tmrKcal', tmrKcal, RANGOS.kcal);
  const factor = numero('factorActividad', factorActividad, { min: 1, max: 2.5 });
  const adv = [];
  if (factor !== null && factor < 1.2) adv.push('Factor menor a 1.2: verificar (reposo absoluto).');
  const f = faltan({ tmrKcal: tmr, factorActividad: factor });
  return resultado('TMR × factor de actividad', 'kcal/día', 'estimado',
    f.length ? null : redondear(tmr * factor, 0), f, adv);
}

/* ============================================================
 * 4. BALANCE ENERGÉTICO
 * Balance = energía consumida − gasto energético
 * (+) superávit, (−) déficit.
 * ============================================================ */
function balanceEnergetico({ consumoKcal, gastoKcal } = {}) {
  const consumo = numero('consumoKcal', consumoKcal, RANGOS.kcal);
  const gasto = numero('gastoKcal', gastoKcal, RANGOS.kcal);
  const f = faltan({ consumoKcal: consumo, gastoKcal: gasto });
  return resultado('Consumo − gasto', 'kcal/día', 'calculado',
    f.length ? null : redondear(consumo - gasto, 0), f,
    ['Depende de la exactitud del consumo registrado y del gasto estimado.']);
}

/* ============================================================
 * 5. PORCENTAJE DE CAMBIO DE PESO
 * %Δ = (peso actual − peso inicial) / peso inicial × 100
 * ============================================================ */
function cambioPesoPorcentual({ pesoInicialKg, pesoActualKg } = {}) {
  const inicial = numero('pesoInicialKg', pesoInicialKg, RANGOS.pesoKg);
  const actual = numero('pesoActualKg', pesoActualKg, RANGOS.pesoKg);
  const f = faltan({ pesoInicialKg: inicial, pesoActualKg: actual });
  return resultado('(actual − inicial) / inicial × 100', '%', 'calculado',
    f.length ? null : redondear(((actual - inicial) / inicial) * 100, 2), f);
}

/* ============================================================
 * 6. RELACIÓN CINTURA-CADERA
 * ICC = cintura (cm) / cadera (cm)
 * Ref.: OMS. Waist circumference and waist-hip ratio. Expert consultation, 2008.
 * ============================================================ */
function relacionCinturaCadera({ cinturaCm, caderaCm } = {}) {
  const cintura = numero('cinturaCm', cinturaCm, RANGOS.cinturaCm);
  const cadera = numero('caderaCm', caderaCm, RANGOS.caderaCm);
  const f = faltan({ cinturaCm: cintura, caderaCm: cadera });
  return resultado('cintura / cadera', 'razón', 'calculado',
    f.length ? null : redondear(cintura / cadera, 2), f);
}

/* Sexo válido para clasificar por sexo (igual criterio que Mifflin-St Jeor) */
const sexoBinario = (sexo) => (sexo === 'Masculino' || sexo === 'Femenino' ? sexo : null);
const AVISO_SEXO = 'La clasificación usa cortes por sexo Femenino o Masculino; el profesional debe interpretarla.';

/**
 * Categoría de referencia del índice cintura-cadera (clasificación, no diagnóstico).
 * Riesgo aumentado de complicaciones metabólicas: ≥ 0.90 hombres, ≥ 0.85 mujeres.
 * Ref.: WHO. Waist circumference and waist–hip ratio: report of a WHO expert consultation, 2008.
 * @returns {{ categoria: string|null, advertencias: string[] }}
 */
function categoriaIcc(valorIcc, sexo) {
  if (esVacio(valorIcc)) return { categoria: null, advertencias: [] };
  const s = sexoBinario(sexo);
  if (!s) return { categoria: null, advertencias: [AVISO_SEXO] };
  const corte = CORTES.icc[s];
  return { categoria: valorIcc >= corte ? 'Riesgo aumentado' : 'Sin riesgo aumentado', advertencias: [] };
}

/* Criterios de circunferencia de cintura (cm) por sexo */
const CRITERIOS_CINTURA = {
  // Alberti KGMM, Zimmet P, Shaw J. Metabolic syndrome — a new world-wide definition. A consensus statement
  // from the International Diabetes Federation. Diabet Med. 2006;23:469-480 (población de Centro y Sudamérica).
  IDF2006: {
    nombre: 'IDF 2006',
    cortes: { Masculino: [[90, 'Obesidad abdominal']], Femenino: [[80, 'Obesidad abdominal']] },
    sinRiesgo: 'Sin obesidad abdominal',
  },
  // WHO. Waist circumference and waist–hip ratio: report of a WHO expert consultation, 2008.
  OMS2008: {
    nombre: 'OMS 2008',
    cortes: {
      Masculino: [[102, 'Riesgo sustancialmente aumentado'], [94, 'Riesgo aumentado']],
      Femenino: [[88, 'Riesgo sustancialmente aumentado'], [80, 'Riesgo aumentado']],
    },
    sinRiesgo: 'Sin riesgo aumentado',
  },
};
/* Criterio por omisión definido por la coordinación */
const CRITERIO_CINTURA = 'IDF2006';

/**
 * Categoría de referencia de la circunferencia de cintura (clasificación, no diagnóstico).
 * @returns {{ categoria: string|null, criterio: string, advertencias: string[] }}
 */
function categoriaCintura(cinturaCm, sexo, criterio = CRITERIO_CINTURA) {
  const c = CRITERIOS_CINTURA[criterio];
  if (!c) throw new ErrorValidacion('criterio', `Criterio de cintura no válido (${Object.keys(CRITERIOS_CINTURA).join(', ')})`);
  if (esVacio(cinturaCm)) return { categoria: null, criterio: c.nombre, advertencias: [] };
  const s = sexoBinario(sexo);
  if (!s) return { categoria: null, criterio: c.nombre, advertencias: [AVISO_SEXO] };
  const corte = c.cortes[s].find(([minimo]) => cinturaCm >= minimo);
  return { categoria: corte ? corte[1] : c.sinRiesgo, criterio: c.nombre, advertencias: [] };
}

/**
 * Circunferencia de cintura medida, con su categoría de referencia (tipo 'medido': no hay cálculo).
 * Valida el rango de captura y agrega `categoriaReferencia` y `criterio`.
 */
function circunferenciaCintura({ cinturaCm, sexo, criterio = CRITERIO_CINTURA } = {}) {
  const cintura = numero('cinturaCm', cinturaCm, RANGOS.cinturaCm);
  const f = faltan({ cinturaCm: cintura });
  const cat = categoriaCintura(cintura, sexo, criterio);
  const r = resultado('circunferencia medida', 'cm', 'medido', cintura, f, cat.advertencias);
  if (r.valor !== null) { r.categoriaReferencia = cat.categoria; r.criterio = cat.criterio; }
  return r;
}

/* ============================================================
 * 7. RELACIÓN CINTURA-ESTATURA
 * ICE = cintura (cm) / estatura (cm)
 * Ref.: Ashwell M, Gibson S. BMJ Open. 2016;6:e010159.
 * ============================================================ */
function relacionCinturaEstatura({ cinturaCm, estaturaCm } = {}) {
  const cintura = numero('cinturaCm', cinturaCm, RANGOS.cinturaCm);
  const estatura = numero('estaturaCm', estaturaCm, RANGOS.estaturaCm);
  const f = faltan({ cinturaCm: cintura, estaturaCm: estatura });
  return resultado('cintura / estatura', 'razón', 'calculado',
    f.length ? null : redondear(cintura / estatura, 2), f);
}

/**
 * Categoría de referencia de la relación cintura-estatura (clasificación, no diagnóstico).
 * < 0.5 sin riesgo aumentado · 0.5–0.59 riesgo aumentado · ≥ 0.6 riesgo alto.
 * Ref.: Ashwell M, Gibson S. BMJ Open. 2016;6:e010159.
 */
function categoriaIce(valorIce) {
  if (esVacio(valorIce)) return null;
  if (valorIce >= CORTES.ice.alto) return 'Riesgo alto';
  if (valorIce >= CORTES.ice.aumentado) return 'Riesgo aumentado';
  return 'Sin riesgo aumentado';
}

/* ============================================================
 * 8. MASA GRASA Y MASA LIBRE DE GRASA
 * MG  = peso × %grasa / 100
 * MLG = peso − MG
 * La exactitud depende del método con el que se midió el %grasa
 * (bioimpedancia, plicometría, DEXA…).
 * ============================================================ */
function composicionCorporal({ pesoKg, grasaPorcentaje } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const grasa = numero('grasaPorcentaje', grasaPorcentaje, { min: 1, max: 75 });
  const f = faltan({ pesoKg: peso, grasaPorcentaje: grasa });
  let valor = null;
  if (!f.length) {
    const masaGrasaKg = redondear((peso * grasa) / 100, 2);
    valor = { masaGrasaKg, masaLibreGrasaKg: redondear(peso - masaGrasaKg, 2) };
  }
  return resultado('peso × %grasa', 'kg', 'calculado', valor, f,
    ['Derivado del % de grasa; su exactitud depende del método de medición.']);
}

/* ============================================================
 * 9. DISTRIBUCIÓN DE MACRONUTRIENTES
 * gramos = kcal × % / 100 / factor Atwater (P 4, HC 4, L 9 kcal/g)
 * Ref.: Factores generales de Atwater (FAO, 2003).
 * Los porcentajes los prescribe el nutriólogo y deben sumar 100 %.
 * ============================================================ */
const ATWATER = { proteinas: 4, carbohidratos: 4, grasas: 9 };

function distribucionMacronutrientes({ kcal, proteinasPct, carbohidratosPct, grasasPct } = {}) {
  const energia = numero('kcal', kcal, RANGOS.kcal);
  const p = numero('proteinasPct', proteinasPct, RANGOS.porcentaje);
  const c = numero('carbohidratosPct', carbohidratosPct, RANGOS.porcentaje);
  const g = numero('grasasPct', grasasPct, RANGOS.porcentaje);
  const f = faltan({ kcal: energia, proteinasPct: p, carbohidratosPct: c, grasasPct: g });
  if (!f.length && Math.abs(p + c + g - 100) > 0.5) {
    throw new ErrorValidacion('macronutrientes', `Los porcentajes deben sumar 100 % (suman ${redondear(p + c + g, 1)} %)`);
  }
  let valor = null;
  if (!f.length) {
    const bloque = (pct, clave) => ({
      porcentaje: pct,
      kcal: redondear((energia * pct) / 100, 0),
      gramos: redondear((energia * pct) / 100 / ATWATER[clave], 1),
    });
    valor = {
      proteinas: bloque(p, 'proteinas'),
      carbohidratos: bloque(c, 'carbohidratos'),
      grasas: bloque(g, 'grasas'),
    };
  }
  return resultado('Atwater 4-4-9', 'g/día', 'calculado', valor, f);
}

/* ============================================================
 * 10. REQUERIMIENTO PROTEICO
 * proteína (g/día) = peso (kg) × g/kg prescritos
 * Ref.: IOM DRI 2005 (RDA adulto 0.8 g/kg); los valores mayores
 * dependen de la condición clínica y los define el profesional.
 * ============================================================ */
function requerimientoProteico({ pesoKg, gramosPorKg } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const gkg = numero('gramosPorKg', gramosPorKg, { min: 0.3, max: 3.5 });
  const adv = [];
  if (gkg !== null && gkg > 2.2) adv.push('Prescripción > 2.2 g/kg: verificar indicación clínica y función renal.');
  if (gkg !== null && gkg < 0.8) adv.push('Prescripción < 0.8 g/kg (por debajo de la RDA para adultos).');
  const f = faltan({ pesoKg: peso, gramosPorKg: gkg });
  return resultado('peso × g/kg', 'g/día', 'calculado',
    f.length ? null : redondear(peso * gkg, 1), f, adv);
}

/* ============================================================
 * 11. HIDRATACIÓN (estimación orientativa)
 * agua (ml/día) = peso (kg) × ml/kg (por omisión 35 ml/kg)
 * 30–35 ml/kg es un criterio clínico orientativo de uso común; no se
 * confirmó una fuente primaria para ese intervalo.
 * Referencia de ingesta adecuada de agua total (bebidas + alimentos):
 *   EFSA Panel on Dietetic Products, Nutrition and Allergies. Scientific Opinion
 *   on Dietary Reference Values for water. EFSA Journal. 2010;8(3):1459
 *   → 2.0 L/día mujeres, 2.5 L/día hombres (adultos).
 * En adultos mayores, la guía ESPEN de geriatría (Volkert D, et al. Clin Nutr.
 * 2019;38:10-47) recomienda volúmenes fijos (1.6 L mujeres, 2.0 L hombres), no ml/kg.
 * `pesoReferenciaKg` (opcional) sustituye al peso actual, p. ej. el peso ajustado
 * en obesidad; sin él, el cálculo es el de la versión 1.0.0.
 * No aplica en insuficiencia renal/cardiaca u otras restricciones.
 * ============================================================ */
const AGUA_TOTAL_EFSA_L = { Femenino: 2.0, Masculino: 2.5 };

function hidratacionEstimada({ pesoKg, mlPorKg = 35, pesoReferenciaKg, sexo } = {}) {
  const pesoActual = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const referencia = numero('pesoReferenciaKg', pesoReferenciaKg, RANGOS.pesoKg);
  const factor = numero('mlPorKg', mlPorKg, { min: 20, max: 50 });
  const peso = referencia ?? pesoActual;
  const adv = ['Estimación orientativa para adultos sanos; ajustar según clima, actividad y condición clínica.'];
  if (referencia !== null) adv.push(`Calculada con un peso de referencia de ${referencia} kg en lugar del peso actual.`);
  if (AGUA_TOTAL_EFSA_L[sexo]) {
    adv.push(`Referencia EFSA 2010 de ingesta adecuada de agua total: ${AGUA_TOTAL_EFSA_L[sexo].toFixed(1)} L/día en ${sexo === 'Femenino' ? 'mujeres adultas' : 'hombres adultos'} (incluye el agua de los alimentos).`);
  }
  const f = faltan({ pesoKg: peso, mlPorKg: factor });
  return resultado('peso × ml/kg', 'ml/día', 'estimado',
    f.length ? null : redondear(peso * factor, 0), f, adv);
}

/* ============================================================
 * 12. EVOLUCIÓN DEL PESO RESPECTO AL OBJETIVO
 * progreso % = (inicial − actual) / (inicial − objetivo) × 100
 * Funciona para metas de pérdida o de ganancia. Puede ser < 0
 * (alejándose de la meta) o > 100 (meta superada).
 * ============================================================ */
function progresoHaciaObjetivo({ valorInicial, valorActual, valorObjetivo } = {}) {
  const ini = numero('valorInicial', valorInicial);
  const act = numero('valorActual', valorActual);
  const obj = numero('valorObjetivo', valorObjetivo);
  const f = faltan({ valorInicial: ini, valorActual: act, valorObjetivo: obj });
  const adv = [];
  let valor = null;
  if (!f.length) {
    if (ini === obj) {
      adv.push('El valor objetivo es igual al inicial: no hay recorrido que medir.');
    } else {
      valor = redondear(((ini - act) / (ini - obj)) * 100, 1);
    }
  }
  return resultado('(inicial − actual) / (inicial − objetivo) × 100', '%', 'calculado', valor, f, adv);
}

/* ============================================================
 * 13. CUMPLIMIENTO DE OBJETIVOS
 * Promedio del progreso de cada objetivo, acotado a [0, 100].
 * objetivos: [{ nombre, valorInicial, valorActual, valorObjetivo }]
 * ============================================================ */
function cumplimientoObjetivos(objetivos = []) {
  if (!Array.isArray(objetivos)) throw new ErrorValidacion('objetivos', 'objetivos debe ser una lista');
  const detalle = objetivos.map((o) => ({ nombre: o.nombre, progreso: progresoHaciaObjetivo(o).valor }));
  const validos = detalle.filter((d) => d.progreso !== null);
  const f = validos.length ? [] : ['objetivos'];
  const valor = validos.length
    ? {
        porcentaje: redondear(
          validos.reduce((t, d) => t + Math.min(100, Math.max(0, d.progreso)), 0) / validos.length, 1),
        detalle,
      }
    : null;
  return resultado('promedio de progreso acotado a 0–100', '%', 'calculado', valor, f);
}

/* ============================================================
 * 14. ADHERENCIA AL PLAN NUTRICIONAL
 * adherencia % = Σ puntaje / comidas registradas × 100
 * puntaje: cumplió = 1, parcial = 0.5, no cumplió = 0
 * Cobertura = registradas / programadas (si se conocen).
 * ============================================================ */
const PUNTAJE_ADHERENCIA = { cumplio: 1, parcial: 0.5, no: 0 };

function adherenciaPlan(registros = [], { comidasProgramadas } = {}) {
  if (!Array.isArray(registros)) throw new ErrorValidacion('registros', 'registros debe ser una lista');
  const validos = registros.filter((r) => r && r.estado in PUNTAJE_ADHERENCIA);
  const programadas = numero('comidasProgramadas', comidasProgramadas, { min: 0, max: 100000 });
  const f = validos.length ? [] : ['registros'];
  let valor = null;
  if (validos.length) {
    const puntos = validos.reduce((t, r) => t + PUNTAJE_ADHERENCIA[r.estado], 0);
    valor = {
      porcentaje: redondear((puntos / validos.length) * 100, 1),
      registradas: validos.length,
      cobertura: programadas ? redondear((validos.length / programadas) * 100, 1) : null,
    };
  }
  return resultado('Σ puntaje / registradas × 100', '%', 'calculado', valor, f,
    ['Basado en el autorreporte registrado; refleja solo las comidas registradas.']);
}

/* ============================================================
 * 15. PROMEDIO DE CONSUMO CALÓRICO
 * media aritmética de los registros con valor (ignora faltantes)
 * ============================================================ */
function promedioConsumoCalorico(registros = []) {
  if (!Array.isArray(registros)) throw new ErrorValidacion('registros', 'registros debe ser una lista');
  const valores = registros
    .map((r) => (typeof r === 'object' && r !== null ? r.kcal : r))
    .filter((v) => !esVacio(v))
    .map((v) => numero('kcal', v, RANGOS.kcal));
  const f = valores.length ? [] : ['registros'];
  return resultado('media aritmética', 'kcal/día', 'calculado',
    valores.length ? redondear(valores.reduce((a, b) => a + b, 0) / valores.length, 0) : null, f,
    valores.length ? [`Calculado con ${valores.length} registro(s).`] : []);
}

/* ============================================================
 * 16. VARIACIÓN SEMANAL / MENSUAL DE UN INDICADOR
 * Compara el último valor con el valor más cercano (anterior o igual)
 * a `dias` días antes. Tasa = Δ / días transcurridos × 7 (por semana).
 * serie: [{ fecha: 'YYYY-MM-DD' | Date, valor: number }]
 * ============================================================ */
const MS_DIA = 86400000;

function variacionPeriodo(serie = [], dias = 7) {
  if (!Array.isArray(serie)) throw new ErrorValidacion('serie', 'serie debe ser una lista');
  const ventana = numero('dias', dias, { min: 1, max: 3650 });
  const puntos = serie
    .filter((p) => p && !esVacio(p.valor) && p.fecha)
    .map((p) => ({ t: new Date(p.fecha).getTime(), valor: Number(p.valor) }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.valor))
    .sort((a, b) => a.t - b.t);

  const nombre = ventana === 7 ? 'semanal' : ventana === 30 ? 'mensual' : `${ventana} días`;
  if (puntos.length < 2) return resultado(`variación ${nombre}`, 'unidad del indicador', 'calculado', null, ['serie']);

  const ultimo = puntos[puntos.length - 1];
  const limite = ultimo.t - ventana * MS_DIA;
  const previos = puntos.filter((p) => p.t <= limite);
  const adv = [];
  let base = previos[previos.length - 1];
  if (!base) {
    base = puntos[0];
    adv.push(`No hay medición de hace ${ventana} días; se usa la más antigua disponible.`);
  }
  if (base === ultimo) return resultado(`variación ${nombre}`, 'unidad del indicador', 'calculado', null, ['serie']);

  const diasReales = (ultimo.t - base.t) / MS_DIA;
  const delta = ultimo.valor - base.valor;
  return resultado(`variación ${nombre}`, 'unidad del indicador', 'calculado', {
    delta: redondear(delta, 2),
    porcentaje: base.valor !== 0 ? redondear((delta / base.valor) * 100, 2) : null,
    diasComparados: redondear(diasReales, 1),
    tasaSemanal: redondear((delta / diasReales) * 7, 2),
  }, [], adv);
}

/* ============================================================
 * 17. PESO IDEAL POR IMC (peso de referencia)
 * peso ideal (kg) = IMC objetivo × estatura (m)²   (por omisión IMC 22)
 * Ref.: Lemmens HJ, Brodsky JB, Bernstein DP. Estimating ideal body weight —
 *       a new formula. Obes Surg. 2005;15(7):1082-1083.
 * Es un valor de referencia para cálculos, no una meta clínica ni un diagnóstico.
 * ============================================================ */
function pesoIdealImc({ estaturaCm, imcObjetivo = 22, edad } = {}) {
  const estatura = numero('estaturaCm', estaturaCm, RANGOS.estaturaCm);
  const objetivo = numero('imcObjetivo', imcObjetivo, { min: 18.5, max: 30 });
  const años = numero('edad', edad, RANGOS.edad);
  const adv = [`Peso de referencia con IMC ${objetivo ?? '—'}; no es una meta clínica.`];
  if (años !== null && años < 18) adv.push('En menores de 18 años el peso de referencia se interpreta con percentiles por edad y sexo.');
  const f = faltan({ estaturaCm: estatura, imcObjetivo: objetivo });
  return resultado('IMC objetivo × estatura²', 'kg', 'estimado',
    f.length ? null : redondear(objetivo * (estatura / 100) ** 2, 1), f, adv);
}

/* ============================================================
 * 18. PESO AJUSTADO (exceso de peso)
 * peso ajustado (kg) = peso ideal + factor × (peso actual − peso ideal)
 * Factor por omisión 0.25, configurable (otros autores usan 0.5).
 * Ref.: Krenitsky J. Adjusted body weight, pro: evidence to support the use of
 *       adjusted body weight in calculating calorie requirements.
 *       Nutr Clin Pract. 2005;20(4):468-473.
 * Solo aplica cuando el peso actual es mayor que el ideal: con peso igual o
 * menor el resultado es null (no se "ajusta" hacia arriba un bajo peso).
 * ============================================================ */
function pesoAjustado({ pesoKg, pesoIdealKg, factor = 0.25 } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const ideal = numero('pesoIdealKg', pesoIdealKg, RANGOS.pesoKg);
  const fac = numero('factor', factor, { min: 0, max: 1 });
  const f = faltan({ pesoKg: peso, pesoIdealKg: ideal, factor: fac });
  const adv = [];
  let valor = null;
  if (!f.length) {
    if (peso > ideal) valor = redondear(ideal + fac * (peso - ideal), 1);
    else adv.push('El peso ajustado solo aplica cuando el peso actual es mayor que el peso ideal; con peso igual o menor se usa el peso actual.');
  }
  return resultado('ideal + factor × (actual − ideal)', 'kg', 'estimado', valor, f, adv);
}

/* ============================================================
 * 19. PORCENTAJE DE ADECUACIÓN DEL PESO
 * % adecuación = peso actual / peso ideal × 100
 * Ref.: Blackburn GL, Bistrian BR, Maini BS, et al. Nutritional and metabolic
 *       assessment of the hospitalized patient. JPEN. 1977;1(1):11-22.
 * ============================================================ */
function porcentajeAdecuacionPeso({ pesoKg, pesoIdealKg } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const ideal = numero('pesoIdealKg', pesoIdealKg, RANGOS.pesoKg);
  const f = faltan({ pesoKg: peso, pesoIdealKg: ideal });
  return resultado('actual / ideal × 100', '%', 'calculado',
    f.length ? null : redondear((peso / ideal) * 100, 1), f);
}

/**
 * Categoría de referencia del % de adecuación del peso (clasificación, no diagnóstico).
 * 80–90 % desnutrición leve · 70–79 % moderada · < 70 % grave. Por encima de 90 % no indica déficit;
 * el exceso de peso se valora con el IMC, no con este criterio.
 * Ref.: Blackburn GL, Bistrian BR, Maini BS, et al. JPEN. 1977;1(1):11-22.
 */
function categoriaAdecuacionPeso(valorPct) {
  if (esVacio(valorPct)) return null;
  if (valorPct < CORTES.adecuacion.grave) return 'Desnutrición grave';
  if (valorPct < CORTES.adecuacion.moderada) return 'Desnutrición moderada';
  if (valorPct <= CORTES.adecuacion.leve) return 'Desnutrición leve';
  return 'Sin déficit por este criterio';
}

/* ============================================================
 * 20. PÉRDIDA DE PESO RESPECTO AL PESO HABITUAL
 * % pérdida = (peso habitual − peso actual) / peso habitual × 100
 * (+) pérdida, (−) ganancia.
 * Ref.: Blackburn GL, Bistrian BR, Maini BS, et al. Nutritional and metabolic
 *       assessment of the hospitalized patient. JPEN. 1977;1(1):11-22.
 * Blackburn interpreta la pérdida según el tiempo en que ocurrió; el peso
 * habitual no tiene fecha, por lo que aquí no se clasifica la gravedad.
 * ============================================================ */
function perdidaPesoHabitual({ pesoHabitualKg, pesoActualKg } = {}) {
  const habitual = numero('pesoHabitualKg', pesoHabitualKg, RANGOS.pesoKg);
  const actual = numero('pesoActualKg', pesoActualKg, RANGOS.pesoKg);
  const f = faltan({ pesoHabitualKg: habitual, pesoActualKg: actual });
  return resultado('(habitual − actual) / habitual × 100', '%', 'calculado',
    f.length ? null : redondear(((habitual - actual) / habitual) * 100, 1), f,
    ['La gravedad depende del tiempo en que ocurrió la pérdida (Blackburn 1977); valórela con la historia clínica.']);
}

/* ============================================================
 * 21. GASTO ENERGÉTICO BASAL · Harris-Benedict (ecuación original)
 * Hombres: 66.473 + 13.7516·peso + 5.0033·estatura − 6.755·edad
 * Mujeres: 655.0955 + 9.5634·peso + 1.8496·estatura − 4.6756·edad
 * Ref.: Harris JA, Benedict FG. A biometric study of basal metabolism in man.
 *       Washington DC: Carnegie Institution of Washington; 1919. Publ. No. 279.
 * No integrada en evaluarMedicion (etapa 8, opcional).
 * ============================================================ */
function harrisBenedict({ pesoKg, estaturaCm, edad, sexo } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const estatura = numero('estaturaCm', estaturaCm, RANGOS.estaturaCm);
  const años = numero('edad', edad, RANGOS.edad);
  const s = sexoBinario(sexo);
  const adv = [];
  if (!esVacio(sexo) && !s) adv.push('La ecuación requiere sexo biológico Femenino o Masculino; el profesional debe definir el valor.');
  if (años !== null && años < 18) adv.push('Ecuación derivada en adultos; en menores de 18 años la estimación es menos precisa.');
  const f = faltan({ pesoKg: peso, estaturaCm: estatura, edad: años, sexo: s });
  let valor = null;
  if (!f.length) {
    valor = s === 'Masculino'
      ? 66.473 + 13.7516 * peso + 5.0033 * estatura - 6.755 * años
      : 655.0955 + 9.5634 * peso + 1.8496 * estatura - 4.6756 * años;
    valor = redondear(valor, 0);
    if (valor < 500) adv.push('Resultado menor a 500 kcal/día: verifique peso, estatura y edad.');
  }
  return resultado('Harris-Benedict (1919)', 'kcal/día', 'estimado', valor, f, adv);
}

/* ============================================================
 * 22. GASTO ENERGÉTICO BASAL · FAO/OMS/UNU 1985 (por edad y sexo)
 * GEB = a·peso + b, con los coeficientes de la tabla por grupo de edad.
 * Ref.: FAO/WHO/UNU. Energy and protein requirements. Report of a joint
 *       FAO/WHO/UNU expert consultation. WHO Technical Report Series 724; 1985.
 * Mismas 12 ecuaciones que la hoja «necesidades y equivalentes» de Dieto calculo 2
 * (filas 23–35). No son las ecuaciones de FAO/OMS/UNU 2004.
 * ============================================================ */
const FAO_OMS_UNU_1985 = {
  Masculino: [[0, 3, 60.9, -54], [3, 10, 22.7, 495], [10, 18, 17.5, 651], [18, 30, 15.3, 679], [30, 60, 11.6, 879], [60, Infinity, 13.5, 487]],
  Femenino: [[0, 3, 61.0, -51], [3, 10, 22.5, 499], [10, 18, 12.2, 746], [18, 30, 14.7, 496], [30, 60, 8.7, 829], [60, Infinity, 10.5, 596]],
};

function faoOmsUnu({ pesoKg, edad, sexo } = {}) {
  const peso = numero('pesoKg', pesoKg, RANGOS.pesoKg);
  const años = numero('edad', edad, RANGOS.edad);
  const s = sexoBinario(sexo);
  const adv = [];
  if (!esVacio(sexo) && !s) adv.push('La ecuación requiere sexo biológico Femenino o Masculino; el profesional debe definir el valor.');
  const f = faltan({ pesoKg: peso, edad: años, sexo: s });
  let valor = null;
  if (!f.length) {
    const [desde, hasta, a, b] = FAO_OMS_UNU_1985[s].find(([d, h]) => años >= d && años < h);
    valor = redondear(a * peso + b, 0);
    adv.push(`Ecuación para ${s === 'Masculino' ? 'hombres' : 'mujeres'} de ${desde}${hasta === Infinity ? ' años o más' : ` a ${hasta} años`}: ${a}·peso ${b < 0 ? '−' : '+'} ${Math.abs(b)}.`);
  }
  return resultado('FAO/OMS/UNU 1985', 'kcal/día', 'estimado', valor, f, adv);
}

/* ============================================================
 * 23. DENSIDAD CORPORAL · Durnin y Womersley (4 pliegues)
 * D = c − m · log10(Σ bíceps + tríceps + subescapular + suprailiaco, en mm)
 * Ref.: Durnin JVGA, Womersley J. Body fat assessed from total body density and its
 *       estimation from skinfold thickness: measurements on 481 men and women aged
 *       from 16 to 72 years. Br J Nutr. 1974;32(1):77-97.
 * En hombres de 50 años o más la constante es 1.1715 (no 1.175 como en el libro de Excel).
 * ============================================================ */
const DURNIN_WOMERSLEY = {
  Masculino: [[17, 20, 1.1620, 0.0630], [20, 30, 1.1631, 0.0632], [30, 40, 1.1422, 0.0544], [40, 50, 1.1620, 0.0700], [50, Infinity, 1.1715, 0.0779]],
  Femenino: [[16, 20, 1.1549, 0.0678], [20, 30, 1.1599, 0.0717], [30, 40, 1.1423, 0.0632], [40, 50, 1.1333, 0.0612], [50, Infinity, 1.1339, 0.0645]],
};

function densidadDurninWomersley({ sumaPlieguesMm, edad, sexo } = {}) {
  const suma = numero('sumaPlieguesMm', sumaPlieguesMm, { min: 4, max: 400 });
  const años = numero('edad', edad, RANGOS.edad);
  const s = sexoBinario(sexo);
  const adv = [];
  if (!esVacio(sexo) && !s) adv.push('La tabla requiere sexo biológico Femenino o Masculino; el profesional debe definir el valor.');
  const f = faltan({ sumaPlieguesMm: suma, edad: años, sexo: s });
  let valor = null;
  if (!f.length) {
    const fila = DURNIN_WOMERSLEY[s].find(([d, h]) => años >= d && años < h);
    if (fila) valor = redondear(fila[2] - fila[3] * Math.log10(suma), 4);
    else adv.push(`La tabla de Durnin y Womersley inicia a los ${DURNIN_WOMERSLEY[s][0][0]} años en ${s === 'Masculino' ? 'hombres' : 'mujeres'}.`);
  }
  return resultado('Durnin-Womersley (1974)', 'g/cm³', 'estimado', valor, f, adv);
}

/* Densidad corporal válida para convertir a % de grasa (rango fisiológico amplio) */
const RANGO_DENSIDAD = { min: 0.9, max: 1.2 };

/* ============================================================
 * 24. % DE GRASA A PARTIR DE LA DENSIDAD · Siri
 * % grasa = 495 / D − 450
 * Ref.: Siri WE. Body composition from fluid spaces and density: analysis of methods.
 *       En: Brozek J, Henschel A, eds. Techniques for measuring body composition.
 *       Washington DC: National Academy of Sciences; 1961:223-244.
 * ============================================================ */
/* Aviso cuando el % de grasa derivado de la densidad no es fisiológico (no cambia el valor) */
const avisoGrasa = (valor) => (valor !== null && (valor < 0 || valor > 100)
  ? ['El % de grasa resultante está fuera de 0–100 %: verifique la densidad o los pliegues.'] : []);

function grasaSiri(densidad) {
  const d = numero('densidad', densidad, RANGO_DENSIDAD);
  const f = faltan({ densidad: d });
  const valor = f.length ? null : redondear(495 / d - 450, 1);
  return resultado('495 / D − 450', '%', 'estimado', valor, f, avisoGrasa(valor));
}

/* ============================================================
 * 25. % DE GRASA A PARTIR DE LA DENSIDAD · Brozek
 * % grasa = 457 / D − 414.2   (el libro de Excel usa 414)
 * Ref.: Brozek J, Grande F, Anderson JT, Keys A. Densitometric analysis of body
 *       composition: revision of some quantitative assumptions.
 *       Ann N Y Acad Sci. 1963;110:113-140.
 * ============================================================ */
function grasaBrozek(densidad) {
  const d = numero('densidad', densidad, RANGO_DENSIDAD);
  const f = faltan({ densidad: d });
  const valor = f.length ? null : redondear(457 / d - 414.2, 1);
  return resultado('457 / D − 414.2', '%', 'estimado', valor, f, avisoGrasa(valor));
}

/* Pendientes de referencia (no implementadas): Katch-McArdle (370 + 21.6·MLG; solo se encontró la cita
   del libro de texto de McArdle, Katch y Katch) y Cunningham (500 + 22·MLG; no se confirmó si es la
   ecuación de 1980 o la de 1991). Se agregan cuando la coordinación confirme cita y coeficientes. */

/* Catálogo para documentación / endpoint */
const REFERENCIAS = {
  imc: 'OMS. Obesity: preventing and managing the global epidemic. WHO TRS 894, 2000.',
  categoriaImcAdultoMayor: 'Lipschitz DA. Screening for nutritional status in the elderly. Prim Care. 1994;21(1):55-67.',
  categoriaImcTallaBaja: 'NOM-008-SSA3-2017, Para el tratamiento integral del sobrepeso y la obesidad. DOF 18/05/2018.',
  categoriaIce: 'Ashwell M, Gibson S. Waist-to-height ratio as an indicator of early health risk. BMJ Open. 2016;6:e010159.',
  categoriaAdecuacionPeso: 'Blackburn GL, Bistrian BR, Maini BS, et al. Nutritional and metabolic assessment of the hospitalized patient. JPEN. 1977;1(1):11-22.',
  tmrMifflinStJeor: 'Mifflin MD, St Jeor ST, et al. Am J Clin Nutr. 1990;51(2):241-247.',
  gastoEnergeticoTotal: 'FAO/WHO/UNU. Human energy requirements. Food and Nutrition Technical Report 1, 2004.',
  relacionCinturaCadera: 'WHO. Waist circumference and waist–hip ratio: report of a WHO expert consultation, 2008.',
  relacionCinturaEstatura: 'Ashwell M, Gibson S. BMJ Open. 2016;6:e010159.',
  categoriaIcc: 'WHO. Waist circumference and waist–hip ratio: report of a WHO expert consultation, 2008.',
  categoriaCintura: 'IDF 2006: Alberti KGMM, Zimmet P, Shaw J. Metabolic syndrome — a new world-wide definition. Diabet Med. 2006;23:469-480. OMS 2008: WHO. Waist circumference and waist–hip ratio: report of a WHO expert consultation, 2008.',
  distribucionMacronutrientes: 'FAO. Food energy – methods of analysis and conversion factors. FNP 77, 2003 (Atwater).',
  requerimientoProteico: 'Institute of Medicine. Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids. 2005.',
  hidratacionEstimada: 'EFSA Panel on Dietetic Products, Nutrition and Allergies. Scientific Opinion on Dietary Reference Values for water. EFSA Journal. 2010;8(3):1459. (30–35 ml/kg: criterio clínico orientativo, sin fuente primaria confirmada. Adultos mayores: Volkert D, et al. Clin Nutr. 2019;38:10-47.)',
  pesoIdealImc: 'Lemmens HJ, Brodsky JB, Bernstein DP. Estimating ideal body weight — a new formula. Obes Surg. 2005;15(7):1082-1083.',
  pesoAjustado: 'Krenitsky J. Adjusted body weight, pro: evidence to support the use of adjusted body weight in calculating calorie requirements. Nutr Clin Pract. 2005;20(4):468-473.',
  harrisBenedict: 'Harris JA, Benedict FG. A biometric study of basal metabolism in man. Washington DC: Carnegie Institution of Washington; 1919. Publ. No. 279.',
  faoOmsUnu: 'FAO/WHO/UNU. Energy and protein requirements. WHO Technical Report Series 724. Geneva: WHO; 1985.',
  densidadDurninWomersley: 'Durnin JVGA, Womersley J. Body fat assessed from total body density and its estimation from skinfold thickness. Br J Nutr. 1974;32(1):77-97.',
  grasaSiri: 'Siri WE. Body composition from fluid spaces and density: analysis of methods. In: Brozek J, Henschel A, eds. Techniques for measuring body composition. Washington DC: National Academy of Sciences; 1961:223-244.',
  grasaBrozek: 'Brozek J, Grande F, Anderson JT, Keys A. Densitometric analysis of body composition: revision of some quantitative assumptions. Ann N Y Acad Sci. 1963;110:113-140.',
  perdidaPesoHabitual: 'Blackburn GL, Bistrian BR, Maini BS, et al. Nutritional and metabolic assessment of the hospitalized patient. JPEN. 1977;1(1):11-22.',
  porcentajeAdecuacionPeso: 'Blackburn GL, Bistrian BR, Maini BS, et al. Nutritional and metabolic assessment of the hospitalized patient. JPEN. 1977;1(1):11-22.',
};

module.exports = {
  VERSION_FORMULAS,
  REFERENCIAS,
  ErrorValidacion,
  PUNTAJE_ADHERENCIA,
  imc,
  categoriaImcOMS,
  categoriaImcAdultoMayor,
  categoriaImcTallaBaja,
  esTallaBaja,
  CORTES,
  TALLA_BAJA_CM,
  categoriaIce,
  categoriaAdecuacionPeso,
  EDAD_ADULTO_MAYOR,
  tmrMifflinStJeor,
  gastoEnergeticoTotal,
  balanceEnergetico,
  cambioPesoPorcentual,
  relacionCinturaCadera,
  relacionCinturaEstatura,
  categoriaIcc,
  categoriaCintura,
  circunferenciaCintura,
  CRITERIOS_CINTURA,
  CRITERIO_CINTURA,
  composicionCorporal,
  distribucionMacronutrientes,
  requerimientoProteico,
  hidratacionEstimada,
  progresoHaciaObjetivo,
  cumplimientoObjetivos,
  adherenciaPlan,
  promedioConsumoCalorico,
  variacionPeriodo,
  pesoIdealImc,
  pesoAjustado,
  porcentajeAdecuacionPeso,
  perdidaPesoHabitual,
  harrisBenedict,
  faoOmsUnu,
  FAO_OMS_UNU_1985,
  densidadDurninWomersley,
  DURNIN_WOMERSLEY,
  grasaSiri,
  grasaBrozek,
};
