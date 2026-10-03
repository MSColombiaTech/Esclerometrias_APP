import type { ImpactAngle, CurveModel, TestStatus } from '../types';

/**
 * ============================================================================
 *  NÚCLEO CANÓNICO DE CÁLCULO DE ESCLEROMETRÍA (NTC 3692 / ASTM C805 / NSR-10)
 * ============================================================================
 *
 * Este archivo implementa EXACTAMENTE la especificación descrita en
 *   docs/sclerometry-engine-spec.md
 * y es verificado contra los vectores de
 *   docs/sclerometry-test-vectors.json
 *
 * La implementación Android equivalente vive en
 *   app/src/main/java/com/example/esclerometria/utils/SclerometryNorms.kt
 * Cualquier cambio de fórmula, umbral, redondeo o signo DEBE hacerse primero en
 * la especificación, luego en los vectores, y después en AMBAS plataformas.
 *
 * Convención de ángulo (única para todas las plataformas):
 *   +90° = vertical hacia ARRIBA  (fondos de losa / cielos)  → ΔR positivo
 *   +45° = inclinado hacia ARRIBA                            → ΔR positivo
 *     0° = horizontal (columnas / muros)                     → ΔR = 0
 *   -45° = inclinado hacia ABAJO                             → ΔR negativo
 *   -90° = vertical hacia ABAJO (losas de piso / pavimentos) → ΔR negativo
 */

export const ENGINE_SPEC_VERSION = '1.0.0';

// ---------------------------------------------------------------------------
// Redondeo canónico: "half away from zero" a 2 ó 1 decimales.
// JS Math.round y java.lang.Math.round coinciden para valores positivos.
// ---------------------------------------------------------------------------
export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

// ---------------------------------------------------------------------------
// Constantes de conversión de unidades (idénticas en ambas plataformas)
// ---------------------------------------------------------------------------
export const MPA_TO_PSI = 145.0377;
export const MPA_TO_KGCM2 = 10.197162;

export function mpaToPsi(mpa: number): number {
  return Math.round(mpa * MPA_TO_PSI);
}
export function psiToMpa(psi: number): number {
  return round2(psi / MPA_TO_PSI);
}
export function mpaToKgcm2(mpa: number): number {
  return round2(mpa * MPA_TO_KGCM2);
}
export function kgcm2ToMpa(kgcm2: number): number {
  return round2(kgcm2 / MPA_TO_KGCM2);
}

// ---------------------------------------------------------------------------
// 1. Matriz directa del fabricante — Martillo Schmidt Original Tipo N (kgf/cm²)
//    Columnas nombradas por dirección física para evitar ambigüedad de signo.
// ---------------------------------------------------------------------------
export interface SchmidtMatrixRow {
  r: number;
  up90: number | null;   // +90° vertical hacia arriba
  up45: number | null;   // +45° inclinado hacia arriba
  zero: number | null;   //   0° horizontal
  down45: number | null; // -45° inclinado hacia abajo
  down90: number | null; // -90° vertical hacia abajo
}

