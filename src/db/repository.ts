import { db } from './index.ts';
import { users, projects, sclerometryTests, chartSettings } from './schema.ts';
import { eq, and, desc, gt, lte, isNull, sql } from 'drizzle-orm';

type ProjectInsert = typeof projects.$inferInsert;
type TestInsert = typeof sclerometryTests.$inferInsert;

// Reglas de sincronizacion (ver migrations/):
//  * Los datos pertenecen a un usuario: la clave es (user_uid, id). Un usuario nunca puede
//    leer ni pisar filas de otro, aunque invente el mismo id.
//  * Conflictos: gana la edicion con `updatedAt` (hora del cliente) mas reciente. Una escritura
//    mas vieja que la guardada se ignora y se devuelve la version del servidor (`applied: false`).
//  * Borrado logico: la fila queda con `deletedAt` para que los demas dispositivos se enteren.
//    El contenido (fotos) NO se destruye al borrar, para poder resucitar; el serializador no lo
//    envia en las filas borradas. Hace falta una purga de tombstones viejos (pendiente).
//  * Un borrado SIEMPRE supera a la version que habia guardada (updatedAt = max(ahora, guardado+1ms)):
//    asi un dispositivo con el reloj adelantado no puede deshacer el borrado de otro sin editar.
//  * Borrar un proyecto borra sus ensayos; resucitarlo revive solo los que cayeron en esa cascada.
//  * `serverUpdatedAt` lo pone SIEMPRE el servidor en cada escritura: es el cursor de ?since=.

/** El ensayo apunta a un proyecto que ese usuario no tiene (el servidor responde 409). */
export class ParentProjectMissingError extends Error {
  constructor() {
    super('Project not found for this user');
    this.name = 'ParentProjectMissingError';
  }
}

/** updatedAt de una fila borrada: nunca menor que el que ya tenia (ni que `floor`). */
const tombstoneClock = (col: typeof projects.updatedAt | typeof sclerometryTests.updatedAt, floor: Date) =>
  sql`GREATEST(${col} + interval '1 millisecond', ${floor.toISOString()}::timestamp)`;

// -------------------------------------------------------------
// USER HELPERS
// -------------------------------------------------------------
export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db.insert(users)
      .values({
        uid,
        email,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error("Database user upsert failed:", error);
    throw new Error("Failed to synchronize user.", { cause: error });
  }
}

// -------------------------------------------------------------
// PROJECT HELPERS
// -------------------------------------------------------------

/**
 * Sin `since`: solo proyectos vivos (comportamiento historico del endpoint).
 * Con `since`: todo lo modificado en el servidor DESPUES de ese instante, incluidos los borrados.
 */
export async function getProjectsByUid(userUid: string, opts: { since?: Date } = {}) {
  try {
    const where = opts.since
      ? and(eq(projects.userUid, userUid), gt(projects.serverUpdatedAt, opts.since))
      : and(eq(projects.userUid, userUid), isNull(projects.deletedAt));
    return await db.select().from(projects).where(where).orderBy(desc(projects.updatedAt));
  } catch (error) {
    console.error("Database getProjectsByUid failed:", error);
    throw new Error("Failed to fetch projects.", { cause: error });
  }
}

export type ProjectUpsertInput = ProjectInsert & { userUid: string; updatedAt: Date };

