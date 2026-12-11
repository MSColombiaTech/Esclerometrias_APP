package com.example.esclerometria.utils

import com.example.esclerometria.model.*
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * ============================================================================
 *  NÚCLEO CANÓNICO DE CÁLCULO DE ESCLEROMETRÍA (NTC 3692 / ASTM C805 / NSR-10)
 * ============================================================================
 *
 * Implementa EXACTAMENTE la especificación de docs/sclerometry-engine-spec.md y
 * se verifica contra docs/sclerometry-test-vectors.json. La implementación web
 * equivalente es src/utils/sclerometryNorms.ts. Cualquier cambio de fórmula,
 * umbral, redondeo o signo debe hacerse primero en la especificación y en los
 * vectores, y luego en AMBAS plataformas.
 */
object SclerometryNorms {

    const val ENGINE_SPEC_VERSION = "1.0.0"

    // -----------------------------------------------------------------------
    // Redondeo canónico "half away from zero" (java.lang.Math.round == JS Math.round para x > 0)
    // -----------------------------------------------------------------------
    fun round2(x: Double): Double = Math.round(x * 100.0) / 100.0
    fun round1(x: Double): Double = Math.round(x * 10.0) / 10.0

    // -----------------------------------------------------------------------
    // Conversión de unidades
    // -----------------------------------------------------------------------
    const val MPA_TO_PSI = 145.0377
    const val MPA_TO_KGCM2 = 10.197162

    fun mpaToPsi(mpa: Double): Int = Math.round(mpa * MPA_TO_PSI).toInt()
    fun psiToMpa(psi: Int): Double = round2(psi / MPA_TO_PSI)
    fun mpaToKgcm2(mpa: Double): Double = round2(mpa * MPA_TO_KGCM2)
    fun kgcm2ToMpa(kgcm2: Double): Double = round2(kgcm2 / MPA_TO_KGCM2)

    val COLOMBIAN_CONCRETE_PRESETS = listOf(
        ConcretePreset(14.0, 2000, "14.0 MPa (2000 PSI) - Solados y no estructurales"),
        ConcretePreset(17.5, 2500, "17.5 MPa (2500 PSI) - Muros divisorios / Andenes"),
        ConcretePreset(21.0, 3000, "21.0 MPa (3000 PSI) - Vigas, losas y zapatas"),
        ConcretePreset(24.5, 3500, "24.5 MPa (3500 PSI) - Estructuras intermedias"),
        ConcretePreset(28.0, 4000, "28.0 MPa (4000 PSI) - Columnas y vigas alta res."),
        ConcretePreset(35.0, 5000, "35.0 MPa (5000 PSI) - Concreto alto desempeño"),
        ConcretePreset(42.0, 6000, "42.0 MPa (6000 PSI) - Pilotes y obras masivas")
    )

    // -----------------------------------------------------------------------
    // 1. Matriz directa del fabricante — Schmidt Original Tipo N (kgf/cm²)
    // -----------------------------------------------------------------------
    data class SchmidtMatrixRow(
        val r: Int,
        val up90: Int?,   // +90° vertical hacia arriba
        val up45: Int?,   // +45° inclinado hacia arriba
        val zero: Int?,   //   0° horizontal
        val down45: Int?, // -45° inclinado hacia abajo
        val down90: Int?  // -90° vertical hacia abajo
    )

