# Análisis de las calculadoras de Excel de la coordinación

Revisión de los siete libros entregados para ampliar BIENOVA (noviembre 2026).
Se leyeron solo los valores y las fórmulas de las hojas. **No se ejecutaron macros** del `.xlsm` ni se importó código.
Los datos de ejemplo de los libros (nombres, pesos, edades) **no** se convierten en pacientes.

Estado de cada fórmula:

- ✅ **Coincide con la referencia publicada**: se puede implementar tal cual.
- ⚠️ **Requiere validación de la coordinación** antes de usarla clínicamente.
- ⛔ **No se implementa** (fuera de alcance o riesgo clínico).

---

## 1. Lo que BIENOVA ya tiene (no se duplica)

| Ya existe | Dónde |
|---|---|
| IMC + categoría OMS, Mifflin-St Jeor, GET = TMR × factor, ICC, índice cintura-estatura, masa grasa/libre de grasa a partir de % grasa, macronutrientes 4-4-9, proteína g/kg, agua ml/kg, cambio de peso, progreso a objetivo | `backend/src/Services/nutricion/formulas.js` (v1.0.0, con pruebas) |
| Mediciones versionadas (peso, estatura, cintura, cadera, % grasa, masa muscular, laboratorio…) | Modelo `Medicion` + pestaña **Antropometría** del expediente |
| Evaluación reproducible (entradas + versión de fórmulas + ajustes del nutriólogo con motivo) | Modelo `Evaluacion` |
| Prescripción (kcal, % macros, factor de actividad, g/kg) | Modelo `Prescripcion` + pestaña **Plan nutricional** |
| Equivalentes SMAE (kcal por grupo) y generador de menús por platillos | `generadorDietas.js`, colección `platillos`, pestaña **Plan alimentario** |
| Catálogo de dietas | `/dietas` |

Lo que **falta**: Harris-Benedict, FAO/OMS (Schofield), Katch-McArdle, Cunningham, peso ideal/corregido/% de adecuación,
pliegues y densidad corporal, modelo de 4 componentes, área muscular del brazo, somatotipo Heath-Carter, cuadro de
equivalentes con proteínas/lípidos/HC, cuadro dietosintético, distribución por tiempos, conteo de HC y base de alimentos con micronutrientes.

---

## 2. Fórmulas revisadas por libro

### Somatocarta.xlsx (Heath-Carter)

| Fórmula | Celdas | Estado |
|---|---|---|
| Endomorfia = −0.7182 + 0.1451·X − 0.00068·X² + 0.0000014·X³, con X = Σ(tríceps, subescapular, supraespinal) × 170.18 / estatura | B7, B16 | ✅ |
| Mesomorfia = 0.858·húmero + 0.601·fémur + 0.188·brazo corregido + 0.161·pantorrilla corregida − 0.131·estatura + 4.5 | B15 | ✅ |
| Ectomorfia según IP = estatura / ∛peso (≥ 40.75 · 38.25–40.75 · ≤ 38.25 → 0.1) | B11, B14 | ✅ |
| X = ecto − endo · Y = 2·meso − (endo + ecto) | E13, F13 | ✅ |
| ⚠️ El tercer pliegue se llama **PCSI** (¿suprailiaco?). Heath-Carter usa el **supraespinal**: confirmar cuál se mide. | F5 | ⚠️ |

### Conteo de carbohidratos_.xlsx (también en *Dieto cálculo habitual*, hoja «conteo HC»)

| Hallazgo | Celdas | Estado |
|---|---|---|
| Distribución de kcal y % por tiempo de comida (suma 100 %) | F17:G23 | ✅ |
| ⚠️ Los **gramos de HC se capturan a mano** (B7 = 162 g) y no coinciden con el % de HC: 57 % de 1400 kcal = 199.5 g. Las columnas H (g) e I (kcal) usan bases distintas. | B7, H17:I23 | ⚠️ |
| ⚠️ El tiempo «MERIENDA» ocupa el lugar de la cena; no hay renglón «Cena». | E21 | ⚠️ |
| ⛔ «Unidades de insulina rápida» = g HC / 15. **No se implementa** (no se calculan dosis de insulina). | J16:J22 | ⛔ |

