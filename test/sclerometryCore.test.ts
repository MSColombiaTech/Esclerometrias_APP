import { 
  mpaToPsi, 
  psiToMpa, 
  mpaToKgcm2, 
  kgcm2ToMpa, 
  kgcm2ToPsi,
  PSI_PER_MPA,
  KGCM2_PER_MPA,
  getSchmidtDirectKgcm2,
  calculateFcFromRebound,
  getAngleCorrection,
  getCarbonationFactor,
  evaluateSclerometryTest,
  calculateProjectAverageMetrics,
  calculateProjectKpis
} from '../src/core/sclerometry';
import { SclerometryTest } from '../src/types';

console.log('='.repeat(80));
console.log('SUITE DE PRUEBAS DEL NÚCLEO MATEMÁTICO PURO (src/core/sclerometry)');
console.log('='.repeat(80));

let failures = 0;

function assert(condition: boolean, desc: string) {
  if (condition) {
    console.log(`  [PASS] ${desc}`);
  } else {
    console.error(`  [FAIL] ${desc}`);
    failures++;
  }
}

// 1. Unidades físicas
console.log('\n1. Verificación de Factores de Conversión de Unidades:');
assert(mpaToPsi(21) === 3046, 'mpaToPsi(21 MPa) = 3046 PSI');
assert(psiToMpa(3000) === 20.68, 'psiToMpa(3000 PSI) = 20.68 MPa');
assert(kgcm2ToPsi(210) === 2987, 'kgcm2ToPsi(210 kgf/cm²) ≈ 2987 PSI');
assert(Math.abs(kgcm2ToMpa(100) - 9.81) <= 0.01, 'kgcm2ToMpa(100) = 9.81 MPa');

// 2. Descarte estadístico según NTC 3692 / ASTM C805
console.log('\n2. Verificación de Descarte Estadístico (> 6 unidades del promedio preliminar):');
// 9 lecturas de 30 y una lectura de 40 (diferencia = 40 - 31 = 9 > 6)
const readingsWith1Outlier = [30, 30, 30, 30, 30, 30, 30, 30, 30, 40];
const res1 = evaluateSclerometryTest(readingsWith1Outlier, 0, 21, 'SCHMIDT_N_DIRECT');
assert(res1.excludedIndices.length === 1 && res1.excludedIndices[0] === 9, 'Descarta 1 impacto anómalo a > 6 unidades');
assert(res1.validReadings.length === 9, 'Mantiene 9 lecturas válidas');
assert(res1.meanRaw === 30, 'Promedio corregido = 30.0');
assert(res1.status === 'CUMPLE', 'Estado sigue siendo CUMPLE con 1 descarte');

// Ensayo con 3 lecturas anómalas -> Debe anularse (INVALIDO por superar 2 descartes permitidos)
const readingsWith3Outliers = [30, 30, 30, 30, 30, 30, 30, 45, 45, 45];
const resInvalid = evaluateSclerometryTest(readingsWith3Outliers, 0, 21, 'SCHMIDT_N_DIRECT');
assert(resInvalid.status === 'INVALIDO', 'Ensayo se anula (INVALIDO) si se descartan más de 2 lecturas de 10');

// 3. Corrección por carbonatación
console.log('\n3. Verificación de Carbonatación Superficial:');
assert(getCarbonationFactor(0) === 1.0, 'Profundidad 0 mm = factor 1.0');
assert(getCarbonationFactor(2) === 0.98, 'Profundidad 2 mm = factor 0.98');
assert(getCarbonationFactor(5) === 0.94, 'Profundidad 5 mm = factor 0.94');
assert(getCarbonationFactor(10) === 0.88, 'Profundidad 10 mm = factor 0.88');
assert(getCarbonationFactor(15) === 0.82, 'Profundidad > 10 mm = factor 0.82');

// 4. Modelos analíticos de curva
console.log('\n4. Verificación de Modelos Analíticos:');
const fcProceq = calculateFcFromRebound(35, 'PROCEQ_N_STANDARD');
const fcCube = calculateFcFromRebound(35, 'PROCEQ_N_CUBE');
const fcNSR = calculateFcFromRebound(35, 'NSR10_COLOMBIA');
assert(fcProceq > 25 && fcProceq < 35, `Curva Proceq Estándar R=35 genera ${fcProceq} MPa`);
assert(fcCube > fcProceq, `Curva Probeta Cúbica (${fcCube} MPa) > Cilindro (${fcProceq} MPa)`);
assert(fcNSR > 20 && fcNSR < 35, `Curva Regional NSR-10 R=35 genera ${fcNSR} MPa`);

