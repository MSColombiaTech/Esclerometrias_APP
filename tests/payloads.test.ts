/**
 * Validacion y serializacion de la API (src/db/payloads.ts). Sin base de datos.
 * Ejecutar:  npm run test:sync
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PHOTO_CHARS,
  PayloadError,
  parseClientDate,
  parseProjectBody,
  parseSince,
  parseTestBody,
  serializeProject,
  serializeTest,
} from '../src/db/payloads.ts';

const NOW = new Date('2026-10-02T12:00:00.000Z');
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

const throwsPayload = (fn: () => unknown, status?: number) =>
  assert.throws(fn, (e: unknown) => e instanceof PayloadError && (status === undefined || e.status === status));

test('parseClientDate: ms, ISO, texto numerico; invalido -> ahora', () => {
  assert.equal(parseClientDate(1790000000000, NOW).getTime(), 1790000000000);
  assert.equal(parseClientDate('2026-10-01T00:00:00.000Z', NOW).getTime(), Date.parse('2026-10-01T00:00:00.000Z'));
  assert.equal(parseClientDate('1790000000000', NOW).getTime(), 1790000000000);
  assert.equal(parseClientDate('no es fecha', NOW).getTime(), NOW.getTime());
  assert.equal(parseClientDate(undefined, NOW).getTime(), NOW.getTime());
});

test('parseClientDate: un reloj adelantado se recorta a +5 min', () => {
  const far = NOW.getTime() + 24 * 3600 * 1000;
  assert.equal(parseClientDate(far, NOW).getTime(), NOW.getTime() + 5 * 60 * 1000);
});

test('parseSince: ausente, 0 valido, ISO, invalido', () => {
  assert.equal(parseSince(undefined), undefined);
  assert.equal(parseSince(''), undefined);
  assert.equal(parseSince('0')!.getTime(), 0);
  assert.equal(parseSince('2026-10-01T00:00:00.000Z')!.getTime(), Date.parse('2026-10-01T00:00:00.000Z'));
  throwsPayload(() => parseSince('mañana'), 400);
  throwsPayload(() => parseSince(['1', '2']), 400);
});

test('proyecto: exige id y nombre', () => {
  throwsPayload(() => parseProjectBody(null, 'u1'), 400);
  throwsPayload(() => parseProjectBody({ name: 'x' }, 'u1'), 400);
  throwsPayload(() => parseProjectBody({ id: 'p1', name: '   ' }, 'u1'), 400);
  throwsPayload(() => parseProjectBody({ id: 'x'.repeat(101), name: 'x' }, 'u1'), 400);
});

test('proyecto: valores por defecto y datos del usuario', () => {
  const p = parseProjectBody({ id: 'p1', name: 'Obra' }, 'u1', 7, NOW);
  assert.equal(p.userUid, 'u1');
  assert.equal(p.userId, 7);
  assert.equal(p.municipality, 'Bogotá D.C.');
  assert.equal(p.department, 'Cundinamarca');
  assert.equal(p.photoUrl, null);
  assert.equal(p.gpsLat, null);
  assert.equal(p.deletedAt, null);
  assert.equal(p.updatedAt.getTime(), NOW.getTime());
});

test('proyecto: foto y GPS', () => {
  const p = parseProjectBody(
    {
      id: 'p1',
      name: 'Obra',
      photoUrl: PHOTO,
      gpsLocation: { lat: 4.7079, lng: -74.2303, accuracy: 13, timestamp: 1790000000000 },
    },
    'u1',
    null,
    NOW,
  );
  assert.equal(p.photoUrl, PHOTO);
  assert.equal(p.gpsLat, 4.7079);
  assert.equal(p.gpsLng, -74.2303);
  assert.equal(p.gpsAccuracy, 13);
  assert.equal(p.gpsTimestamp, 1790000000000);
});

test('proyecto: rechaza foto no imagen, foto enorme y GPS invalido', () => {
  throwsPayload(() => parseProjectBody({ id: 'p', name: 'n', photoUrl: 'http://x/y.jpg' }, 'u'), 400);
  throwsPayload(() => parseProjectBody({ id: 'p', name: 'n', photoUrl: 'data:image/jpeg;base64,' + 'A'.repeat(MAX_PHOTO_CHARS) }, 'u'), 413);
  throwsPayload(() => parseProjectBody({ id: 'p', name: 'n', gpsLocation: { lat: 91, lng: 0 } }, 'u'), 400);
  throwsPayload(() => parseProjectBody({ id: 'p', name: 'n', gpsLocation: { lat: 0, lng: 181 } }, 'u'), 400);
  throwsPayload(() => parseProjectBody({ id: 'p', name: 'n', gpsLocation: { lat: 'x', lng: 0 } }, 'u'), 400);
});

test('proyecto: deletedAt convierte la escritura en borrado', () => {
  const p = parseProjectBody({ id: 'p', name: 'n', deletedAt: 1790000000000 }, 'u', null, NOW);
  assert.equal(p.deletedAt!.getTime(), 1790000000000);
});

test('ensayo: f\'c de diseno 0 (modo diagnostico) NO se reemplaza por el valor por defecto', () => {
  const t = parseTestBody({ id: 't1', projectId: 'p1', elementTag: 'C-1', fcDesignMpa: 0, fcDesignPsi: 0 }, 'u1', NOW);
  assert.equal(t.fcDesignMpa, 0);
  assert.equal(t.fcDesignPsi, 0);
  const d = parseTestBody({ id: 't1', projectId: 'p1', elementTag: 'C-1' }, 'u1', NOW);
  assert.equal(d.fcDesignMpa, 21);
});

test('ensayo: exige id, proyecto y codigo de elemento', () => {
  throwsPayload(() => parseTestBody({ projectId: 'p', elementTag: 'x' }, 'u'), 400);
  throwsPayload(() => parseTestBody({ id: 't', elementTag: 'x' }, 'u'), 400);
  throwsPayload(() => parseTestBody({ id: 't', projectId: 'p' }, 'u'), 400);
});

test('ensayo: lecturas y fotos validadas', () => {
  throwsPayload(() => parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', readings: [36, 'x'] }, 'u'), 400);
  throwsPayload(() => parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', readings: Array(201).fill(30) }, 'u'), 400);
  assert.equal(parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', readings: Array(60).fill(30) }, 'u').readings.length, 60);
  throwsPayload(() => parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', photos: [{ dataUrl: 'nope' }] }, 'u'), 400);
  throwsPayload(() => parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', photos: Array(31).fill({ dataUrl: PHOTO }) }, 'u'), 400);
  const ok = parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', readings: [36, 37], photos: [{ id: 'f', dataUrl: PHOTO }] }, 'u', NOW);
  assert.deepEqual(ok.readings, [36, 37]);
  assert.equal(ok.photos.length, 1);
});

test('ensayo: fotos "ligeras" (dataUrl vacio) se omiten en vez de rechazar el ensayo', () => {
  const t = parseTestBody(
    { id: 't', projectId: 'p', elementTag: 'x', photos: [{ id: 'a', dataUrl: '' }, { id: 'b', dataUrl: PHOTO }, { id: 'c' }] },
    'u',
    NOW,
  );
  assert.equal(t.photos.length, 1);
  assert.equal((t.photos[0] as any).id, 'b');
});

test('ids: no se recortan espacios (se rechazan) y no pueden estar vacios', () => {
  throwsPayload(() => parseProjectBody({ id: ' p1', name: 'n' }, 'u'), 400);
  throwsPayload(() => parseProjectBody({ id: 'p1 ', name: 'n' }, 'u'), 400);
  throwsPayload(() => parseTestBody({ id: 't ', projectId: 'p', elementTag: 'x' }, 'u'), 400);
  assert.equal(parseProjectBody({ id: 'p1', name: 'n' }, 'u', null, NOW).id, 'p1');
});

test('fechas: negativas, cero o fuera de rango se tratan como "ahora" (no provocan un 500)', () => {
  assert.equal(parseClientDate(-5, NOW).getTime(), NOW.getTime());
  assert.equal(parseClientDate(0, NOW).getTime(), NOW.getTime());
  assert.equal(parseClientDate(-1e20, NOW).getTime(), NOW.getTime());
  assert.equal(parseClientDate(1e20, NOW).getTime(), NOW.getTime());
  const p = parseProjectBody({ id: 'p', name: 'n', updatedAt: -1e20 }, 'u', null, NOW);
  assert.equal(p.updatedAt.toISOString(), NOW.toISOString());
});

test('serializacion: las filas borradas no reenvian su contenido pesado', () => {
  const p: any = serializeProject({ id: 'p', userId: null, userUid: 'u', name: 'n', photoUrl: PHOTO, deletedAt: new Date(), gpsLat: null, gpsLng: null, gpsAccuracy: null, gpsTimestamp: null } as any);
  assert.equal(p.photoUrl, null);
  const live: any = serializeProject({ id: 'p', userId: null, userUid: 'u', name: 'n', photoUrl: PHOTO, deletedAt: null, gpsLat: null, gpsLng: null, gpsAccuracy: null, gpsTimestamp: null } as any);
  assert.equal(live.photoUrl, PHOTO);
  const t: any = serializeTest({ id: 't', userUid: 'u', photos: [{ dataUrl: PHOTO }], deletedAt: new Date() } as any);
  assert.deepEqual(t.photos, []);
  const tl: any = serializeTest({ id: 't', userUid: 'u', photos: [{ dataUrl: PHOTO }], deletedAt: null } as any);
  assert.equal(tl.photos.length, 1);
});

test('ensayo: enteros redondeados', () => {
  const t = parseTestBody({ id: 't', projectId: 'p', elementTag: 'x', impactAngle: -89.6, concreteAgeDays: 27.5 }, 'u', NOW);
  assert.equal(t.impactAngle, -90);
  assert.equal(t.concreteAgeDays, 28);
});

test('serializeProject: GPS como objeto y sin datos internos', () => {
  const row: any = { id: 'p', userId: 3, userUid: 'u1', name: 'n', gpsLat: 4.7, gpsLng: -74.2, gpsAccuracy: 12, gpsTimestamp: 99, photoUrl: PHOTO, deletedAt: null };
  const out: any = serializeProject(row);
  assert.deepEqual(out.gpsLocation, { lat: 4.7, lng: -74.2, accuracy: 12, timestamp: 99 });
  assert.equal(out.userUid, undefined);
  assert.equal(out.userId, undefined);
  assert.equal(out.gpsLat, undefined);
  assert.equal(out.photoUrl, PHOTO);
});

test('serializeProject: sin GPS -> gpsLocation null; serializeTest oculta userUid', () => {
  const out: any = serializeProject({ id: 'p', userId: null, userUid: 'u1', name: 'n', gpsLat: null, gpsLng: null, gpsAccuracy: null, gpsTimestamp: null } as any);
  assert.equal(out.gpsLocation, null);
  const t: any = serializeTest({ id: 't', userUid: 'u1', elementTag: 'x' } as any);
  assert.equal(t.userUid, undefined);
  assert.equal(t.elementTag, 'x');
});