export const SCHMIDT_N_DIRECT_MATRIX: SchmidtMatrixRow[] = [
  { r: 20, up90: 125, up45: 115, zero: null, down45: null, down90: null },
  { r: 21, up90: 135, up45: 125, zero: null, down45: null, down90: null },
  { r: 22, up90: 145, up45: 135, zero: 110, down45: null, down90: null },
  { r: 23, up90: 160, up45: 145, zero: 120, down45: null, down90: null },
  { r: 24, up90: 170, up45: 160, zero: 130, down45: null, down90: null },
  { r: 25, up90: 180, up45: 170, zero: 140, down45: 100, down90: null },
  { r: 26, up90: 198, up45: 185, zero: 158, down45: 115, down90: null },
  { r: 27, up90: 210, up45: 200, zero: 165, down45: 130, down90: 105 },
  { r: 28, up90: 220, up45: 210, zero: 180, down45: 140, down90: 120 },
  { r: 29, up90: 238, up45: 220, zero: 190, down45: 150, down90: 138 },
  { r: 30, up90: 250, up45: 238, zero: 210, down45: 170, down90: 145 },
  { r: 31, up90: 260, up45: 250, zero: 220, down45: 180, down90: 160 },
  { r: 32, up90: 280, up45: 265, zero: 238, down45: 190, down90: 170 },
  { r: 33, up90: 290, up45: 280, zero: 250, down45: 210, down90: 190 },
  { r: 34, up90: 310, up45: 290, zero: 260, down45: 220, down90: 200 },
  { r: 35, up90: 320, up45: 310, zero: 280, down45: 238, down90: 218 },
  { r: 36, up90: 340, up45: 320, zero: 290, down45: 250, down90: 230 },
  { r: 37, up90: 350, up45: 340, zero: 310, down45: 265, down90: 245 },
  { r: 38, up90: 370, up45: 350, zero: 320, down45: 280, down90: 260 },
  { r: 39, up90: 380, up45: 370, zero: 340, down45: 300, down90: 280 },
  { r: 40, up90: 400, up45: 380, zero: 350, down45: 310, down90: 295 },
  { r: 41, up90: 410, up45: 400, zero: 370, down45: 330, down90: 310 },
  { r: 42, up90: 425, up45: 415, zero: 380, down45: 345, down90: 325 },
  { r: 43, up90: 440, up45: 430, zero: 400, down45: 360, down90: 340 },
  { r: 44, up90: 460, up45: 450, zero: 420, down45: 380, down90: 360 },
  { r: 45, up90: 470, up45: 460, zero: 430, down45: 395, down90: 375 },
  { r: 46, up90: 490, up45: 480, zero: 450, down45: 410, down90: 390 },
  { r: 47, up90: 500, up45: 495, zero: 465, down45: 430, down90: 410 },
  { r: 48, up90: 520, up45: 510, zero: 480, down45: 445, down90: 430 },
  { r: 49, up90: 540, up45: 525, zero: 500, down45: 460, down90: 445 },
  { r: 50, up90: 550, up45: 540, zero: 515, down45: 480, down90: 460 },
  { r: 51, up90: 570, up45: 560, zero: 530, down45: 500, down90: 480 },
  { r: 52, up90: 580, up45: 570, zero: 550, down45: 515, down90: 500 },
  { r: 53, up90: 600, up45: 590, zero: 565, down45: 530, down90: 520 },
  { r: 54, up90: 600, up45: 600, zero: 580, down45: 550, down90: 530 },
  { r: 55, up90: 600, up45: 600, zero: 600, down45: 570, down90: 550 }
];

function schmidtColumn(row: SchmidtMatrixRow, angle: ImpactAngle): number | null {
  switch (angle) {
    case 90: return row.up90;
    case 45: return row.up45;
    case 0: return row.zero;
    case -45: return row.down45;
    case -90: return row.down90;
    default: return row.zero;
  }
}

/**
 * Valor en kgf/cm² a partir del rebote R y el ángulo α por interpolación lineal
 * en la matriz del fabricante. R se acota a [20, 55]; R < 15 → 0.
 */
export function getSchmidtDirectKgcm2(rawR: number, angle: ImpactAngle = 0): number {
  if (rawR < 15) return 0;

  const clampedR = Math.min(55, Math.max(20, rawR));
  const rFloor = Math.floor(clampedR);
  const rCeil = Math.ceil(clampedR);
  const fraction = clampedR - rFloor;

  const rowFloor = SCHMIDT_N_DIRECT_MATRIX.find(row => row.r === rFloor) || SCHMIDT_N_DIRECT_MATRIX[0];
  const rowCeil = SCHMIDT_N_DIRECT_MATRIX.find(row => row.r === rCeil) || SCHMIDT_N_DIRECT_MATRIX[SCHMIDT_N_DIRECT_MATRIX.length - 1];

  let valFloor = schmidtColumn(rowFloor, angle);
  let valCeil = schmidtColumn(rowCeil, angle);

  // Si la columna empieza en un R más alto (ej: -90° empieza en R=27), usar el primer valor disponible
  if (valFloor === null && valCeil !== null) valFloor = valCeil;
  if (valFloor === null && valCeil === null) {
    const firstRowWithVal = SCHMIDT_N_DIRECT_MATRIX.find(row => schmidtColumn(row, angle) !== null);
    if (!firstRowWithVal) return 0;
    valFloor = schmidtColumn(firstRowWithVal, angle)!;
    valCeil = valFloor;
  }
  if (valFloor === null) return 0;
  if (valCeil === null) valCeil = valFloor;

  return round2(valFloor + fraction * (valCeil - valFloor));
}

// ---------------------------------------------------------------------------
// 2. Corrección por ángulo de impacto ΔR — Tabla del fabricante (Schmidt Tipo N)
//    publicada en manual Proceq y reproducida en ASTM C805 / Malhotra & Carino.
//    Interpolación lineal en R; fuera de rango se usa el valor extremo.
// ---------------------------------------------------------------------------
export interface AngleCorrectionColumn {
  r: number[];
  delta: number[];
}