### Dieto calculo 2.xlsx y Deporte.xlsx (misma plantilla)

| Fórmula | Celdas | Estado |
|---|---|---|
| Durnin-Womersley (densidad por edad y sexo) → Siri y Brozek, promedio | H1:U10 | ✅ salvo lo siguiente |
| ⚠️ Hombres ≥ 50 años: la constante es **1.175**; la publicada es **1.1715** | O10 | ⚠️ |
| ⚠️ Todos los renglones usan el mismo peso, pero cada uno tiene **sus propios pliegues capturados**: el resultado depende del renglón que se lea | I1:L10 | ⚠️ |
| ⚠️ Agua corporal (Watson) en hombres: falta el término de edad y el coeficiente de talla no coincide (0.0951 vs 0.1074). En mujeres coincide. | Y2, Y3 | ⚠️ |
| Área muscular del brazo corregida (Heymsfield): (CB − π·PCT)² / 4π − 10 (H) / − 6.5 (M) | Z6:AA7 | ✅ |
| Masa muscular total = talla·(0.0264 + 0.0029·AMBc) | Z9 | ✅ (⚠️ en *Dieto 2* la talla capturada, 184 cm, no es la del paciente, 169 cm) |
| Katch-McArdle: TMB = 370 + 21.6·MLG | D12 | ✅ |
| «Cunningham (1991)»: TMB = 500 + 22·MLG | D24 | ✅ fórmula · ⚠️ la referencia es Cunningham **1980** |
| Faulkner: % grasa = 0.153·Σ4 pliegues + 5.783 | M14, M25 | ⚠️ Faulkner usa el **abdominal**, la hoja suma el **bicipital**; en hombres la constante es 5.78 |
| Masa ósea (Rocha) = 3.02·(talla²·estiloideo·fémur·400)^0.712 | M16, M27 | ✅ |
| Masa residual (Würch) 20.9 % M / 24.1 % H | M18, M29 | ✅ |
| Masa muscular «Matiegka» | M20, M31 | ⚠️ En realidad es **por diferencia** (peso − grasa − ósea − residual), no la ecuación de Matiegka |
| Harris-Benedict hombres: 65.5 + 13.75·P + 5.08·T − 6.78·E | E12 | ⚠️ La constante publicada es **66.47** (66.5) y el coeficiente de talla es **5.003** |
| Harris-Benedict mujeres: 655.1 + 9.56·P + 1.85·T − 4.68·E | E16 | ✅ |
| Mifflin-St Jeor | E19, E20 | ✅ (ya existe en BIENOVA) |
| FAO/OMS (Schofield) por edad y sexo, 12 ecuaciones | E23:E35 | ✅ |
| GET por día = GEB·AF + ETA(10 %) + ajustes | L12 | ⚠️ El GEB diario (G12, G13) **se teclea**; ETA + factor FAO puede contar dos veces el efecto térmico |
| Peso ideal = IMC 21.5 × talla² · rango ± 15 % | C8:D9 | ⚠️ El texto dice «% de adecuación», pero es un **rango** de peso; el % de adecuación es peso actual / peso ideal × 100 |
| Cuadro de equivalentes (17 grupos SMAE: kcal, P, L, HC) y % de adecuación contra el dietosintético | A55:F74 | ✅ |
| Distribución de HC por tiempos (25-15-25-10-25 %) | D41:E45 | ✅ |
| ⛔ «Unidades de insulina» = g HC / 15 | G42 | ⛔ |

### Dieto cálculo habitual.xlsx (hoja NORMAL)