export async function upsertProject(data: ProjectUpsertInput) {
  try {
    return await db.transaction(async (tx) => {
      const serverNow = new Date();
      const isDeleted = data.deletedAt != null;
      const key = and(eq(projects.userUid, data.userUid), eq(projects.id, data.id!));

      // Bloquea la fila (si existe) para que dos escrituras simultaneas no se pisen el estado previo.
      const [previous] = await tx.select({ deletedAt: projects.deletedAt }).from(projects).where(key).for('update');

      // Un segundo tombstone sobre un proyecto ya borrado conserva el deletedAt original: si se
      // re-sellara, los ensayos de la cascada original ya no coincidirian y no podrian revivir.
      const deletedAt = isDeleted ? (previous?.deletedAt ?? data.deletedAt!) : null;

      const [row] = await tx.insert(projects)
        .values({ ...data, deletedAt, photoUrl: data.photoUrl ?? null, serverUpdatedAt: serverNow })
        .onConflictDoUpdate({
          target: [projects.userUid, projects.id],
          set: {
            code: data.code,
            name: data.name,
            client: data.client,
            location: data.location,
            municipality: data.municipality,
            department: data.department,
            contractor: data.contractor,
            supervision: data.supervision,
            engineerInCharge: data.engineerInCharge,
            licenseNumber: data.licenseNumber,
            defaultHammerModel: data.defaultHammerModel,
            defaultHammerSerial: data.defaultHammerSerial,
            defaultCurve: data.defaultCurve,
            notes: data.notes,
            photoUrl: data.photoUrl ?? null,
            gpsLat: data.gpsLat ?? null,
            gpsLng: data.gpsLng ?? null,
            gpsAccuracy: data.gpsAccuracy ?? null,
            gpsTimestamp: data.gpsTimestamp ?? null,
            updatedAt: data.updatedAt,
            deletedAt,
            serverUpdatedAt: serverNow,
          },
          // Last-write-wins: solo se aplica si la edicion entrante no es mas vieja que la guardada.
          setWhere: lte(projects.updatedAt, data.updatedAt),
        })
        .returning();

      if (!row) {
        const [current] = await tx.select().from(projects).where(key);
        return { project: current, applied: false };
      }

      const wasDeleted = previous?.deletedAt != null;
      if (isDeleted && !wasDeleted) {
        // Borrado por POST: mismo efecto que DELETE (cascada a los ensayos, con el mismo deletedAt).
        await tx.update(sclerometryTests)
          .set({
            deletedAt: row.deletedAt,
            updatedAt: tombstoneClock(sclerometryTests.updatedAt, serverNow),
            serverUpdatedAt: serverNow,
          })
          .where(and(
            eq(sclerometryTests.projectId, data.id!),
            eq(sclerometryTests.userUid, data.userUid),
            isNull(sclerometryTests.deletedAt),
          ));
      } else if (!isDeleted && wasDeleted) {
        // Resurreccion: vuelven los ensayos que cayeron en la cascada de ESTE borrado
        // (mismo deletedAt); los que se borraron aparte siguen borrados.
        await tx.update(sclerometryTests)
          .set({
            deletedAt: null,
            // Hora del SERVIDOR (no la del proyecto, que viene del cliente y puede ir adelantada):
            // si no, los ensayos revividos rechazarian ediciones legitimas durante ~5 min.
            updatedAt: tombstoneClock(sclerometryTests.updatedAt, serverNow),
            serverUpdatedAt: serverNow,
          })
          .where(and(
            eq(sclerometryTests.projectId, data.id!),
            eq(sclerometryTests.userUid, data.userUid),
            eq(sclerometryTests.deletedAt, previous!.deletedAt!),
          ));
      }
      return { project: row, applied: true };
    });
  } catch (error) {
    console.error("Database upsertProject failed:", error);
    throw new Error("Failed to save project.", { cause: error });
  }
}

/** Borrado logico del proyecto y de todos sus ensayos (en una transaccion). */
export async function softDeleteProject(projectId: string, userUid: string) {
  try {
    const now = new Date();
    return await db.transaction(async (tx) => {
      const [project] = await tx.update(projects)
        .set({ deletedAt: now, updatedAt: tombstoneClock(projects.updatedAt, now), serverUpdatedAt: now })
        .where(and(eq(projects.id, projectId), eq(projects.userUid, userUid), isNull(projects.deletedAt)))
        .returning();
      if (!project) return undefined;

      await tx.update(sclerometryTests)
        .set({ deletedAt: now, updatedAt: tombstoneClock(sclerometryTests.updatedAt, now), serverUpdatedAt: now })
        .where(and(
          eq(sclerometryTests.projectId, projectId),
          eq(sclerometryTests.userUid, userUid),
          isNull(sclerometryTests.deletedAt),
        ));
      return project;
    });
  } catch (error) {
    console.error("Database softDeleteProject failed:", error);
    throw new Error("Failed to delete project.", { cause: error });
  }
}

// -------------------------------------------------------------
// SCLEROMETRY TEST HELPERS
// -------------------------------------------------------------
export async function getTestsByUid(userUid: string, opts: { since?: Date } = {}) {
  try {
    const where = opts.since
      ? and(eq(sclerometryTests.userUid, userUid), gt(sclerometryTests.serverUpdatedAt, opts.since))
      : and(eq(sclerometryTests.userUid, userUid), isNull(sclerometryTests.deletedAt));
    return await db.select().from(sclerometryTests).where(where).orderBy(desc(sclerometryTests.updatedAt));
  } catch (error) {
    console.error("Database getTestsByUid failed:", error);
    throw new Error("Failed to fetch tests.", { cause: error });
  }
}

export async function getTestsByProjectId(projectId: string, userUid: string) {
  try {
    return await db.select()
      .from(sclerometryTests)
      .where(and(
        eq(sclerometryTests.projectId, projectId),
        eq(sclerometryTests.userUid, userUid),
        isNull(sclerometryTests.deletedAt),
      ))
      .orderBy(desc(sclerometryTests.createdAt));
  } catch (error) {
    console.error("Database getTestsByProjectId failed:", error);
    throw new Error("Failed to fetch project tests.", { cause: error });
  }
}

