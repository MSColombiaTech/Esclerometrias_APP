import express from "express";
import path from "path";
import { requireAuth, AuthRequest } from "./src/middleware/auth.ts";
import {
  getOrCreateUser,
  getProjectsByUid,
  upsertProject,
  softDeleteProject,
  getTestsByUid,
  upsertTest,
  softDeleteTest,
  getChartSettingsByUid,
  saveChartSettings,
  ParentProjectMissingError
} from "./src/db/repository.ts";
import {
  PayloadError,
  pgErrorCode,
  parseProjectBody,
  parseTestBody,
  parseSince,
  serializeProject,
  serializeTest
} from "./src/db/payloads.ts";

// Margen que se resta al cursor de sincronizacion: si dos escrituras casi simultaneas se
// confirman en distinto orden, el cliente las vuelve a pedir en vez de perderlas
// (los upsert son idempotentes, repetir una lectura no hace dano).
const SYNC_CURSOR_MARGIN_MS = 5000;

// En los tipos de Express 5 un parametro de ruta puede ser string | string[].
const paramId = (v: string | string[]): string => (Array.isArray(v) ? v[0] : v);

function sendError(res: express.Response, error: any, fallback: string) {
  if (error instanceof PayloadError) {
    return res.status(error.status).json({ error: error.message });
  }
  // El ensayo apunta a un proyecto que ese usuario aun no tiene (o que es de otra cuenta).
  if (error instanceof ParentProjectMissingError || pgErrorCode(error) === "23503") {
    return res.status(409).json({ error: "Project not found for this user" });
  }
  console.error(fallback, error);
  return res.status(500).json({ error: error?.message || fallback });
}

async function startServer() {
  const app = express();
  // Cloud Run (y la mayoria de hostings) inyectan el puerto en PORT.
  const PORT = Number(process.env.PORT) || 3000;

  // JSON payload parser with capacity for photos / base64
  app.use(express.json({ limit: "30mb" }));

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", engine: "PostgreSQL Cloud SQL + Express" });
  });

  // -------------------------------------------------------------
  // AUTH & USER SYNC
  // -------------------------------------------------------------
  app.post("/api/auth/sync", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || `${uid}@anonymous.local`;
      if (!uid) return res.status(401).json({ error: "Missing UID" });

      const user = await getOrCreateUser(uid, email);
      res.json({ user });
    } catch (error: any) {
      sendError(res, error, "Failed to sync user profile");
    }
  });

  // -------------------------------------------------------------
  // PROJECTS API
  //   GET    /api/projects[?since=<ms|ISO>]  sin since: solo vivos. Con since: cambios (y borrados)
  //                                          posteriores; `serverTime` es el cursor para la proxima vez.
  //   POST   /api/projects                   upsert; gana la edicion con updatedAt mas reciente.
  //   DELETE /api/projects/:id               borrado logico (tambien de sus ensayos).
  // -------------------------------------------------------------
  app.get("/api/projects", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const since = parseSince(req.query.since);
      const serverTime = new Date(Date.now() - SYNC_CURSOR_MARGIN_MS);
      const rows = await getProjectsByUid(uid, { since });
      res.json({ projects: rows.map(serializeProject), serverTime: serverTime.toISOString() });
    } catch (error: any) {
      sendError(res, error, "Failed to fetch projects");
    }
  });

  app.post("/api/projects", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      // Sync user to get relational surrogate id if available
      const dbUser = await getOrCreateUser(uid, req.user?.email || `${uid}@local.com`);
      const data = parseProjectBody(req.body, uid, dbUser?.id);

      const { project, applied } = await upsertProject(data);
      res.json({ project: serializeProject(project), applied });
    } catch (error: any) {
      sendError(res, error, "Failed to save project");
    }
  });

  app.delete("/api/projects/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const deleted = await softDeleteProject(paramId(req.params.id), uid);
      res.json({ success: true, deleted: deleted ? serializeProject(deleted) : undefined });
    } catch (error: any) {
      sendError(res, error, "Failed to delete project");
    }
  });

  // -------------------------------------------------------------
  // SCLEROMETRY TESTS API (mismo contrato que proyectos)
  // -------------------------------------------------------------
  app.get("/api/tests", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const since = parseSince(req.query.since);
      const serverTime = new Date(Date.now() - SYNC_CURSOR_MARGIN_MS);
      const rows = await getTestsByUid(uid, { since });
      res.json({ tests: rows.map(serializeTest), serverTime: serverTime.toISOString() });
    } catch (error: any) {
      sendError(res, error, "Failed to fetch tests");
    }
  });

  app.post("/api/tests", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const data = parseTestBody(req.body, uid);
      const { test, applied } = await upsertTest(data);
      res.json({ test: serializeTest(test), applied });
    } catch (error: any) {
      sendError(res, error, "Failed to save test");
    }
  });

  app.delete("/api/tests/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const deleted = await softDeleteTest(paramId(req.params.id), uid);
      res.json({ success: true, deleted: deleted ? serializeTest(deleted) : undefined });
    } catch (error: any) {
      sendError(res, error, "Failed to delete test");
    }
  });

  // -------------------------------------------------------------
  // CHART SETTINGS & PERSISTENCE API
  // -------------------------------------------------------------
  app.get("/api/chart-settings", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const settings = await getChartSettingsByUid(uid);
      res.json({ settings: settings || null });
    } catch (error: any) {
      sendError(res, error, "Failed to fetch chart settings");
    }
  });

  app.post("/api/chart-settings", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: "Unauthorized" });

      const { settings } = req.body;
      if (!settings) {
        return res.status(400).json({ error: "Settings payload is required" });
      }

      const saved = await saveChartSettings(uid, settings);
      res.json({ success: true, settings: saved });
    } catch (error: any) {
      sendError(res, error, "Failed to save chart settings");
    }
  });

  // Una ruta /api desconocida debe responder 404 en JSON, no devolver el index.html de la SPA.
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // -------------------------------------------------------------
  // VITE DEV MIDDLEWARE / STATIC PRODUCTION SERVING
  // -------------------------------------------------------------
  if (process.env.NODE_ENV !== "production") {
    // Import dinamico: Vite es una dependencia de desarrollo y no existe en la imagen de produccion.
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Fallback de la SPA. OJO: en Express 5 `app.get("*")` ya no es una ruta valida (lanza al
    // arrancar), por eso se usa un middleware sin ruta.
    app.use((req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Esclerometría Pro Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
