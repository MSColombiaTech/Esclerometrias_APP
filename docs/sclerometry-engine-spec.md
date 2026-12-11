# Especificación canónica del motor de esclerometría

**Versión de especificación:** `1.0.0` (constante `ENGINE_SPEC_VERSION` en ambas plataformas)
**Implementaciones:** `src/utils/sclerometryNorms.ts` (web) y `app/src/main/java/com/example/esclerometria/utils/SclerometryNorms.kt` (Android)
**Vectores de verificación:** `docs/sclerometry-test-vectors.json` (ejecutados por `npm run test:engine` y por `SclerometryNormsTest.kt`)

Regla de oro: **ningún cambio de fórmula, umbral, signo o redondeo se hace en el código sin antes cambiarlo aquí y en los vectores**. Las dos implementaciones deben seguir pasando el mismo JSON.

Etiquetas de confianza: **[Norma]** respaldado por NTC 3692 / ASTM C805 / NSR-10; **[Fabricante]** tabla/curva publicada por el fabricante del martillo (Proceq, Schmidt Tipo N); **[Convención]** decisión de ingeniería sin respaldo normativo, adoptada para unificar.

---

## 0. Convenciones numéricas

| Elemento | Valor canónico |
|---|---|
| Redondeo | *half away from zero*: `round2(x) = Math.round(x·100)/100`, `round1(x) = Math.round(x·10)/10`. En JS `Math.round`; en Kotlin `java.lang.Math.round` (NO `kotlin.math.round`, que es half-even). |
| MPa → PSI | `round(mpa · 145.0377)` (entero) |
| MPa → kgf/cm² | `round2(mpa · 10.197162)` |
| kgf/cm² → MPa | `round2(kgcm2 / 10.197162)` |
| Cuadrados | `r·r`, nunca `pow(r, 2)` (evita diferencias de ULP entre V8 y JVM) |
| Tolerancia de verificación cruzada | `status` y `excludedIndices` exactos; 2 decimales ±0.011; 1 decimal ±0.11; PSI ±1 |

## 1. Convención de ángulo de impacto

| Valor | Dirección | Uso típico | Signo de ΔR |
|---|---|---|---|
| `+90` | Vertical hacia **arriba** | fondos de losa, cielos | **negativo** (la gravedad favorece el rebote: la lectura sale alta) |
| `+45` | Inclinado hacia arriba | achaflanados, ménsulas | negativo |
| `0` | Horizontal | columnas, muros | 0 |
| `-45` | Inclinado hacia abajo | taludes | positivo |
| `-90` | Vertical hacia **abajo** | losas de piso, pavimentos | **positivo** (la gravedad frena el rebote: la lectura sale baja) |

Android: `ImpactAngle.UP_90.angle == 90`, `DOWN_90.angle == -90`, `UP_45 == 45`, `DOWN_45 == -45`. El entero almacenado en Room (`impactAngle: Int`) sigue esta misma convención.

Base: al impactar hacia arriba el rebote de la masa va hacia abajo y la gravedad lo ayuda, así que la lectura es mayor y se corrige restando. Lo confirma la propia matriz directa (§4.1): a R=30 la columna +90° da 145 kgf/cm² y la horizontal 210. Hasta la versión 1.0.0 esta especificación tenía el signo de ΔR invertido.

> **Impacto de migración (Android):** registros ya guardados con `impactAngle = 90` significaban *abajo* y ahora se leerán como *arriba*. Requiere decisión humana: migración de datos (multiplicar por −1 los ±90/±45 almacenados) o aceptar la reinterpretación. No se hizo en este cambio.

## 2. Corrección por ángulo ΔR **[Fabricante]**

> Las notas de verificación bibliográfica posteriores a esta tabla se escribieron con el signo invertido; los signos que valen son los de la tabla.

Tabla Schmidt Tipo N (2.207 N·m) con interpolación lineal en R. Fuera del rango tabulado se usa el valor del extremo (sin extrapolar). Se aplica a `meanRaw` (promedio ya depurado), se redondea a 2 decimales y se suma: `meanCorrected = round2(max(10, meanRaw + ΔR))`.

| R | +90° | +45° | −45° | −90° |
|---|---|---|---|---|
| 10 | — (usa R=20) | — (usa R=20) | +2.4 | +3.2 |
| 20 | −5.4 | −3.5 | +2.5 | +3.4 |
| 30 | −4.7 | −3.1 | +2.3 | +3.1 |
| 40 | −3.9 | −2.6 | +2.0 | +2.7 |
| 50 | −3.1 | −2.1 | +1.6 | +2.2 |
| 60 | −2.3 | −1.6 | +1.3 | +1.7 |