export const ANGLE_CORRECTION_TABLE: Record<'90' | '45' | '-45' | '-90', AngleCorrectionColumn> = {
  '90':  { r: [10, 20, 30, 40, 50, 60], delta: [3.2, 3.4, 3.1, 2.7, 2.2, 1.7] },
  '45':  { r: [10, 20, 30, 40, 50, 60], delta: [2.4, 2.5, 2.3, 2.0, 1.6, 1.3] },
  '-45': { r: [20, 30, 40, 50, 60],     delta: [-3.5, -3.1, -2.6, -2.1, -1.6] },
  '-90': { r: [20, 30, 40, 50, 60],     delta: [-5.4, -4.7, -3.9, -3.1, -2.3] }
};

export function interpolateTable(col: AngleCorrectionColumn, r: number): number {
  const n = col.r.length;
  if (r <= col.r[0]) return col.delta[0];
  if (r >= col.r[n - 1]) return col.delta[n - 1];
  let i = 0;
  while (i < n - 2 && r > col.r[i + 1]) i++;
  const r0 = col.r[i], r1 = col.r[i + 1];
  const d0 = col.delta[i], d1 = col.delta[i + 1];
  return d0 + (r - r0) * (d1 - d0) / (r1 - r0);
}

/** ΔR (sin redondear) para el rebote medio y el ángulo dados. 0° → 0. */
export function getAngleCorrection(rawMeanR: number, angle: ImpactAngle): number {
  if (angle === 0) return 0;
  const key = String(angle) as '90' | '45' | '-45' | '-90';
  const col = ANGLE_CORRECTION_TABLE[key];
  if (!col) return 0;
  return interpolateTable(col, rawMeanR);
}

// ---------------------------------------------------------------------------
// 3. Factor de corrección por profundidad de carbonatación (función escalonada)
// ---------------------------------------------------------------------------
export function getCarbonationFactor(depthMm: number): number {
  if (!depthMm || depthMm <= 0) return 1.0;
  if (depthMm <= 2) return 0.98;
  if (depthMm <= 5) return 0.94;
  if (depthMm <= 10) return 0.88;
  return 0.82;
}

// ---------------------------------------------------------------------------
// 4. Curvas R → f'c (MPa)
// ---------------------------------------------------------------------------
export const CUSTOM_DEFAULT_A = 0.0245;
export const CUSTOM_DEFAULT_B = 2.052;
export const SONREB_DEFAULT_A = 0.0286;
export const SONREB_DEFAULT_B = 1.246;
export const SONREB_EXPONENT_V = 1.85;
export const SONREB_DEFAULT_UPV_KMS = 4.0;
export const MIN_REBOUND_FOR_CURVE = 10;

export interface CurveOptions {
  /** Término constante c para CUSTOM_CALIBRATED: f'c = a·R^b + c */
  customC?: number;
  /** Velocidad de pulso ultrasónico (km/s) para SONREB_COMBINED; ≤ 0.5 → 4.0 */
  upvKmS?: number;
}

/** Polinomio base Proceq Tipo N (cilindro). */
function proceqBase(r: number): number {
  return 0.01078 * r * r + 0.904 * r - 12.91;
}

export function calculateFcFromRebound(
  rCorr: number,
  model: CurveModel = 'PROCEQ_N_STANDARD',
  customParams?: { a: number; b: number },
  angle: ImpactAngle = 0,
  options: CurveOptions = {}
): number {
  if (rCorr < MIN_REBOUND_FOR_CURVE) return 0;

  let fcMpa = 0;

  switch (model) {
    case 'SCHMIDT_N_DIRECT': {
      // Resuelto directamente desde la matriz del fabricante (ángulo ya integrado)
      return kgcm2ToMpa(getSchmidtDirectKgcm2(rCorr, angle));
    }
    case 'PROCEQ_N_STANDARD':
      fcMpa = 0.8925 * proceqBase(rCorr);
      break;
    case 'PROCEQ_N_CUBE':
      fcMpa = 1.05 * proceqBase(rCorr);
      break;
    case 'NSR10_COLOMBIA':
      fcMpa = 0.0098 * rCorr * rCorr + 0.795 * rCorr - 11.40;
      break;
    case 'ASTM_POLYNOMIAL':
      fcMpa = 0.0115 * rCorr * rCorr + 0.680 * rCorr - 8.60;
      break;
    case 'CUSTOM_CALIBRATED': {
      const a = customParams && customParams.a > 0 ? customParams.a : CUSTOM_DEFAULT_A;
      const b = customParams && customParams.b > 0 ? customParams.b : CUSTOM_DEFAULT_B;
      const c = typeof options.customC === 'number' ? options.customC : 0;
      fcMpa = a * Math.pow(rCorr, b) + c;
      break;
    }
    case 'SONREB_COMBINED': {
      const a = customParams && customParams.a > 0 ? customParams.a : SONREB_DEFAULT_A;
      const b = customParams && customParams.b > 0 ? customParams.b : SONREB_DEFAULT_B;
      const v = typeof options.upvKmS === 'number' && options.upvKmS > 0.5 ? options.upvKmS : SONREB_DEFAULT_UPV_KMS;
      fcMpa = a * Math.pow(rCorr, b) * Math.pow(v, SONREB_EXPONENT_V);
      break;
    }
    default:
      fcMpa = 0.8925 * proceqBase(rCorr);
      break;
  }

  if (fcMpa < 0) return 0;
  return round2(fcMpa);
}

