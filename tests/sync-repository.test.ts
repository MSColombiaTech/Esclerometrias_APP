/**
 * Pruebas de integracion del repositorio contra un PostgreSQL REAL (con las migraciones aplicadas).
 * Se omiten solas si no hay base configurada (SQL_HOST).
 *
 *   docker run -d --name escl-pg-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=escl -p 55432:5432 postgres:16-alpine
 *   export SQL_HOST=localhost SQL_PORT=55432 SQL_USER=postgres SQL_PASSWORD=test SQL_DB_NAME=escl
 *   npm run db:migrate && npm run test:db
 */
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql, like } from 'drizzle-orm';
import { db, createPool } from '../src/db/index.ts';
import { projects, sclerometryTests } from '../src/db/schema.ts';
import {
  upsertProject,
  softDeleteProject,
  getProjectsByUid,
  upsertTest,
  softDeleteTest,
  getTestsByUid,
  ParentProjectMissingError,
} from '../src/db/repository.ts';
import { parseProjectBody, parseTestBody, serializeProject, serializeTest, pgErrorCode } from '../src/db/payloads.ts';

const enabled = !!process.env.SQL_HOST;
const RUN = randomUUID().slice(0, 8);
const A = `test-${RUN}-A`;
const B = `test-${RUN}-B`;
const T0 = Date.now() - 10 * 60 * 1000;
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

const proj = (uid: string, id: string, over: Record<string, unknown> = {}) =>
  parseProjectBody({ id, name: `Obra ${id}`, ...over }, uid);