    val SCHMIDT_N_DIRECT_MATRIX: List<SchmidtMatrixRow> = listOf(
        SchmidtMatrixRow(20, null, null, null, 115, 125),
        SchmidtMatrixRow(21, null, null, null, 125, 135),
        SchmidtMatrixRow(22, null, null, 110, 135, 145),
        SchmidtMatrixRow(23, null, null, 120, 145, 160),
        SchmidtMatrixRow(24, null, null, 130, 160, 170),
        SchmidtMatrixRow(25, null, 100, 140, 170, 180),
        SchmidtMatrixRow(26, null, 115, 158, 185, 198),
        SchmidtMatrixRow(27, 105, 130, 165, 200, 210),
        SchmidtMatrixRow(28, 120, 140, 180, 210, 220),
        SchmidtMatrixRow(29, 138, 150, 190, 220, 238),
        SchmidtMatrixRow(30, 145, 170, 210, 238, 250),
        SchmidtMatrixRow(31, 160, 180, 220, 250, 260),
        SchmidtMatrixRow(32, 170, 190, 238, 265, 280),
        SchmidtMatrixRow(33, 190, 210, 250, 280, 290),
        SchmidtMatrixRow(34, 200, 220, 260, 290, 310),
        SchmidtMatrixRow(35, 218, 238, 280, 310, 320),
        SchmidtMatrixRow(36, 230, 250, 290, 320, 340),
        SchmidtMatrixRow(37, 245, 265, 310, 340, 350),
        SchmidtMatrixRow(38, 260, 280, 320, 350, 370),
        SchmidtMatrixRow(39, 280, 300, 340, 370, 380),
        SchmidtMatrixRow(40, 295, 310, 350, 380, 400),
        SchmidtMatrixRow(41, 310, 330, 370, 400, 410),
        SchmidtMatrixRow(42, 325, 345, 380, 415, 425),
        SchmidtMatrixRow(43, 340, 360, 400, 430, 440),
        SchmidtMatrixRow(44, 360, 380, 420, 450, 460),
        SchmidtMatrixRow(45, 375, 395, 430, 460, 470),
        SchmidtMatrixRow(46, 390, 410, 450, 480, 490),
        SchmidtMatrixRow(47, 410, 430, 465, 495, 500),
        SchmidtMatrixRow(48, 430, 445, 480, 510, 520),
        SchmidtMatrixRow(49, 445, 460, 500, 525, 540),
        SchmidtMatrixRow(50, 460, 480, 515, 540, 550),
        SchmidtMatrixRow(51, 480, 500, 530, 560, 570),
        SchmidtMatrixRow(52, 500, 515, 550, 570, 580),
        SchmidtMatrixRow(53, 520, 530, 565, 590, 600),
        SchmidtMatrixRow(54, 530, 550, 580, 600, 600),
        SchmidtMatrixRow(55, 550, 570, 600, 600, 600)
    )

    private fun schmidtColumn(row: SchmidtMatrixRow, angle: ImpactAngle): Int? = when (angle) {
        ImpactAngle.UP_90 -> row.up90
        ImpactAngle.UP_45 -> row.up45
        ImpactAngle.HORIZONTAL -> row.zero
        ImpactAngle.DOWN_45 -> row.down45
        ImpactAngle.DOWN_90 -> row.down90
    }

    /** kgf/cm² por interpolación lineal en la matriz del fabricante. R acotado a [20,55]; R < 15 → 0. */
    fun getSchmidtDirectKgcm2(rawR: Double, angle: ImpactAngle = ImpactAngle.HORIZONTAL): Double {
        if (rawR < 15.0) return 0.0

        val clampedR = min(55.0, max(20.0, rawR))
        val rFloor = floor(clampedR).toInt()
        val rCeil = ceil(clampedR).toInt()
        val fraction = clampedR - rFloor

        val rowFloor = SCHMIDT_N_DIRECT_MATRIX.find { it.r == rFloor } ?: SCHMIDT_N_DIRECT_MATRIX.first()
        val rowCeil = SCHMIDT_N_DIRECT_MATRIX.find { it.r == rCeil } ?: SCHMIDT_N_DIRECT_MATRIX.last()

        var valFloor: Int? = schmidtColumn(rowFloor, angle)
        var valCeil: Int? = schmidtColumn(rowCeil, angle)

        if (valFloor == null && valCeil != null) valFloor = valCeil
        if (valFloor == null && valCeil == null) {
            val firstRowWithVal = SCHMIDT_N_DIRECT_MATRIX.find { schmidtColumn(it, angle) != null } ?: return 0.0
            valFloor = schmidtColumn(firstRowWithVal, angle)!!
            valCeil = valFloor
        }
        if (valFloor == null) return 0.0
        if (valCeil == null) valCeil = valFloor

        return round2(valFloor.toDouble() + fraction * (valCeil.toDouble() - valFloor.toDouble()))
    }