| Hallazgo | Celdas | Estado |
|---|---|---|
| % pérdida de peso = (usual − actual) / usual × 100 | H1 | ✅ |
| Peso corregido = (actual − ideal)·0.25 + ideal | F3 | ⚠️ Se aplica aunque el paciente tenga **bajo peso** (41 kg vs 57 kg ideal); solo corresponde con obesidad |
| ⚠️ Peso corregido OB toma **G8 (HC de frutas)** en lugar del peso actual | M9, M10 | ⚠️ error de referencia |
| Peso ideal «talla/2 − 20» (H) y «talla/2 − 25» (M) | J9, J10 | ⚠️ fórmula sin referencia publicada |
| FAO/OMS hombres > 30 años: 11.5·P + 829 | L4, J14 | ⚠️ la publicada es **11.6·P + 879**; además no distingue ≥ 60 años |
| Harris-Benedict redondeado (mujer 655 + **9.7**·P) | J18:K21 | ⚠️ difiere del otro libro (9.56) |
| Requerimiento total mezcla GEB con peso actual y AF calculada con **peso ideal** | O23, O27 | ⚠️ |
| Clasificación de IMC con huecos (29.9–30, 34.9–35) y en adulto mayor 29–31 sin categoría | H4, H5 | ⚠️ |
| Riesgo por cintura: mismos cortes (89/90 cm) para hombres y mujeres | R22, R23 | ⚠️ OMS: H ≥ 94/102 · M ≥ 80/88 |
| ICC «ginecoide/androide» con un solo corte (0.78) para ambos sexos | R21 | ⚠️ |
| Complexión (talla / muñeca) | R18:R20 | ✅ (mujer: corte 10 vs 10.1 de Grant) |
| «gr HC» por tiempo = kcal **totales** del tiempo / 4 | H34:H38 | ⚠️ debe usar las kcal de HC (columna K) |
| El renglón 20 % se llama «COL. NOCT», pero la tabla siguiente lo usa como **Cena** | E38, J45 | ⚠️ |
| Peso seco por edema = peso × (100 − % edema)/100 | M42 | ⚠️ simplificación; definir criterio |
| El GET usado (N14) **se captura a mano** | N14 | ⚠️ |

### CÁLCULO DIETAS3.xlsx

| Hallazgo | Celdas | Estado |
|---|---|---|
| Base de 323 alimentos por 100 g: HC, P, L, kcal, fibra, colesterol, 7 minerales y 9 vitaminas, con página de la fuente | Alimentos | ✅ datos · ⚠️ **falta indicar la fuente bibliográfica y las unidades** de cada micronutriente (mg / µg) |
| 14 alimentos cuyas kcal no corresponden a 4-4-9 (bebidas alcohólicas, hígado, langosta): el alcohol aporta 7 kcal/g y la tabla no tiene columna de alcohol | Alimentos | ⚠️ |
| «Arroz precocido» aparece dos veces | Alimentos | ⚠️ |
| Harris-Benedict mujeres | Harris (Mujeres) | ✅ |
| ⚠️ Harris-Benedict **hombres**: coeficiente de talla **5.8** (publicado 5.003) y constante 65.5 | Harris (Hombres) E2, E5 | ⚠️ |
| ⚠️ GET de hombres **tecleado (550 kcal)**: rompe la cadena de cálculo | Harris (Hombres) H15 | ⚠️ |
| Peso ideal: 45 kg + 2.25 kg por pulgada sobre 152 cm (M) / 48 + 2.75 (H), con 2.5 cm por pulgada | Harris K5:O5 | ⚠️ variante de Hamwi; la pulgada mide 2.54 cm |
| GET = GEB × AF × estrés − reducción; HC simples/complejos, proteína animal/vegetal, AG mono/poli/saturados | Harris | ✅ estructura |
| Costos de desayuno | Micronutrientes y Costos | ⚠️ **la columna de costos está vacía**; no hay costos que importar |
| Cálculo por equivalentes con colesterol y sodio por grupo; tabla de 14 dietas tipo (1200–2500 kcal) | EQ. | ✅ estructura · ⚠️ leche entera con 5 g de lípidos (SMAE: 8) y sin referencia para colesterol y sodio |

### IIAFF-Mega Calculadora del Fitness V1.6.xlsm

