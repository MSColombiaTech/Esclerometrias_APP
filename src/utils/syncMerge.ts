// Fusion de datos locales con los de la nube (proyectos y ensayos). Funcion pura y sin
// dependencias, para poder probarla aparte. La app nativa implementa las mismas reglas.
//
// Reglas (last-write-wins por `updatedAt`, hora del cliente que edito):
//   solo local                -> se conserva y se SUBE (creado sin conexion / nunca sincronizado)
//   solo en la nube           -> se baja (si esta borrado, se ignora)
//   en ambos, nube borrada    -> si la nube es igual de reciente o mas: se borra el local;
//                                si el local se edito DESPUES del borrado: gana el local y se sube
//   en ambos, ninguno borrado -> gana el mas reciente; empate -> lo local, sin subir (mismo updatedAt
//                                es la misma edicion; lo local puede traer fotos que solo existen aqui)
//
// Limitacion conocida: un borrado hecho localmente SIN conexion no se recuerda; si la nube sigue
// teniendo la fila, reaparece. Para evitarlo haria falta una cola de borrados pendientes.

export interface Syncable {
  id: string;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface MergeResult<T extends Syncable> {
  /** Estado final vivo (sin borrados) que debe quedar guardado localmente. */
  merged: T[];
  /** Elementos cuya version local es la ganadora y hay que enviar a la nube. */
  toPush: T[];
}

export function mergeEntities<T extends Syncable>(local: T[], remote: T[]): MergeResult<T> {
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const localById = new Map(local.map((l) => [l.id, l]));
  const merged: T[] = [];
  const toPush: T[] = [];

  for (const l of local) {
    const r = remoteById.get(l.id);
    if (!r) {
      merged.push(l);
      toPush.push(l);
      continue;
    }
    if (r.deletedAt) {
      if (l.updatedAt > r.updatedAt) {
        merged.push(l); // se edito despues del borrado: resucita
        toPush.push(l);
      }
      continue; // borrado vigente: no se conserva
    }
    if (l.updatedAt > r.updatedAt) {
      merged.push(l);
      toPush.push(l);
    } else if (l.updatedAt === r.updatedAt) {
      merged.push(l); // misma edicion: se conserva lo local (puede tener fotos que la nube no guarda)
    } else {
      merged.push(r);
    }
  }

  for (const r of remote) {
    if (localById.has(r.id) || r.deletedAt) continue;
    merged.push(r);
  }

  return { merged, toPush };
}

/**
 * Separa los datos DE EJEMPLO sin editar (isDemo) de los reales. Un proyecto demo cuenta como real si
 * algun ensayo real cuelga de el (el usuario ya trabajo ahi); los ensayos de un demo sin tocar se van con el.
 */
export function splitDemo<P extends { id: string; isDemo?: boolean }, T extends { projectId: string; isDemo?: boolean }>(
  projects: P[],
  tests: T[],
): { realProjects: P[]; realTests: T[] } {
  const touchedProjectIds = new Set(tests.filter((t) => !t.isDemo).map((t) => t.projectId));
  const demoOnlyProjectIds = new Set(
    projects.filter((p) => p.isDemo && !touchedProjectIds.has(p.id)).map((p) => p.id),
  );
  return {
    realProjects: projects.filter((p) => !demoOnlyProjectIds.has(p.id)),
    realTests: tests.filter((t) => !t.isDemo && !demoOnlyProjectIds.has(t.projectId)),
  };
}