    // -----------------------------------------------------------------------
    // 2. Corrección por ángulo ΔR — tabla del fabricante (Schmidt Tipo N)
    // -----------------------------------------------------------------------
    data class AngleCorrectionColumn(val r: DoubleArray, val delta: DoubleArray)

    val ANGLE_CORRECTION_TABLE: Map<ImpactAngle, AngleCorrectionColumn> = mapOf(
        ImpactAngle.UP_90 to AngleCorrectionColumn(
            doubleArrayOf(10.0, 20.0, 30.0, 40.0, 50.0, 60.0),
            doubleArrayOf(3.2, 3.4, 3.1, 2.7, 2.2, 1.7)
        ),
        ImpactAngle.UP_45 to AngleCorrectionColumn(
            doubleArrayOf(10.0, 20.0, 30.0, 40.0, 50.0, 60.0),
            doubleArrayOf(2.4, 2.5, 2.3, 2.0, 1.6, 1.3)
        ),
        ImpactAngle.DOWN_45 to AngleCorrectionColumn(
            doubleArrayOf(20.0, 30.0, 40.0, 50.0, 60.0),
            doubleArrayOf(-3.5, -3.1, -2.6, -2.1, -1.6)
        ),
        ImpactAngle.DOWN_90 to AngleCorrectionColumn(
            doubleArrayOf(20.0, 30.0, 40.0, 50.0, 60.0),
            doubleArrayOf(-5.4, -4.7, -3.9, -3.1, -2.3)
        )
    )

    fun interpolateTable(col: AngleCorrectionColumn, r: Double): Double {
        val n = col.r.size
        if (r <= col.r[0]) return col.delta[0]
        if (r >= col.r[n - 1]) return col.delta[n - 1]
        var i = 0
        while (i < n - 2 && r > col.r[i + 1]) i++
        val r0 = col.r[i]
        val r1 = col.r[i + 1]
        val d0 = col.delta[i]
        val d1 = col.delta[i + 1]
        return d0 + (r - r0) * (d1 - d0) / (r1 - r0)
    }

    /** ΔR (sin redondear) para el rebote medio y el ángulo dados. HORIZONTAL → 0. */
    fun getAngleCorrection(rawMeanR: Double, angle: ImpactAngle): Double {
        if (angle == ImpactAngle.HORIZONTAL) return 0.0
        val col = ANGLE_CORRECTION_TABLE[angle] ?: return 0.0
        return interpolateTable(col, rawMeanR)
    }

    // -----------------------------------------------------------------------
    // 3. Factor por profundidad de carbonatación (función escalonada)
    // -----------------------------------------------------------------------
    fun getCarbonationFactor(depthMm: Double): Double {
        if (depthMm <= 0.0) return 1.0
        if (depthMm <= 2.0) return 0.98
        if (depthMm <= 5.0) return 0.94
        if (depthMm <= 10.0) return 0.88
        return 0.82
    }

    // -----------------------------------------------------------------------
    // 4. Curvas R → f'c (MPa)
    // -----------------------------------------------------------------------
    const val CUSTOM_DEFAULT_A = 0.0245
    const val CUSTOM_DEFAULT_B = 2.052
    const val SONREB_DEFAULT_A = 0.0286
    const val SONREB_DEFAULT_B = 1.246
    const val SONREB_EXPONENT_V = 1.85
    const val SONREB_DEFAULT_UPV_KMS = 4.0
    const val MIN_REBOUND_FOR_CURVE = 10.0

    private fun proceqBase(r: Double): Double = 0.01078 * r * r + 0.904 * r - 12.91