Ejemplos: ΔR(36.7, +90) = −4.7 + 0.67·(−3.9+4.7) = **−4.16**; ΔR(36.7, −90) = 3.1 + 0.67·(2.7−3.1) = **+2.83**.

**Excepción:** con el modelo `SCHMIDT_N_DIRECT` ΔR = 0 porque la matriz del fabricante ya tiene una columna por ángulo (§4.1).

Reemplaza: web `+(4.3 − 0.043R)` / `(−7.1 + 0.08R)` con 45° = ×sin 45°; Android `±(3.6 − 0.028(R−20))` etc. Las fórmulas web eran regresiones de esta misma tabla; las de Android no coincidían con ninguna fuente identificable.

> **Pendiente de verificación humana:** confirmar los valores de la tabla contra el manual físico del martillo en uso (serie SCH-N-88492-COL). Los valores se tomaron de la tabla estándar publicada para el Schmidt Tipo N.

### 2.1 Validación de la tabla ΔR contra fuentes externas (investigación 2026-10-01)

Se investigó si la tabla ΔR del §2 está respaldada por una fuente primaria del fabricante. Resultado: **no se encontró contradicción significativa, pero tampoco una confirmación exacta y completa**; no se modificó el código. Fuentes consultadas:

1. **[Certeza]** `Ensayos De Esclerometría NSR-10 ISO.docx` (raíz del repo, extraído a texto con `python3 -c "zipfile+re"` por no haber `pandoc` disponible en el entorno). El documento menciona la corrección angular solo de forma cualitativa ("documentar el ángulo de inclinación del instrumento para las subsiguientes correcciones matemáticas") y **no contiene ninguna tabla numérica de ΔR ni el nombre de marca/modelo/serie del esclerómetro físico del laboratorio** (sí da la referencia genérica del yunque de calibración: 16 kg, 52 HRC). No sirve para validar ni para identificar el equipo exacto — contradice la suposición de que el DOCX traería la tabla.
2. **[Certeza]** Manual oficial *"Original Schmidt" Concrete Test Hammer Type N / L — Operating Instructions* (© 2006 Proceq SA; PDF localizado en `metesco.nl/media/m2edm52d/proceq-original-schmidt-type-n-l-manual.pdf`, descargado y leído página por página, incl. imágenes). La sección **2.5.1 "Direction of Impact"** contiene **únicamente** la frase *"The measured rebound value R is dependent on the impact direction"* — sin tabla, sin fórmula, sin valores de ΔR. Las curvas de conversión (Fig. 2.5–2.10) solo distinguen direcciones de impacto de forma gráfica/cualitativa. **Conclusión: esta edición del manual del fabricante Proceq NO respalda ni contradice los valores numéricos de la tabla del código — simplemente no los publica.**
3. **[Certeza] (existencia y coeficientes) / [Probable] (aplicabilidad y convención de signo)** FAQ oficial de Screening Eagle (propietaria actual de Proceq), *"How should I apply impact angle correction to my rebound hammer test result?"* y *"What are the formulae used in the compressive strength correlation curves..."* (`screeningeagle.com/en/academy/faq/...`): para el modelo **OS8000 Type N** (versión analógica con corrección automática), publican la fórmula
   `Rcorr = R + (−a0 + R·a1)·sin(angle)`, con `a0₊=7.1, a1₊=0.08` para "angle ≥ 0" y `a0₋=4.3, a1₋=0.043` para "angle < 0". (El Silver Schmidt OS8200 no necesita esta corrección por ser independiente del ángulo.)
   - Evaluando la fórmula numéricamente contra la tabla del código en R=36.7 (el ejemplo ya documentado en §2) y comparando signos, se concluye empíricamente que la convención "angle ≥ 0" del FAQ corresponde a **impacto hacia ABAJO** (nuestro −90°/−45°) y "angle < 0" a **impacto hacia ARRIBA** (nuestro +90°/+45°) — es decir, el signo del FAQ está invertido respecto a la convención +90°=arriba adoptada en este repo (§1).
   - Comparación en R = 36.7:

     | Ángulo (convención de este repo) | Tabla del código (interpolada) | Fórmula Screening Eagle OS8000 | Diferencia |
     |---|---|---|---|
     | +90° (arriba) | +2.83 | +2.72 | 0.11 |
     | +45° (arriba) | +2.10 | +1.93 | 0.17 |
     | −45° (abajo) | −2.77 | −2.95 | 0.18 |
     | −90° (abajo) | −4.16 | −4.16 | 0.00 |

   - Las diferencias son pequeñas (≤0.2 unidades de R, mismo signo y orden de magnitud en los 4 ángulos) y **no constituyen una contradicción significativa** según el criterio del punto 5 de esta tarea. Nótese además que esta fórmula es específica del modelo digital **OS8000**, no necesariamente idéntica a la tabla impresa de un martillo analógico clásico Tipo N genérico (como el que aparentemente usa este laboratorio, a juzgar por el flujo de lectura manual descrito en el DOCX) — por lo que se etiqueta como **[Probable]**, no **[Certeza]**, en cuanto a su aplicabilidad directa al equipo real del laboratorio.
   - Dato relevante no documentado hasta ahora: la *fórmula web anterior a la unificación* (ver línea "Reemplaza:" más abajo, `+(4.3 − 0.043R)` / `(−7.1 + 0.08R)` con 45°=×sin45°) coincide con los coeficientes exactos de esta fórmula oficial de Screening Eagle. Es decir, la implementación web pre-unificación ya estaba basada en esta fuente del fabricante; la unificación la reemplazó por la tabla interpolada actual sin que quedara registrado en el código de dónde salió la tabla.
