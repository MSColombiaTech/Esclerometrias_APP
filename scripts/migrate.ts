// Aplica las migraciones de /migrations en orden, cada una en su propia transaccion.
// Uso:  npm run db:migrate                     aplica todo lo pendiente
//       npm run db:migrate -- --until 001      aplica solo hasta la migracion 001 (despliegue en dos fases)
// Lee SQL_HOST, SQL_PORT, SQL_DB_NAME y SQL_ADMIN_USER/SQL_ADMIN_PASSWORD (o SQL_USER/SQL_PASSWORD).
// El DDL necesita permisos de ALTER: se prefiere el usuario ADMIN si esta definido.
// Si migra un rol distinto al de la aplicacion, define SQL_APP_USER (el rol de la app) y al terminar
// se le conceden los permisos sobre las tablas; sin eso la app no podria leerlas (permission denied).
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const dir = path.join(process.cwd(), 'migrations');

// --until NNN : no aplicar migraciones con numero mayor a NNN.
const untilArg = process.argv.indexOf('--until');
const until = untilArg >= 0 ? Number(process.argv[untilArg + 1]) : Infinity;
if (untilArg >= 0 && !Number.isFinite(until)) {
  console.error('Uso: --until <numero>   (por ejemplo --until 001)');
  process.exit(1);
}
const numberOf = (file: string) => Number(/^(\d+)_/.exec(file)?.[1] ?? Infinity);

const pool = new Pool({
  host: process.env.SQL_HOST,
  port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
  user: process.env.SQL_ADMIN_USER || process.env.SQL_USER,
  password: process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD,
  database: process.env.SQL_DB_NAME,
});

/** Idempotente. Solo actua si SQL_APP_USER esta definido y es distinto del rol que migra. */
async function grantToAppUser(client: import('pg').PoolClient) {
  const appUser = process.env.SQL_APP_USER;
  if (!appUser) return;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(appUser)) {
    throw new Error('SQL_APP_USER debe ser un nombre de rol simple (letras, numeros y _)');
  }
  const { rows } = await client.query('SELECT current_user AS u');
  if (rows[0].u === appUser) return;
  await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${appUser}"`);
  await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${appUser}"`);
  console.log(`~ permisos concedidos a ${appUser}`);
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`
    );
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.sql') && numberOf(f) <= until)
      .sort();
    for (const file of files) {
      const done = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
      if (done.rowCount) {
        console.log(`= ${file} (ya aplicada)`);
        continue;
      }
      const sqlText = fs.readFileSync(path.join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sqlText);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`+ ${file} aplicada`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
    await grantToAppUser(client);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migracion fallo:', err.message);
  process.exit(1);
});
