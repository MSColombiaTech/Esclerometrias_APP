// Validacion de lo que llega a la API y forma de lo que sale. Funciones puras (sin acceso a la
// base de datos) para poder probarlas aparte. El contrato JSON es el que ya usa la web:
//   proyecto -> { ..., photoUrl, gpsLocation: { lat, lng, accuracy?, timestamp } | null, deletedAt }
import type { projects, sclerometryTests } from './schema.ts';

type ProjectRow = typeof projects.$inferSelect;
type TestRow = typeof sclerometryTests.$inferSelect;

export class PayloadError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PayloadError';
    this.status = status;
  }
}

/** Un reloj de cliente adelantado no debe ganar para siempre todos los conflictos. */
export const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
/** ~2.2 MB binarios en base64; una foto de 1000 px JPEG ronda los 100-200 KB. */
export const MAX_PHOTO_CHARS = 3_000_000;
export const MAX_TEST_PHOTOS = 30;
export const MAX_READINGS = 200;
const MAX_ID_LENGTH = 100;

/**
 * Codigo SQLSTATE de un error de PostgreSQL. Drizzle y nuestro repositorio envuelven el error
 * original en `cause` (a veces mas de un nivel), asi que se recorre la cadena.
 */
export function pgErrorCode(err: unknown): string | undefined {
  let e: any = err;
  for (let depth = 0; e && depth < 6; depth++) {
    if (typeof e.code === 'string' && /^[0-9A-Z]{5}$/.test(e.code)) return e.code;
    e = e.cause;
  }
  return undefined;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const int = (v: unknown, fallback: number): number => Math.round(num(v, fallback));

/** Acepta milisegundos (numero o texto numerico) o ISO-8601. Invalido o <= 0 -> `now`. Futuro lejano -> recortado. */
export function parseClientDate(value: unknown, now: Date = new Date()): Date {
  let ms: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    ms = value;
  } else if (typeof value === 'string' && value.trim() !== '') {
    ms = /^\d+$/.test(value.trim()) ? Number(value.trim()) : Date.parse(value);
  }
  // Un instante <= 0 o fuera del rango de Date no es una edicion real: se usa la hora del servidor
  // (un valor enorme produciria una fecha invalida y un 500 al serializarla).
  if (ms === null || !Number.isFinite(ms) || ms <= 0 || Number.isNaN(new Date(ms).getTime())) return now;
  const max = now.getTime() + MAX_FUTURE_SKEW_MS;
  return new Date(Math.min(ms, max));
}

/** `?since=` : ms o ISO. Ausente -> undefined. `since=0` es valido (todo el historial). */
export function parseSince(value: unknown): Date | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') throw new PayloadError('Invalid "since" parameter');
  const ms = /^\d+$/.test(value.trim()) ? Number(value.trim()) : Date.parse(value);
  if (Number.isNaN(ms)) throw new PayloadError('Invalid "since" parameter');
  return new Date(ms);
}

function parsePhotoUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !value.startsWith('data:image/')) {
    throw new PayloadError('photoUrl must be an image data URL');
  }
  if (value.length > MAX_PHOTO_CHARS) throw new PayloadError('photoUrl is too large', 413);
  return value;
}

function parseGps(value: unknown) {
  const empty = { gpsLat: null, gpsLng: null, gpsAccuracy: null, gpsTimestamp: null };
  if (value === undefined || value === null) return empty;
  if (typeof value !== 'object') throw new PayloadError('gpsLocation must be an object');
  const g = value as Record<string, unknown>;
  const lat = g.lat;
  const lng = g.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new PayloadError('gpsLocation needs numeric lat and lng');
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new PayloadError('gpsLocation is out of range');
  }
  return {
    gpsLat: lat,
    gpsLng: lng,
    gpsAccuracy: typeof g.accuracy === 'number' && Number.isFinite(g.accuracy) && g.accuracy >= 0 ? g.accuracy : null,
    gpsTimestamp: typeof g.timestamp === 'number' && Number.isFinite(g.timestamp) ? Math.round(g.timestamp) : null,
  };
}

function parseId(value: unknown, label: string): string {
  // No se normaliza: si el servidor recortara espacios, el id local y el del servidor diferirian y
  // el elemento se duplicaria en cada sincronizacion. Mejor rechazarlo.
  const id = str(value);
  if (!id.trim()) throw new PayloadError(`${label} is required`);
  if (id !== id.trim()) throw new PayloadError(`${label} must not have leading or trailing spaces`);
  if (id.length > MAX_ID_LENGTH) throw new PayloadError(`${label} is too long`);
  return id;
}

// -------------------------------------------------------------
// ENTRADA
// -------------------------------------------------------------
export function parseProjectBody(body: unknown, userUid: string, userId?: number | null, now: Date = new Date()) {
  if (!body || typeof body !== 'object') throw new PayloadError('Project payload is required');
  const b = body as Record<string, unknown>;
  const id = parseId(b.id, 'Project ID');
  const name = str(b.name).trim();
  if (!name) throw new PayloadError('Project Name is required');

  return {
    id,
    userId: userId ?? null,
    userUid,
    code: str(b.code),
    name,
    client: str(b.client),
    location: str(b.location),
    municipality: str(b.municipality) || 'Bogotá D.C.',
    department: str(b.department) || 'Cundinamarca',
    contractor: str(b.contractor),
    supervision: str(b.supervision),
    engineerInCharge: str(b.engineerInCharge),
    licenseNumber: str(b.licenseNumber),
    defaultHammerModel: str(b.defaultHammerModel) || 'Schmidt Tipo N',
    defaultHammerSerial: str(b.defaultHammerSerial),
    defaultCurve: str(b.defaultCurve) || 'PROCEQ_N_STANDARD',
    notes: str(b.notes),
    photoUrl: parsePhotoUrl(b.photoUrl),
    ...parseGps(b.gpsLocation),
    createdAt: parseClientDate(b.createdAt, now),
    updatedAt: parseClientDate(b.updatedAt, now),
    deletedAt: b.deletedAt ? parseClientDate(b.deletedAt, now) : null,
  };
}

