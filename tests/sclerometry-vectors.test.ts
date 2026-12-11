/**
 * Verifica que src/utils/sclerometryNorms.ts cumple docs/sclerometry-test-vectors.json
 * y algunos valores analíticos calculados a mano desde docs/sclerometry-engine-spec.md.
 *
 * Ejecutar:  npm run test:engine
 *   (node >= 22.6 con strip-types; no requiere dependencias instaladas)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ENGINE_SPEC_VERSION,
  evaluateSclerometryTest,
  getAngleCorrection,
  getCarbonationFactor,
  calculateFcFromRebound,
  getSchmidtDirectKgcm2,
  round2
} from '../src/utils/sclerometryNorms.ts';

const here = dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(readFileSync(join(here, '..', 'docs', 'sclerometry-test-vectors.json'), 'utf8'));
const TOL2 = vectors.tolerances.twoDecimals as number;
const TOL1 = vectors.tolerances.oneDecimal as number;

function close(actual: number, expected: number, tol: number, label: string) {
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: esperado ${expected}, obtenido ${actual}`);
}

test('versión de especificación coincide con los vectores', () => {
  assert.equal(ENGINE_SPEC_VERSION, vectors.engineSpecVersion);
});

test('valores analíticos de la especificación (calculados a mano)', () => {
  // §4 PROCEQ_N_STANDARD en R=36: 0.8925·(0.01078·1296 + 0.904·36 − 12.91) = 29.99
  assert.equal(calculateFcFromRebound(36, 'PROCEQ_N_STANDARD'), 29.99);
  // §4 NSR10 en R=36: 0.0098·1296 + 0.795·36 − 11.40 = 29.92
  assert.equal(calculateFcFromRebound(36, 'NSR10_COLOMBIA'), 29.92);
  // §4 ASTM en R=36: 0.0115·1296 + 0.680·36 − 8.60 = 30.78
  assert.equal(calculateFcFromRebound(36, 'ASTM_POLYNOMIAL'), 30.78);
  // §4 Curva negativa → 0
  assert.equal(calculateFcFromRebound(12, 'PROCEQ_N_STANDARD'), 0);
  // §1 Matriz Schmidt: R=36 horizontal = 290 kgf/cm²; R=30.5 arriba = (145+160)/2 = 152.5
  assert.equal(getSchmidtDirectKgcm2(36, 0), 290);
  assert.equal(getSchmidtDirectKgcm2(30.5, 90), 152.5);
  // §2 ΔR: nodos exactos de la tabla y una interpolación (R=35, -90°: 3.1 + 0.5·(2.7−3.1) = 2.9)
  assert.equal(getAngleCorrection(20, 90), -5.4);
  assert.equal(getAngleCorrection(20, -90), 3.4);
  assert.equal(round2(getAngleCorrection(35, -90)), 2.9);
  assert.equal(getAngleCorrection(36.7, 0), 0);
  // §3 Carbonatación por tramos
  assert.deepEqual([0, 2, 5, 10, 11].map(getCarbonationFactor), [1.0, 0.98, 0.94, 0.88, 0.82]);
});

test('signo de la corrección por ángulo: arriba resta, abajo suma', () => {
  for (const r of [15, 25, 36.7, 50, 60]) {
    assert.ok(getAngleCorrection(r, 90) < 0, `+90 en R=${r}`);
    assert.ok(getAngleCorrection(r, 45) < 0, `+45 en R=${r}`);
    assert.ok(getAngleCorrection(r, -45) > 0, `-45 en R=${r}`);
    assert.ok(getAngleCorrection(r, -90) > 0, `-90 en R=${r}`);
    assert.ok(Math.abs(getAngleCorrection(r, 90)) > Math.abs(getAngleCorrection(r, 45)), `|+90| > |+45| en R=${r}`);
    assert.ok(Math.abs(getAngleCorrection(r, -90)) > Math.abs(getAngleCorrection(r, -45)), `|-90| > |-45| en R=${r}`);
  }
});

test('ΔR y la matriz directa del fabricante corrigen en el mismo sentido', () => {
  for (const angle of [90, 45, -45, -90] as const) {
    const matriz = getSchmidtDirectKgcm2(36, angle) - getSchmidtDirectKgcm2(36, 0);
    assert.equal(Math.sign(getAngleCorrection(36, angle)), Math.sign(matriz), `α=${angle}`);
  }
});

test('vectores unitarios: corrección por ángulo', () => {
  for (const v of vectors.unit.angleCorrection) {
    close(round2(getAngleCorrection(v.r, v.angle)), v.deltaR, TOL2, `ΔR(${v.r}, ${v.angle})`);
  }
});

test('vectores unitarios: factor de carbonatación', () => {
  for (const v of vectors.unit.carbonation) {
    assert.equal(getCarbonationFactor(v.depthMm), v.factor, `K_carb(${v.depthMm})`);
  }
});

test('vectores unitarios: curvas R → f\'c', () => {
  for (const v of vectors.unit.curves) {
    close(calculateFcFromRebound(v.r, v.model), v.fcMpa, TOL2, `${v.model}(${v.r})`);
  }
});

test('vectores unitarios: matriz Schmidt directa', () => {
  for (const v of vectors.unit.schmidtDirect) {
    close(getSchmidtDirectKgcm2(v.r, v.angle), v.kgcm2, TOL2, `Schmidt kgcm2(${v.r}, ${v.angle})`);
    close(calculateFcFromRebound(v.r, 'SCHMIDT_N_DIRECT', undefined, v.angle), v.fcMpa, TOL2, `Schmidt MPa(${v.r}, ${v.angle})`);
  }
});

for (const v of vectors.evaluation) {
  test(`evaluación [${v.id}] ${v.description}`, () => {
    const i = v.input;
    const custom = (i.customA > 0 || i.customB > 0) ? { a: i.customA, b: i.customB } : undefined;
    const r = evaluateSclerometryTest(i.readings, i.angle, i.fcDesignMpa, i.model, 1.0, custom, {
      carbonationDepthMm: i.carbonationDepthMm,
      moistureFactor: i.moistureFactor,
      formworkFactor: i.formworkFactor,
      customC: i.customC,
      upvKmS: i.upvKmS
    });
    const e = v.expected;
    assert.equal(r.status, e.status, 'status');
    assert.deepEqual(r.excludedIndices, e.excludedIndices, 'excludedIndices');
    close(r.meanRaw, e.meanRaw, TOL2, 'meanRaw');
    close(r.correctionAngle, e.correctionAngle, TOL2, 'correctionAngle');
    close(r.meanCorrected, e.meanCorrected, TOL2, 'meanCorrected');
    close(r.stdDev, e.stdDev, TOL2, 'stdDev');
    close(r.cov, e.cov, TOL1, 'cov');
    close(r.estimatedFcMpa, e.estimatedFcMpa, TOL2, 'estimatedFcMpa');
    close(r.estimatedFcKgcm2, e.estimatedFcKgcm2, TOL2, 'estimatedFcKgcm2');
    close(r.estimatedFcPsi, e.estimatedFcPsi, vectors.tolerances.psi, 'estimatedFcPsi');
    close(r.complianceRatio, e.complianceRatio, TOL1, 'complianceRatio');
    close(r.uncertaintyMpa, e.uncertaintyMpa, TOL1, 'uncertaintyMpa');
  });
}
