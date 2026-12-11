package com.example.esclerometria

import com.example.esclerometria.model.CurveModel
import com.example.esclerometria.model.ImpactAngle
import com.example.esclerometria.model.TestStatus
import com.example.esclerometria.utils.SclerometryNorms
import org.junit.Assert.*
import org.junit.Test

/**
 * Tests del motor canónico (docs/sclerometry-engine-spec.md).
 * La prueba principal ejecuta TODOS los vectores de docs/sclerometry-test-vectors.json,
 * compartidos con la implementación web (tests/sclerometry-vectors.test.ts).
 */
class SclerometryNormsTest {

    @Test
    fun sharedTestVectorsMatchWebImplementation() {
        val report = SclerometryVectorRunner.run()
        assertTrue(
            "Fallaron ${report.failures.size} de ${report.total} comprobaciones:\n" + report.failures.joinToString("\n"),
            report.ok
        )
        assertTrue("Debe haber un número significativo de comprobaciones", report.total > 500)
    }

    @Test
    fun analyticalValuesFromSpec() {
        // §4 PROCEQ_N_STANDARD en R=36: 0.8925·(0.01078·1296 + 0.904·36 − 12.91) = 29.99
        assertEquals(29.99, SclerometryNorms.calculateFcFromRebound(36.0, CurveModel.PROCEQ_N_STANDARD), 1e-9)
        assertEquals(29.92, SclerometryNorms.calculateFcFromRebound(36.0, CurveModel.NSR10_COLOMBIA), 1e-9)
        assertEquals(30.78, SclerometryNorms.calculateFcFromRebound(36.0, CurveModel.ASTM_POLYNOMIAL), 1e-9)
        assertEquals(0.0, SclerometryNorms.calculateFcFromRebound(12.0, CurveModel.PROCEQ_N_STANDARD), 1e-9)
        // §1 Matriz Schmidt
        assertEquals(290.0, SclerometryNorms.getSchmidtDirectKgcm2(36.0, ImpactAngle.HORIZONTAL), 1e-9)
        assertEquals(152.5, SclerometryNorms.getSchmidtDirectKgcm2(30.5, ImpactAngle.UP_90), 1e-9)
        // §2 Nodos de la tabla ΔR e interpolación (R=35, -90°: 2.9)
        assertEquals(-5.4, SclerometryNorms.getAngleCorrection(20.0, ImpactAngle.UP_90), 1e-9)
        assertEquals(3.4, SclerometryNorms.getAngleCorrection(20.0, ImpactAngle.DOWN_90), 1e-9)
        assertEquals(2.9, SclerometryNorms.round2(SclerometryNorms.getAngleCorrection(35.0, ImpactAngle.DOWN_90)), 1e-9)
        // §3 Carbonatación por tramos
        assertEquals(1.0, SclerometryNorms.getCarbonationFactor(0.0), 1e-9)
        assertEquals(0.98, SclerometryNorms.getCarbonationFactor(2.0), 1e-9)
        assertEquals(0.94, SclerometryNorms.getCarbonationFactor(5.0), 1e-9)
        assertEquals(0.88, SclerometryNorms.getCarbonationFactor(10.0), 1e-9)
        assertEquals(0.82, SclerometryNorms.getCarbonationFactor(11.0), 1e-9)
    }

    @Test
    fun angleConventionMatchesSpec() {
        // +90 = arriba (ΔR < 0), -90 = abajo (ΔR > 0); el valor entero del enum sigue la misma convención
        assertEquals(90, ImpactAngle.UP_90.angle)
        assertEquals(-90, ImpactAngle.DOWN_90.angle)
        assertEquals(45, ImpactAngle.UP_45.angle)
        assertEquals(-45, ImpactAngle.DOWN_45.angle)
        assertEquals(ImpactAngle.UP_90, ImpactAngle.fromAngle(90))
        assertEquals(ImpactAngle.DOWN_90, ImpactAngle.fromAngle(-90))

        val r = 35.0
        assertEquals(0.0, SclerometryNorms.getAngleCorrection(r, ImpactAngle.HORIZONTAL), 0.001)
        assertTrue(SclerometryNorms.getAngleCorrection(r, ImpactAngle.UP_90) < 0)
        assertTrue(SclerometryNorms.getAngleCorrection(r, ImpactAngle.UP_45) < 0)
        assertTrue(SclerometryNorms.getAngleCorrection(r, ImpactAngle.DOWN_45) > 0)
        assertTrue(SclerometryNorms.getAngleCorrection(r, ImpactAngle.DOWN_90) > 0)
    }