/**
 * Nombres y descripciones técnicas de cada modelo de curva
 */
export const CURVE_MODEL_DESCRIPTIONS: Record<CurveModel, { name: string; standard: string; specimen: string; formula: string }> = {
  SCHMIDT_N_DIRECT: {
    name: 'Schmidt Original Tipo N - Placa Directa Fábrica',
    standard: 'Ábaco Directo Schmidt (kgf/cm² / PSI / MPa)',
    specimen: 'Cilindro Ø 15 × 30 cm por Ángulo α (-90° a +90°)',
    formula: 'Interpolación de Matriz Oficial del Fabricante'
  },
  PROCEQ_N_STANDARD: {
    name: 'Proceq Schmidt Tipo N - Cilindro Estándar',
    standard: 'NTC 3692 / NSR-10 / ASTM C805',
    specimen: 'Cilindro Ø 15 × 30 cm (14-56 días)',
    formula: "f'c = 0.8925 · (0.01078·R² + 0.904·R - 12.91)"
  },
  PROCEQ_N_CUBE: {
    name: 'Proceq Schmidt Tipo N - Probeta Cúbica',
    standard: 'EN 12504-2 / DIN 1048',
    specimen: 'Cubo 150 × 150 mm',
    formula: "f_ck,cube = 1.05 · (0.01078·R² + 0.904·R - 12.91)"
  },
  // NOTA DE INTEGRIDAD NORMATIVA: ni la NSR-10 ni ASOCRETO publican una curva de
  // calibración R→f'c propia. El identificador interno "NSR10_COLOMBIA" se conserva
  // únicamente por compatibilidad con ensayos ya guardados (no romper datos existentes);
  // el nombre visible NO debe sugerir respaldo normativo. Ver docs/sclerometry-engine-spec.md.
  NSR10_COLOMBIA: {
    name: 'Ajuste Empírico A — Agregados Colombianos (fórmula propia, no normativa)',
    standard: 'Fórmula de ajuste propia / sin publicación normativa confirmada (NO es una curva oficial NSR-10 ni ASOCRETO)',
    specimen: 'Cilindro Ø 15 × 30 cm (Agregados Colombianos)',
    formula: "f'c = 0.0098·R² + 0.795·R - 11.40"
  },
  // NOTA DE INTEGRIDAD NORMATIVA: la norma ASTM C805 estandariza el PROCEDIMIENTO del
  // ensayo de rebote; no publica una curva o polinomio R→f'c propio. El identificador
  // interno "ASTM_POLYNOMIAL" se conserva por compatibilidad con ensayos ya guardados.
  ASTM_POLYNOMIAL: {
    name: 'Ajuste Empírico B — Polinomio Alternativo (fórmula propia, no normativa)',
    standard: 'Fórmula de ajuste propia / sin publicación normativa confirmada (ASTM C805 NO publica esta curva; solo estandariza el procedimiento de ensayo)',
    specimen: 'Cilindro Estándar',
    formula: "f'c = 0.0115·R² + 0.680·R - 8.60"
  },
  CUSTOM_CALIBRATED: {
    name: 'Curva Calibrada in-situ con Núcleos',
    standard: 'NTC 3658 / ASTM C42 / NSR-10 C.5.6 / ISO 1920-7',
    specimen: 'Núcleos Diamantados Extraídos de la Estructura',
    formula: "f'c = a · R^b + c (Calibración empírica)"
  },
  SONREB_COMBINED: {
    name: 'Método Combinado SonReb (Rebote + Ultrasonido)',
    standard: 'NTC 3692 + NTC 4325 / RILEM TC 43-CND',
    specimen: 'Cilindro Estándar (V en km/s)',
    formula: "f'c = a · R^b · V^1.85"
  }
};

