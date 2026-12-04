/**
 * Interpretación de los resultados de una evaluación: para cada indicador, el resultado, el rango de
 * referencia escrito, la categoría, una interpretación orientativa y la fuente; y su comparación con la
 * evaluación anterior y con los objetivos activos del paciente.
 *
 * Es apoyo a la decisión, no diagnóstico automático. Solo se usan rangos con referencia citada en
 * `formulas.js` (decisiones de la coordinación). Sin rango publicado en el proyecto, se dice así.
 * No accede a la base de datos: recibe los datos ya cargados. Se calcula al leer (también para
 * evaluaciones anteriores), sin cambiar los resultados guardados.
 */
const F = require('./formulas');

const VERSION_INTERPRETACION = '1.0.0';
const AVISO = 'Clasificación de referencia, no diagnóstico: el profesional interpreta el resultado con la valoración completa.';

/* Nivel visual de una categoría: 'sin_riesgo' | 'atencion' | 'alto' | null */
const NIVELES = {
  Normal: 'sin_riesgo', 'Sin riesgo aumentado': 'sin_riesgo', 'Sin obesidad abdominal': 'sin_riesgo', 'Sin sobrepeso': 'sin_riesgo',
  'Sin déficit por este criterio': 'sin_riesgo',
  'Bajo peso': 'atencion', Sobrepeso: 'atencion', 'Riesgo aumentado': 'atencion', 'Obesidad abdominal': 'atencion', 'Desnutrición leve': 'atencion',
  'Obesidad grado I': 'alto', 'Obesidad grado II': 'alto', 'Obesidad grado III': 'alto', Obesidad: 'alto', 'Riesgo alto': 'alto',
  'Riesgo sustancialmente aumentado': 'alto', 'Desnutrición moderada': 'alto', 'Desnutrición grave': 'alto',
};

const SIN_RANGO = 'Sin rango de referencia en el sistema: requiere valoración profesional.';
const NO_APLICA = 'No aplica: es una estimación de requerimiento, no tiene rango normal.';

const K = F.CORTES;
const n = (v) => String(v).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m)); // 0.90 → 0.9, 25 → 25
const NOTA_NOM008 = 'cortes pendientes de confirmación por la coordinación';

const numeroO = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const redondear = (v, d = 2) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);

/**
 * Definición de cada indicador interpretado.
 *  - valor(ctx): número o null
 *  - rango(ctx): texto del rango de referencia
 *  - categorias(ctx, valor): [{ criterio, categoria }] (vacío si no hay rango)
 *  - nota: texto cuando no hay categoría
 *  - fuente: referencia
 *  - objetivo: clave de indicador de Objetivo con la que se compara (opcional)
 */
