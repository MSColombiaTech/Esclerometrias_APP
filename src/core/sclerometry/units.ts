/**
 * Conversión de unidades de esfuerzo y resistencia a la compresión.
 * Factores de conversión estándar internacional y de alta precisión:
 * 1 MPa = 145.0377377 PSI
 * 1 MPa = 10.197162 kgf/cm²
 * 1 kgf/cm² = 14.2233433 PSI
 */

export const PSI_PER_MPA = 145.0377377;
export const KGCM2_PER_MPA = 10.197162;
export const PSI_PER_KGCM2 = 14.2233433;

export function mpaToPsi(mpa: number): number {
  return Math.round(mpa * PSI_PER_MPA);
}

export function psiToMpa(psi: number): number {
  return Number((psi / PSI_PER_MPA).toFixed(2));
}

export function mpaToKgcm2(mpa: number): number {
  return Number((mpa * KGCM2_PER_MPA).toFixed(2));
}

export function kgcm2ToMpa(kgcm2: number): number {
  return Number((kgcm2 / KGCM2_PER_MPA).toFixed(2));
}

export function kgcm2ToPsi(kgcm2: number): number {
  return Math.round(kgcm2 * PSI_PER_KGCM2);
}