4. **[Suposición] (no verificado, excluido de la comparación)** Una búsqueda web adicional sobre tablas IS 13311 Parte 2 devolvió un resumen generado por el motor de búsqueda con números que coinciden parcialmente con entradas ya existentes en la tabla del código, pero mezclados de forma inconsistente entre filas de R (p. ej. atribuye a R=30 un valor que en nuestra tabla corresponde a R=20). No se pudo verificar contra el texto primario de IS 13311-2 ni contra Matest/Controls; se descarta como evidencia por no ser confiable.

**Decisión:** no se modifican `ANGLE_CORRECTION_TABLE` en `src/utils/sclerometryNorms.ts` ni en `app/src/main/java/com/example/esclerometria/utils/SclerometryNorms.kt`, `docs/sclerometry-test-vectors.json`, ni los tests — no hay fuente primaria confiable que contradiga los valores actuales de forma significativa, solo una fuente primaria (Screening Eagle, formula OS8000) que los corrobora dentro de ±0.2 R y una fuente primaria (manual Proceq 2006 N/L analógico) que no publica tabla alguna. **Sigue pendiente** obtener el manual físico del esclerómetro específico del laboratorio (marca/modelo/serie no identificados en el DOCX interno) para cerrar esta validación con certeza total.

## 3. Factor por profundidad de carbonatación K_carb **[Convención]**

Función escalonada sobre la profundidad medida con fenolftaleína (mm):

| Profundidad d (mm) | K_carb |
|---|---|
| d ≤ 0 (o no medida) | 1.00 |
| 0 < d ≤ 2 | 0.98 |
| 2 < d ≤ 5 | 0.94 |
| 5 < d ≤ 10 | 0.88 |
| d > 10 | 0.82 |

El motor recibe la **profundidad** (Android: `carbonationDepthMm`; web: `options.carbonationDepthMm`, que tiene prioridad sobre el parámetro legado `carbonationFactor`). Reemplaza el modelo lineal de Android `1 − 0.015·min(d,10)` acotado a [0.75, 1].

> **Ambigüedad normativa real:** NTC 3692 y ASTM C805 solo advierten que la carbonatación sobreestima la resistencia; no publican factores. Ni la escalonada ni la lineal son normativas. Se adoptó la escalonada por ser la ya documentada en la web (RILEM CPC-18 como referencia) y por ser trivialmente verificable. Debe validarse con núcleos (NTC 3658) antes de uso contractual.

