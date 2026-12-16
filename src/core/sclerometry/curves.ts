import { ImpactAngle, CurveModel } from '../../types';
import { kgcm2ToMpa, mpaToKgcm2, mpaToPsi } from './units';

/**
 * Matriz de calibración del Martillo Schmidt Tipo N (Resistencia cilíndrica en kgf/cm²).
 * Extraída directamente del ábaco oficial del fabricante.
 * Columnas por ángulo de impacto:
 *   -90° (Abajo): Ensayo vertical descendente sobre placas de piso o pavimentos.
 *   -45° (Abajo): Ensayo inclinado descendente sobre taludes o chaflanes.
 *     0° (Horizontal): Ensayo sobre caras verticales de columnas o muros.
 *   +45° (Arriba): Ensayo inclinado ascendente sobre ménsulas.
 *   +90° (Arriba): Ensayo vertical ascendente sobre cielorrasos o fondos de vigas.
 */
export interface SchmidtMatrixRow {
  r: number;
  minus90: number | null; // α = -90° (Vertical hacia abajo ⬇️)
  minus45: number | null; // α = -45° (Inclinado hacia abajo ↘️)
  zero: number | null;    // α = 0° (Horizontal ➡️)
  plus45: number | null;  // α = +45° (Inclinado hacia arriba ↗️)
  plus90: number | null;  // α = +90° (Vertical hacia arriba ⬆️)
}

export const SCHMIDT_N_DIRECT_MATRIX: SchmidtMatrixRow[] = [
  { r: 20, minus90: 125, minus45: 115, zero: null, plus45: null, plus90: null },
  { r: 21, minus90: 135, minus45: 125, zero: null, plus45: null, plus90: null },
  { r: 22, minus90: 145, minus45: 135, zero: 110, plus45: null, plus90: null },
  { r: 23, minus90: 160, minus45: 145, zero: 120, plus45: null, plus90: null },
  { r: 24, minus90: 170, minus45: 160, zero: 130, plus45: null, plus90: null },
  { r: 25, minus90: 180, minus45: 170, zero: 140, plus45: 100, plus90: null },
  { r: 26, minus90: 198, minus45: 185, zero: 158, plus45: 115, plus90: null },
  { r: 27, minus90: 210, minus45: 200, zero: 165, plus45: 130, plus90: 105 },
  { r: 28, minus90: 220, minus45: 210, zero: 180, plus45: 140, plus90: 120 },
  { r: 29, minus90: 238, minus45: 220, zero: 190, plus45: 150, plus90: 138 },
  { r: 30, minus90: 250, minus45: 238, zero: 210, plus45: 170, plus90: 145 },
  { r: 31, minus90: 260, minus45: 250, zero: 220, plus45: 180, plus90: 160 },
  { r: 32, minus90: 280, minus45: 265, zero: 238, plus45: 190, plus90: 170 },
  { r: 33, minus90: 290, minus45: 280, zero: 250, plus45: 210, plus90: 190 },
  { r: 34, minus90: 310, minus45: 290, zero: 260, plus45: 220, plus90: 200 },
  { r: 35, minus90: 320, minus45: 310, zero: 280, plus45: 238, plus90: 218 },
  { r: 36, minus90: 340, minus45: 320, zero: 290, plus45: 250, plus90: 230 },
  { r: 37, minus90: 350, minus45: 340, zero: 310, plus45: 265, plus90: 245 },
  { r: 38, minus90: 370, minus45: 350, zero: 320, plus45: 280, plus90: 260 },
  { r: 39, minus90: 380, minus45: 370, zero: 340, plus45: 300, plus90: 280 },
  { r: 40, minus90: 400, minus45: 380, zero: 350, plus45: 310, plus90: 295 },
  { r: 41, minus90: 410, minus45: 400, zero: 370, plus45: 330, plus90: 310 },
  { r: 42, minus90: 425, minus45: 415, zero: 380, plus45: 345, plus90: 325 },
  { r: 43, minus90: 440, minus45: 430, zero: 400, plus45: 360, plus90: 340 },
  { r: 44, minus90: 460, minus45: 450, zero: 420, plus45: 380, plus90: 360 },
  { r: 45, minus90: 470, minus45: 460, zero: 430, plus45: 395, plus90: 375 },
  { r: 46, minus90: 490, minus45: 480, zero: 450, plus45: 410, plus90: 390 },
  { r: 47, minus90: 500, minus45: 495, zero: 465, plus45: 430, plus90: 410 },
  { r: 48, minus90: 520, minus45: 510, zero: 480, plus45: 445, plus90: 430 },
  { r: 49, minus90: 540, minus45: 525, zero: 500, plus45: 460, plus90: 445 },
  { r: 50, minus90: 550, minus45: 540, zero: 515, plus45: 480, plus90: 460 },
  { r: 51, minus90: 570, minus45: 560, zero: 530, plus45: 500, plus90: 480 },
  { r: 52, minus90: 580, minus45: 570, zero: 550, plus45: 515, plus90: 500 },
  { r: 53, minus90: 600, minus45: 590, zero: 565, plus45: 530, plus90: 520 },
  { r: 54, minus90: 600, minus45: 600, zero: 580, plus45: 550, plus90: 530 },
  { r: 55, minus90: 600, minus45: 600, zero: 600, plus45: 570, plus90: 550 }
];