| Hallazgo | Celdas | Estado |
|---|---|---|
| ⚠️ IMC y «diferencia peso-estatura» dan **#¡VALOR!** (la estatura está guardada como texto) | C11, C12, B76 | ⚠️ |
| TMB = 13.587·MLG + 9.613·MG + 198·sexo − 3.351·edad + 674 | B87, B88 | ⚠️ el libro no cita la fuente; no es Katch-McArdle |
| Mantenimiento = TMB × actividad × 1.1 | C19 | ✅ estructura |
| El % de grasa se **captura**, no se calcula | C8 | — |
| Proyección de pérdida de grasa (regla de 7000 kcal/kg, 20 % de pérdida de masa magra) | H6:H11, F104:H112 | ⚠️ supuestos sin referencia |
| Celdas con **#¡REF!** y 6 nombres definidos rotos | D66, D67 | ⚠️ |
| ⛔ Protocolos de ayuno, cetosis y «refeeds» | B105:B130 | ⛔ no se implementan como recomendación |

---

## 3. Datos reutilizables

| Datos | Cantidad | Uso en BIENOVA |
|---|---|---|
| Alimentos con macro y micronutrientes (DIETAS3) | 323 | Base nutrimental (con fuente, página y unidades) |
| Porciones de equivalentes con peso bruto y neto (Deporte = Dieto 2, mismas hojas) | ≈ 1 000 en 15 grupos | Lista de intercambio por grupo |
| Valores por equivalente de 17 grupos SMAE | 17 | Ya coinciden con los de BIENOVA; se agregan P, L y HC |
| Dietas tipo por kcal (EQ.) | 14 | Plantillas de partida, editables |

Los libros *Deporte* y *Dieto calculo 2* tienen **las mismas 15 hojas de alimentos** (verificado byte a byte): se importan una sola vez.

## 4. Preguntas para la coordinación

1. ¿El tercer pliegue de la somatocarta es supraespinal o suprailiaco?
2. Harris-Benedict: ¿se usa la ecuación original (66.47 / 655.1) o la revisada de Roza y Shizgal (1984)?
3. Peso ideal: ¿qué método es el oficial (IMC objetivo, Hamwi, otro)?
4. ¿Se suma un 10 % de ETA cuando el factor de actividad ya es un PAL de la FAO?
5. Fuente y unidades de la tabla de alimentos (¿INCMNSZ, *Valor nutritivo…*?, mg o µg por micronutriente).
6. Puntos de corte de cintura e ICC: ¿se adoptan los de la OMS?
7. ¿Qué método de % de grasa por pliegues es el oficial: Durnin-Womersley + Siri, o Faulkner (con abdominal)?
8. ¿Se quieren los costos? El libro no tiene precios capturados.

---

## 5. Implementado (motor de fórmulas v1.1.0, diciembre 2026)

Las evaluaciones guardadas conservan la versión con la que se calcularon (1.0.0); solo las mediciones nuevas
usan 1.1.0. Ninguna clave anterior de `evaluarMedicion` cambió de nombre ni de forma. Pruebas con `node --test`
en `backend/test/` y revisión de seguridad clínica en cada etapa.

