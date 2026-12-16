import fs from 'fs';
import path from 'path';

export interface FallbackStoreData {
  users: Array<{ id: number; uid: string; email: string; createdAt: Date }>;
  projects: Array<any>;
  tests: Array<any>;
  chartSettings: Record<string, any>;
}

const STORE_PATH = path.resolve(process.cwd(), 'data', 'app_store.json');

function ensureStoreFile(): FallbackStoreData {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const content = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(content);
      return {
        users: parsed.users || [],
        projects: parsed.projects || [],
        tests: parsed.tests || [],
        chartSettings: parsed.chartSettings || {},
      };
    }
  } catch (err) {
    // Return empty state if reading fails
  }

  const initialData: FallbackStoreData = {
    users: [],
    projects: [],
    tests: [],
    chartSettings: {},
  };
  saveStoreFile(initialData);
  return initialData;
}

function saveStoreFile(data: FallbackStoreData): void {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[FallbackStore] Error saving store file:', err);
  }
}

// In-memory cached data
let inMemoryData: FallbackStoreData = ensureStoreFile();

export const fallbackStore = {
  getOrCreateUser(uid: string, email: string) {
    let user = inMemoryData.users.find(u => u.uid === uid);
    if (!user) {
      user = {
        id: inMemoryData.users.length + 1,
        uid,
        email,
        createdAt: new Date(),
      };
      inMemoryData.users.push(user);
      saveStoreFile(inMemoryData);
    } else {
      user.email = email;
      saveStoreFile(inMemoryData);
    }
    return user;
  },

  getProjectsByUid(userUid: string) {
    return inMemoryData.projects
      .filter(p => p.userUid === userUid)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
  },

  upsertProject(projectData: any) {
    const index = inMemoryData.projects.findIndex(p => p.id === projectData.id);
    const now = new Date();
    const updated = {
      ...projectData,
      updatedAt: now,
      createdAt: index >= 0 ? inMemoryData.projects[index].createdAt : now,
    };
    if (index >= 0) {
      inMemoryData.projects[index] = updated;
    } else {
      inMemoryData.projects.push(updated);
    }
    saveStoreFile(inMemoryData);
    return updated;
  },

  deleteProject(projectId: string, userUid: string) {
    const index = inMemoryData.projects.findIndex(p => p.id === projectId && p.userUid === userUid);
    if (index >= 0) {
      const [deleted] = inMemoryData.projects.splice(index, 1);
      // Cascade delete tests
      inMemoryData.tests = inMemoryData.tests.filter(t => t.projectId !== projectId);
      saveStoreFile(inMemoryData);
      return deleted;
    }
    return null;
  },

  getTestsByUid(userUid: string) {
    return inMemoryData.tests
      .filter(t => t.userUid === userUid)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
  },

  getTestsByProjectId(projectId: string, userUid: string) {
    return inMemoryData.tests
      .filter(t => t.projectId === projectId && t.userUid === userUid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  upsertTest(testData: any) {
    const index = inMemoryData.tests.findIndex(t => t.id === testData.id);
    const now = new Date();
    const updated = {
      ...testData,
      updatedAt: now,
      createdAt: index >= 0 ? inMemoryData.tests[index].createdAt : now,
    };
    if (index >= 0) {
      inMemoryData.tests[index] = updated;
    } else {
      inMemoryData.tests.push(updated);
    }
    saveStoreFile(inMemoryData);
    return updated;
  },

  deleteTest(testId: string, userUid: string) {
    const index = inMemoryData.tests.findIndex(t => t.id === testId && t.userUid === userUid);
    if (index >= 0) {
      const [deleted] = inMemoryData.tests.splice(index, 1);
      saveStoreFile(inMemoryData);
      return deleted;
    }
    return null;
  },

  getChartSettingsByUid(userUid: string) {
    return inMemoryData.chartSettings[userUid] || null;
  },

  saveChartSettings(userUid: string, settings: any) {
    inMemoryData.chartSettings[userUid] = settings;
    saveStoreFile(inMemoryData);
    return settings;
  },
};