const INDICADORES = [
  {
    clave: 'imc', nombre: 'IMC', unidad: 'kg/m²', decimales: 1, objetivo: 'imc',
    valor: (c) => numeroO(c.r.imc?.valor),
    rango: (c) => {
      const o = K.imcOms;
      const partes = [`OMS: < ${o.bajoPeso} bajo peso · ${o.bajoPeso}–<${o.sobrepeso} normal · ${o.sobrepeso}–<${o.obesidad} sobrepeso · ≥ ${o.obesidad} obesidad (I < ${o.obesidad2} · II < ${o.obesidad3} · III ≥ ${o.obesidad3})`];
      if (c.adultoMayor) partes.push(`Adulto mayor (Lipschitz): < ${K.imcAdultoMayor.bajoPeso} bajo peso · ${K.imcAdultoMayor.bajoPeso}–${K.imcAdultoMayor.sobrepeso} normal · > ${K.imcAdultoMayor.sobrepeso} sobrepeso`);
      if (c.tallaBaja) partes.push(`Talla baja (NOM-008): ≥ ${K.imcTallaBaja.sobrepeso} sobrepeso · ≥ ${K.imcTallaBaja.obesidad} obesidad (${NOTA_NOM008})`);
      return partes.join(' | ');
    },
    categorias: (c, v) => [
      { criterio: 'OMS', categoria: F.categoriaImcOMS(v) },
      ...(c.adultoMayor ? [{ criterio: 'Lipschitz (≥ 65 años)', categoria: F.categoriaImcAdultoMayor(v) }] : []),
      ...(c.tallaBaja ? [{ criterio: 'NOM-008 talla baja (pendiente de confirmación)', categoria: F.categoriaImcTallaBaja(v) }] : []),
    ],
    fuente: (c) => [F.REFERENCIAS.imc, c.adultoMayor && F.REFERENCIAS.categoriaImcAdultoMayor, c.tallaBaja && `${F.REFERENCIAS.categoriaImcTallaBaja} (${NOTA_NOM008})`].filter(Boolean).join(' · '),
  },
  {
    clave: 'cinturaCm', nombre: 'Circunferencia de cintura', unidad: 'cm', decimales: 1, objetivo: 'cinturaCm',
    valor: (c) => numeroO(c.r.cintura?.valor ?? c.m.cinturaCm),
    rango: (c) => {
      const crit = F.CRITERIOS_CINTURA[F.CRITERIO_CINTURA];
      return `${crit.nombre}: ≥ ${crit.cortes.Masculino[0][0]} cm hombres · ≥ ${crit.cortes.Femenino[0][0]} cm mujeres = obesidad abdominal`;
    },
    categorias: (c, v) => {
      const cat = F.categoriaCintura(v, c.sexo);
      return cat.categoria ? [{ criterio: cat.criterio, categoria: cat.categoria }] : [];
    },
    nota: 'La clasificación usa cortes por sexo Femenino o Masculino.',
    fuente: () => F.REFERENCIAS.categoriaCintura,
  },
  {
    clave: 'relacionCinturaCadera', nombre: 'Índice cintura-cadera', unidad: '', decimales: 2,
    valor: (c) => numeroO(c.r.relacionCinturaCadera?.valor),
    rango: () => `OMS 2008: ≥ ${K.icc.Masculino.toFixed(2)} hombres · ≥ ${K.icc.Femenino.toFixed(2)} mujeres = riesgo metabólico aumentado`,
    categorias: (c, v) => {
      const cat = F.categoriaIcc(v, c.sexo);
      return cat.categoria ? [{ criterio: 'OMS 2008', categoria: cat.categoria }] : [];
    },
    nota: 'La clasificación usa cortes por sexo Femenino o Masculino.',
    fuente: () => F.REFERENCIAS.categoriaIcc,
  },
  {
    clave: 'relacionCinturaEstatura', nombre: 'Índice cintura-estatura', unidad: '', decimales: 2,
    valor: (c) => numeroO(c.r.relacionCinturaEstatura?.valor),
    rango: () => `Ashwell 2016: < ${n(K.ice.aumentado)} sin riesgo aumentado · ${n(K.ice.aumentado)}–<${n(K.ice.alto)} riesgo aumentado · ≥ ${n(K.ice.alto)} riesgo alto`,
    categorias: (c, v) => [{ criterio: 'Ashwell 2016', categoria: F.categoriaIce(v) }],
    fuente: () => F.REFERENCIAS.categoriaIce,
  },
  {
    clave: 'adecuacionPeso', nombre: 'Adecuación del peso', unidad: '%', decimales: 1,
    valor: (c) => numeroO(c.r.adecuacionPeso?.valor),
    rango: () => `Blackburn 1977: ${K.adecuacion.moderada}–${K.adecuacion.leve} % desnutrición leve · ${K.adecuacion.grave}–<${K.adecuacion.moderada} % moderada · < ${K.adecuacion.grave} % grave (el exceso de peso se valora con el IMC)`,
    categorias: (c, v) => [{ criterio: 'Blackburn 1977', categoria: F.categoriaAdecuacionPeso(v) }],
    fuente: () => F.REFERENCIAS.categoriaAdecuacionPeso,
  },
  {
    clave: 'pesoKg', nombre: 'Peso', unidad: 'kg', decimales: 1, objetivo: 'pesoKg',
    valor: (c) => numeroO(c.m.pesoKg),
    rango: () => 'Sin rango propio: se interpreta con el IMC y la adecuación del peso.',
    categorias: () => [],
  },
  {
    clave: 'grasaPorcentaje', nombre: 'Grasa corporal', unidad: '%', decimales: 1, objetivo: 'grasaPorcentaje',
    valor: (c) => numeroO(c.m.grasaPorcentaje),
    rango: () => 'Sin rango de referencia: depende del método de medición (bioimpedancia, plicometría, DEXA).',
    categorias: () => [],
    nota: 'Compárelo con evaluaciones previas medidas con el mismo método.',
  },
  {
    clave: 'masaGrasaKg', nombre: 'Masa grasa', unidad: 'kg', decimales: 1,
    valor: (c) => numeroO(c.r.composicion?.valor?.masaGrasaKg),
    rango: () => SIN_RANGO,
    categorias: () => [],
  },
  {
    clave: 'masaLibreGrasaKg', nombre: 'Masa libre de grasa', unidad: 'kg', decimales: 1,
    valor: (c) => numeroO(c.r.composicion?.valor?.masaLibreGrasaKg),
    rango: () => SIN_RANGO,
    categorias: () => [],
  },
  {
    clave: 'masaMuscularKg', nombre: 'Masa muscular', unidad: 'kg', decimales: 1, objetivo: 'masaMuscularKg',
    valor: (c) => numeroO(c.m.masaMuscularKg),
    rango: () => 'Sin rango de referencia: los cortes dependen del método de medición.',
    categorias: () => [],
    nota: 'Valore el cambio entre evaluaciones medidas con el mismo método.',
  },
  {
    clave: 'perdidaPesoHabitual', nombre: 'Pérdida respecto al peso habitual', unidad: '%', decimales: 1,
    valor: (c) => numeroO(c.r.perdidaPesoHabitual?.valor),
    rango: () => 'Sin clasificación automática: la gravedad depende del tiempo en que ocurrió (Blackburn 1977).',
    categorias: () => [],
    nota: 'Valor negativo: ganancia de peso.',
    fuente: () => F.REFERENCIAS.perdidaPesoHabitual,
  },
  {
    clave: 'tmr', nombre: 'Tasa metabólica en reposo', unidad: 'kcal/día', decimales: 0,
    valor: (c) => numeroO(c.r.tmr?.valor), rango: () => NO_APLICA, categorias: () => [], fuente: () => F.REFERENCIAS.tmrMifflinStJeor,
  },
  {
    clave: 'get', nombre: 'Gasto energético total', unidad: 'kcal/día', decimales: 0,
    valor: (c) => numeroO(c.r.get?.valor), rango: () => NO_APLICA, categorias: () => [], fuente: () => F.REFERENCIAS.gastoEnergeticoTotal,
  },
];