export function formulaUsedFor(
  model: CurveModel,
  customParams?: { a: number; b: number },
  options: CurveOptions = {}
): string {
  switch (model) {
    case 'CUSTOM_CALIBRATED': {
      const a = customParams && customParams.a > 0 ? customParams.a : CUSTOM_DEFAULT_A;
      const b = customParams && customParams.b > 0 ? customParams.b : CUSTOM_DEFAULT_B;
      const c = typeof options.customC === 'number' ? options.customC : 0;
      return `f'c = ${a} · R^${b}${c !== 0 ? ` + ${c}` : ''}`;
    }
    case 'SONREB_COMBINED': {
      const a = customParams && customParams.a > 0 ? customParams.a : SONREB_DEFAULT_A;
      const b = customParams && customParams.b > 0 ? customParams.b : SONREB_DEFAULT_B;
      const v = typeof options.upvKmS === 'number' && options.upvKmS > 0.5 ? options.upvKmS : SONREB_DEFAULT_UPV_KMS;
      return `f'c = ${a} · R^${b} · V^${SONREB_EXPONENT_V} (UPV=${v} km/s)`;
    }
    default:
      return CURVE_MODEL_DESCRIPTIONS[model]?.formula ?? '';
  }
}

// ---------------------------------------------------------------------------
// 5. Incertidumbre expandida (k = 2) — heurística ISO/IEC 17025 (no normativa)
// ---------------------------------------------------------------------------
export const UNCERTAINTY_INSTRUMENT_MPA = 0.5;
export const UNCERTAINTY_DISPERSION_FACTOR = 0.8;
export const UNCERTAINTY_MODEL_CALIBRATED = 0.06;
export const UNCERTAINTY_MODEL_GENERIC = 0.12;

export function computeExpandedUncertainty(stdDev: number, n: number, fcMpa: number, model: CurveModel): number {
  const uDispersion = n > 0 ? (stdDev / Math.sqrt(n)) * UNCERTAINTY_DISPERSION_FACTOR : 1.0;
  const modelFactor = model === 'CUSTOM_CALIBRATED' || model === 'SONREB_COMBINED'
    ? UNCERTAINTY_MODEL_CALIBRATED
    : UNCERTAINTY_MODEL_GENERIC;
  const uModel = fcMpa * modelFactor;
  const uCombined = Math.sqrt(uDispersion * uDispersion + uModel * uModel + UNCERTAINTY_INSTRUMENT_MPA * UNCERTAINTY_INSTRUMENT_MPA);
  return round1(2.0 * uCombined);
}

// ---------------------------------------------------------------------------
// 6. Evaluación completa del ensayo
// ---------------------------------------------------------------------------
export const MIN_READINGS_FOR_STATS = 5;
export const MIN_READINGS_VALID_TEST = 10;
export const DISCARD_THRESHOLD_UNITS = 6;
export const MAX_DISCARDED_READINGS = 2;
export const MIN_CORRECTED_REBOUND = 10;
// NOTA DE INTEGRIDAD NORMATIVA: estos son UMBRALES INTERNOS DE LABORATORIO para
// clasificar ensayos de ESCLEROMETRÍA (rebote), no umbrales publicados por la NSR-10.
// La NSR-10 Título C, artículo C.5.6.5, define 85%/75% del f'c especificado, pero para
// un ensayo DISTINTO: resistencia de NÚCLEOS extraídos (core testing), no para rebote.
// No confundir ambos ensayos. Ver docs/sclerometry-engine-spec.md para el detalle.
export const COMPLIANCE_PASS_PCT = 95;
export const COMPLIANCE_DOUBTFUL_PCT = 80;

export interface EvaluationResult {
  validReadings: number[];
  excludedIndices: number[];
  meanRaw: number;
  correctionAngle: number;
  meanCorrected: number;
  stdDev: number;
  cov: number; // Coeficiente de variación %
  estimatedFcMpa: number;
  estimatedFcKgcm2: number;
  estimatedFcPsi: number;
  complianceRatio: number; // % del f'c de diseño (0 si no hay diseño)
  uncertaintyMpa: number;  // Incertidumbre expandida U (k=2)
  status: TestStatus;
  statusNotes: string;
  formulaUsed: string;
}

export interface EvaluationOptions {
  /** Profundidad de carbonatación (mm). Si se indica, tiene prioridad sobre carbonationFactor. */
  carbonationDepthMm?: number;
  /** Factor multiplicador por humedad superficial (default 1.0; ≤ 0 se trata como 1.0). */
  moistureFactor?: number;
  /** Factor multiplicador por tipo de encofrado (default 1.0; ≤ 0 se trata como 1.0). */
  formworkFactor?: number;
  /** Término c de la curva CUSTOM_CALIBRATED. */
  customC?: number;
  /** Velocidad de pulso ultrasónico (km/s) para SONREB_COMBINED. */
  upvKmS?: number;
}