const tst = (uid: string, id: string, projectId: string, over: Record<string, unknown> = {}) =>
  parseTestBody({ id, projectId, elementTag: 'C-1', readings: [36, 37], ...over }, uid);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('repositorio de sincronizacion (PostgreSQL)', { skip: !enabled }, () => {
  after(async () => {
    await db.delete(sclerometryTests).where(like(sclerometryTests.userUid, `test-${RUN}-%`));
    await db.delete(projects).where(like(projects.userUid, `test-${RUN}-%`));
    await createPool().end();
  });

  test('esquema: clave primaria y foranea compuestas (user_uid, id)', async () => {
    const pk = await db.execute(sql`SELECT array_length(conkey, 1) AS n FROM pg_constraint WHERE contype = 'p' AND conrelid = 'projects'::regclass`);
    assert.equal(Number(pk.rows[0].n), 2);
    const pkT = await db.execute(sql`SELECT array_length(conkey, 1) AS n FROM pg_constraint WHERE contype = 'p' AND conrelid = 'sclerometry_tests'::regclass`);
    assert.equal(Number(pkT.rows[0].n), 2);
    const fk = await db.execute(sql`SELECT array_length(conkey, 1) AS n FROM pg_constraint WHERE conname = 'sclerometry_tests_project_fk'`);
    assert.equal(Number(fk.rows[0].n), 2);
    const nullable = await db.execute(sql`SELECT table_name, is_nullable FROM information_schema.columns WHERE column_name = 'updated_at' AND table_name IN ('projects', 'sclerometry_tests')`);
    assert.ok(nullable.rows.every((r: any) => r.is_nullable === 'NO'), 'updated_at obligatorio (con NULL el last-write-wins nunca se cumple)');
  });

  test('dos usuarios con el MISMO id (p. ej. el proyecto demo) no se pisan', async () => {
    await upsertProject(proj(A, 'prj-bogota-01', { name: 'Obra de A', updatedAt: T0 }));
    await upsertProject(proj(B, 'prj-bogota-01', { name: 'Obra de B', updatedAt: T0 }));
    const a = (await getProjectsByUid(A)).filter((p) => p.id === 'prj-bogota-01');
    const b = (await getProjectsByUid(B)).filter((p) => p.id === 'prj-bogota-01');
    assert.equal(a.length, 1);
    assert.equal(a[0].name, 'Obra de A');
    assert.equal(b.length, 1);
    assert.equal(b[0].name, 'Obra de B');
  });

  test('last-write-wins: una escritura vieja se ignora y devuelve la version del servidor', async () => {
    await upsertProject(proj(A, 'p-lww', { name: 'v2', updatedAt: T0 + 2000 }));
    const stale = await upsertProject(proj(A, 'p-lww', { name: 'v1', updatedAt: T0 + 1000 }));
    assert.equal(stale.applied, false);
    assert.equal(stale.project.name, 'v2');
    const newer = await upsertProject(proj(A, 'p-lww', { name: 'v3', updatedAt: T0 + 3000 }));
    assert.equal(newer.applied, true);
    assert.equal(newer.project.name, 'v3');
    // reintento con el mismo updatedAt (red inestable): idempotente, se aplica
    const retry = await upsertProject(proj(A, 'p-lww', { name: 'v3', updatedAt: T0 + 3000 }));
    assert.equal(retry.applied, true);
  });

  test('foto y GPS del proyecto hacen ida y vuelta', async () => {
    const gps = { lat: 4.7079, lng: -74.2303, accuracy: 13, timestamp: T0 };
    await upsertProject(proj(A, 'p-geo', { photoUrl: PHOTO, gpsLocation: gps }));
    const row = (await getProjectsByUid(A)).find((p) => p.id === 'p-geo')!;
    const out: any = serializeProject(row);
    assert.equal(out.photoUrl, PHOTO);
    assert.deepEqual(out.gpsLocation, gps);
  });

  test('un ensayo no puede colgar del proyecto de OTRO usuario (ni de uno inexistente)', async () => {
    await upsertProject(proj(A, 'p-owner'));
    await assert.rejects(() => upsertTest(tst(B, 't-intruso', 'p-owner')), ParentProjectMissingError);
    await assert.rejects(() => upsertTest(tst(A, 't-huerfano', 'no-existe')), ParentProjectMissingError);
    assert.ok(!(await getTestsByUid(B, { since: new Date(0) })).some((t) => t.id === 't-intruso'));
  });

  test('la FK compuesta tambien lo impide a nivel de base de datos (defensa en profundidad, 23503)', async () => {
    await upsertProject(proj(A, 'p-fk'));
    await assert.rejects(
      () => db.insert(sclerometryTests).values({ ...tst(B, 't-fk', 'p-fk'), serverUpdatedAt: new Date() }),
      (e: unknown) => pgErrorCode(e) === '23503',
    );
  });

  test("ensayo en modo diagnostico (f'c de diseno = 0) se guarda como 0", async () => {
    await upsertProject(proj(A, 'p-diag'));
    const { test: saved } = await upsertTest(tst(A, 't-diag', 'p-diag', { fcDesignMpa: 0, fcDesignPsi: 0 }));
    assert.equal(saved.fcDesignMpa, 0);
    assert.equal(saved.fcDesignPsi, 0);
  });

  test('borrado logico: tombstone, cascada a ensayos, contenido conservado pero no enviado, idempotente', async () => {
    await upsertProject(proj(A, 'p-del', { photoUrl: PHOTO }));
    await upsertTest(tst(A, 't-del-1', 'p-del', { photos: [{ id: 'f', dataUrl: PHOTO }] }));
    await upsertTest(tst(A, 't-del-2', 'p-del'));

    const deleted = await softDeleteProject('p-del', A);
    assert.ok(deleted?.deletedAt);
    assert.equal(deleted?.photoUrl, PHOTO, 'la foto se conserva en la base (por si se resucita)...');
    assert.equal((serializeProject(deleted!) as any).photoUrl, null, '...pero no se reenvia en un borrado');

    assert.ok(!(await getProjectsByUid(A)).some((p) => p.id === 'p-del'), 'no aparece en la lista normal');
    assert.ok(!(await getTestsByUid(A)).some((t) => t.projectId === 'p-del'), 'sus ensayos tampoco');

    const tomb = (await getProjectsByUid(A, { since: new Date(0) })).find((p) => p.id === 'p-del');
    assert.ok(tomb?.deletedAt, 'con since llega el tombstone para que otros dispositivos lo apliquen');
    const t1 = (await getTestsByUid(A, { since: new Date(0) })).find((t) => t.id === 't-del-1');
    assert.ok(t1?.deletedAt);
    assert.equal((t1?.photos as unknown[]).length, 1, 'las fotos del ensayo se conservan en la base...');
    assert.deepEqual(serializeTest(t1!).photos, [], '...pero no se reenvian');

    assert.equal(await softDeleteProject('p-del', A), undefined, 'borrar dos veces no falla ni cambia nada');
  });

  test('otro usuario no puede borrar mi proyecto ni mi ensayo', async () => {
    await upsertProject(proj(A, 'p-mine'));
    await upsertTest(tst(A, 't-mine', 'p-mine'));
    assert.equal(await softDeleteProject('p-mine', B), undefined);
    assert.equal(await softDeleteTest('t-mine', B), undefined);
    assert.ok((await getProjectsByUid(A)).some((p) => p.id === 'p-mine'));
    assert.ok((await getTestsByUid(A)).some((t) => t.id === 't-mine'));
  });

  test('borrar un ensayo suelto: sale de la lista normal y llega como tombstone', async () => {
    await upsertProject(proj(A, 'p-t1'));
    await upsertTest(tst(A, 't-solo', 'p-t1'));
    assert.ok(await softDeleteTest('t-solo', A));
    assert.ok(!(await getTestsByUid(A)).some((t) => t.id === 't-solo'));
    assert.ok((await getTestsByUid(A, { since: new Date(0) })).find((t) => t.id === 't-solo')?.deletedAt);
  });

  test('una edicion VIEJA no resucita un borrado; una NUEVA si', async () => {
    await upsertProject(proj(A, 'p-res', { updatedAt: T0 }));
    await softDeleteProject('p-res', A); // updatedAt del borrado = ahora

    const old = await upsertProject(proj(A, 'p-res', { name: 'vieja', updatedAt: T0 + 1000 }));
    assert.equal(old.applied, false);
    assert.ok(old.project.deletedAt);

    const fresh = await upsertProject(proj(A, 'p-res', { name: 'nueva', updatedAt: Date.now() + 1000 }));
    assert.equal(fresh.applied, true);
    assert.equal(fresh.project.deletedAt, null);
    assert.ok((await getProjectsByUid(A)).some((p) => p.id === 'p-res'));
  });

  test('un borrado SIEMPRE supera a la version guardada: un reloj adelantado no lo deshace', async () => {
    const ahead = Date.now() + 4 * 60 * 1000; // dispositivo con el reloj 4 min adelantado
    await upsertProject(proj(A, 'p-skew', { updatedAt: ahead }));
    await softDeleteProject('p-skew', A); // otro dispositivo borra "ahora"
    // el dispositivo adelantado vuelve a sincronizar su copia SIN editarla
    const again = await upsertProject(proj(A, 'p-skew', { updatedAt: ahead }));
    assert.equal(again.applied, false, 'el tombstone es mas reciente que cualquier version que el servidor tenia');
    assert.ok(again.project.deletedAt);
  });

  test('borrar por POST (deletedAt) cae en cascada; resucitar revive solo los ensayos de ESA cascada', async () => {
    await upsertProject(proj(A, 'p-casc', { updatedAt: T0 }));
    await upsertTest(tst(A, 't-c1', 'p-casc', { updatedAt: T0 }));
    await upsertTest(tst(A, 't-c2', 'p-casc', { updatedAt: T0 }));
    await upsertTest(tst(A, 't-c3', 'p-casc', { updatedAt: T0 }));
    await softDeleteTest('t-c3', A); // borrado aparte, antes

    const del = await upsertProject(proj(A, 'p-casc', { updatedAt: Date.now() + 1000, deletedAt: Date.now() }));
    assert.equal(del.applied, true);
    const afterDelete = await getTestsByUid(A, { since: new Date(0) });
    for (const id of ['t-c1', 't-c2', 't-c3']) {
      assert.ok(afterDelete.find((t) => t.id === id)?.deletedAt, `${id} debe quedar borrado`);
    }
    assert.ok(!(await getTestsByUid(A)).some((t) => t.projectId === 'p-casc'));

    const back = await upsertProject(proj(A, 'p-casc', { updatedAt: Date.now() + 2000 }));
    assert.equal(back.applied, true);
    assert.equal(back.project.deletedAt, null);
    const live = (await getTestsByUid(A)).filter((t) => t.projectId === 'p-casc').map((t) => t.id).sort();
    assert.deepEqual(live, ['t-c1', 't-c2'], 't-c3 se borro aparte y NO debe volver');
  });

  test('un SEGUNDO tombstone por POST no re-sella deletedAt: resucitar sigue reviviendo los ensayos', async () => {
    await upsertProject(proj(A, 'p-doble', { updatedAt: T0 }));
    await upsertTest(tst(A, 't-d1', 'p-doble', { updatedAt: T0 }));
    await softDeleteProject('p-doble', A); // dispositivo 1: DELETE
    const second = await upsertProject(proj(A, 'p-doble', { updatedAt: Date.now() + 1000, deletedAt: Date.now() + 500 }));
    assert.equal(second.applied, true); // dispositivo 2 (offline) manda su tombstone por POST
    const first = (await getProjectsByUid(A, { since: new Date(0) })).find((p) => p.id === 'p-doble')!;
    assert.ok(first.deletedAt);

    const back = await upsertProject(proj(A, 'p-doble', { updatedAt: Date.now() + 2000 }));
    assert.equal(back.applied, true);
    const live = (await getTestsByUid(A)).filter((t) => t.projectId === 'p-doble').map((t) => t.id);
    assert.deepEqual(live, ['t-d1'], 'el ensayo debe volver tras resucitar');
  });

  test('resucitar con el reloj del cliente adelantado NO bloquea ediciones posteriores de los ensayos', async () => {
    const ahead = Date.now() + 4 * 60 * 1000;
    await upsertProject(proj(A, 'p-rev', { updatedAt: T0 }));
    await upsertTest(tst(A, 't-rev', 'p-rev', { updatedAt: T0 }));
    await softDeleteProject('p-rev', A);
    await upsertProject(proj(A, 'p-rev', { updatedAt: ahead })); // resucita con reloj +4 min
    const edit = await upsertTest(tst(A, 't-rev', 'p-rev', { elementTag: 'C-editado', updatedAt: Date.now() + 1000 }));
    assert.equal(edit.applied, true, 'el ensayo revivido usa la hora del servidor, no la del proyecto');
    assert.equal(edit.test.elementTag, 'C-editado');
  });

  test('?since= devuelve solo lo escrito despues del cursor', async () => {
    await upsertProject(proj(A, 'p-s1'));
    await sleep(25);
    const cursor = new Date();
    await sleep(25);
    await upsertProject(proj(A, 'p-s2'));
    const changed = await getProjectsByUid(A, { since: cursor });
    assert.deepEqual(changed.map((p) => p.id), ['p-s2']);
  });
});
