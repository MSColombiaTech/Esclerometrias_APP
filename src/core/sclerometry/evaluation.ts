import { ImpactAngle, CurveModel, TestStatus } from '../../types';
import { kgcm2ToMpa, mpaToKgcm2, mpaToPsi } from './units';
import { getSchmidtDirectKgcm2, getAngleCorrection, calculateFcFromRebound, getSchmidtAngleLimits } from './curves';

/**
 * Factor de corrección por profundidad de carbonatación superficial (RILEM CPC-18 / NTC 3692)
 */
export function getCarbonationFactor(depthMm: number): number {
  if (!depthMm || depthMm <= 0) return 1.0;
  if (depthMm <= 2) return 0.98;
  if (depthMm <= 5) return 0.94;
  if (depthMm <= 10) return 0.88;
  return 0.82;
}

/**
 * Resultado completo del análisis estadístico y normativo de un ensayo.
 */
export interface EvaluationResult {
  validReadings: number[];
  excludedIndices: number[];
  outOfRangeIndices: number[]; // Índices de impactos individuales fuera del rango útil del martillo
  isOutOfRange: boolean;       // Indica si el promedio final está fuera del ábaco
  outOfRangeReason?: string;
  meanRaw: number;
  correctionAngle: number;
  meanCorrected: number;
  stdDev: number;
  cov: number; // Coeficiente de variación %
  estimatedFcMpa: number;
  estimatedFcKgcm2: number;
  estimatedFcPsi: number;
  complianceRatio: number; // % del f'c de diseño
  status: TestStatus;
  statusNotes: string;
}

/**
 * Evaluación estadística y descarte de lecturas según NTC 3692 / ASTM C805:
 * 1. Mínimo 10 lecturas válidas.
 * 2. Promedio aritmético preliminar de las lecturas.
 * 3. Descarte de lecturas individuales con diferencia > 6 unidades respecto al promedio.
 * 4. Recálculo del promedio con las lecturas válidas.
 * 5. Si se descartan más de 2 lecturas de 10 (o > 20%), el ensayo se anula (INVALIDO).
 * 6. Aplicación de corrección por ángulo (ΔR) y carbonatación (K_carb).
 * 7. Evaluación de conformidad respecto al f'c de diseño (NSR-10 C.5):
 *    - >= 95%: CUMPLE
 *    - 80% a 95%: ZONA DUDOSA (Requiere extracción de núcleos diamantados NTC 3658)
 *    - < 80%: NO CUMPLE (Alerta estructural)
 */