function invalidResult(cleanReadings: number[], model: CurveModel, customParams?: { a: number; b: number }, options: EvaluationOptions = {}): EvaluationResult {
  return {
    validReadings: cleanReadings,
    excludedIndices: [],
    meanRaw: cleanReadings.length > 0 ? round2(cleanReadings.reduce((a, b) => a + b, 0) / cleanReadings.length) : 0,
    correctionAngle: 0,
    meanCorrected: 0,
    stdDev: 0,
    cov: 0,
    estimatedFcMpa: 0,
    estimatedFcKgcm2: 0,
    estimatedFcPsi: 0,
    complianceRatio: 0,
    uncertaintyMpa: 0,
    status: 'INVALIDO',
    statusNotes: 'Se requieren mínimo 10 impactos según NTC 3692 para una evaluación válida.',
    formulaUsed: formulaUsedFor(model, customParams, options)
  };
}

/**
 * Evaluación estadística y descarte de lecturas según NTC 3692 / ASTM C805 y
 * conformidad según NSR-10. Ver docs/sclerometry-engine-spec.md §6.
 *
 * @param readings           Lecturas de rebote (se ignoran las no numéricas o ≤ 0).
 * @param angle              Ángulo de impacto (+90 arriba … -90 abajo).
 * @param fcDesignMpa        f'c de diseño; ≤ 0 → estado DIAGNOSTICO.
 * @param model              Curva de conversión.
 * @param carbonationFactor  Factor K_carb ya calculado (se ignora si options.carbonationDepthMm está definido).
 * @param customParams       {a, b} para CUSTOM_CALIBRATED / SONREB_COMBINED.
 * @param options            Factores ambientales y parámetros adicionales.
 */