> **Investigación normativa (2026-10-01):**
> - **[Certeza]** ASTM C805/C805M (texto consultado vía fuentes técnicas, p.ej. `conrec.ac.ir`/`civilengineerspk.com`) y ACI 228.1R listan la carbonatación superficial, la humedad, el tipo de encofrado/acabado y la distancia a la base de la colada como factores que **afectan** el número de rebote, y recomiendan corregir el ángulo de ensayo — pero **no publican ninguna fórmula ni tabla numérica de corrección por carbonatación o humedad**. Para carbonatación, la recomendación operativa de ambos documentos es **desbastar mecánicamente la capa carbonatada** (varios mm con esmeriladora) antes de ensayar, no aplicar un multiplicador a f'c.
> - **[Probable]** Según el informe de referencia del repositorio (`Ensayos De Esclerometría NSR-10 ISO.docx`, raíz del repo, él mismo una síntesis secundaria con fuentes citadas, no una norma primaria): una superficie carbonatada puede sobrestimar la resistencia interna "en un 50% o más", y la humedad libre puede reducir el rebote "hasta en un 20%". Son magnitudes de referencia cualitativas, no un modelo validado para retro-corregir f'c.
> - **[Certeza]** ISO 1920-7 / ACI 228.1R exigen que, para uso cuantitativo en aceptación/rechazo, la curva R→f'c se calibre localmente con núcleos extraídos de la misma estructura (NTC 3658 / ASTM C42); ninguna curva genérica (incluida esta app) sustituye esa calibración.
> - **Conclusión de política:** no existe respaldo normativo para un multiplicador K_carb/K_hum/K_enc aplicado algebraicamente sobre f'c. Se mantiene la función escalonada como **ajuste informativo interno de la app** (ninguna fórmula cambia), pero los informes generados DEBEN presentarla como ajuste no normativo y no como corrección certificada (ver `docs/sclerometry-engine-spec.md` §9.3 y la nota de advertencia implementada en los generadores de informes).

## 3b. Factores de humedad y encofrado **[Convención]**

Multiplicadores libres `moistureFactor` y `formworkFactor` (defecto 1.0; valores ≤ 0 se tratan como 1.0). No existen valores normativos; la web antes no los tenía y ahora los acepta en `options`. `f'c = round2(f'c_bruta · K_carb · K_hum · K_enc)`.

> **Mismo hallazgo que §3:** ASTM C805/ACI 228.1R reconocen humedad y tipo de encofrado como variables de influencia (**[Certeza]** cualitativo), pero no publican multiplicadores (**[Certeza]** ausencia de fórmula). Estos factores se exponen en los informes como "ajuste informativo / no normativo" (política §9.3).

## 4. Curvas R → f'c (MPa)

`R < 10 ⇒ f'c = 0`. Resultado negativo ⇒ 0. Resultado final `round2`.

| Modelo | Fórmula canónica | Base | Nota |
|---|---|---|---|
| `SCHMIDT_N_DIRECT` | Interpolación lineal en la matriz del fabricante (kgf/cm², 5 columnas por ángulo) → MPa. R acotado a [20, 55]; R < 15 ⇒ 0; si la columna no tiene valor en ese R (p. ej. +90° empieza en R = 27) se usa el primer valor disponible. Se evalúa sobre `meanRaw` (sin ΔR). | [Fabricante] | Nuevo en Android |
| `PROCEQ_N_STANDARD` | `0.8925 · (0.01078·R² + 0.904·R − 12.91)` | [Fabricante] cilindro 15×30 | Reemplaza Android `0.0245R² + 0.155R − 3.2` (≈ +14 % a R = 36). La fórmula web reproduce la matriz del fabricante a 0° (R = 36: 29.99 vs 28.44 MPa de placa) |
| `PROCEQ_N_CUBE` | `1.05 · (0.01078·R² + 0.904·R − 12.91)` | [Fabricante] cubo 150 mm | Nuevo en Android |
| `NSR10_COLOMBIA` | `0.0098·R² + 0.795·R − 11.40` | **[Convención]** | NSR-10 **no** publica una curva R→f'c. Se conserva la fórmula web por coherencia con la familia Proceq; Android usaba `0.0225R² + 0.180R − 3.5`. Identificador interno sin cambio; etiqueta visible renombrada a "Ajuste Empírico A" — ver §9.4 |
| `ASTM_POLYNOMIAL` | `0.0115·R² + 0.680·R − 8.60` | **[Convención]** | ASTM C805 / ACI 228.1R **no** publican una curva; exigen calibración. Android usaba `0.0212R² + 0.325R − 5.1`. Identificador interno sin cambio; etiqueta visible renombrada a "Ajuste Empírico B" — ver §9.4 |
| `CUSTOM_CALIBRATED` | `a · R^b + c`; si `a ≤ 0` ⇒ 0.0245, si `b ≤ 0` ⇒ 2.052, `c` defecto 0 | [Norma] NTC 3658 / ISO 1920-7 | Se elimina la heurística web "si b < 5 potencia, si no lineal" |
| `SONREB_COMBINED` | `a · R^b · V^1.85`; `a ≤ 0` ⇒ 0.0286, `b ≤ 0` ⇒ 1.246; `V ≤ 0.5` ⇒ 4.0 km/s | [Convención] RILEM TC 43 | Nuevo en web. **Bug corregido en Android:** antes usaba los defectos de CUSTOM (0.0245/2.052) y daba ≈ 600 MPa |

