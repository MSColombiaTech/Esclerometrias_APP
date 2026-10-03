-- FASE 2: cierra el aislamiento entre usuarios. NO es compatible con el servidor anterior
-- (ese hace ON CONFLICT (id), que deja de existir). Aplicar SOLO cuando el codigo nuevo ya este
-- desplegado y ninguna instancia vieja siga recibiendo trafico:
--     npm run db:migrate            (aplica todo lo pendiente, incluida esta fase)
-- Para aplicar unicamente la fase 1 antes del despliegue:
--     npm run db:migrate -- --until 001
--
-- Efecto: la clave primaria pasa de (id) a (user_uid, id) y los ensayos solo pueden colgar de un
-- proyecto del MISMO usuario. Asi dos cuentas pueden tener proyectos con el mismo id
-- (p. ej. el proyecto demo `prj-bogota-01`) sin pisarse.
-- Si existieran ensayos huerfanos, esto falla y TODA la fase se revierte.

-- Entre la fase 1 y esta, un servidor viejo (o una web con datos demo) pudo crear ensayos cuyo
-- user_uid no coincide con el dueno de su proyecto. Se comprueba de nuevo, con un mensaje claro.
DO $$
DECLARE n integer;
BEGIN
  IF COALESCE((SELECT array_length(conkey, 1) FROM pg_constraint WHERE contype = 'p' AND conrelid = 'projects'::regclass), 0) <> 2 THEN
    SELECT count(*) INTO n
    FROM sclerometry_tests t JOIN projects p ON p.id = t.project_id
    WHERE t.user_uid <> p.user_uid;
  END IF;
  IF COALESCE(n, 0) > 0 THEN
    RAISE EXCEPTION 'Hay % ensayo(s) cuyo user_uid no coincide con el dueno de su proyecto. Revisalos y corrigelos antes de la fase 2: SELECT t.id, t.user_uid AS ensayo_de, p.user_uid AS proyecto_de FROM sclerometry_tests t JOIN projects p ON p.id = t.project_id WHERE t.user_uid <> p.user_uid;', n;
  END IF;
END $$;

DO $$
DECLARE r record;
BEGIN
  -- 1) Clave foranea compuesta (necesita el indice unico creado en 001).
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'sclerometry_tests_project_fk' AND conrelid = 'sclerometry_tests'::regclass) THEN
    ALTER TABLE sclerometry_tests
      ADD CONSTRAINT sclerometry_tests_project_fk
      FOREIGN KEY (user_uid, project_id) REFERENCES projects (user_uid, id) ON DELETE CASCADE;
  END IF;

  -- 2) Se retira la clave foranea vieja (solo project_id) que depende de la PK (id) de projects.
  FOR r IN SELECT conname FROM pg_constraint
           WHERE contype = 'f' AND conrelid = 'sclerometry_tests'::regclass
             AND confrelid = 'projects'::regclass AND array_length(conkey, 1) = 1 LOOP
    EXECUTE format('ALTER TABLE sclerometry_tests DROP CONSTRAINT %I', r.conname);
  END LOOP;

  -- 3) Las claves primarias pasan a ser los indices unicos (user_uid, id).
  IF COALESCE((SELECT array_length(conkey, 1) FROM pg_constraint
               WHERE contype = 'p' AND conrelid = 'projects'::regclass), 0) <> 2 THEN
    FOR r IN SELECT conname FROM pg_constraint WHERE contype = 'p' AND conrelid = 'projects'::regclass LOOP
      EXECUTE format('ALTER TABLE projects DROP CONSTRAINT %I', r.conname);
    END LOOP;
    ALTER TABLE projects ADD CONSTRAINT projects_pkey PRIMARY KEY USING INDEX projects_user_uid_id_uq;
  END IF;

  IF COALESCE((SELECT array_length(conkey, 1) FROM pg_constraint
               WHERE contype = 'p' AND conrelid = 'sclerometry_tests'::regclass), 0) <> 2 THEN
    FOR r IN SELECT conname FROM pg_constraint WHERE contype = 'p' AND conrelid = 'sclerometry_tests'::regclass LOOP
      EXECUTE format('ALTER TABLE sclerometry_tests DROP CONSTRAINT %I', r.conname);
    END LOOP;
    ALTER TABLE sclerometry_tests ADD CONSTRAINT sclerometry_tests_pkey PRIMARY KEY USING INDEX tests_user_uid_id_uq;
  END IF;
END $$;