export function evaluateSclerometryTest(
  readings: number[],
  angle: ImpactAngle = 0,
  fcDesignMpa: number = 0,
  model: CurveModel = 'PROCEQ_N_STANDARD',
  carbonationFactor: number = 1.0,
  customParams?: { a: number; b: number },
  options: EvaluationOptions = {}
): EvaluationResult {
  const cleanReadings = readings.filter(r => typeof r === 'number' && Number.isFinite(r) && r > 0);

  if (cleanReadings.length < MIN_READINGS_FOR_STATS) {
    return invalidResult(cleanReadings, model, customParams, options);
  }

  // Paso 1: Promedio preliminar (sin redondear)
  const initialMean = cleanReadings.reduce((a, b) => a + b, 0) / cleanReadings.length;

  // Paso 2: Descartes (|r - initialMean| > 6), índices sobre el arreglo original
  const excludedIndices: number[] = [];
  const validReadings: number[] = [];
  readings.forEach((val, idx) => {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      if (Math.abs(val - initialMean) > DISCARD_THRESHOLD_UNITS) {
        excludedIndices.push(idx);
      } else {
        validReadings.push(val);
      }
    }
  });

  const totalExcluded = excludedIndices.length;
  const isInvalidByDiscard = totalExcluded > MAX_DISCARDED_READINGS;
  const readingsForStats = validReadings.length > 0 ? validReadings : cleanReadings;
  const n = readingsForStats.length;

  // Paso 3: Promedio final (redondeado a 2 decimales)
  const meanRaw = round2(readingsForStats.reduce((a, b) => a + b, 0) / n);

  // Paso 4: Desviación estándar muestral (n-1) alrededor de meanRaw y CV%
  const variance = n > 1
    ? readingsForStats.reduce((acc, val) => acc + (val - meanRaw) * (val - meanRaw), 0) / (n - 1)
    : 0;
  const stdDev = round2(Math.sqrt(variance));
  const cov = meanRaw > 0 ? round1((stdDev / meanRaw) * 100) : 0;

  // Paso 5: Corrección por ángulo (ΔR). SCHMIDT_N_DIRECT ya la integra en sus columnas.
  const correctionAngle = model === 'SCHMIDT_N_DIRECT' ? 0 : round2(getAngleCorrection(meanRaw, angle));
  const meanCorrected = round2(Math.max(MIN_CORRECTED_REBOUND, meanRaw + correctionAngle));

  // Paso 6: f'c bruta según curva
  const rawFcMpa = model === 'SCHMIDT_N_DIRECT'
    ? kgcm2ToMpa(getSchmidtDirectKgcm2(meanRaw, angle))
    : calculateFcFromRebound(meanCorrected, model, customParams, angle, { customC: options.customC, upvKmS: options.upvKmS });

  // Paso 7: Factores ambientales (carbonatación, humedad, encofrado)
  const kCarb = typeof options.carbonationDepthMm === 'number'
    ? getCarbonationFactor(options.carbonationDepthMm)
    : (carbonationFactor > 0 ? carbonationFactor : 1.0);
  const kMoist = typeof options.moistureFactor === 'number' && options.moistureFactor > 0 ? options.moistureFactor : 1.0;
  const kForm = typeof options.formworkFactor === 'number' && options.formworkFactor > 0 ? options.formworkFactor : 1.0;

  const estimatedFcMpa = round2(rawFcMpa * (kCarb * kMoist * kForm));
  const estimatedFcKgcm2 = mpaToKgcm2(estimatedFcMpa);
  const estimatedFcPsi = mpaToPsi(estimatedFcMpa);

  // Paso 8: Incertidumbre expandida
  const uncertaintyMpa = computeExpandedUncertainty(stdDev, n, estimatedFcMpa, model);

  // Paso 9: Conformidad
  const hasDesignStrength = typeof fcDesignMpa === 'number' && Number.isFinite(fcDesignMpa) && fcDesignMpa > 0;
  const complianceRatio = hasDesignStrength ? round1((estimatedFcMpa / fcDesignMpa) * 100) : 0;

  let status: TestStatus;
  let statusNotes: string;

  if (isInvalidByDiscard || cleanReadings.length < MIN_READINGS_VALID_TEST) {
    status = 'INVALIDO';
    statusNotes = isInvalidByDiscard
      ? `NTC 3692 / ASTM C805: Se descartaron ${totalExcluded} lecturas (> ${DISCARD_THRESHOLD_UNITS} unidades del promedio). Ensayo NO VÁLIDO por alta dispersión; repetir en zona adyacente.`
      : `Muestra incompleta (${cleanReadings.length}/${MIN_READINGS_VALID_TEST} impactos).`;
  } else if (!hasDesignStrength) {
    status = 'DIAGNOSTICO';
    statusNotes = `Evaluación diagnóstica / patológica NTC 3692: Resistencia estimada in-situ de ${estimatedFcMpa} ± ${uncertaintyMpa} MPa (${estimatedFcPsi} PSI / ${estimatedFcKgcm2} kg/cm²). Sin f'c de diseño de referencia especificado.`;
  } else if (complianceRatio >= COMPLIANCE_PASS_PCT) {
    status = 'CUMPLE';
    statusNotes = `Resistencia estimada (${estimatedFcMpa} ± ${uncertaintyMpa} MPa / ${estimatedFcPsi} PSI) cumple el f'c de diseño (${fcDesignMpa} MPa / ${mpaToPsi(fcDesignMpa)} PSI) con ${complianceRatio}%, por encima del umbral interno de laboratorio (${COMPLIANCE_PASS_PCT}%). Este umbral es un criterio propio, no un valor publicado por la NSR-10 para rebote esclerométrico.`;
  } else if (complianceRatio >= COMPLIANCE_DOUBTFUL_PCT) {
    status = 'DUDOSO';
    statusNotes = `Resistencia estimada (${estimatedFcMpa} ± ${uncertaintyMpa} MPa / ${estimatedFcPsi} PSI) en zona de alerta según el umbral interno de laboratorio (${complianceRatio}% del diseño, por debajo de ${COMPLIANCE_PASS_PCT}%). Se recomienda corroborar mediante extracción de núcleos y evaluación conforme a NSR-10 C.5.6.5 (que aplica umbrales de 85%/75% a núcleos extraídos, un ensayo distinto al rebote).`;
  } else {
    status = 'NO_CUMPLE';
    statusNotes = `Resistencia estimada (${estimatedFcMpa} ± ${uncertaintyMpa} MPa / ${estimatedFcPsi} PSI) es deficiente según el umbral interno de laboratorio (< ${COMPLIANCE_DOUBTFUL_PCT}% de ${fcDesignMpa} MPa). Se recomienda evaluación estructural adicional; este umbral no proviene de la NSR-10 para ensayos de rebote.`;
  }

  return {
    validReadings,
    excludedIndices,
    meanRaw,
    correctionAngle,
    meanCorrected,
    stdDev,
    cov,
    estimatedFcMpa,
    estimatedFcKgcm2,
    estimatedFcPsi,
    complianceRatio,
    uncertaintyMpa,
    status,
    statusNotes,
    formulaUsed: formulaUsedFor(model, customParams, { customC: options.customC, upvKmS: options.upvKmS })
  };
}

/**
 * Puntos de la curva teórica para visualización gráfica
 */
export function generateCurveDataPoints(model: CurveModel = 'PROCEQ_N_STANDARD', customParams?: { a: number; b: number }) {
  const points: { rebound: number; fcMpa: number; fcPsi: number; fcKgcm2: number }[] = [];
  for (let r = 16; r <= 60; r += 1) {
    const fc = calculateFcFromRebound(r, model, customParams);
    points.push({
      rebound: r,
      fcMpa: fc,
      fcPsi: mpaToPsi(fc),
      fcKgcm2: mpaToKgcm2(fc)
    });
  }
  return points;
}

/**
 * Presets de resistencias de concreto más comunes en Colombia (NSR-10)
 */