Semántica de `customA`/`customB` = 0.0 en Android: "no especificado" ⇒ coeficientes por defecto **del modelo seleccionado**. Por eso `SclerometryTest.customA/customB` y `SclerometryTestEntity.customA/customB` pasan a tener defecto 0.0.

## 5. Incertidumbre expandida U (k = 2) **[Convención]**

Heurística ISO/IEC 17025 ya existente en Android, ahora también en web:

```
u_disp  = (s / √n) · 0.8            (n = lecturas usadas en estadística; 1.0 si n = 0)
u_model = f'c · 0.06  si CUSTOM_CALIBRATED o SONREB_COMBINED, si no f'c · 0.12
u_inst  = 0.5 MPa
U = round1( 2 · √(u_disp² + u_model² + u_inst²) )
```

No es un presupuesto de incertidumbre acreditado; los coeficientes 0.8 / 0.06 / 0.12 / 0.5 requieren validación metrológica.

> **[Certeza]** ISO/IEC 17025 (7.8.6) exige declarar una incertidumbre de medición junto con cualquier "regla de decisión" de conformidad, pero no fija los coeficientes de esa incertidumbre para esclerometría: la heurística 0.8/0.06/0.12/0.5 de este motor es una convención de ingeniería interna, no un presupuesto de incertidumbre acreditado por ONAC/ISO 17025.

## 6. Algoritmo de evaluación `evaluateSclerometryTest`

Entradas: `readings[]`, `angle`, `fcDesignMpa`, `model`, `customA/B/C`, `upvKmS`, `carbonationDepthMm`, `moistureFactor`, `formworkFactor`.

1. **Limpieza:** `clean = readings` con valor numérico finito y `> 0`.
2. **Mínimo absoluto [Convención]:** si `clean.length < 5` ⇒ resultado `INVALIDO` con `meanRaw = round2(media de clean)` (0 si vacío) y el resto en 0.
3. **Promedio preliminar [Norma]:** `initialMean = media(clean)` sin redondear.
4. **Descarte [Norma NTC 3692 / ASTM C805]:** se excluye cada lectura con `|r − initialMean| > 6` (estricto; 6.0 exacto **no** se descarta). `excludedIndices` referencia posiciones del arreglo **original** (los ≤ 0 no se listan). Las lecturas usadas en estadística son las válidas; si todas fueran excluidas se usan todas las limpias.
5. **Promedio final:** `meanRaw = round2(media)`.
6. **Dispersión:** varianza muestral (n − 1) alrededor de `meanRaw` (ya redondeado); `stdDev = round2(√var)`; `cov = round1(stdDev / meanRaw · 100)`.
7. **Ángulo:** `correctionAngle = 0` si `SCHMIDT_N_DIRECT`, si no `round2(ΔR(meanRaw, angle))`. `meanCorrected = round2(max(10, meanRaw + correctionAngle))`.
8. **f'c bruta:** `SCHMIDT_N_DIRECT` ⇒ `kgcm2ToMpa(matriz(meanRaw, angle))`; otros ⇒ `curva(meanCorrected)`.
9. **Factores:** `estimatedFcMpa = round2(f'c_bruta · K_carb · K_hum · K_enc)`; `estimatedFcKgcm2 = mpaToKgcm2(estimatedFcMpa)`; `estimatedFcPsi = mpaToPsi(estimatedFcMpa)` (derivados del MPa final, no multiplicados por separado).
10. **Incertidumbre:** §5 con `n` del paso 4.
11. **Conformidad:** `hasDesign = fcDesignMpa > 0`; `complianceRatio = hasDesign ? round1(estimatedFcMpa / fcDesignMpa · 100) : 0`.
12. **Estado** (en este orden):

| Condición | Estado | Base |
|---|---|---|
| `excluded > 2` **o** `clean.length < 10` | `INVALIDO` | [Norma] NTC 3692 / ASTM C805: mínimo 10 impactos; si se descartan > 2 el conjunto se anula |
| `!hasDesign` | `DIAGNOSTICO` | [Convención] ensayo válido sin referencia: se informa f'c in-situ, `complianceRatio = 0`. Reemplaza Android, que devolvía `CUMPLE` con ratio 100 |
| `complianceRatio ≥ 95` | `CUMPLE` | [Convención] |
| `complianceRatio ≥ 80` | `DUDOSO` | [Convención] |
| resto | `NO_CUMPLE` | [Convención] |

> **Ambigüedad normativa real:** NSR-10 C.5.6.5 fija 85 % (promedio de 3 núcleos) y 75 % (núcleo individual) **para núcleos**, no para rebote. Los umbrales 95/80 son una política interna de la app, idénticos en ambas plataformas antes y después. Deben confirmarse con el responsable técnico.

