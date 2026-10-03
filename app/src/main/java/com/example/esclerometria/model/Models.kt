package com.example.esclerometria.model

enum class ElementType(val label: String) {
    COLUMNA("Columna"),
    VIGA("Viga"),
    LOSA("Losa"),
    MURO_ESTRUCTURAL("Muro Estructural"),
    ZAPATA("Zapata"),
    PAVIMENTO_PISO("Pavimento / Piso"),
    PILOTE("Pilote"),
    CIMENTACION("Cimentación"),
    PEDESTAL("Pedestal"),
    OTRO("Otro");

    companion object {
        fun fromString(value: String): ElementType {
            return entries.find { it.label.equals(value, ignoreCase = true) || it.name.equals(value, ignoreCase = true) } ?: COLUMNA
        }
    }
}

/**
 * Convención canónica de ángulo (docs/sclerometry-engine-spec.md §2), idéntica a la web:
 *   +90 = vertical hacia ARRIBA (cielos)  → ΔR positivo
 *   +45 = inclinado hacia ARRIBA          → ΔR positivo
 *     0 = horizontal                      → ΔR = 0
 *   -45 = inclinado hacia ABAJO           → ΔR negativo
 *   -90 = vertical hacia ABAJO (pisos)    → ΔR negativo
 */
enum class ImpactAngle(val angle: Int, val label: String, val description: String, val icon: String) {
    HORIZONTAL(0, "0° Horizontal", "Columnas, muros y caras laterales", "➡️"),
    UP_90(90, "+90° Arriba", "Fondos de vigas y losas (cielos)", "⬆️"),
    UP_45(45, "+45° Inclinado Arriba", "Achaflanados y ménsulas", "↗️"),
    DOWN_45(-45, "-45° Inclinado Abajo", "Taludes y caras inclinadas", "↘️"),
    DOWN_90(-90, "-90° Abajo", "Losas superiores, pisos y pavimentos", "⬇️");

    companion object {
        fun fromAngle(angle: Int): ImpactAngle {
            return entries.find { it.angle == angle } ?: HORIZONTAL
        }
    }
}

enum class SurfaceCondition(val label: String) {
    CARBORUNDUM("Pulido con piedra Carborundum"),
    DRY_AIR("Seco al aire"),
    METALLIC_FORM("Encofrado metálico liso"),
    WOOD_FORM("Encofrado de madera"),
    WET("Superficie Húmeda");

    companion object {
        fun fromString(value: String): SurfaceCondition {
            return entries.find { it.label.equals(value, ignoreCase = true) || it.name.equals(value, ignoreCase = true) } ?: CARBORUNDUM
        }
    }
}

enum class CurveModel(val label: String, val formula: String) {
    SCHMIDT_N_DIRECT("Schmidt Original Tipo N - Placa Directa Fábrica", "Interpolación de Matriz Oficial del Fabricante"),
    PROCEQ_N_STANDARD("Proceq Schmidt Tipo N - Cilindro Estándar (NTC 3692)", "f'c = 0.8925 · (0.01078·R² + 0.904·R - 12.91)"),
    PROCEQ_N_CUBE("Proceq Schmidt Tipo N - Probeta Cúbica (EN 12504-2)", "f_ck,cube = 1.05 · (0.01078·R² + 0.904·R - 12.91)"),
    // NOTA DE INTEGRIDAD NORMATIVA: el identificador interno NSR10_COLOMBIA se conserva por
    // compatibilidad con ensayos ya guardados; la NSR-10/ASOCRETO no publican esta curva.
    NSR10_COLOMBIA("Ajuste Empírico A — Agregados Colombianos (fórmula propia, no normativa)", "f'c = 0.0098·R² + 0.795·R - 11.40"),
    // NOTA DE INTEGRIDAD NORMATIVA: el identificador interno ASTM_POLYNOMIAL se conserva por
    // compatibilidad con ensayos ya guardados; ASTM C805 no publica esta curva (solo el procedimiento).
    ASTM_POLYNOMIAL("Ajuste Empírico B — Polinomio Alternativo (fórmula propia, no normativa)", "f'c = 0.0115·R² + 0.680·R - 8.60"),
    CUSTOM_CALIBRATED("Regresión por Núcleos In-Situ (ISO 1920-7)", "f'c = a · R^b + c"),
    SONREB_COMBINED("Método Combinado SonReb (NTC 3692 + NTC 4325)", "f'c = a · R^b · V^1.85");