    @Test
    fun ntc3692EvaluationCompliant() {
        val readings = listOf(36, 37, 35, 38, 36, 37, 39, 36, 37, 36)
        val result = SclerometryNorms.evaluateSclerometryTest(
            readings = readings,
            angle = ImpactAngle.HORIZONTAL,
            fcDesignMpa = 28.0,
            model = CurveModel.PROCEQ_N_STANDARD
        )
        assertEquals(0, result.excludedIndices.size)
        assertEquals(36.7, result.meanCorrected, 1e-9)
        assertEquals(31.05, result.estimatedFcMpa, 1e-9)
        assertEquals(TestStatus.CUMPLE, result.status)
        assertEquals(110.9, result.complianceRatio, 1e-9)
    }

    @Test
    fun ntc3692EvaluationWithOutlier() {
        val readings = listOf(36, 37, 35, 38, 36, 37, 39, 36, 37, 20)
        val result = SclerometryNorms.evaluateSclerometryTest(readings, ImpactAngle.HORIZONTAL, 28.0, CurveModel.PROCEQ_N_STANDARD)
        assertEquals(listOf(9), result.excludedIndices)
        assertEquals(TestStatus.CUMPLE, result.status)
    }

    @Test
    fun ntc3692InvalidTestWhenMoreThanTwoExcluded() {
        val readings = listOf(36, 37, 35, 38, 36, 37, 39, 20, 21, 22)
        val result = SclerometryNorms.evaluateSclerometryTest(readings, ImpactAngle.HORIZONTAL, 28.0, CurveModel.PROCEQ_N_STANDARD)
        assertEquals(TestStatus.INVALIDO, result.status)
        assertTrue(result.excludedIndices.size > 2)
        assertTrue(result.statusNotes.contains("descartaron"))
    }

    @Test
    fun diagnosticStatusWhenNoDesignStrength() {
        val readings = listOf(36, 37, 35, 38, 36, 37, 39, 36, 37, 36)
        val result = SclerometryNorms.evaluateSclerometryTest(readings, ImpactAngle.HORIZONTAL, 0.0, CurveModel.PROCEQ_N_STANDARD)
        assertEquals(TestStatus.DIAGNOSTICO, result.status)
        assertEquals(0.0, result.complianceRatio, 1e-9)
        assertEquals(31.05, result.estimatedFcMpa, 1e-9)
    }

    @Test
    fun customPowerCurveEvaluation() {
        val readings = listOf(35, 35, 36, 35, 36, 35, 35, 36, 35, 35)
        val result = SclerometryNorms.evaluateSclerometryTest(
            readings = readings,
            angle = ImpactAngle.HORIZONTAL,
            fcDesignMpa = 28.0,
            model = CurveModel.CUSTOM_CALIBRATED,
            customA = 0.0245,
            customB = 2.052
        )
        assertTrue(result.estimatedFcMpa > 20.0)
        assertTrue(result.uncertaintyMpa > 0.0)
        assertTrue(result.formulaUsed.contains("0.0245"))
    }

    @Test
    fun sonRebUsesItsOwnDefaultsWhenCoefficientsNotProvided() {
        val readings = listOf(38, 38, 39, 38, 37, 38, 38, 39, 38, 38)
        val result = SclerometryNorms.evaluateSclerometryTest(
            readings = readings,
            angle = ImpactAngle.HORIZONTAL,
            fcDesignMpa = 30.0,
            model = CurveModel.SONREB_COMBINED,
            upvKmS = 4.20
        )
        // 0.0286 · 38.1^1.246 · 4.2^1.85 ≈ 37.95 MPa (rango estructural realista)
        assertEquals(37.95, result.estimatedFcMpa, 0.011)
        assertTrue(result.formulaUsed.contains("4.2"))
        assertTrue(result.formulaUsed.contains("0.0286"))
    }

    @Test
    fun carbonationReducesEstimatedStrength() {
        val readings = listOf(35, 35, 36, 35, 36, 35, 35, 36, 35, 35)
        val base = SclerometryNorms.evaluateSclerometryTest(readings, ImpactAngle.HORIZONTAL, 28.0, carbonationDepthMm = 0.0)
        val carbonated = SclerometryNorms.evaluateSclerometryTest(readings, ImpactAngle.HORIZONTAL, 28.0, carbonationDepthMm = 4.0)
        assertEquals(SclerometryNorms.round2(base.estimatedFcMpa * 0.94), carbonated.estimatedFcMpa, 1e-9)
    }

    @Test
    fun fitPowerRegressionFromCoreData() {
        val fit = SclerometryNorms.fitPowerRegressionFromCoreData("30:22.0; 35:30.0; 40:39.0")
        assertTrue(fit.first > 0.0)
        assertTrue(fit.second in 1.0..3.0)
        assertTrue(fit.third > 0.90)
    }
}