// 5. Agregación de proyecto y KPIs
console.log('\n5. Verificación de Métricas Agregadas de Proyecto y KPIs:');
const dummyTests: SclerometryTest[] = [
  {
    id: 't1',
    projectId: 'p1',
    elementTag: 'C1',
    elementType: 'Columna',
    levelAxis: 'N1',
    fcDesignMpa: 21,
    fcDesignPsi: 3046,
    concreteAgeDays: 28,
    hammerModel: 'Schmidt N',
    hammerSerial: '001',
    impactAngle: 0,
    surfaceCondition: 'Pulido',
    carbonationDepthMm: 0,
    curveModel: 'SCHMIDT_N_DIRECT',
    readings: [30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    excludedIndices: [],
    meanRaw: 30,
    correctionAngle: 0,
    meanCorrected: 30,
    stdDev: 0,
    cov: 0,
    estimatedFcMpa: 20.59,
    estimatedFcKgcm2: 210,
    estimatedFcPsi: 2987,
    complianceRatio: 98.1,
    status: 'CUMPLE',
    statusNotes: 'OK',
    photos: [],
    notes: '',
    operatorName: 'Ing. Fredy Piraquive',
    createdAt: 100,
    updatedAt: 100
  },
  {
    id: 't2',
    projectId: 'p1',
    elementTag: 'C2',
    elementType: 'Columna',
    levelAxis: 'N1',
    fcDesignMpa: 21,
    fcDesignPsi: 3046,
    concreteAgeDays: 28,
    hammerModel: 'Schmidt N',
    hammerSerial: '001',
    impactAngle: 0,
    surfaceCondition: 'Pulido',
    carbonationDepthMm: 0,
    curveModel: 'SCHMIDT_N_DIRECT',
    readings: [32, 32, 32, 32, 32, 32, 32, 32, 32, 32],
    excludedIndices: [],
    meanRaw: 32,
    correctionAngle: 0,
    meanCorrected: 32,
    stdDev: 0,
    cov: 0,
    estimatedFcMpa: 23.34,
    estimatedFcKgcm2: 238,
    estimatedFcPsi: 3385,
    complianceRatio: 111.1,
    status: 'CUMPLE',
    statusNotes: 'OK',
    photos: [],
    notes: '',
    operatorName: 'Ing. Fredy Piraquive',
    createdAt: 100,
    updatedAt: 100
  }
];

const kpis = calculateProjectKpis(dummyTests);
assert(kpis.total === 2, 'KPI total = 2');
assert(kpis.cumple === 2, 'KPI cumple = 2');
assert(kpis.compliancePct === 100, 'KPI compliancePct = 100%');
assert(kpis.avgR === 31, 'KPI avgR = 31.0');

const projMetrics = calculateProjectAverageMetrics(dummyTests);
assert(projMetrics.validCount === 2, 'Métricas válidas = 2');
assert(projMetrics.complies === true, 'Conformidad global = true');
assert(projMetrics.complianceLabel === 'SÍ', 'Etiqueta conformidad = SÍ');
assert(projMetrics.ratioFcEspec >= 1.0, 'Ratio f\'c especificado >= 1.0');

// 6. Validación de frontera de ábaco y prevención de resistencias inventadas
console.log('\n6. Verificación de Fronteras de Ábaco y Rechazo Fuera de Rango:');
// R = 68 en ángulo 0° (impacto anómalo sobre armadura o yunque)
const evalAnvil = evaluateSclerometryTest(Array(10).fill(68), 0, 21, 'SCHMIDT_N_DIRECT');
assert(evalAnvil.status === 'INVALIDO', 'R = 68 se invalida automáticamente (INVALIDO)');
assert(evalAnvil.isOutOfRange === true, 'R = 68 marca isOutOfRange = true');
assert(evalAnvil.estimatedFcMpa === 0, 'R = 68 no calcula resistencia inventada (estimatedFcMpa = 0)');
assert(evalAnvil.estimatedFcPsi === 0, 'R = 68 no calcula resistencia inventada (estimatedFcPsi = 0)');

// R = 20 en ángulo +90° (inferior al límite de R = 27 de la tabla Proceq para +90°)
const evalLowUpward = evaluateSclerometryTest(Array(10).fill(20), 90, 21, 'SCHMIDT_N_DIRECT');
assert(evalLowUpward.status === 'INVALIDO', 'R = 20 en +90° se invalida automáticamente (INVALIDO)');
assert(evalLowUpward.isOutOfRange === true, 'R = 20 en +90° marca isOutOfRange = true');
assert(evalLowUpward.estimatedFcMpa === 0, 'R = 20 en +90° no calcula resistencia inventada (estimatedFcMpa = 0)');

// Función directa getSchmidtDirectKgcm2
assert(getSchmidtDirectKgcm2(68, 0) === 0, 'getSchmidtDirectKgcm2(68, 0) retorna 0 por estar fuera de rango');
assert(getSchmidtDirectKgcm2(20, 90) === 0, 'getSchmidtDirectKgcm2(20, +90°) retorna 0 por estar fuera de rango');
assert(getSchmidtDirectKgcm2(27, 90) === 105, 'getSchmidtDirectKgcm2(27, +90°) retorna 105 (primer valor válido)');
assert(getSchmidtDirectKgcm2(30, 0) === 210, 'getSchmidtDirectKgcm2(30, 0°) retorna 210 (valor exacto)');

console.log('\n' + '='.repeat(80));
if (failures === 0) {
  console.log('✅ TODAS LAS PRUEBAS DEL NÚCLEO MATEMÁTICO PASARON EXITOSAMENTE.');
  process.exit(0);
} else {
  console.error(`❌ HUBO ${failures} PRUEBAS FALLIDAS.`);
  process.exit(1);
}
