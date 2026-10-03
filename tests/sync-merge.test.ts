/**
 * Reglas de fusion local <-> nube (src/utils/syncMerge.ts).
 * Ejecutar:  npm run test:sync   (node >= 22.6 con strip-types; sin dependencias)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeEntities, splitDemo } from '../src/utils/syncMerge.ts';

type Item = { id: string; updatedAt: number; deletedAt?: number | null; name: string };
const item = (id: string, updatedAt: number, name = id, deletedAt: number | null = null): Item => ({
  id,
  updatedAt,
  name,
  deletedAt,
});
const ids = (xs: Item[]) => xs.map((x) => x.id).sort();

test('solo local: se conserva y se sube (creado sin conexion)', () => {
  const { merged, toPush } = mergeEntities([item('a', 10)], []);
  assert.deepEqual(ids(merged), ['a']);
  assert.deepEqual(ids(toPush), ['a']);
});

test('solo en la nube: se baja y no se sube', () => {
  const { merged, toPush } = mergeEntities([], [item('a', 10)]);
  assert.deepEqual(ids(merged), ['a']);
  assert.equal(toPush.length, 0);
});

test('solo en la nube y borrado: se ignora', () => {
  const { merged, toPush } = mergeEntities([], [item('a', 10, 'a', 10)]);
  assert.equal(merged.length, 0);
  assert.equal(toPush.length, 0);
});

test('en ambos: gana la edicion mas reciente', () => {
  const remoteWins = mergeEntities([item('a', 10, 'local')], [item('a', 20, 'nube')]);
  assert.equal(remoteWins.merged[0].name, 'nube');
  assert.equal(remoteWins.toPush.length, 0);

  const localWins = mergeEntities([item('a', 30, 'local')], [item('a', 20, 'nube')]);
  assert.equal(localWins.merged[0].name, 'local');
  assert.deepEqual(ids(localWins.toPush), ['a']);
});

test('empate de updatedAt: se conserva lo local y no se vuelve a subir', () => {
  const { merged, toPush } = mergeEntities([item('a', 20, 'local')], [item('a', 20, 'nube')]);
  assert.equal(merged[0].name, 'local');
  assert.equal(toPush.length, 0);
});

test('borrado en la nube mas reciente o igual: se borra lo local', () => {
  const newer = mergeEntities([item('a', 10)], [item('a', 20, 'a', 20)]);
  assert.equal(newer.merged.length, 0);
  assert.equal(newer.toPush.length, 0);

  const equal = mergeEntities([item('a', 20)], [item('a', 20, 'a', 20)]);
  assert.equal(equal.merged.length, 0);
});

test('editado localmente DESPUES del borrado en la nube: resucita y se sube', () => {
  const { merged, toPush } = mergeEntities([item('a', 50, 'editado')], [item('a', 20, 'a', 20)]);
  assert.equal(merged[0].name, 'editado');
  assert.deepEqual(ids(toPush), ['a']);
});

test('mezcla de varios casos a la vez', () => {
  const local = [item('solo-local', 5), item('comun', 10), item('borrada-en-nube', 10)];
  const remote = [item('comun', 99, 'nube'), item('solo-nube', 7), item('borrada-en-nube', 30, 'x', 30)];
  const { merged, toPush } = mergeEntities(local, remote);
  assert.deepEqual(ids(merged), ['comun', 'solo-local', 'solo-nube']);
  assert.deepEqual(ids(toPush), ['solo-local']);
  assert.equal(merged.find((m) => m.id === 'comun')!.name, 'nube');
});

test('no modifica los arreglos de entrada', () => {
  const local = [item('a', 10)];
  const remote = [item('a', 20, 'nube')];
  mergeEntities(local, remote);
  assert.equal(local.length, 1);
  assert.equal(local[0].updatedAt, 10);
  assert.equal(remote[0].name, 'nube');
});

// ---------- datos de ejemplo (isDemo) ----------
type P = { id: string; isDemo?: boolean };
type T = { id: string; projectId: string; isDemo?: boolean };

test('splitDemo: los demo sin tocar no participan (ni sus ensayos)', () => {
  const projects: P[] = [{ id: 'demo', isDemo: true }, { id: 'real' }];
  const tests: T[] = [{ id: 't-demo', projectId: 'demo', isDemo: true }, { id: 't-real', projectId: 'real' }];
  const { realProjects, realTests } = splitDemo(projects, tests);
  assert.deepEqual(realProjects.map((p) => p.id), ['real']);
  assert.deepEqual(realTests.map((t) => t.id), ['t-real']);
});

test('splitDemo: un proyecto demo con un ensayo REAL cuenta como real (el usuario ya trabajo ahi)', () => {
  const projects: P[] = [{ id: 'demo', isDemo: true }];
  const tests: T[] = [{ id: 't-demo', projectId: 'demo', isDemo: true }, { id: 't-nuevo', projectId: 'demo' }];
  const { realProjects, realTests } = splitDemo(projects, tests);
  assert.deepEqual(realProjects.map((p) => p.id), ['demo']);
  assert.deepEqual(realTests.map((t) => t.id), ['t-nuevo'], 'el ensayo demo original sigue sin subirse');
});

test('splitDemo: un proyecto demo EDITADO (sin isDemo) es real', () => {
  const { realProjects } = splitDemo([{ id: 'demo', isDemo: false }, { id: 'otro' }] as P[], []);
  assert.deepEqual(realProjects.map((p) => p.id), ['demo', 'otro']);
});

test('un demo NO resucita un proyecto borrado desde otro equipo (escenario de la revision)', () => {
  // navegador nuevo: demo con updatedAt reciente; la nube tiene ese id borrado hace 3 dias
  const demo = { id: 'prj-bogota-01', isDemo: true, updatedAt: Date.now() - 86400000 };
  const tomb = { id: 'prj-bogota-01', updatedAt: Date.now() - 3 * 86400000, deletedAt: Date.now() - 3 * 86400000 };
  const { realProjects } = splitDemo([demo], []);
  const { merged, toPush } = mergeEntities(realProjects, [tomb]);
  assert.equal(merged.length, 0);
  assert.equal(toPush.length, 0);
});

test('tras crear un proyecto real, los demo NO se suben (escenario de la revision)', () => {
  const projects = [
    { id: 'prj-bogota-01', isDemo: true, updatedAt: 10 },
    { id: 'prj-girardot-02', isDemo: true, updatedAt: 10 },
    { id: 'prj-real', updatedAt: 20 },
  ];
  const { realProjects } = splitDemo(projects, []);
  const { toPush } = mergeEntities(realProjects, []);
  assert.deepEqual(toPush.map((p) => p.id), ['prj-real']);
});
