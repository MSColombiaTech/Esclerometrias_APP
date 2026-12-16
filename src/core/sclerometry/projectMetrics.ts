import { SclerometryTest } from '../../types';
import { PSI_PER_MPA } from './units';

export interface ProjectAverageMetrics {
  validCount: number;
  totalCount: number;
  sumPsi: number;
  avgPsi: number;
  avgMpa: number;
  sumDesignPsi: number;
  avgDesignPsi: number;
  ratioFcEspec: number;
  complies: boolean;
  complianceLabel: 'SÍ' | 'NO' | 'N/A';
  hasDesign: boolean;
}

export interface ProjectKpis {
  total: number;
  cumple: number;
  dudoso: number;
  noCumple: number;
  diagnostico: number;
  invalido: number;
  compliancePct: number;
  avgR: number;
  avgFc: number;
  avgFcPsi: number;
}

/**
 * Calcula las métricas globales del cuadro promedio del proyecto completo (Sección 3.1 NTC 3692 / NSR-10)
 */
export function calculateProjectAverageMetrics(tests: SclerometryTest[]): ProjectAverageMetrics {
  const validTests = tests.filter(t => t.status !== 'INVALIDO' && t.meanCorrected > 0);
  const validCount = validTests.length;
  const totalCount = tests.length;

  if (validCount === 0) {
    return {
      validCount: 0,
      totalCount,
      sumPsi: 0,
      avgPsi: 0,
      avgMpa: 0,
      sumDesignPsi: 0,
      avgDesignPsi: 0,
      ratioFcEspec: 0,
      complies: false,
      complianceLabel: 'N/A',
      hasDesign: false,
    };
  }

  // Suma analítica de resistencias estimadas en PSI
  const sumPsiExact = validTests.reduce((acc, t) => {
    const psiVal = t.estimatedFcMpa > 0 ? (t.estimatedFcMpa * PSI_PER_MPA) : (t.estimatedFcPsi || 0);
    return acc + psiVal;
  }, 0);

  const sumPsi = Number(sumPsiExact.toFixed(2));
  const avgPsi = Number((sumPsi / validCount).toFixed(2));
  const avgMpa = Number((avgPsi / PSI_PER_MPA).toFixed(2));

  // Cálculo de f'c especificado / de diseño
  const testsWithDesign = validTests.filter(t => (t.fcDesignPsi && t.fcDesignPsi > 0) || (t.fcDesignMpa && t.fcDesignMpa > 0));
  const hasDesign = testsWithDesign.length > 0;

  let sumDesignPsi = 0;
  let avgDesignPsi = 0;
  let ratioFcEspec = 0;

  if (hasDesign) {
    sumDesignPsi = testsWithDesign.reduce((acc, t) => {
      const dPsi = (t.fcDesignPsi && t.fcDesignPsi > 0) ? t.fcDesignPsi : (t.fcDesignMpa * PSI_PER_MPA);
      return acc + dPsi;
    }, 0);
    avgDesignPsi = sumDesignPsi / testsWithDesign.length;
    ratioFcEspec = avgDesignPsi > 0 ? Number((avgPsi / avgDesignPsi).toFixed(2)) : 0;
  }

  // Evaluación de conformidad global:
  // Requiere que la relación global sea >= 1.00 y que ningún elemento individual haya fallado (NO_CUMPLE / DUDOSO / INVALIDO)
  const hasFailures = validTests.some(t => t.status === 'NO_CUMPLE' || t.status === 'DUDOSO');
  const complies = hasDesign && ratioFcEspec >= 1.0 && !hasFailures;
  const complianceLabel: 'SÍ' | 'NO' | 'N/A' = !hasDesign ? 'N/A' : (complies ? 'SÍ' : 'NO');

  return {
    validCount,
    totalCount,
    sumPsi,
    avgPsi,
    avgMpa,
    sumDesignPsi,
    avgDesignPsi,
    ratioFcEspec,
    complies,
    complianceLabel,
    hasDesign,
  };
}

/**
 * Calcula los indicadores agregados del proyecto para cabeceras y tarjetas resumen
 */
export function calculateProjectKpis(tests: SclerometryTest[]): ProjectKpis {
  const total = tests.length;
  const cumple = tests.filter(t => t.status === 'CUMPLE').length;
  const dudoso = tests.filter(t => t.status === 'DUDOSO').length;
  const noCumple = tests.filter(t => t.status === 'NO_CUMPLE').length;
  const diagnostico = tests.filter(t => t.status === 'DIAGNOSTICO').length;
  const invalido = tests.filter(t => t.status === 'INVALIDO').length;

  const testsWithDesign = tests.filter(t => t.fcDesignMpa > 0 || (t.fcDesignPsi && t.fcDesignPsi > 0));
  const compliancePct = testsWithDesign.length > 0 ? Math.round((cumple / testsWithDesign.length) * 100) : 100;

  const validTests = tests.filter(t => t.status !== 'INVALIDO' && t.meanCorrected > 0);
  const avgR = validTests.length > 0 
    ? Number((validTests.reduce((acc, t) => acc + t.meanCorrected, 0) / validTests.length).toFixed(1)) 
    : 0;
  const avgFc = validTests.length > 0 
    ? Number((validTests.reduce((acc, t) => acc + t.estimatedFcMpa, 0) / validTests.length).toFixed(1)) 
    : 0;
  const avgFcPsi = validTests.length > 0 
    ? Math.round(validTests.reduce((acc, t) => acc + (t.estimatedFcPsi || 0), 0) / validTests.length)
    : 0;

  return {
    total,
    cumple,
    dudoso,
    noCumple,
    diagnostico,
    invalido,
    compliancePct,
    avgR,
    avgFc,
    avgFcPsi
  };
}