Valores por defecto de los parámetros (cuando el llamador no los pasa): `angle = 0`, `fcDesignMpa = 0` (⇒ DIAGNOSTICO), `model = PROCEQ_N_STANDARD`, factores = 1.0, `customA/B/C = 0`, `upvKmS = 0`. Antes web usaba `fcDesign = 21` y `SCHMIDT_N_DIRECT`; Android `fcDesign = 28`.

## 7. Enumeraciones compartidas

| Enum | Valores canónicos |
|---|---|
| `CurveModel` | `SCHMIDT_N_DIRECT`, `PROCEQ_N_STANDARD`, `PROCEQ_N_CUBE`, `NSR10_COLOMBIA`, `ASTM_POLYNOMIAL`, `CUSTOM_CALIBRATED`, `SONREB_COMBINED` |
| `TestStatus` | `CUMPLE`, `DUDOSO`, `NO_CUMPLE`, `INVALIDO`, `DIAGNOSTICO` |
| `ImpactAngle` | `90, 45, 0, -45, -90` (§1) |

`TestStatus.fromString` (Android) ante un valor desconocido devuelve `DIAGNOSTICO`, no `CUMPLE`.

## 8. Tabla de discrepancias encontradas y decisión

| # | Aspecto | Web (antes) | Android (antes) | Canónico | Base |
|---|---|---|---|---|---|
| 1 | Signo numérico del ángulo | +90 = arriba | `DOWN_90 = +90` (abajo) | +90 = arriba | [Fabricante]/[Probable] |
| 2 | Fórmula ΔR | regresión lineal + ×sin45° | lineales distintas, R acotado a [15,55] | tabla del fabricante interpolada | [Fabricante] |
| 3 | PROCEQ_N_STANDARD | `0.8925·(0.01078R²+0.904R−12.91)` | `0.0245R²+0.155R−3.2` | web | [Fabricante] |
| 4 | NSR10_COLOMBIA | `0.0098R²+0.795R−11.40` | `0.0225R²+0.180R−3.5` | web | [Convención] — sin base normativa |
| 5 | ASTM_POLYNOMIAL | `0.0115R²+0.680R−8.60` | `0.0212R²+0.325R−5.1` | web | [Convención] — sin base normativa |
| 6 | SCHMIDT_N_DIRECT, PROCEQ_N_CUBE | existen | no existen | añadidos a Android | [Fabricante] |
| 7 | SONREB_COMBINED | no existe | existe, pero con defectos de CUSTOM (≈600 MPa) | añadido a web; defectos propios 0.0286/1.246 | [Convención] |
| 8 | CUSTOM_CALIBRATED | `b<5 ? a·R^b : a·R+b`, sin `c` | `a·R^b + c` | `a·R^b + c` | [Norma] ISO 1920-7 |
| 9 | Umbral R mínimo para curva | `R ≤ 12 ⇒ 0` | `R < 10 ⇒ 0` | `R < 10 ⇒ 0` | [Convención] |
| 10 | Carbonatación | escalonada 0.98/0.94/0.88/0.82 (y `storage.ts` usaba otro atajo: 0.94 si >5) | lineal `1−0.015·min(d,10)`, acotado [0.75,1] | escalonada, calculada por el motor a partir de la profundidad | [Convención] |
| 11 | Humedad / encofrado | no | multiplicadores | multiplicadores opcionales en ambas | [Convención] |
| 12 | Incertidumbre U | no | sí | en ambas | [Convención] |
| 13 | f'c ausente | `DIAGNOSTICO`, ratio 0 | `CUMPLE`, ratio 100 | `DIAGNOSTICO`, ratio 0 | [Convención] |
| 14 | f'c diseño por defecto | 21 | 28 | 0 (⇒ DIAGNOSTICO) | [Convención] |
| 15 | Modelo por defecto | `SCHMIDT_N_DIRECT` | `PROCEQ_N_STANDARD` | `PROCEQ_N_STANDARD` | [Convención] |
| 16 | Redondeo | `toFixed(2)` | `roundToInt(x·100)/100` | `Math.round(x·100)/100` | [Convención] |
| 17 | Constantes de unidades | 145.0377377 / 10.197162 | 145.0377 / 10.19716 | 145.0377 / 10.197162 | [Convención] |
| 18 | kgf/cm² y PSI con carbonatación | kgf/cm² multiplicado y redondeado aparte | derivado del MPa final | derivado del MPa final | [Convención] |
| 19 | `TestStatus.fromString` desconocido | n/a | `CUMPLE` | `DIAGNOSTICO` | [Convención] |
| 20 | Descartes, mínimos, umbrales 95/80 | iguales | iguales | sin cambio | [Norma]/[Convención] |