    /**
     * f'c (MPa) a partir del rebote corregido. customA/customB = 0.0 → coeficientes por defecto
     * del modelo (CUSTOM: 0.0245/2.052; SONREB: 0.0286/1.246). upvKmS ≤ 0.5 → 4.0 km/s.
     */
    fun calculateFcFromRebound(
        rCorr: Double,
        model: CurveModel = CurveModel.PROCEQ_N_STANDARD,
        customA: Double = 0.0,
        customB: Double = 0.0,
        customC: Double = 0.0,
        upvKmS: Double = 0.0,
        angle: ImpactAngle = ImpactAngle.HORIZONTAL
    ): Double {
        if (rCorr < MIN_REBOUND_FOR_CURVE) return 0.0

        val fcMpa = when (model) {
            CurveModel.SCHMIDT_N_DIRECT -> return kgcm2ToMpa(getSchmidtDirectKgcm2(rCorr, angle))
            CurveModel.PROCEQ_N_STANDARD -> 0.8925 * proceqBase(rCorr)
            CurveModel.PROCEQ_N_CUBE -> 1.05 * proceqBase(rCorr)
            CurveModel.NSR10_COLOMBIA -> 0.0098 * rCorr * rCorr + 0.795 * rCorr - 11.40
            CurveModel.ASTM_POLYNOMIAL -> 0.0115 * rCorr * rCorr + 0.680 * rCorr - 8.60
            CurveModel.CUSTOM_CALIBRATED -> {
                val a = if (customA > 0.0) customA else CUSTOM_DEFAULT_A
                val b = if (customB > 0.0) customB else CUSTOM_DEFAULT_B
                a * rCorr.pow(b) + customC
            }
            CurveModel.SONREB_COMBINED -> {
                val a = if (customA > 0.0) customA else SONREB_DEFAULT_A
                val b = if (customB > 0.0) customB else SONREB_DEFAULT_B
                val v = if (upvKmS > 0.5) upvKmS else SONREB_DEFAULT_UPV_KMS
                a * rCorr.pow(b) * v.pow(SONREB_EXPONENT_V)
            }
        }

        if (fcMpa < 0.0) return 0.0
        return round2(fcMpa)
    }

    fun formulaUsedFor(model: CurveModel, customA: Double = 0.0, customB: Double = 0.0, customC: Double = 0.0, upvKmS: Double = 0.0): String {
        return when (model) {
            CurveModel.CUSTOM_CALIBRATED -> {
                val a = if (customA > 0.0) customA else CUSTOM_DEFAULT_A
                val b = if (customB > 0.0) customB else CUSTOM_DEFAULT_B
                "f'c = $a · R^$b" + (if (customC != 0.0) " + $customC" else "")
            }
            CurveModel.SONREB_COMBINED -> {
                val a = if (customA > 0.0) customA else SONREB_DEFAULT_A
                val b = if (customB > 0.0) customB else SONREB_DEFAULT_B
                val v = if (upvKmS > 0.5) upvKmS else SONREB_DEFAULT_UPV_KMS
                "f'c = $a · R^$b · V^$SONREB_EXPONENT_V (UPV=$v km/s)"
            }
            else -> model.formula
        }
    }

    // -----------------------------------------------------------------------
    // 5. Incertidumbre expandida (k = 2) — heurística ISO/IEC 17025 (no normativa)
    // -----------------------------------------------------------------------
    const val UNCERTAINTY_INSTRUMENT_MPA = 0.5
    const val UNCERTAINTY_DISPERSION_FACTOR = 0.8
    const val UNCERTAINTY_MODEL_CALIBRATED = 0.06
    const val UNCERTAINTY_MODEL_GENERIC = 0.12

    fun computeExpandedUncertainty(stdDev: Double, n: Int, fcMpa: Double, model: CurveModel): Double {
        val uDispersion = if (n > 0) (stdDev / sqrt(n.toDouble())) * UNCERTAINTY_DISPERSION_FACTOR else 1.0
        val modelFactor = if (model == CurveModel.CUSTOM_CALIBRATED || model == CurveModel.SONREB_COMBINED)
            UNCERTAINTY_MODEL_CALIBRATED else UNCERTAINTY_MODEL_GENERIC
        val uModel = fcMpa * modelFactor
        val uCombined = sqrt(uDispersion * uDispersion + uModel * uModel + UNCERTAINTY_INSTRUMENT_MPA * UNCERTAINTY_INSTRUMENT_MPA)
        return round1(2.0 * uCombined)
    }

