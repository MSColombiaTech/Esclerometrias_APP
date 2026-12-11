import { 
  getSchmidtDirectKgcm2, 
  kgcm2ToMpa, 
  mpaToPsi, 
  evaluateSclerometryTest 
} from '../src/utils/sclerometryNorms';
import { calculateProjectAverageMetrics } from '../src/components/ProjectAverageTable';
import { SclerometryTest, ImpactAngle } from '../src/types';

interface TestCase {
  angle: ImpactAngle;
  angleLabel: string;
  r: number;
  expectedKgcm2: number;
  expectedPsi: number;
  previousIncorrectPsi: number;
}

const testCases: TestCase[] = [
  { angle: 0, angleLabel: '0°', r: 31.1, expectedKgcm2: 221.8, expectedPsi: 3155, previousIncorrectPsi: 3155 },
  { angle: 0, angleLabel: '0°', r: 30.1, expectedKgcm2: 211.0, expectedPsi: 3001, previousIncorrectPsi: 3001 },
  { angle: 45, angleLabel: '+45°', r: 31.3, expectedKgcm2: 183.0, expectedPsi: 2603, previousIncorrectPsi: 3620 },
  { angle: 45, angleLabel: '+45°', r: 30.1, expectedKgcm2: 171.0, expectedPsi: 2432, previousIncorrectPsi: 3403 },
  { angle: 45, angleLabel: '+45°', r: 32.3, expectedKgcm2: 196.0, expectedPsi: 2788, previousIncorrectPsi: 3833 },
  { angle: 90, angleLabel: '+90°', r: 27.3, expectedKgcm2: 109.5, expectedPsi: 1557, previousIncorrectPsi: 3030 },
  { angle: 90, angleLabel: '+90°', r: 29.1, expectedKgcm2: 138.7, expectedPsi: 1973, previousIncorrectPsi: 3403 },
  { angle: -90, angleLabel: '-90°', r: 36.9, expectedKgcm2: 349.0, expectedPsi: 4964, previousIncorrectPsi: 3464 },
  { angle: -90, angleLabel: '-90°', r: 37.9, expectedKgcm2: 368.0, expectedPsi: 5234, previousIncorrectPsi: 3677 },
];

console.log('='.repeat(80));
console.log('PRUEBAS AUTOMÁTICAS DE CONVERSIÓN DE ÁNGULO EN ESCLEROMETRÍA (NTC 3692 / ASTM C805)');
console.log('='.repeat(80));

let allPassed = true;
const executedTests: SclerometryTest[] = [];

testCases.forEach((tc, idx) => {
  // 1. Cálculo directo de curva Schmidt en kgf/cm²
  const actualKgcm2 = getSchmidtDirectKgcm2(tc.r, tc.angle);
  const diffKg = Math.abs(actualKgcm2 - tc.expectedKgcm2);
  const passKg = diffKg <= 0.1;

  // 2. Conversión a PSI mediante el pipeline de la aplicación
  const actualMpa = kgcm2ToMpa(actualKgcm2);
  const actualPsi = mpaToPsi(actualMpa);
  const diffPsi = Math.abs(actualPsi - tc.expectedPsi);
  const passPsi = diffPsi <= 1;

  // 3. Conversión directa física: 1 kgf/cm² = 14.2233 psi
  const directPhysicalPsi = Math.round(actualKgcm2 * 14.2233);
  const diffDirectPsi = Math.abs(directPhysicalPsi - tc.expectedPsi);

  const passed = passKg && passPsi;
  if (!passed) allPassed = false;

  console.log(`\nCaso ${idx + 1}: Ángulo ${tc.angleLabel.padEnd(5)} | R = ${tc.r.toFixed(1)}`);
  console.log(`  kgf/cm²: Obtenido = ${actualKgcm2.toFixed(1).padStart(5)} | Esperado = ${tc.expectedKgcm2.toFixed(1).padStart(5)} | Error = ${diffKg.toFixed(2)} | [${passKg ? 'OK' : 'FAIL'}]`);
  console.log(`  psi:     Obtenido = ${actualPsi.toString().padStart(5)} | Esperado = ${tc.expectedPsi.toString().padStart(5)} | Dif = ${diffPsi} psi (Tolerancia: ±1 psi) | [${passPsi ? 'OK' : 'FAIL'}]`);
  console.log(`  Antes daba: ${tc.previousIncorrectPsi} psi (Error corregido: Δ = ${Math.abs(tc.previousIncorrectPsi - actualPsi)} psi)`);

  // Construir objeto de ensayo para verificar el promedio global del proyecto (Sección 3.1)
  executedTests.push({
    id: `test-case-${idx + 1}`,
    projectId: 'test-prj',
    elementTag: `E-${idx + 1}`,
    elementType: 'Columna',
    levelAxis: 'Nivel 1',
    fcDesignMpa: 21,
    fcDesignPsi: 3000,
    concreteAgeDays: 28,
    hammerModel: 'Schmidt Tipo N',
    hammerSerial: 'SCH-01',
    impactAngle: tc.angle,
    surfaceCondition: 'Pulido con piedra Carborundum',
    carbonationDepthMm: 0,
    curveModel: 'SCHMIDT_N_DIRECT',
    readings: Array(10).fill(tc.r),
    excludedIndices: [],
    meanRaw: tc.r,
    correctionAngle: 0,
    meanCorrected: tc.r,
    stdDev: 0,
    cov: 0,
    estimatedFcMpa: actualMpa,
    estimatedFcKgcm2: actualKgcm2,
    estimatedFcPsi: actualPsi,
    complianceRatio: Number(((actualMpa / 21) * 100).toFixed(1)),
    status: actualMpa >= 21 * 0.95 ? 'CUMPLE' : (actualMpa >= 21 * 0.80 ? 'DUDOSO' : 'NO_CUMPLE'),
    statusNotes: '',
    photos: [],
    notes: '',
    operatorName: 'Ing. Fredy Piraquive',
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
});

console.log('\n' + '='.repeat(80));
console.log('VERIFICACIÓN DEL CUADRO PROMEDIO DEL PROYECTO (SECCIÓN 3.1)');
console.log('='.repeat(80));

const metrics = calculateProjectAverageMetrics(executedTests);
console.log(`• Total Ensayos Evaluados: ${metrics.validCount}/${metrics.totalCount}`);
console.log(`• Sumatoria de Resistencia (Σ): ${metrics.sumPsi.toFixed(2)} PSI`);
console.log(`• Resistencia Promedio Global: ${metrics.avgPsi.toFixed(2)} PSI (${metrics.avgMpa.toFixed(2)} MPa)`);
console.log(`• Relación % f'c especificado: ${metrics.ratioFcEspec.toFixed(2)}`);
console.log(`• Dictamen de Conformidad Global: ${metrics.complianceLabel}`);

const sumExpectedPsi = testCases.reduce((acc, c) => acc + c.expectedPsi, 0);
const avgExpectedPsi = Number((sumExpectedPsi / testCases.length).toFixed(2));
console.log(`• Suma Esperada de Casos: ${sumExpectedPsi} PSI | Diferencia acumulada: ${Math.abs(metrics.sumPsi - sumExpectedPsi).toFixed(2)} PSI`);

console.log('\n' + '='.repeat(80));
if (allPassed) {
  console.log('✅ RESULTADO: TODAS LAS PRUEBAS PASARON EXITOSAMENTE (Tolerancia ±1 psi cumplida).');
  process.exit(0);
} else {
  console.error('❌ RESULTADO: AL MENOS UNA PRUEBA FALLÓ.');
  process.exit(1);
}
