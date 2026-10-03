-- FASE 1 de la sincronizacion multi-dispositivo. COMPATIBLE con el servidor anterior: se puede
-- aplicar ANTES de desplegar el codigo nuevo sin romper la web que esta en produccion.
--   * foto/GPS del proyecto
--   * deleted_at: marca de borrado (el borrado deja de ser fisico)
--   * server_updated_at: cursor monotono del servidor para sincronizacion incremental
--   * indices unicos (user_uid, id): el codigo nuevo hace ON CONFLICT (user_uid, id) y Postgres
--     exige un indice unico que coincida. La clave primaria vieja (id) se conserva aqui a
--     proposito: el servidor viejo sigue haciendo ON CONFLICT (id). Se retira en 002.
-- Idempotente (se puede re-ejecutar).

ALTER TABLE projects ADD COLUMN IF NOT EXISTS photo_url text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS gps_lat double precision;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS gps_lng double precision;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS gps_accuracy double precision;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS gps_timestamp bigint;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS deleted_at timestamp;
ALTER TABLE sclerometry_tests ADD COLUMN IF NOT EXISTS deleted_at timestamp;

-- updated_at decide quien gana un conflicto: con NULL la comparacion nunca se cumple y la fila
-- quedaria inmodificable para siempre. Se rellena y se vuelve obligatorio.
UPDATE projects SET updated_at = COALESCE(updated_at, created_at, now() AT TIME ZONE 'utc') WHERE updated_at IS NULL;
UPDATE sclerometry_tests SET updated_at = COALESCE(updated_at, created_at, now() AT TIME ZONE 'utc') WHERE updated_at IS NULL;
ALTER TABLE projects ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE sclerometry_tests ALTER COLUMN updated_at SET NOT NULL;
-- Los clientes envian milisegundos; filas heredadas con microsegundos (DEFAULT now()) nunca
-- coincidirian exactamente con la misma hora reenviada. Se truncan (cambio < 1 ms, inocuo).
UPDATE projects SET updated_at = date_trunc('milliseconds', updated_at) WHERE updated_at <> date_trunc('milliseconds', updated_at);
UPDATE sclerometry_tests SET updated_at = date_trunc('milliseconds', updated_at) WHERE updated_at <> date_trunc('milliseconds', updated_at);

-- server_updated_at se rellena con la ultima modificacion conocida de cada fila existente.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'projects' AND column_name = 'server_updated_at') THEN
    ALTER TABLE projects ADD COLUMN server_updated_at timestamp;
    UPDATE projects SET server_updated_at = COALESCE(updated_at, created_at, now() AT TIME ZONE 'utc');
    ALTER TABLE projects ALTER COLUMN server_updated_at SET DEFAULT (now() AT TIME ZONE 'utc');
    ALTER TABLE projects ALTER COLUMN server_updated_at SET NOT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'sclerometry_tests' AND column_name = 'server_updated_at') THEN
    ALTER TABLE sclerometry_tests ADD COLUMN server_updated_at timestamp;
    UPDATE sclerometry_tests SET server_updated_at = COALESCE(updated_at, created_at, now() AT TIME ZONE 'utc');
    ALTER TABLE sclerometry_tests ALTER COLUMN server_updated_at SET DEFAULT (now() AT TIME ZONE 'utc');
    ALTER TABLE sclerometry_tests ALTER COLUMN server_updated_at SET NOT NULL;
  END IF;
END $$;

-- Comprobacion previa: con la clave global anterior, un ensayo pudo quedar con user_uid distinto
-- al dueno de su proyecto (IDs demo compartidos). La fase 2 lo rechazaria; mejor enterarse ahora.
DO $$
DECLARE n integer;
BEGIN
  IF COALESCE((SELECT array_length(conkey, 1) FROM pg_constraint WHERE contype = 'p' AND conrelid = 'projects'::regclass), 0) <> 2 THEN
    SELECT count(*) INTO n
    FROM sclerometry_tests t JOIN projects p ON p.id = t.project_id
    WHERE t.user_uid <> p.user_uid;
  END IF;
  IF COALESCE(n, 0) > 0 THEN
    RAISE EXCEPTION 'Hay % ensayo(s) cuyo user_uid no coincide con el dueno de su proyecto (datos mezclados entre cuentas). Revisalos antes de migrar: SELECT t.id, t.user_uid, p.user_uid FROM sclerometry_tests t JOIN projects p ON p.id = t.project_id WHERE t.user_uid <> p.user_uid;', n;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS projects_user_uid_id_uq ON projects (user_uid, id);
CREATE UNIQUE INDEX IF NOT EXISTS tests_user_uid_id_uq ON sclerometry_tests (user_uid, id);
CREATE INDEX IF NOT EXISTS projects_user_sync_idx ON projects (user_uid, server_updated_at);
CREATE INDEX IF NOT EXISTS tests_user_sync_idx ON sclerometry_tests (user_uid, server_updated_at);
CREATE INDEX IF NOT EXISTS tests_project_idx ON sclerometry_tests (user_uid, project_id);