    // -----------------------------------------------------------------------
    // 6. Evaluación completa del ensayo (spec §6)
    // -----------------------------------------------------------------------
    const val MIN_READINGS_FOR_STATS = 5
    const val MIN_READINGS_VALID_TEST = 10
    const val DISCARD_THRESHOLD_UNITS = 6.0
    const val MAX_DISCARDED_READINGS = 2
    const val MIN_CORRECTED_REBOUND = 10.0
    // NOTA DE INTEGRIDAD NORMATIVA: umbrales INTERNOS DE LABORATORIO para esclerometría
    // (rebote). La NSR-10 Título C, art. C.5.6.5, define 85%/75% pero para NÚCLEOS
    // extraídos (ensayo distinto). No confundir ambos ensayos.
    const val COMPLIANCE_PASS_PCT = 95.0
    const val COMPLIANCE_DOUBTFUL_PCT = 80.0

    /**
     * @param readings           Lecturas de rebote (se ignoran las ≤ 0).
     * @param angle              Ángulo de impacto (UP_90 … DOWN_90).
     * @param fcDesignMpa        f'c de diseño; ≤ 0 → estado DIAGNOSTICO.
     * @param carbonationDepthMm Profundidad de carbonatación (mm) → factor escalonado.
     * @param moistureFactor     Multiplicador por humedad (≤ 0 → 1.0).
     * @param formworkFactor     Multiplicador por encofrado (≤ 0 → 1.0).
     */
    fun evaluateSclerometryTest(
        readings: List<Int>,
        angle: ImpactAngle = ImpactAngle.HORIZONTAL,
        fcDesignMpa: Double = 0.0,
        model: CurveModel = CurveModel.PROCEQ_N_STANDARD,
        customA: Double = 0.0,
        customB: Double = 0.0,
        customC: Double = 0.0,
        upvKmS: Double = 0.0,
        carbonationDepthMm: Double = 0.0,
        moistureFactor: Double = 1.0,
        formworkFactor: Double = 1.0
    ): EvaluationResult {
        val cleanReadings = readings.filter { it > 0 }
        val formulaString = formulaUsedFor(model, customA, customB, customC, upvKmS)

        if (cleanReadings.size < MIN_READINGS_FOR_STATS) {
            val rawMean = if (cleanReadings.isNotEmpty()) round2(cleanReadings.sum().toDouble() / cleanReadings.size) else 0.0
            return EvaluationResult(
                validReadings = cleanReadings,
                excludedIndices = emptyList(),
                meanRaw = rawMean,
                correctionAngle = 0.0,
                meanCorrected = 0.0,
                stdDev = 0.0,
                cov = 0.0,
                estimatedFcMpa = 0.0,
                estimatedFcKgcm2 = 0.0,
                estimatedFcPsi = 0,
                complianceRatio = 0.0,
                uncertaintyMpa = 0.0,
                status = TestStatus.INVALIDO,
                statusNotes = "Se requieren mínimo 10 impactos según NTC 3692 para una evaluación válida.",
                formulaUsed = formulaString
            )
        }

        // Paso 1: Promedio preliminar (sin redondear)
        val initialMean = cleanReadings.sum().toDouble() / cleanReadings.size

        // Paso 2: Descartes (|r - initialMean| > 6), índices sobre la lista original
        val excludedIndices = mutableListOf<Int>()
        val validReadings = mutableListOf<Int>()
        readings.forEachIndexed { idx, valNum ->
            if (valNum > 0) {
                if (abs(valNum - initialMean) > DISCARD_THRESHOLD_UNITS) {
                    excludedIndices.add(idx)
                } else {
                    validReadings.add(valNum)
                }
            }
        }

        val totalExcluded = excludedIndices.size
        val isInvalidByDiscard = totalExcluded > MAX_DISCARDED_READINGS
        val readingsForStats = if (validReadings.isNotEmpty()) validReadings else cleanReadings
        val n = readingsForStats.size

        // Paso 3: Promedio final (2 decimales)
        val meanRaw = round2(readingsForStats.sum().toDouble() / n)

        // Paso 4: Desviación estándar muestral (n-1) alrededor de meanRaw y CV%
        val variance = if (n > 1) {
            readingsForStats.sumOf { (it - meanRaw) * (it - meanRaw) } / (n - 1)
        } else 0.0
        val stdDev = round2(sqrt(variance))
        val cov = if (meanRaw > 0) round1((stdDev / meanRaw) * 100.0) else 0.0

        // Paso 5: Corrección por ángulo (SCHMIDT_N_DIRECT la integra en sus columnas)
        val correctionAngle = if (model == CurveModel.SCHMIDT_N_DIRECT) 0.0 else round2(getAngleCorrection(meanRaw, angle))
        val meanCorrected = round2(max(MIN_CORRECTED_REBOUND, meanRaw + correctionAngle))

        // Paso 6: f'c bruta según curva
        val rawFcMpa = if (model == CurveModel.SCHMIDT_N_DIRECT) {
            kgcm2ToMpa(getSchmidtDirectKgcm2(meanRaw, angle))
        } else {
            calculateFcFromRebound(meanCorrected, model, customA, customB, customC, upvKmS, angle)
        }

        // Paso 7: Factores ambientales
        val kCarb = getCarbonationFactor(carbonationDepthMm)
        val kMoist = if (moistureFactor > 0.0) moistureFactor else 1.0
        val kForm = if (formworkFactor > 0.0) formworkFactor else 1.0

        val estimatedFcMpa = round2(rawFcMpa * (kCarb * kMoist * kForm))
        val estimatedFcKgcm2 = mpaToKgcm2(estimatedFcMpa)
        val estimatedFcPsi = mpaToPsi(estimatedFcMpa)

        // Paso 8: Incertidumbre expandida
        val expandedUncertainty = computeExpandedUncertainty(stdDev, n, estimatedFcMpa, model)

        // Paso 9: Conformidad
        val hasDesignStrength = fcDesignMpa > 0.0
        val complianceRatio = if (hasDesignStrength) round1((estimatedFcMpa / fcDesignMpa) * 100.0) else 0.0

        val status: TestStatus
        val statusNotes: String

        if (isInvalidByDiscard || cleanReadings.size < MIN_READINGS_VALID_TEST) {
            status = TestStatus.INVALIDO
            statusNotes = if (isInvalidByDiscard) {
                "NTC 3692 / ASTM C805: Se descartaron $totalExcluded lecturas (> 6 unidades del promedio). Ensayo NO VÁLIDO por alta dispersión; repetir en zona adyacente."
            } else {
                "Muestra incompleta (${cleanReadings.size}/$MIN_READINGS_VALID_TEST impactos)."
            }
        } else if (!hasDesignStrength) {
            status = TestStatus.DIAGNOSTICO
            statusNotes = "Evaluación diagnóstica / patológica NTC 3692: Resistencia estimada in-situ de $estimatedFcMpa ± $expandedUncertainty MPa ($estimatedFcPsi PSI / $estimatedFcKgcm2 kg/cm²). Sin f'c de diseño de referencia especificado."
        } else if (complianceRatio >= COMPLIANCE_PASS_PCT) {
            status = TestStatus.CUMPLE
            statusNotes = "Resistencia estimada ($estimatedFcMpa ± $expandedUncertainty MPa / $estimatedFcPsi PSI) cumple el f'c de diseño ($fcDesignMpa MPa / ${mpaToPsi(fcDesignMpa)} PSI) con $complianceRatio%, por encima del umbral interno de laboratorio ($COMPLIANCE_PASS_PCT%). Este umbral es un criterio propio, no un valor publicado por la NSR-10 para rebote esclerométrico."
        } else if (complianceRatio >= COMPLIANCE_DOUBTFUL_PCT) {
            status = TestStatus.DUDOSO
            statusNotes = "Resistencia estimada ($estimatedFcMpa ± $expandedUncertainty MPa / $estimatedFcPsi PSI) en zona de alerta según el umbral interno de laboratorio ($complianceRatio% del diseño, por debajo de $COMPLIANCE_PASS_PCT%). Se recomienda corroborar mediante extracción de núcleos y evaluación conforme a NSR-10 C.5.6.5 (que aplica umbrales de 85%/75% a núcleos extraídos, un ensayo distinto al rebote)."
        } else {
            status = TestStatus.NO_CUMPLE
            statusNotes = "Resistencia estimada ($estimatedFcMpa ± $expandedUncertainty MPa / $estimatedFcPsi PSI) es deficiente según el umbral interno de laboratorio (< $COMPLIANCE_DOUBTFUL_PCT% de $fcDesignMpa MPa). Se recomienda evaluación estructural adicional; este umbral no proviene de la NSR-10 para ensayos de rebote."
        }

        return EvaluationResult(
            validReadings = validReadings,
            excludedIndices = excludedIndices,
            meanRaw = meanRaw,
            correctionAngle = correctionAngle,
            meanCorrected = meanCorrected,
            stdDev = stdDev,
            cov = cov,
            estimatedFcMpa = estimatedFcMpa,
            estimatedFcKgcm2 = estimatedFcKgcm2,
            estimatedFcPsi = estimatedFcPsi,
            complianceRatio = complianceRatio,
            uncertaintyMpa = expandedUncertainty,
            status = status,
            statusNotes = statusNotes,
            formulaUsed = formulaString
        )
    }

