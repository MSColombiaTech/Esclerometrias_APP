import { pgTable, serial, text, integer, doublePrecision, timestamp, jsonb, bigint, primaryKey, foreignKey } from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

// Marca de tiempo del servidor, siempre en UTC (la columna es `timestamp` sin zona:
// con now() a secas dependería de la zona horaria de la sesión de PostgreSQL).
const utcNow = sql`(now() at time zone 'utc')`;

// Users table (identifying Firebase users)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Projects table
// La clave es (user_uid, id): los IDs los genera el cliente (y las apps siembran proyectos demo
// con IDs fijos como `prj-bogota-01`), así que no pueden ser únicos entre usuarios distintos.
export const projects = pgTable('projects', {
  id: text('id').notNull(), // Custom ID e.g. prj_123 or UUID (único por usuario, no global)
  userId: integer('user_id').references(() => users.id),
  userUid: text('user_uid').notNull(), // Direct Firebase UID for fast lookups
  code: text('code'),
  name: text('name').notNull(),
  client: text('client'),
  location: text('location'),
  municipality: text('municipality').notNull(),
  department: text('department').notNull(),
  contractor: text('contractor'),
  supervision: text('supervision'),
  engineerInCharge: text('engineer_in_charge'),
  licenseNumber: text('license_number'),
  defaultHammerModel: text('default_hammer_model'),
  defaultHammerSerial: text('default_hammer_serial'),
  defaultCurve: text('default_curve'),
  notes: text('notes'),
  photoUrl: text('photo_url'), // Foto general de la obra (data URL JPEG comprimido)
  gpsLat: doublePrecision('gps_lat'),
  gpsLng: doublePrecision('gps_lng'),
  gpsAccuracy: doublePrecision('gps_accuracy'), // metros
  gpsTimestamp: bigint('gps_timestamp', { mode: 'number' }), // ms epoch de la captura
  createdAt: timestamp('created_at').defaultNow(),
  // Hora del cliente que hizo la edición: decide quién gana en un conflicto (last-write-wins).
  updatedAt: timestamp('updated_at').defaultNow(),
  // Marca de borrado (tombstone): permite que otros dispositivos se enteren del borrado.
  deletedAt: timestamp('deleted_at'),
  // Hora del servidor en cada escritura: cursor monótono para sincronización incremental (?since=).
  serverUpdatedAt: timestamp('server_updated_at').notNull().default(utcNow),
}, (t) => [
  primaryKey({ columns: [t.userUid, t.id] }),
]);

// Sclerometry tests table
export const sclerometryTests = pgTable('sclerometry_tests', {
  id: text('id').notNull(),
  projectId: text('project_id').notNull(),
  userUid: text('user_uid').notNull(),
  elementTag: text('element_tag').notNull(),
  elementType: text('element_type').notNull(),
  levelAxis: text('level_axis'),
  fcDesignMpa: doublePrecision('fc_design_mpa').default(21),
  fcDesignPsi: doublePrecision('fc_design_psi').default(3000),
  concreteAgeDays: integer('concrete_age_days').default(28),
  hammerModel: text('hammer_model'),
  hammerSerial: text('hammer_serial'),
  impactAngle: integer('impact_angle').default(0),
  surfaceCondition: text('surface_condition'),
  carbonationDepthMm: doublePrecision('carbonation_depth_mm').default(0),
  curveModel: text('curve_model').default('PROCEQ_N_STANDARD'),
  customCurveParams: jsonb('custom_curve_params'),
  readings: jsonb('readings').notNull(), // array of numbers
  excludedIndices: jsonb('excluded_indices'),
  meanRaw: doublePrecision('mean_raw'),
  correctionAngle: doublePrecision('correction_angle'),
  meanCorrected: doublePrecision('mean_corrected'),
  stdDev: doublePrecision('std_dev'),
  cov: doublePrecision('cov'),
  estimatedFcMpa: doublePrecision('estimated_fc_mpa'),
  estimatedFcKgcm2: doublePrecision('estimated_fc_kgcm2'),
  estimatedFcPsi: doublePrecision('estimated_fc_psi'),
  complianceRatio: doublePrecision('compliance_ratio'),
  status: text('status'),
  statusNotes: text('status_notes'),
  photos: jsonb('photos'),
  notes: text('notes'),
  operatorName: text('operator_name'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  deletedAt: timestamp('deleted_at'),
  serverUpdatedAt: timestamp('server_updated_at').notNull().default(utcNow),
}, (t) => [
  primaryKey({ columns: [t.userUid, t.id] }),
  // Un ensayo solo puede colgar de un proyecto del MISMO usuario.
  foreignKey({
    name: 'sclerometry_tests_project_fk',
    columns: [t.userUid, t.projectId],
    foreignColumns: [projects.userUid, projects.id],
  }).onDelete('cascade'),
]);

// Chart settings and preferences table (saves interactive curves, toggles, custom points)
export const chartSettings = pgTable('chart_settings', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull().unique(),
  settings: jsonb('settings').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Relationships
export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  author: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  tests: many(sclerometryTests),
}));

export const sclerometryTestsRelations = relations(sclerometryTests, ({ one }) => ({
  project: one(projects, {
    fields: [sclerometryTests.userUid, sclerometryTests.projectId],
    references: [projects.userUid, projects.id],
  }),
}));