export function evaluateSclerometryTest(
  readings: number[],
  angle: ImpactAngle = 0,
  fcDesignMpa: number = 21,
  model: CurveModel = 'SCHMIDT_N_DIRECT',
  carbonationFactor: number = 1.0,
  customParams?: { a: number; b: number }
): EvaluationResult {
  const cleanReadings = readings.filter(r => typeof r === 'number' && !isNaN(r) && r > 0);
  
  if (cleanReadings.length === 0) {
    return {
      validReadings: [],
      excludedIndices: [],
      outOfRangeIndices: [],
      isOutOfRange: false,
      meanRaw: 0,
      correctionAngle: 0,
      meanCorrected: 0,
      stdDev: 0,
      cov: 0,
      estimatedFcMpa: 0,
      estimatedFcKgcm2: 0,
      estimatedFcPsi: 0,
      complianceRatio: 0,
      status: 'INVALIDO',
      statusNotes: 'No hay impactos registrados.'
    };
  }

  const angleLimits = getSchmidtAngleLimits(angle);

  // Identificar impactos individuales fuera del rango útil del martillo (útil para feedback visual)
  const outOfRangeIndices: number[] = [];
  cleanReadings.forEach((val, idx) => {
    if (model === 'SCHMIDT_N_DIRECT') {
      if (val < angleLimits.minR || val > angleLimits.maxR) {
        outOfRangeIndices.push(idx);
      }
    } else {
      if (val < 18 || val > 56) {
        outOfRangeIndices.push(idx);
      }
    }
  });

  // Paso 1: Promedio aritmético preliminar de todos los impactos
  const preliminaryMean = cleanReadings.reduce((a, b) => a + b, 0) / cleanReadings.length;

  // Paso 2: Criterio de descarte NTC 3692 / ASTM C805 (> 6 unidades del promedio preliminar)
  const excludedIndices: number[] = [];
  const validReadings: number[] = [];

  cleanReadings.forEach((val, idx) => {
    if (Math.abs(val - preliminaryMean) > 6) {
      excludedIndices.push(idx);
    } else {
      validReadings.push(val);
    }
  });

  const totalExcluded = excludedIndices.length;
  const isInvalidByDiscard = totalExcluded > 2;

  // Si todos fueron excluidos (caso extremo), usar todos los válidos
  const readingsForStats = validReadings.length > 0 ? validReadings : cleanReadings;

  // Paso 3: Promedio final de lecturas válidas
  const meanRaw = Number((readingsForStats.reduce((a, b) => a + b, 0) / readingsForStats.length).toFixed(2));

  // Paso 4: Desviación estándar (s) y coeficiente de variación (CV %)
  const variance = readingsForStats.reduce((acc, val) => acc + Math.pow(val - meanRaw, 2), 0) / (readingsForStats.length > 1 ? readingsForStats.length - 1 : 1);
  const stdDev = Number(Math.sqrt(variance).toFixed(2));
  const cov = meanRaw > 0 ? Number(((stdDev / meanRaw) * 100).toFixed(1)) : 0;

  // Paso 5: Corrección por ángulo de disparo (ΔR)
  // Para SCHMIDT_N_DIRECT, la corrección por ángulo ya viene integrada en las 5 columnas del fabricante
  const correctionAngle = model === 'SCHMIDT_N_DIRECT' ? 0 : Number(getAngleCorrection(meanRaw, angle).toFixed(2));
  const meanCorrected = Number(Math.max(10, meanRaw + correctionAngle).toFixed(2));

  // Paso 6: Validación de frontera de ábaco (out-of-range check)
  let isOutOfRange = false;
  let outOfRangeReason = '';

  if (model === 'SCHMIDT_N_DIRECT') {
    if (meanRaw < angleLimits.minR) {
      isOutOfRange = true;
      outOfRangeReason = `Rebote medio (R = ${meanRaw}) inferior al límite mínimo calibrado para ${angle > 0 ? '+' : ''}${angle}° (R_mín = ${angleLimits.minR}). Resistencia física no determinable por el ábaco.`;
    } else if (meanRaw > angleLimits.maxR) {
      isOutOfRange = true;
      outOfRangeReason = `Rebote medio (R = ${meanRaw}) excede el límite máximo calibrado del martillo Tipo N (R_máx = ${angleLimits.maxR}). Lectura atípica probablemente por impacto sobre armadura de acero o agregado duro.`;
    }
  } else {
    if (meanCorrected < 18) {
      isOutOfRange = true;
      outOfRangeReason = `Rebote corregido (R_corr = ${meanCorrected}) inferior al rango mínimo del modelo (R = 18).`;
    } else if (meanCorrected > 56) {
      isOutOfRange = true;
      outOfRangeReason = `Rebote corregido (R_corr = ${meanCorrected}) superior al rango calibrado (R = 56).`;
    }
  }

  // Paso 7: Resistencia estimada a la compresión
  let estimatedFcMpa = 0;
  let estimatedFcKgcm2 = 0;

  if (!isOutOfRange) {
    if (model === 'SCHMIDT_N_DIRECT') {
      estimatedFcKgcm2 = getSchmidtDirectKgcm2(meanRaw, angle, false);
      estimatedFcMpa = kgcm2ToMpa(estimatedFcKgcm2);
    } else {
      estimatedFcMpa = calculateFcFromRebound(meanCorrected, model, customParams, angle, false);
      estimatedFcKgcm2 = mpaToKgcm2(estimatedFcMpa);
    }
    
    // Aplicar factor de corrección por carbonatación si existe
    if (carbonationFactor && carbonationFactor > 0 && carbonationFactor !== 1.0) {
      estimatedFcMpa = Number((estimatedFcMpa * carbonationFactor).toFixed(2));
      estimatedFcKgcm2 = Number((estimatedFcKgcm2 * carbonationFactor).toFixed(2));
    }
  }

  const estimatedFcPsi = mpaToPsi(estimatedFcMpa);

  // Paso 8: Evaluación de conformidad respecto al f'c de diseño
  const hasDesignStrength = typeof fcDesignMpa === 'number' && fcDesignMpa > 0;
  const complianceRatio = hasDesignStrength && !isOutOfRange ? Number(((estimatedFcMpa / fcDesignMpa) * 100).toFixed(1)) : 0;

  let status: TestStatus = 'CUMPLE';
  let statusNotes = '';

  if (isInvalidByDiscard || cleanReadings.length < 10 || isOutOfRange) {
    status = 'INVALIDO';
    if (isOutOfRange) {
      statusNotes = `NTC 3692 / ASTM C805: ${outOfRangeReason} Ensayo no válido para certificación.`;
    } else if (isInvalidByDiscard) {
      statusNotes = `NTC 3692: Se descartaron ${totalExcluded} lecturas (> 6 unidades del promedio). Ensayo no válido, debe repetirse en una zona adyacente.`;
    } else {
      statusNotes = `Muestra incompleta (${cleanReadings.length}/10 impactos). Según NTC 3692 se requieren mínimo 10 lecturas válidas.`;
    }
  } else if (!hasDesignStrength) {
    status = 'DIAGNOSTICO';
    statusNotes = `Evaluación diagnóstica / patológica NTC 3692: Resistencia estimada in-situ de ${estimatedFcMpa} MPa (${estimatedFcPsi} PSI / ${estimatedFcKgcm2} kg/cm²). Sin f'c de diseño de referencia especificado.`;
  } else if (complianceRatio >= 95) {
    status = 'CUMPLE';
    statusNotes = `Resistencia estimada (${estimatedFcMpa} MPa / ${estimatedFcPsi} PSI) cumple satisfactoriamente el f'c de diseño (${fcDesignMpa} MPa / ${mpaToPsi(fcDesignMpa)} PSI) con ${complianceRatio}%.`;
  } else if (complianceRatio >= 80) {
    status = 'DUDOSO';
    statusNotes = `Resistencia estimada (${estimatedFcMpa} MPa / ${estimatedFcPsi} PSI) se encuentra en zona dudosa (${complianceRatio}% del diseño). Según NSR-10 C.5.6 se debe corroborar mediante extracción de núcleos diamantados (NTC 3658 / ASTM C42).`;
  } else {
    status = 'NO_CUMPLE';
    statusNotes = `Resistencia estimada (${estimatedFcMpa} MPa / ${estimatedFcPsi} PSI) es deficiente (< 80% de ${fcDesignMpa} MPa). Alerta estructural según NSR-10 Título C.`;
  }

  return {
    validReadings,
    excludedIndices,
    outOfRangeIndices,
    isOutOfRange,
    outOfRangeReason: isOutOfRange ? outOfRangeReason : undefined,
    meanRaw,
    correctionAngle,
    meanCorrected,
    stdDev,
    cov,
    estimatedFcMpa,
    estimatedFcKgcm2,
    estimatedFcPsi,
    complianceRatio,
    status,
    statusNotes
  };
}