## 9. Pendientes que requieren decisión humana

1. Migración de `impactAngle` almacenado en Room (Android) por la inversión de signo (§1).
2. Confirmar la tabla ΔR (§2) contra el manual del martillo real. **Actualización 2026-10-01 (§2.1):** investigado; el manual Proceq oficial (ed. 2006, N/L analógico) no publica tabla numérica, y la fórmula oficial Screening Eagle para el OS8000 digital corrobora la tabla actual dentro de ±0.2 R (sin contradicción significativa, no se modificó código). Sigue pendiente obtener el manual del equipo físico específico del laboratorio — marca/modelo/serie no están identificados en el DOCX interno.
3. Factores de carbonatación (§3), humedad/encofrado (§3b) y coeficientes de incertidumbre (§5): sin respaldo normativo; validar con núcleos o eliminar de informes contractuales.
4. ~~Curvas `NSR10_COLOMBIA` y `ASTM_POLYNOMIAL`: etiquetas que sugieren respaldo normativo inexistente~~ — **Resuelto, ver §9.4 (2026-10-01).**
5. ~~Umbrales 95 %/80 % de conformidad (§6) frente a NSR-10 C.5.6.5 (85 %/75 % para núcleos)~~ — **Documentado, ver §9.4 (2026-10-01). Valores numéricos sin cambios; solo se corrige la atribución.**
6. `src/utils/storage.ts` (fuera del alcance de este cambio) aún calcula su propio factor de carbonatación (`>5 mm ⇒ 0.94`) antes de llamar al motor; debe pasar `options.carbonationDepthMm` y dejar que el motor lo resuelva.
7. UI Android `TestFormDialog.kt` inicializa `customA = 0.0245` en pantalla; con `SONREB_COMBINED` eso fuerza el coeficiente de CUSTOM. Debería inicializar en 0.0 ("por defecto del modelo") o mostrar los defectos del modelo activo.

### 9.3 Política de informes: factores [Convención] y texto de dictamen (decisión, 2026-10-01)

El DOCX de referencia del repo ("Ensayos De Esclerometría NSR-10 ISO.docx") cita textualmente que *"los ensayos de esclerometría no tienen ninguna validez jurídica para aceptar o rechazar el concreto suministrado a la obra"* y que la NSR-10 condiciona cualquier valor de resistencia inferido por métodos indirectos a una correlación empírica local con núcleos. La investigación normativa (§3, §3b, §5) confirma que **no existe** en ASTM C805, ACI 228.1R ni NSR-10 una fórmula publicada para los factores de carbonatación/humedad/encofrado ni para los coeficientes de incertidumbre usados aquí.

**Decisión:** dado que el respaldo normativo es débil o inexistente para esos factores, la política adoptada es:

1. Los factores de carbonatación/humedad/encofrado se presentan en los informes (PDF, Word/HTML, TXT/CSV, texto compartido Android) como **"ajuste informativo / no normativo"**, nunca como corrección certificada.
2. Todo informe generado incluye una nota de advertencia visible indicando que el resultado es una **estimación** de indicio de resistencia superficial y **no** una certificación de cumplimiento normativo para aceptar/rechazar concreto, remitiendo a núcleos de concreto (NTC 3658 / ASTM C42) para una decisión formal de aceptación/rechazo, en línea con el DOCX de referencia.
3. El wording "Conforme con NSR-10 Título C." en `statusNotes` (CUMPLE) se sustituye por una redacción que no sobre-afirme validez normativa, sin tocar la lógica de clasificación CUMPLE/DUDOSO/NO_CUMPLE/DIAGNOSTICO/INVALIDO (enums intactos).
4. No se eliminan ni recalculan los factores (serían cambios de fórmula fuera del alcance de esta tarea); solo se ajusta cómo se comunican.

Implementado en: `src/components/ExportReportModal.tsx` (TXT), `src/utils/pdfGenerator.ts` (PDF), `src/utils/docGenerator.ts` (Word/HTML), `app/src/main/java/com/example/esclerometria/ui/dialogs/ExportReportDialog.kt` (texto compartido Android), y wording mínimo en `src/utils/sclerometryNorms.ts` / `app/src/main/java/com/example/esclerometria/utils/SclerometryNorms.kt` (`statusNotes` de CUMPLE).