/**
 * Rango operativo de rebote R por ángulo según el ábaco original del fabricante Schmidt Tipo N
 */
export function getSchmidtAngleLimits(angle: ImpactAngle = 0): { minR: number; maxR: number } {
  switch (angle) {
    case 90: return { minR: 27, maxR: 55 };  // +90° Arriba (la gravedad frena el rebote; el ábaco solo define a partir de R=27)
    case 45: return { minR: 25, maxR: 55 };  // +45° Inclinado Arriba (define a partir de R=25)
    case 0: return { minR: 22, maxR: 55 };   // 0° Horizontal (define a partir de R=22)
    case -45: return { minR: 20, maxR: 55 }; // -45° Inclinado Abajo (define a partir de R=20)
    case -90: return { minR: 20, maxR: 55 }; // -90° Abajo (define a partir de R=20)
    default: return { minR: 20, maxR: 55 };
  }
}

export function isReboundInSchmidtRange(rawR: number, angle: ImpactAngle = 0): boolean {
  const limits = getSchmidtAngleLimits(angle);
  return rawR >= limits.minR && rawR <= limits.maxR;
}

/**
 * Obtiene el valor en kgf/cm² a partir del rebote R y el ángulo α mediante interpolación lineal.
 * Si clampOutOfRange es false y rawR está fuera del rango calibrado del ábaco para ese ángulo, retorna 0.
 */
export function getSchmidtDirectKgcm2(
  rawR: number, 
  angle: ImpactAngle = 0,
  clampOutOfRange: boolean = false
): number {
  const limits = getSchmidtAngleLimits(angle);

  // Validación estricta de frontera: rechazar si está fuera del ábaco
  if (!clampOutOfRange && (rawR < limits.minR || rawR > limits.maxR)) {
    return 0;
  }

  const clampedR = Math.min(limits.maxR, Math.max(limits.minR, rawR));

  const getColVal = (row: SchmidtMatrixRow): number | null => {
    switch (angle) {
      case 90: return row.plus90;    // +90° Arriba ⬆️
      case 45: return row.plus45;    // +45° Inclinado Arriba ↗️
      case 0: return row.zero;        // 0° Horizontal ➡️
      case -45: return row.minus45;  // -45° Inclinado Abajo ↘️
      case -90: return row.minus90;  // -90° Abajo ⬇️
      default: return row.zero;
    }
  };

  const rFloor = Math.floor(clampedR);
  const rCeil = Math.ceil(clampedR);
  const fraction = clampedR - rFloor;

  const rowFloor = SCHMIDT_N_DIRECT_MATRIX.find(row => row.r === rFloor) || SCHMIDT_N_DIRECT_MATRIX[0];
  const rowCeil = SCHMIDT_N_DIRECT_MATRIX.find(row => row.r === rCeil) || SCHMIDT_N_DIRECT_MATRIX[SCHMIDT_N_DIRECT_MATRIX.length - 1];

  let valFloor = getColVal(rowFloor);
  let valCeil = getColVal(rowCeil);

  if (valFloor === null && valCeil !== null) valFloor = valCeil;
  if (valFloor === null && valCeil === null) {
    const firstRowWithVal = SCHMIDT_N_DIRECT_MATRIX.find(row => getColVal(row) !== null);
    if (firstRowWithVal) {
      valFloor = getColVal(firstRowWithVal)!;
      valCeil = valFloor;
    } else {
      return 0;
    }
  }

  if (valFloor === null) return 0;
  if (valCeil === null) valCeil = valFloor;

  const interpolated = valFloor + fraction * (valCeil - valFloor);
  return Number(interpolated.toFixed(2));
}

/**
 * Tabla y formulación de corrección por ángulo de impacto (ΔR) para Martillo Schmidt Tipo N
 * según NTC 3692 / ASTM C805 y calibración estándar Proceq (energía de impacto 2.207 N·m).
 */