/* Contexto de una evaluación: resultados finales (con ajustes), medición y datos del paciente a esa fecha */
function contexto({ resultados = {}, medicion = {}, paciente = {}, entradas = {} }) {
  const edad = entradas.edad ?? paciente.edad ?? null;
  const sexo = entradas.sexo ?? paciente.sexo ?? null;
  const estaturaCm = entradas.estaturaCm ?? medicion.estaturaCm ?? paciente.estatura ?? null;
  return {
    r: resultados || {},
    m: medicion || {},
    sexo,
    adultoMayor: edad != null && Number(edad) >= F.EDAD_ADULTO_MAYOR,
    // NOM-008 (talla baja) aplica a adultos; si la edad es conocida y menor de 18, no se aplica
    tallaBaja: F.esTallaBaja(estaturaCm, sexo) === true && (edad == null || Number(edad) >= 18),
  };
}

/* Texto de interpretación a partir de las categorías (o de la nota si no hay rango) */
function textoInterpretacion(def, categorias, valor) {
  if (valor === null) return 'Sin dato en esta evaluación.';
  if (categorias.length) return categorias.map((x) => `${x.criterio}: ${x.categoria}`).join(' · ');
  return def.nota || 'Sin clasificación: interprete con la valoración completa.';
}

/** Interpreta una evaluación. Devuelve filas en el orden de INDICADORES (omite las que no tienen dato). */
function interpretar(datos) {
  const c = contexto(datos);
  return INDICADORES.map((def) => {
    const valor = def.valor(c);
    const categorias = valor === null ? [] : def.categorias(c, valor).filter((x) => x.categoria).map((x) => ({ ...x, nivel: NIVELES[x.categoria] || null }));
    return {
      clave: def.clave,
      nombre: def.nombre,
      unidad: def.unidad,
      decimales: def.decimales,
      valor,
      origen: valor === null ? null : (c.r[def.clave]?.origen || (def.clave in (c.m || {}) ? 'medido' : 'calculado')),
      rango: def.rango(c),
      categorias,
      // El nivel más alto entre los criterios (cada categoría trae también el suyo)
      nivel: categorias.reduce((peor, x) => {
        const orden = { alto: 3, atencion: 2, sin_riesgo: 1 };
        return (orden[x.nivel] || 0) > (orden[peor] || 0) ? x.nivel : peor;
      }, null),
      interpretacion: textoInterpretacion(def, categorias, valor),
      fuente: def.fuente ? def.fuente(c) : null,
      objetivo: def.objetivo || null,
    };
  });
}