### 9.4 Renombrado de curvas `NSR10_COLOMBIA` / `ASTM_POLYNOMIAL` y atribución de umbrales 95/80 (decisión, 2026-10-01)

**Problema confirmado:** ni la NSR-10 ni ASTM C805 publican una curva de calibración R→f'c propia (coincide con §8, filas 4 y 5: "[Convención] — sin base normativa"). Los nombres `NSR10_COLOMBIA` y `ASTM_POLYNOMIAL`, y sus etiquetas visibles anteriores ("Curva Regional NSR-10 / ASOCRETO", "Modelo Polinomial ASTM C805 / ACI 228.1R"), sugerían un respaldo normativo que no existe. Además, el `status`/`statusNotes` de CUMPLE citaba "Conforme con NSR-10 Título C." para un umbral (95 %) que no es el de la NSR-10.

**Decisión — nombres (compatibilidad hacia atrás):**

| Identificador interno (sin cambios — persistido en BD/localStorage) | Etiqueta anterior (visible) | Etiqueta nueva (visible) |
|---|---|---|
| `NSR10_COLOMBIA` | "Curva Regional NSR-10 / ASOCRETO" | "Ajuste Empírico A — Agregados Colombianos (fórmula propia, no normativa)" (forma corta en combos: "Ajuste Empírico A (no normativo)") |
| `ASTM_POLYNOMIAL` | "Modelo Polinomial ASTM C805 / ACI 228.1R" | "Ajuste Empírico B — Polinomio Alternativo (fórmula propia, no normativa)" (forma corta: "Ajuste Empírico B (no normativo)") |

Los identificadores de enum (`NSR10_COLOMBIA`, `ASTM_POLYNOMIAL`) **no se renombran**: son el valor que queda persistido en los ensayos ya guardados (Room/Android vía `CurveModel.name`, localStorage/IndexedDB vía el string literal del tipo `CurveModel` en `src/types/index.ts`). Cambiar el identificador interno habría dejado huérfanos los ensayos existentes. Solo se tocó el campo `name`/`label` de visualización, que ambas plataformas ya separaban del identificador técnico (`src/utils/sclerometryNorms.ts`: objeto `CURVE_INFO`/equivalente con `name`, `standard`, `specimen`, `formula`; `app/.../model/Models.kt`: `enum class CurveModel(val label: String, val formula: String)`). El campo `standard` también se corrigió para dejar explícito "sin publicación normativa confirmada" en vez de citar NSR-10/ASOCRETO o ASTM C805/ACI 228.1R como si fueran la fuente de la curva.

Archivos tocados: `src/utils/sclerometryNorms.ts`, `src/components/ProjectFormModal.tsx`, `src/components/QuickCalculatorModal.tsx`, `src/components/TestFormModal.tsx`, `src/components/CurveViewer.tsx`, `app/src/main/java/com/example/esclerometria/model/Models.kt`, `app/src/main/java/com/example/esclerometria/ui/screens/ProjectDetailScreen.kt` (etiquetas de chips/leyenda/tabla comparativa — los diálogos Android que listan `CurveModel.entries` recogen la nueva etiqueta automáticamente). No se tocaron `Entities.kt`, `AppDatabase.kt`, la tabla ΔR, ni `NormInfoModal.tsx`/`NormativeInfoDialog.kt`/`pdfGenerator.ts`/`docGenerator.ts` (fuera de alcance / en edición paralela por otro agente; se verificó que esos archivos no contienen referencias a `NSR10_COLOMBIA`/`ASTM_POLYNOMIAL`).

**Decisión — umbrales 95 %/80 % (§6):** se mantienen los valores numéricos sin cambio (no se pidió explícitamente modificarlos). Se corrige únicamente la **atribución**: se documenta aquí y en comentarios junto a `COMPLIANCE_PASS_PCT`/`COMPLIANCE_DOUBTFUL_PCT` (en ambos motores) que son **umbrales internos de laboratorio** para el ensayo de **esclerometría/rebote**, y que la NSR-10 Título C, artículo C.5.6.5, define umbrales distintos (85 % promedio de 3 núcleos / 75 % núcleo individual) para un ensayo diferente: **resistencia de núcleos extraídos**, no rebote esclerométrico. El `statusNotes` de los estados CUMPLE/DUDOSO/NO_CUMPLE se reescribió (coordinado con la nota de §9.3, que ya retiraba "Conforme con NSR-10 Título C.") para hablar de "umbral interno de laboratorio" y mencionar C.5.6.5 solo como referencia de núcleos a corroborar, nunca como la fuente del 95/80.
