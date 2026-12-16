import { db } from './index.ts';
import { users, projects, sclerometryTests, chartSettings } from './schema.ts';
import { eq, and, desc } from 'drizzle-orm';
import { fallbackStore } from './fallbackStore.ts';

let hasLoggedSqlWarning = false;

function handleSqlFailure(operation: string, error: any) {
  if (!hasLoggedSqlWarning) {
    console.warn(`[Database] Cloud SQL unavailable (${error?.message || 'Connection terminated'}). Falling back to resilient persistent storage.`);
    hasLoggedSqlWarning = true;
  }
}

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

    // Also mirror to fallbackStore
    fallbackStore.getOrCreateUser(uid, email);
    return result[0];
  } catch (error) {
    handleSqlFailure('getOrCreateUser', error);
    return fallbackStore.getOrCreateUser(uid, email);
  }
}

// -------------------------------------------------------------
// PROJECT HELPERS
// -------------------------------------------------------------
export async function getProjectsByUid(userUid: string) {
  try {
    const res = await db.select().from(projects).where(eq(projects.userUid, userUid)).orderBy(desc(projects.updatedAt));
    return res;
  } catch (error) {
    handleSqlFailure('getProjectsByUid', error);
    return fallbackStore.getProjectsByUid(userUid);
  }
}

export async function upsertProject(projectData: typeof projects.$inferInsert) {
  try {
    const result = await db.insert(projects)
      .values(projectData)
      .onConflictDoUpdate({
        target: projects.id,
        set: {
          code: projectData.code,
          name: projectData.name,
          client: projectData.client,
          location: projectData.location,
          municipality: projectData.municipality,
          department: projectData.department,
          contractor: projectData.contractor,
          supervision: projectData.supervision,
          engineerInCharge: projectData.engineerInCharge,
          licenseNumber: projectData.licenseNumber,
          defaultHammerModel: projectData.defaultHammerModel,
          defaultHammerSerial: projectData.defaultHammerSerial,
          defaultCurve: projectData.defaultCurve,
          notes: projectData.notes,
          updatedAt: new Date(),
        },
      })
      .returning();

    fallbackStore.upsertProject(projectData);
    return result[0];
  } catch (error) {
    handleSqlFailure('upsertProject', error);
    return fallbackStore.upsertProject(projectData);
  }
}

export async function deleteProject(projectId: string, userUid: string) {
  try {
    const result = await db.delete(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userUid, userUid)))
      .returning();
    fallbackStore.deleteProject(projectId, userUid);
    return result[0];
  } catch (error) {
    handleSqlFailure('deleteProject', error);
    return fallbackStore.deleteProject(projectId, userUid);
  }
}

// -------------------------------------------------------------
// SCLEROMETRY TEST HELPERS
// -------------------------------------------------------------
export async function getTestsByUid(userUid: string) {
  try {
    const res = await db.select().from(sclerometryTests).where(eq(sclerometryTests.userUid, userUid)).orderBy(desc(sclerometryTests.updatedAt));
    return res;
  } catch (error) {
    handleSqlFailure('getTestsByUid', error);
    return fallbackStore.getTestsByUid(userUid);
  }
}

export async function getTestsByProjectId(projectId: string, userUid: string) {
  try {
    return await db.select()
      .from(sclerometryTests)
      .where(and(eq(sclerometryTests.projectId, projectId), eq(sclerometryTests.userUid, userUid)))
      .orderBy(desc(sclerometryTests.createdAt));
  } catch (error) {
    handleSqlFailure('getTestsByProjectId', error);
    return fallbackStore.getTestsByProjectId(projectId, userUid);
  }
}

export async function upsertTest(testData: typeof sclerometryTests.$inferInsert) {
  try {
    const result = await db.insert(sclerometryTests)
      .values(testData)
      .onConflictDoUpdate({
        target: sclerometryTests.id,
        set: {
          projectId: testData.projectId,
          elementTag: testData.elementTag,
          elementType: testData.elementType,
          levelAxis: testData.levelAxis,
          fcDesignMpa: testData.fcDesignMpa,
          fcDesignPsi: testData.fcDesignPsi,
          concreteAgeDays: testData.concreteAgeDays,
          hammerModel: testData.hammerModel,
          hammerSerial: testData.hammerSerial,
          impactAngle: testData.impactAngle,
          surfaceCondition: testData.surfaceCondition,
          carbonationDepthMm: testData.carbonationDepthMm,
          curveModel: testData.curveModel,
          customCurveParams: testData.customCurveParams,
          readings: testData.readings,
          excludedIndices: testData.excludedIndices,
          meanRaw: testData.meanRaw,
          correctionAngle: testData.correctionAngle,
          meanCorrected: testData.meanCorrected,
          stdDev: testData.stdDev,
          cov: testData.cov,
          estimatedFcMpa: testData.estimatedFcMpa,
          estimatedFcKgcm2: testData.estimatedFcKgcm2,
          estimatedFcPsi: testData.estimatedFcPsi,
          complianceRatio: testData.complianceRatio,
          status: testData.status,
          statusNotes: testData.statusNotes,
          photos: testData.photos,
          notes: testData.notes,
          operatorName: testData.operatorName,
          updatedAt: new Date(),
        },
      })
      .returning();

    fallbackStore.upsertTest(testData);
    return result[0];
  } catch (error) {
    handleSqlFailure('upsertTest', error);
    return fallbackStore.upsertTest(testData);
  }
}

export async function deleteTest(testId: string, userUid: string) {
  try {
    const result = await db.delete(sclerometryTests)
      .where(and(eq(sclerometryTests.id, testId), eq(sclerometryTests.userUid, userUid)))
      .returning();
    fallbackStore.deleteTest(testId, userUid);
    return result[0];
  } catch (error) {
    handleSqlFailure('deleteTest', error);
    return fallbackStore.deleteTest(testId, userUid);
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
    handleSqlFailure('getChartSettingsByUid', error);
    return fallbackStore.getChartSettingsByUid(userUid);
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

    fallbackStore.saveChartSettings(userUid, settings);
    return result[0]?.settings;
  } catch (error) {
    handleSqlFailure('saveChartSettings', error);
    return fallbackStore.saveChartSettings(userUid, settings);
  }
}