/* Relación del cambio con un objetivo activo del mismo indicador */
function relacionObjetivo(objetivo, actual, anterior) {
  const meta = numeroO(objetivo.valorMeta);
  if (meta === null || actual === null) return null;
  const inicial = numeroO(objetivo.valorInicial);
  const distancia = Math.abs(actual - meta);
  let alcanzada = distancia === 0;
  if (inicial !== null && inicial !== meta) alcanzada = inicial > meta ? actual <= meta : actual >= meta;
  let tendencia = null;
  if (anterior !== null) {
    const antes = Math.abs(anterior - meta);
    tendencia = distancia < antes ? 'se_acerca' : distancia > antes ? 'se_aleja' : 'sin_cambio';
  }
  return {
    objetivoId: objetivo._id, descripcion: objetivo.descripcion, meta, unidad: objetivo.unidad || '',
    alcanzada, tendencia, faltante: alcanzada ? 0 : redondear(meta - actual, 2),
  };
}

/**
 * Compara dos evaluaciones (la anterior puede faltar) y las relaciona con los objetivos activos.
 * @param {object} p
 * @param {object} p.actual    { resultados, medicion, paciente, entradas }
 * @param {object} [p.anterior] igual que actual
 * @param {object[]} [p.objetivos] objetivos del paciente (se usan los activos)
 */
function compararEvaluaciones({ actual, anterior = null, objetivos = [] }) {
  const filasActual = interpretar(actual);
  const filasAnterior = anterior ? interpretar(anterior) : [];
  const activos = objetivos.filter((o) => o.estado === 'activo');
  return filasActual
    .map((f, i) => {
      const prev = filasAnterior[i] || null;
      const valorAnterior = prev?.valor ?? null;
      const textoCat = (fila) => (fila?.categorias || []).map((x) => x.categoria).join(' · ');
      const catAntes = textoCat(prev);
      const catAhora = textoCat(f);
      return {
        ...f,
        anterior: prev && valorAnterior !== null ? { valor: valorAnterior, categorias: prev.categorias } : null,
        delta: f.valor !== null && valorAnterior !== null ? redondear(f.valor - valorAnterior, 2) : null,
        cambioCategoria: catAntes && catAhora && catAntes !== catAhora ? `${catAntes} → ${catAhora}` : null,
        objetivos: f.objetivo
          ? activos.filter((o) => o.indicador === f.objetivo).map((o) => relacionObjetivo(o, f.valor, valorAnterior)).filter(Boolean)
          : [],
      };
    })
    .filter((f) => f.valor !== null || f.anterior);
}

module.exports = { interpretar, compararEvaluaciones, relacionObjetivo, VERSION_INTERPRETACION, AVISO, INDICADORES };
