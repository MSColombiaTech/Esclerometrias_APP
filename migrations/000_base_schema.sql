-- Esquema base ANTERIOR a la sincronización multi-dispositivo (clave primaria global "id").
-- En una base que ya tiene las tablas no hace nada (IF NOT EXISTS). Sirve para crear una base
-- nueva desde cero; 001 la lleva después al esquema actual.

CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  uid text NOT NULL UNIQUE,
  email text NOT NULL,
  created_at timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  user_id integer REFERENCES users(id),
  user_uid text NOT NULL,
  code text,
  name text NOT NULL,
  client text,
  location text,
  municipality text NOT NULL,
  department text NOT NULL,
  contractor text,
  supervision text,
  engineer_in_charge text,
  license_number text,
  default_hammer_model text,
  default_hammer_serial text,
  default_curve text,
  notes text,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sclerometry_tests (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_uid text NOT NULL,
  element_tag text NOT NULL,
  element_type text NOT NULL,
  level_axis text,
  fc_design_mpa double precision DEFAULT 21,
  fc_design_psi double precision DEFAULT 3000,
  concrete_age_days integer DEFAULT 28,
  hammer_model text,
  hammer_serial text,
  impact_angle integer DEFAULT 0,
  surface_condition text,
  carbonation_depth_mm double precision DEFAULT 0,
  curve_model text DEFAULT 'PROCEQ_N_STANDARD',
  custom_curve_params jsonb,
  readings jsonb NOT NULL,
  excluded_indices jsonb,
  mean_raw double precision,
  correction_angle double precision,
  mean_corrected double precision,
  std_dev double precision,
  cov double precision,
  estimated_fc_mpa double precision,
  estimated_fc_kgcm2 double precision,
  estimated_fc_psi double precision,
  compliance_ratio double precision,
  status text,
  status_notes text,
  photos jsonb,
  notes text,
  operator_name text,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chart_settings (
  id serial PRIMARY KEY,
  user_uid text NOT NULL UNIQUE,
  settings jsonb NOT NULL,
  updated_at timestamp DEFAULT now()
);