    companion object {
        fun fromString(value: String): CurveModel {
            return entries.find { it.name.equals(value, ignoreCase = true) || it.label.equals(value, ignoreCase = true) } ?: PROCEQ_N_STANDARD
        }
    }
}

enum class TestStatus(val label: String) {
    CUMPLE("CUMPLE"),
    DUDOSO("DUDOSO"),
    NO_CUMPLE("NO CUMPLE"),
    INVALIDO("INVÁLIDO"),
    /** Ensayo válido sin f'c de diseño de referencia: sólo se reporta la resistencia in-situ. */
    DIAGNOSTICO("DIAGNÓSTICO");

    companion object {
        fun fromString(value: String): TestStatus {
            // Un valor desconocido no debe convertirse silenciosamente en CUMPLE.
            return entries.find { it.name.equals(value, ignoreCase = true) || it.label.equals(value, ignoreCase = true) } ?: DIAGNOSTICO
        }
    }
}

data class TestPhoto(
    val id: String,
    val dataUrl: String,
    val caption: String = "",
    val timestamp: Long = System.currentTimeMillis()
)

data class ConcretePreset(
    val mpa: Double,
    val psi: Int,
    val label: String
)

data class CalibrationPoint(
    val id: String,
    val rebound: Double,
    val fcMpa: Double,
    val source: String = "Núcleo Diamantado (NTC 3658)",
    val elementTag: String = ""
)

data class EvaluationResult(
    val validReadings: List<Int>,
    val excludedIndices: List<Int>,
    val meanRaw: Double,
    val correctionAngle: Double,
    val meanCorrected: Double,
    val stdDev: Double,
    val cov: Double,
    val estimatedFcMpa: Double,
    val estimatedFcKgcm2: Double,
    val estimatedFcPsi: Int,
    val complianceRatio: Double,
    val uncertaintyMpa: Double,
    val status: TestStatus,
    val statusNotes: String,
    val formulaUsed: String = ""
)

data class Project(
    val id: String,
    val code: String,
    val name: String,
    val client: String,
    val location: String,
    val municipality: String,
    val department: String,
    val contractor: String,
    val supervision: String,
    val engineerInCharge: String,
    val licenseNumber: String = "",
    val defaultHammerModel: String = "Schmidt Original Tipo N (2.207 Nm)",
    val defaultHammerSerial: String = "SCH-N-88492-COL",
    val defaultCurve: CurveModel = CurveModel.PROCEQ_N_STANDARD,
    val notes: String = "",
    val photoUrl: String? = null,
    val gpsLat: Double? = null,
    val gpsLng: Double? = null,
    val gpsAccuracy: Float? = null,
    val gpsTimestamp: Long? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

data class SclerometryTest(
    val id: String,
    val projectId: String,
    val elementTag: String,
    val elementType: ElementType,
    val levelAxis: String,
    val fcDesignMpa: Double,
    val fcDesignPsi: Int,
    val concreteAgeDays: Int,
    val hammerModel: String,
    val hammerSerial: String,
    val impactAngle: ImpactAngle,
    val surfaceCondition: SurfaceCondition,
    val carbonationDepthMm: Double,
    val curveModel: CurveModel,
    // 0.0 = "no especificado": el motor usa los coeficientes por defecto de la curva
    // (CUSTOM: 0.0245 / 2.052; SONREB: 0.0286 / 1.246). Ver spec §4.
    val customA: Double = 0.0,
    val customB: Double = 0.0,
    val customC: Double = 0.0,
    val ultrasonicPulseVelocity: Double = 0.0,
    val moistureFactor: Double = 1.0,
    val formworkFactor: Double = 1.0,
    val uncertaintyMpa: Double = 0.0,
    val coreCalibrationData: String = "",
    val readings: List<Int>,
    val excludedIndices: List<Int>,
    val meanRaw: Double,
    val correctionAngle: Double,
    val meanCorrected: Double,
    val stdDev: Double,
    val cov: Double,
    val estimatedFcMpa: Double,
    val estimatedFcKgcm2: Double,
    val estimatedFcPsi: Int,
    val complianceRatio: Double,
    val status: TestStatus,
    val statusNotes: String,
    val photos: List<TestPhoto> = emptyList(),
    val notes: String = "",
    val operatorName: String = "Ing. Fredy Piraquive",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)