export type TestUpsertInput = TestInsert & { userUid: string; updatedAt: Date };

export async function upsertTest(data: TestUpsertInput) {
  try {
    const serverNow = new Date();
    const photos = data.photos ?? [];

    // El proyecto debe ser de ESTE usuario. Hasta la fase 2 la FK sigue siendo (project_id) global y
    // dejaria colgar un ensayo del proyecto de otra cuenta; despues de la fase 2 la FK compuesta lo
    // impide tambien, pero esta comprobacion no depende de en que fase este la base.
    const [parent] = await db.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.userUid, data.userUid), eq(projects.id, data.projectId)))
      .limit(1);
    if (!parent) throw new ParentProjectMissingError();

    const [row] = await db.insert(sclerometryTests)
      .values({ ...data, photos, serverUpdatedAt: serverNow })
      .onConflictDoUpdate({
        target: [sclerometryTests.userUid, sclerometryTests.id],
        set: {
          projectId: data.projectId,
          elementTag: data.elementTag,
          elementType: data.elementType,
          levelAxis: data.levelAxis,
          fcDesignMpa: data.fcDesignMpa,
          fcDesignPsi: data.fcDesignPsi,
          concreteAgeDays: data.concreteAgeDays,
          hammerModel: data.hammerModel,
          hammerSerial: data.hammerSerial,
          impactAngle: data.impactAngle,
          surfaceCondition: data.surfaceCondition,
          carbonationDepthMm: data.carbonationDepthMm,
          curveModel: data.curveModel,
          customCurveParams: data.customCurveParams,
          readings: data.readings,
          excludedIndices: data.excludedIndices,
          meanRaw: data.meanRaw,
          correctionAngle: data.correctionAngle,
          meanCorrected: data.meanCorrected,
          stdDev: data.stdDev,
          cov: data.cov,
          estimatedFcMpa: data.estimatedFcMpa,
          estimatedFcKgcm2: data.estimatedFcKgcm2,
          estimatedFcPsi: data.estimatedFcPsi,
          complianceRatio: data.complianceRatio,
          status: data.status,
          statusNotes: data.statusNotes,
          photos,
          notes: data.notes,
          operatorName: data.operatorName,
          updatedAt: data.updatedAt,
          deletedAt: data.deletedAt ?? null,
          serverUpdatedAt: serverNow,
        },
        setWhere: lte(sclerometryTests.updatedAt, data.updatedAt),
      })
      .returning();

    if (row) return { test: row, applied: true };

    const [current] = await db.select().from(sclerometryTests)
      .where(and(eq(sclerometryTests.userUid, data.userUid), eq(sclerometryTests.id, data.id!)));
    return { test: current, applied: false };
  } catch (error) {
    if (error instanceof ParentProjectMissingError) throw error;
    console.error("Database upsertTest failed:", error);
    throw new Error("Failed to save sclerometry test.", { cause: error });
  }
}

export async function softDeleteTest(testId: string, userUid: string) {
  try {
    const now = new Date();
    const [test] = await db.update(sclerometryTests)
      .set({ deletedAt: now, updatedAt: tombstoneClock(sclerometryTests.updatedAt, now), serverUpdatedAt: now })
      .where(and(
        eq(sclerometryTests.id, testId),
        eq(sclerometryTests.userUid, userUid),
        isNull(sclerometryTests.deletedAt),
      ))
      .returning();
    return test;
  } catch (error) {
    console.error("Database softDeleteTest failed:", error);
    throw new Error("Failed to delete test.", { cause: error });
  }
}

// -------------------------------------------------------------
// CHART SETTINGS HELPERS (State Persistence)
// -------------------------------------------------------------
export async function getChartSettingsByUid(userUid: string) {
  try {
    const result = await db.select().from(chartSettings).where(eq(chartSettings.userUid, userUid));
    return result[0]?.settings || null;
  } catch (error) {
    console.error("Database getChartSettingsByUid failed:", error);
    throw new Error("Failed to fetch chart settings.", { cause: error });
  }
}

export async function saveChartSettings(userUid: string, settings: any) {
  try {
    const result = await db.insert(chartSettings)
      .values({
        userUid,
        settings,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: chartSettings.userUid,
        set: {
          settings,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0]?.settings;
  } catch (error) {
    console.error("Database saveChartSettings failed:", error);
    throw new Error("Failed to persist chart settings.", { cause: error });
  }
}
