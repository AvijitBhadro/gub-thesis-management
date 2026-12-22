// Applies prisma/migrations/*/migration.sql, in order and unchanged, to the Turso database named by
// TURSO_DATABASE_URL. Each applied file is recorded with its SHA-256 checksum, so reruns skip finished
// files and stop if a recorded file has since been edited.
//
//   npm run db:turso:status    report only, changes nothing
//   npm run db:turso:migrate   apply pending migrations, then run integrity checks
//
// Prisma's own "migrate deploy" talks to a local SQLite file, so it is not used against Turso.
import "dotenv/config";

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";

const MIGRATIONS = join(import.meta.dirname, "migrations");
const LEDGER = "_turso_migrations";
const apply = process.argv.includes("--apply");

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url) fail("TURSO_DATABASE_URL is not set. Add it to your local .env (never commit it).");
if (!url.startsWith("file:") && !authToken) fail("TURSO_AUTH_TOKEN is not set.");

const target = url.startsWith("file:") ? url : `${new URL(url).protocol}//${new URL(url).host}`;
console.log(`Target: ${target}`);

const db = createClient({ url, authToken });

const files = readdirSync(MIGRATIONS)
  .filter(name => statSync(join(MIGRATIONS, name)).isDirectory())
  .sort()
  .map(name => {
    const sql = readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8");
    return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
  });

const tables = async () =>
  (await db.execute(`SELECT name FROM sqlite_master WHERE type = 'table'
    AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'libsql_%' AND name NOT LIKE '_litestream%'`)).rows.map(r => r.name);

const existing = await tables();
const hasLedger = existing.includes(LEDGER);
if (!hasLedger && existing.length) {
  fail(`This database already has tables (${existing.slice(0, 5).join(", ")}...) but no ${LEDGER} record.\n` +
    "Use a new, empty Turso database. Nothing was changed.");
}

const applied = new Map();
if (hasLedger) {
  for (const row of (await db.execute(`SELECT name, checksum FROM ${LEDGER}`)).rows) applied.set(row.name, row.checksum);
}
for (const [name, checksum] of applied) {
  const file = files.find(f => f.name === name);
  if (!file) fail(`Recorded migration ${name} is missing from prisma/migrations. Nothing was changed.`);
  if (file.checksum !== checksum) fail(`Migration ${name} was edited after it was applied. Nothing was changed.`);
}

const pending = files.filter(f => !applied.has(f.name));
console.log(`${files.length} migrations: ${applied.size} applied, ${pending.length} pending.`);
for (const f of pending) console.log(`  pending  ${f.name}`);

if (!apply) {
  console.log(pending.length ? "\nRun npm run db:turso:migrate to apply them." : "\nSchema is up to date.");
  process.exit(0);
}

if (!hasLedger) {
  await db.execute(`CREATE TABLE ${LEDGER} (name TEXT NOT NULL PRIMARY KEY, checksum TEXT NOT NULL, appliedAt TEXT NOT NULL)`);
}

for (const f of pending) {
  process.stdout.write(`Applying ${f.name} ... `);
  try {
    // Each file manages its own BEGIN/COMMIT and foreign-key pragmas, so it runs exactly as written.
    await db.executeMultiple(f.sql);
  } catch (error) {
    console.log("FAILED");
    fail(`${error.message}\nStopped. If this was a new database, delete it in Turso, create a fresh one and rerun.`);
  }
  await db.execute({ sql: `INSERT INTO ${LEDGER} (name, checksum, appliedAt) VALUES (?, ?, ?)`,
    args: [f.name, f.checksum, new Date().toISOString()] });
  console.log("done");
}

// Integrity checks: dangling references, and whether this connection enforces foreign keys.
const dangling = (await db.execute("PRAGMA foreign_key_check")).rows;
if (dangling.length) fail(`foreign_key_check found ${dangling.length} broken reference(s).`);
const fkOn = Number((await db.execute("PRAGMA foreign_keys")).rows[0]?.[0] ?? 0) === 1;
let fkEnforced = false;
const probe = await db.transaction("write");
try {
  await probe.execute(`INSERT INTO "Session" ("id", "tokenHash", "userId", "expiresAt")
    VALUES ('__fk_probe__', '__fk_probe__', '__no_such_user__', '2000-01-01T00:00:00.000Z')`);
} catch {
  fkEnforced = true;
} finally {
  await probe.rollback();
}

console.log(`\nTables: ${(await tables()).length - 1} (plus ${LEDGER})`);
console.log(`Foreign keys: PRAGMA foreign_keys=${fkOn ? "ON" : "OFF"}, enforcement probe ${fkEnforced ? "PASSED" : "FAILED"}`);
if (!fkEnforced) {
  fail("Foreign keys are NOT enforced on this connection. Do not use this database for the demo until this is resolved.");
}
console.log("Schema ready.");
db.close();