export function getAngleCorrection(rawMeanR: number, angle: ImpactAngle): number {
  if (angle === 0) return 0;

  const r = Math.max(15, Math.min(60, rawMeanR));

  if (angle === 90) {
    // Vertical hacia arriba (+90° ⬆️): La gravedad frenó el rebote; se suma ΔR
    return +(4.3 - 0.043 * r);
  } else if (angle === -90) {
    // Vertical hacia abajo (-90° ⬇️): La gravedad aceleró el rebote; se resta ΔR
    return -7.1 + 0.08 * r;
  } else if (angle === 45) {
    // Inclinado hacia arriba (+45° ↗️): escala con sin(45°) ≈ 0.7071
    return (4.3 - 0.043 * r) * 0.70710678;
  } else if (angle === -45) {
    // Inclinado hacia abajo (-45° ↘️): escala con sin(45°) ≈ 0.7071
    return (-7.1 + 0.08 * r) * 0.70710678;
  }

  return 0;
}

/**
 * Curvas de conversión de Rebote Corregido (R_corr) a Resistencia a la Compresión f'c (MPa)
 */
export function calculateFcFromRebound(
  rCorr: number, 
  model: CurveModel = 'SCHMIDT_N_DIRECT',
  customParams?: { a: number; b: number },
  angle: ImpactAngle = 0,
  allowClamp: boolean = false
): number {
  if (rCorr <= 12) return 0;

  let fcMpa = 0;

  switch (model) {
    case 'SCHMIDT_N_DIRECT': {
      const kgcm2 = getSchmidtDirectKgcm2(rCorr, angle, allowClamp);
      fcMpa = kgcm2ToMpa(kgcm2);
      break;
    }

    case 'PROCEQ_N_STANDARD': {
      // Cilindro Estándar 15x30 cm (NTC 3692 / NSR-10 C.5 / ASTM C805)
      fcMpa = 0.8925 * (0.01078 * Math.pow(rCorr, 2) + 0.904 * rCorr - 12.91);
      break;
    }

    case 'PROCEQ_N_CUBE': {
      // Probeta Cúbica 150 mm (EN 12504-2 / DIN 1048)
      fcMpa = 1.05 * (0.01078 * Math.pow(rCorr, 2) + 0.904 * rCorr - 12.91);
      break;
    }

    case 'NSR10_COLOMBIA': {
      // Curva NSR-10 / ASOCRETO para agregados triturados colombianos
      fcMpa = 0.0098 * Math.pow(rCorr, 2) + 0.795 * rCorr - 11.40;
      break;
    }

    case 'ASTM_POLYNOMIAL': {
      // Modelo Polinomial ASTM C805 / ACI 228.1R
      fcMpa = 0.0115 * Math.pow(rCorr, 2) + 0.680 * rCorr - 8.60;
      break;
    }

    case 'CUSTOM_CALIBRATED': {
      // Modelo calibrado in-situ con núcleos NTC 3658
      if (customParams && customParams.a && customParams.b) {
        if (customParams.b < 5) {
          fcMpa = customParams.a * Math.pow(rCorr, customParams.b);
        } else {
          fcMpa = customParams.a * rCorr + customParams.b;
        }
      } else {
        fcMpa = 0.8925 * (0.01078 * Math.pow(rCorr, 2) + 0.904 * rCorr - 12.91);
      }
      break;
    }

    default: {
      const kgcm2 = getSchmidtDirectKgcm2(rCorr, angle);
      fcMpa = kgcm2ToMpa(kgcm2);
      break;
    }
  }

  if (fcMpa < 0) return 0;
  return Number(fcMpa.toFixed(2));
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
  NSR10_COLOMBIA: {
    name: 'Curva Regional NSR-10 / ASOCRETO',
    standard: 'NSR-10 Título C.5 / ASOCRETO',
    specimen: 'Cilindro Ø 15 × 30 cm (Agregados Colombianos)',
    formula: "f'c = 0.0098·R² + 0.795·R - 11.40"
  },
  ASTM_POLYNOMIAL: {
    name: 'Modelo Polinomial ASTM C805 / ACI 228.1R',
    standard: 'ASTM C805 / ACI 228.1R',
    specimen: 'Cilindro Estándar',
    formula: "f'c = 0.0115·R² + 0.680·R - 8.60"
  },
  CUSTOM_CALIBRATED: {
    name: 'Curva Calibrada in-situ con Núcleos',
    standard: 'NTC 3658 / ASTM C42 / NSR-10 C.5.6',
    specimen: 'Núcleos Diamantados Extraídos de la Estructura',
    formula: "f'c = a · R^b (Calibración empírica)"
  }
};

/**
 * Puntos de la curva teórica para visualización gráfica precisa
 */
export function generateCurveDataPoints(model: CurveModel = 'PROCEQ_N_STANDARD', customParams?: { a: number; b: number }) {
  const points: { rebound: number; fcMpa: number; fcPsi: number; fcKgcm2: number }[] = [];
  for (let r = 16; r <= 60; r += 1) {
    const fc = calculateFcFromRebound(r, model, customParams, 0, true);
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