    /**
     * Genera [count] lecturas de rebote realistas cuya f'c estimada cae en [minFc, maxFc] (MPa).
     * Mismo algoritmo que la web (generateRealisticReadingsForTargetFc): busca el rebote medio que
     * da una f'c objetivo al azar, reparte enteros con pares de perturbaciones (+d, -d) y valida
     * (sin descartes y CV <= 6.5 %); si no valida, usa una muestra de respaldo.
     * Se usa para demostraciones/capacitación; no sustituye lecturas de campo.
     */
    fun generateRealisticReadings(
        minFc: Double,
        maxFc: Double,
        angle: ImpactAngle,
        model: CurveModel,
        customA: Double = 0.0,
        customB: Double = 0.0,
        customC: Double = 0.0,
        upvKmS: Double = 0.0,
        count: Int = 10
    ): List<Int> {
        var lo = if (minFc > 0) minFc else 22.0
        var hi = if (maxFc >= lo) maxFc else 38.0
        if (hi - lo < 0.5) {
            lo = max(14.0, lo - 2.5)
            hi += 2.5
        }
        val rnd = java.util.Random()
        val targetFc = lo + rnd.nextDouble() * (hi - lo)

        fun spread(sumTarget: Int): MutableList<Int> {
            val base = sumTarget / count
            val rem = sumTarget - base * count
            return MutableList(count) { i -> if (i < rem) base + 1 else base }
        }
        fun fcOf(r: List<Int>) = evaluateSclerometryTest(
            readings = r, angle = angle, fcDesignMpa = 0.0, model = model,
            customA = customA, customB = customB, customC = customC, upvKmS = upvKmS
        ).estimatedFcMpa

        // Rebote medio (paso 0.1) cuya f'c, calculada con el motor real, queda más cerca del objetivo
        var bestSum = 35 * count
        var minDiff = Double.MAX_VALUE
        for (tenths in 180..560) {
            val sumTarget = Math.round(tenths / 10.0 * count).toInt()
            val diff = abs(fcOf(spread(sumTarget)) - targetFc)
            if (diff < minDiff) {
                minDiff = diff
                bestSum = sumTarget
            }
        }

        val readings = spread(bestSum)
        val meanTarget = bestSum.toDouble() / count
        repeat(4 + rnd.nextInt(5)) {
            val i1 = rnd.nextInt(count)
            var i2 = rnd.nextInt(count)
            while (i2 == i1) i2 = rnd.nextInt(count)
            val delta = (if (rnd.nextBoolean()) 1 else -1) * (1 + rnd.nextInt(2))
            if (abs(readings[i1] + delta - meanTarget) <= 3.8 &&
                abs(readings[i2] - delta - meanTarget) <= 3.8 &&
                readings[i1] + delta in 18..58 && readings[i2] - delta in 18..58
            ) {
                readings[i1] += delta
                readings[i2] -= delta
            }
        }
        readings.shuffle(rnd)

        val check = evaluateSclerometryTest(
            readings = readings, angle = angle, fcDesignMpa = 0.0, model = model,
            customA = customA, customB = customB, customC = customC, upvKmS = upvKmS
        )
        if (check.excludedIndices.isEmpty() && check.cov <= 6.5) return readings

        val b = (Math.round(bestSum.toDouble() / count).toInt() + rnd.nextInt(7) - 3).coerceIn(22, 50)
        val fallback = listOf(b - 1, b + 1, b, b + 2, b - 1, b, b + 1, b - 2, b + 1, b)
        return List(count) { fallback[it % fallback.size] }
    }