| Etapa | Qué se agregó | Archivos | Pruebas |
|---|---|---|---|
| 1. Subgrupos SMAE | 17 subgrupos con kcal, P, L y HC (SMAE 4.ª ed., 2014; cotejo final contra el libro pendiente); las claves anteriores equivalen a su subgrupo y dan las mismas kcal; `macrosPlatillo`; no se puede capturar un grupo y su subgrupo a la vez. **No se reclasificó ningún platillo.** | `generadorDietas.js`, `Platillo.js` | `subgrupos-smae.test.js` |
| 2. Pesos de referencia | `pesoIdeal` (IMC 22, Lemmens 2005), `pesoAjustado` (factor 0.25, solo con exceso de peso; Krenitsky 2005), `adecuacionPeso` (Blackburn 1977). No se ajustan a mano. | `formulas.js`, `evaluacion.js`, `evaluacionController.js`, `Antropometria.js` | `pesos-referencia.test.js` |
| 3. Hidratación | Referencia EFSA 2010 (2.0 L mujeres, 2.5 L hombres); 30–35 ml/kg como criterio orientativo **sin fuente primaria confirmada**; con IMC ≥ 30 se usa el peso ajustado; con IMC < 30 el valor es igual a 1.0.0. | `formulas.js`, `evaluacion.js` | `hidratacion.test.js` |
| 4. IMC en adulto mayor | Nota con 65 años o más; `imc.categoriaAdultoMayor` con los cortes de Lipschitz (1994), además de la categoría OMS. | `formulas.js`, `evaluacion.js`, `Antropometria.js` | `imc-adulto-mayor.test.js` |
| 5. Peso habitual | Campo opcional `pesoHabitualKg` (alta y edición, solo personal clínico); `perdidaPesoHabitual` (Blackburn 1977); regla de alerta `PESO-HABITUAL` desactivada por omisión. En instalaciones existentes se agrega con `npm run agregar-regla-peso-habitual --prefix backend -- --aplicar` (simula por omisión). | `Paciente.js`, `pacienteController.js`, `formulas.js`, `evaluacion.js`, `Alerta.js`, `reglasAlerta.js`, `scripts/agregar-regla-peso-habitual.js`, `Pacientes.js`, `Antropometria.js` | `peso-habitual.test.js` |
| 6. Cintura e ICC por sexo | ICC: riesgo aumentado desde 0.90 hombres y 0.85 mujeres (OMS 2008). Cintura: criterio por omisión IDF 2006 (90/80 cm; Alberti y cols., Diabet Med 2006), seleccionable OMS 2008 (94/102 y 80/88 cm). La NOM-008-SSA3-2017 **no** contiene cortes de cintura (verificado en el DOF). Sin sexo Femenino/Masculino no se clasifica. | `formulas.js`, `evaluacion.js`, `Antropometria.js` | `cintura-icc.test.js` |
| 7. Indicadores y duplicados | Tarjetas de balance energético, requerimiento proteico y progreso al peso objetivo; la asignación automática de dietas usa las kcal de la prescripción o del plan vigente (2000 solo de respaldo) y las guarda en `dietaAsignacion.kcalReferencia` y `origenKcal`, visibles solo para el personal clínico (no en el motivo que ve el paciente; las kcal no cambian la dieta elegida); el portal calcula el IMC con `F.imc` (mismo valor). | `Antropometria.js`, `asignacionDieta.js`, `portalController.js` | `etapa7-portal-asignacion.test.js` |

| 8. Fórmulas de los libros (opcional) | Funciones nuevas, **sin integrar** a la evaluación: Harris-Benedict original (1919), FAO/OMS/UNU 1985 (WHO TRS 724; las mismas 12 ecuaciones de *Dieto calculo 2*, filas 23–35), densidad de Durnin y Womersley (1974; hombres ≥ 50 años con 1.1715), % de grasa de Siri (495/D − 450) y de Brozek (457/D − 414.2). Nota en `gastoEnergeticoTotal`: con un PAL no se suma ETA. **Pendientes por referencia:** Katch-McArdle (solo se encontró la cita del libro de texto) y Cunningham (no se confirmó si 500 + 22·MLG es la ecuación de 1980 o la de 1991; la etiqueta «Cunningham (1991)» del libro podría ser correcta, a diferencia de lo anotado arriba). | `formulas.js` | `formulas-libros.test.js` |

Correcciones de seguridad hechas durante las etapas: la respuesta de `PUT /api/pacientes/:id` ya no devuelve
peso, estatura, peso habitual ni dieta a quien no tiene acceso clínico; los ajustes manuales solo aceptan
indicadores propios de la evaluación.

Respuestas de la coordinación usadas: IMC objetivo 22 (pregunta 3), cortes de cintura IDF 2006 y de ICC OMS 2008
(pregunta 6). En la etapa 8 se implementó la Harris-Benedict original (pregunta 2) y se documentó que con un PAL no
se suma ETA (pregunta 4). Siguen abiertas las preguntas 1, 5, 7 y 8, y la confirmación de las citas de Katch-McArdle
y Cunningham.

Pendiente de la coordinación:
- Decidir qué platillos se reclasifican a otro subgrupo (tabla entregada en la etapa 1).
- Cotejar contra el libro del SMAE los valores de los 17 subgrupos.

Diferencias de adherencia, solo reportadas:
- La pantalla Cumplimiento (`NutriContext`) redondea a enteros y cuenta solo los días de la dieta actual.
- `adherenciaPlan` redondea a un decimal y cuenta todos los registros que recibe.
- Ambas usan los mismos pesos (1, 0.5 y 0).