export const COLOMBIAN_CONCRETE_PRESETS = [
  { mpa: 14.0, psi: 2000, label: '14.0 MPa (2000 PSI) - Solados y elementos no estructurales' },
  { mpa: 17.5, psi: 2500, label: '17.5 MPa (2500 PSI) - Muros divisorios / Andenes' },
  { mpa: 21.0, psi: 3000, label: '21.0 MPa (3000 PSI) - Vigas, losas y zapatas estándar' },
  { mpa: 24.5, psi: 3500, label: '24.5 MPa (3500 PSI) - Estructuras intermedias' },
  { mpa: 28.0, psi: 4000, label: '28.0 MPa (4000 PSI) - Columnas y vigas de alta resistencia' },
  { mpa: 35.0, psi: 5000, label: '35.0 MPa (5000 PSI) - Concreto de alto desempeño / Puentes' },
  { mpa: 42.0, psi: 6000, label: '42.0 MPa (6000 PSI) - Pilotes y estructuras masivas' },
];

// ---------------------------------------------------------------------------
// Generación de lecturas aleatorias realistas (NO forma parte del núcleo
// canónico; se mantiene sin cambios funcionales para los formularios de prueba).
// ---------------------------------------------------------------------------
export function generateRealisticReadingsForTargetFc(
  minFc?: number,
  maxFc?: number,
  angle: ImpactAngle = 0,
  curveModel: CurveModel = 'SCHMIDT_N_DIRECT'
): number[] {
  // Rango dinámico y amplio por defecto (ej: 22.0 a 38.0 MPa) para evitar valores idénticos
  let actualMin = typeof minFc === 'number' && minFc > 0 ? minFc : 22.0;
  let actualMax = typeof maxFc === 'number' && maxFc >= actualMin ? maxFc : 38.0;

  if (actualMax - actualMin < 0.5) {
    actualMin = Math.max(14, actualMin - 2.5);
    actualMax = actualMax + 2.5;
  }

  // Selección continua de f'c objetivo con decimales de alta entropía
  const randomFactor = Math.random();
  const targetFc = Number((actualMin + randomFactor * (actualMax - actualMin)).toFixed(2));

  // Búsqueda del rebote medio continuo 'bestR' que corresponda a targetFc
  let bestR = 35.0;
  let minDiff = Infinity;
  for (let testR = 18; testR <= 56; testR += 0.1) {
    const fc = calculateFcFromRebound(testR, curveModel, undefined, angle);
    const diff = Math.abs(fc - targetFc);
    if (diff < minDiff) {
      minDiff = diff;
      bestR = testR;
    }
  }

  // Generación de 10 enteros distribuidos con fluctuación natural
  const targetSum = Math.round(bestR * 10);
  const baseVal = Math.floor(targetSum / 10);
  const remainder = targetSum - (baseVal * 10);

  const readings: number[] = Array(10).fill(baseVal);
  for (let i = 0; i < remainder; i++) {
    readings[i] += 1;
  }

  // Introducir pares de perturbaciones aleatorias (+d, -d) para simular la dispersión real de campo
  const perturbationCount = 4 + Math.floor(Math.random() * 5); // 4 a 8 modificaciones
  for (let p = 0; p < perturbationCount; p++) {
    const idx1 = Math.floor(Math.random() * 10);
    let idx2 = Math.floor(Math.random() * 10);
    while (idx2 === idx1) {
      idx2 = Math.floor(Math.random() * 10);
    }

    const delta = (Math.random() > 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2));
    const meanTarget = targetSum / 10;

    if (
      Math.abs((readings[idx1] + delta) - meanTarget) <= 3.8 &&
      Math.abs((readings[idx2] - delta) - meanTarget) <= 3.8 &&
      readings[idx1] + delta >= 18 && readings[idx1] + delta <= 58 &&
      readings[idx2] - delta >= 18 && readings[idx2] - delta <= 58
    ) {
      readings[idx1] += delta;
      readings[idx2] -= delta;
    }
  }

  // Mezclar aleatoriamente el orden de los impactos
  for (let i = readings.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [readings[i], readings[j]] = [readings[j], readings[i]];
  }

  // Verificación de validez según NTC 3692
  const evalCheck = evaluateSclerometryTest(readings, angle, 0, curveModel);
  if (evalCheck.excludedIndices.length === 0 && evalCheck.cov <= 6.5) {
    return readings;
  }

  // Fallback con variación aleatoria garantizada
  const jitter = Math.floor(Math.random() * 7) - 3; // -3 a +3
  const b = Math.max(22, Math.min(50, Math.round(bestR) + jitter));
  return [b - 1, b + 1, b, b + 2, b - 1, b, b + 1, b - 2, b + 1, b];
}