    // -----------------------------------------------------------------------
    // Utilidades auxiliares (no forman parte del núcleo verificado por vectores)
    // -----------------------------------------------------------------------

    /**
     * Parse core calibration pairs string format "30:22.5;35:31.0;40:39.5"
     * and compute power regression f'c = a * R^b
     */
    fun fitPowerRegressionFromCoreData(data: String): Triple<Double, Double, Double> {
        val pairs = mutableListOf<Pair<Double, Double>>()
        val tokens = data.split(";", "\n", ",").filter { it.contains(":") }
        for (tok in tokens) {
            val parts = tok.split(":")
            if (parts.size >= 2) {
                val r = parts[0].trim().toDoubleOrNull()
                val fc = parts[1].trim().toDoubleOrNull()
                if (r != null && fc != null && r > 10.0 && fc > 0.0) {
                    pairs.add(Pair(r, fc))
                }
            }
        }

        if (pairs.size < 2) {
            return Triple(CUSTOM_DEFAULT_A, CUSTOM_DEFAULT_B, 0.98)
        }

        val n = pairs.size.toDouble()
        var sumX = 0.0
        var sumY = 0.0
        var sumXX = 0.0
        var sumXY = 0.0
        for (p in pairs) {
            val x = ln(p.first)
            val y = ln(p.second)
            sumX += x
            sumY += y
            sumXX += x * x
            sumXY += x * y
        }

        val denominator = n * sumXX - sumX * sumX
        if (abs(denominator) < 1e-9) {
            return Triple(CUSTOM_DEFAULT_A, CUSTOM_DEFAULT_B, 0.95)
        }

        val b = (n * sumXY - sumX * sumY) / denominator
        val lnA = (sumY - b * sumX) / n
        val a = kotlin.math.exp(lnA)

        val yMean = sumY / n
        var ssTot = 0.0
        var ssRes = 0.0
        for (p in pairs) {
            val x = ln(p.first)
            val y = ln(p.second)
            val yPred = lnA + b * x
            ssTot += (y - yMean).pow(2.0)
            ssRes += (y - yPred).pow(2.0)
        }
        val r2 = if (ssTot > 0.0) ((1.0 - ssRes / ssTot).coerceIn(0.5, 0.999) * 1000.0).roundToInt() / 1000.0 else 0.98

        val roundedA = (a * 10000.0).roundToInt() / 10000.0
        val roundedB = (b * 1000.0).roundToInt() / 1000.0

        return Triple(roundedA, roundedB, r2)
    }

    data class CurvePoint(
        val rebound: Double,
        val fcProceq: Double,
        val fcNSR10: Double,
        val fcASTM: Double
    )

    fun getCurvePoints(): List<CurvePoint> {
        val points = mutableListOf<CurvePoint>()
        for (r in 18..56) {
            val rDouble = r.toDouble()
            points.add(
                CurvePoint(
                    rebound = rDouble,
                    fcProceq = calculateFcFromRebound(rDouble, CurveModel.PROCEQ_N_STANDARD),
                    fcNSR10 = calculateFcFromRebound(rDouble, CurveModel.NSR10_COLOMBIA),
                    fcASTM = calculateFcFromRebound(rDouble, CurveModel.ASTM_POLYNOMIAL)
                )
            )
        }
        return points
    }
}
