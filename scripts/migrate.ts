import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
try { process.loadEnvFile(); } catch (error) { if ((error as NodeJS.ErrnoException).code!=="ENOENT") throw error; }
const connection = new pg.Client({connectionString:process.env.DATABASE_URL});
await connection.connect();
try {
 await connection.query("BEGIN");
 await connection.query("SELECT pg_advisory_xact_lock(4201500)");
 await connection.query('CREATE TABLE IF NOT EXISTS presidio_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
 for (const dir of (await readdir("prisma/migrations",{withFileTypes:true})).filter(d=>d.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name))) {
  if ((await connection.query('SELECT 1 FROM presidio_migrations WHERE name=$1',[dir.name])).rowCount) continue;
  await connection.query(await readFile(`prisma/migrations/${dir.name}/migration.sql`,"utf8"));
  await connection.query('INSERT INTO presidio_migrations(name) VALUES($1)',[dir.name]);
  console.log(dir.name);
 }
 await connection.query("COMMIT");
} catch (error) {
 await connection.query("ROLLBACK");
 throw error;
} finally {
 await connection.end();
}