function parsePhotos(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new PayloadError('photos must be an array');
  if (value.length > MAX_TEST_PHOTOS) throw new PayloadError(`At most ${MAX_TEST_PHOTOS} photos per test`);
  const kept: unknown[] = [];
  for (const p of value) {
    const dataUrl = p && typeof p === 'object' ? (p as Record<string, unknown>).dataUrl : undefined;
    // Fotos "ligeras": cuando el almacenamiento local se llena, la web conserva la foto solo en
    // IndexedDB y deja dataUrl vacio. No hay imagen que guardar: se omiten en vez de rechazar el
    // ensayo entero (si no, ese ensayo no se sincronizaria nunca).
    if (dataUrl === undefined || dataUrl === null || dataUrl === '') continue;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      throw new PayloadError('Each photo needs an image dataUrl');
    }
    if (dataUrl.length > MAX_PHOTO_CHARS) throw new PayloadError('A photo is too large', 413);
    kept.push(p);
  }
  return kept;
}

function parseReadings(value: unknown): number[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_READINGS || !value.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new PayloadError('readings must be an array of numbers');
  }
  return value as number[];
}

export function parseTestBody(body: unknown, userUid: string, now: Date = new Date()) {
  if (!body || typeof body !== 'object') throw new PayloadError('Test payload is required');
  const t = body as Record<string, unknown>;
  const id = parseId(t.id, 'Test ID');
  const projectId = parseId(t.projectId, 'Project ID');
  const elementTag = str(t.elementTag).trim();
  if (!elementTag) throw new PayloadError('Element Tag is required');

  return {
    id,
    projectId,
    userUid,
    elementTag,
    elementType: str(t.elementType) || 'Otro',
    levelAxis: str(t.levelAxis),
    // OJO: 0 es un valor valido (modo diagnostico, sin f'c de diseno); por eso `num`, no `||`.
    fcDesignMpa: num(t.fcDesignMpa, 21),
    fcDesignPsi: num(t.fcDesignPsi, 3000),
    concreteAgeDays: int(t.concreteAgeDays, 28),
    hammerModel: str(t.hammerModel) || 'Schmidt Tipo N',
    hammerSerial: str(t.hammerSerial),
    impactAngle: int(t.impactAngle, 0),
    surfaceCondition: str(t.surfaceCondition) || 'Pulido con piedra Carborundum',
    carbonationDepthMm: num(t.carbonationDepthMm, 0),
    curveModel: str(t.curveModel) || 'PROCEQ_N_STANDARD',
    customCurveParams: t.customCurveParams && typeof t.customCurveParams === 'object' ? t.customCurveParams : null,
    readings: parseReadings(t.readings),
    excludedIndices: Array.isArray(t.excludedIndices) ? t.excludedIndices : [],
    meanRaw: num(t.meanRaw, 0),
    correctionAngle: num(t.correctionAngle, 0),
    meanCorrected: num(t.meanCorrected, 0),
    stdDev: num(t.stdDev, 0),
    cov: num(t.cov, 0),
    estimatedFcMpa: num(t.estimatedFcMpa, 0),
    estimatedFcKgcm2: num(t.estimatedFcKgcm2, 0),
    estimatedFcPsi: num(t.estimatedFcPsi, 0),
    complianceRatio: num(t.complianceRatio, 0),
    status: str(t.status) || 'DIAGNOSTICO',
    statusNotes: str(t.statusNotes),
    photos: parsePhotos(t.photos),
    notes: str(t.notes),
    operatorName: str(t.operatorName),
    createdAt: parseClientDate(t.createdAt, now),
    updatedAt: parseClientDate(t.updatedAt, now),
    deletedAt: t.deletedAt ? parseClientDate(t.deletedAt, now) : null,
  };
}

// -------------------------------------------------------------
// SALIDA
// -------------------------------------------------------------
export function serializeProject(p: ProjectRow) {
  const { userId: _userId, userUid: _userUid, gpsLat, gpsLng, gpsAccuracy, gpsTimestamp, ...rest } = p;
  return {
    ...rest,
    // Un proyecto borrado conserva su foto en la base (por si se resucita) pero no se reenvia.
    photoUrl: p.deletedAt ? null : p.photoUrl,
    gpsLocation:
      gpsLat != null && gpsLng != null
        ? { lat: gpsLat, lng: gpsLng, accuracy: gpsAccuracy ?? undefined, timestamp: gpsTimestamp ?? 0 }
        : null,
  };
}

export function serializeTest(t: TestRow) {
  const { userUid: _userUid, ...rest } = t;
  // Igual que con los proyectos: las fotos de un ensayo borrado no se reenvian.
  return t.deletedAt ? { ...rest, photos: [] } : rest;
}
