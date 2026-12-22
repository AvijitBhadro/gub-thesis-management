// Copies all application data from a local SQLite database file into the Turso database named by
// TURSO_DATABASE_URL, replacing what Turso holds now. The Turso schema must already be built with
// db:turso:migrate, and the local file must be on the same 16 migrations.
//
//   npm run db:turso:import -- <path-to-local.db>             check only, changes nothing
//   npm run db:turso:import -- <path-to-local.db> --replace   copy, after typing REPLACE
//
// Everything runs as one atomic batch: if any row fails, Turso is left exactly as it was.
// Login sessions are not copied, so everyone signs in again on the live site.
import "dotenv/config";

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import Database from "better-sqlite3";
import { createClient } from "@libsql/client";

const SKIP_DATA = new Set(["Session"]);
const INTERNAL = /^(sqlite_|libsql_|_litestream|_prisma_migrations$|_turso_migrations$)/;

function fail(message, changed = false) {
  console.error(`\n${message}${changed ? "" : "\nNothing was changed."}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const file = args.find(a => !a.startsWith("--"));
if (!file) fail("Give the path of your local database file, for example:\n  npm run db:turso:import -- ../gub-thesis-management/prisma/dev.db");
const sourcePath = resolve(file.replace(/^file:/, ""));
if (!existsSync(sourcePath)) fail(`File not found: ${sourcePath}`);

const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url) fail("TURSO_DATABASE_URL is not set in this terminal.");
if (!url.startsWith("file:") && !authToken) fail("TURSO_AUTH_TOKEN is not set in this terminal.");
const target = url.startsWith("file:") ? url : `${new URL(url).protocol}//${new URL(url).host}`;

const src = new Database(sourcePath, { readonly: true, fileMustExist: true });
const dst = createClient({ url, authToken });

console.log(`Source (local): ${sourcePath}`);
console.log(`Target (Turso): ${target}\n`);

// 1. Both databases must have exactly the same tables and indexes.
const schemaSql = `SELECT type, name, sql FROM sqlite_master
  WHERE type IN ('table', 'index') AND sql IS NOT NULL ORDER BY type, name`;
// Whitespace and line endings (Windows CRLF vs LF checkouts) carry no meaning in a definition.
const keep = rows => rows.filter(r => !INTERNAL.test(r.name))
  .map(r => `${r.type} ${r.name}: ${String(r.sql).replace(/\s+/g, " ").trim()}`);
const srcSchema = keep(src.prepare(schemaSql).all());
const dstSchema = keep((await dst.execute(schemaSql)).rows);
if (!dstSchema.length) fail("The Turso database has no tables yet. Run npm run db:turso:migrate first.");
const onlySrc = srcSchema.filter(s => !dstSchema.includes(s)).map(s => s.split(":")[0]);
const onlyDst = dstSchema.filter(s => !srcSchema.includes(s)).map(s => s.split(":")[0]);
if (onlySrc.length || onlyDst.length) {
  fail("The local file and Turso have different database structures, so the local file is probably on an\n" +
    "older or newer set of migrations.\n" +
    (onlySrc.length ? `  Only in local file: ${onlySrc.join(", ")}\n` : "") +
    (onlyDst.length ? `  Only in Turso:      ${onlyDst.join(", ")}` : ""));
}

// Stricter second check: every table's columns must match exactly.
for (const t of src.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).pluck().all().filter(n => !INTERNAL.test(n))) {
  const shape = rows => JSON.stringify(rows.map(c => [c.name, String(c.type).toUpperCase(), Number(c.notnull), Number(c.pk)]));
  const a = shape(src.prepare(`PRAGMA table_info("${t}")`).all());
  const b = shape((await dst.execute(`PRAGMA table_info("${t}")`)).rows);
  if (a !== b) fail(`Table ${t} has different columns in the local file and in Turso.`);
}

// 2. Order tables so parents come before the rows that point to them.
const tables = src.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`).pluck().all()
  .filter(name => !INTERNAL.test(name));
const parents = new Map(tables.map(t => [t, new Set(
  src.prepare(`PRAGMA foreign_key_list("${t}")`).all().map(f => f.table).filter(p => p !== t && tables.includes(p)))]));
const order = [];
const placed = new Set();
while (order.length < tables.length) {
  const next = tables.find(t => !placed.has(t) && [...parents.get(t)].every(p => placed.has(p)));
  if (!next) fail("The tables reference each other in a loop, which this script cannot order.");
  order.push(next);
  placed.add(next);
}

// 3. Report what would change.
const quote = name => `"${name.replaceAll('"', '""')}"`;
const srcCount = t => src.prepare(`SELECT count(*) FROM ${quote(t)}`).pluck().get();
const dstCount = async t => Number((await dst.execute(`SELECT count(*) FROM ${quote(t)}`)).rows[0][0]);
let copyTotal = 0, deleteTotal = 0;
console.log("Table".padEnd(34) + "local rows".padStart(11) + "  Turso now".padStart(11));
for (const t of order) {
  const s = SKIP_DATA.has(t) ? 0 : srcCount(t);
  const d = await dstCount(t);
  copyTotal += s;
  deleteTotal += d;
  if (s || d) console.log(t.padEnd(34) + String(s).padStart(11) + String(d).padStart(11) + (SKIP_DATA.has(t) ? "  (sessions are not copied)" : ""));
}
console.log(`\nRows to copy: ${copyTotal}. Rows now in Turso that will be removed: ${deleteTotal}.`);

const accounts = src.prepare(`SELECT role, count(*) AS n FROM "User" GROUP BY role ORDER BY role`).all();
console.log(`Accounts after copying: ${accounts.map(a => `${a.n} ${a.role}`).join(", ") || "none"}`);
const admins = src.prepare(`SELECT email FROM "User" WHERE role = 'ADMIN' AND isActive = 1 ORDER BY email`).pluck().all();
console.log(`Active administrator logins: ${admins.join(", ") || "NONE (you could not sign in as admin!)"}`);
console.log("All accounts keep the passwords they have in the local file.");

if (!replace) {
  console.log("\nCheck only: nothing was changed. To copy, run the same command with --replace at the end.");
  process.exit(0);
}
if (!admins.length) fail("The local file has no active administrator, so you could not manage the live site.");
if (copyTotal > 20000) fail(`${copyTotal} rows is more than this one-step copy is meant for.`);

// 4. Confirm, then delete children-first and insert parents-first in one atomic batch.
const prompt = createInterface({ input: process.stdin, output: process.stdout });
const answer = (await prompt.question(`\nType REPLACE to delete the ${deleteTotal} rows in Turso and copy ${copyTotal} rows: `)).trim();
prompt.close();
if (answer !== "REPLACE") fail("Cancelled.");

const toValue = v => (Buffer.isBuffer(v) ? new Uint8Array(v) : v);
const statements = ["PRAGMA defer_foreign_keys = ON"];
for (const t of [...order].reverse()) statements.push(`DELETE FROM ${quote(t)}`);
for (const t of order) {
  if (SKIP_DATA.has(t)) continue;
  const cols = src.prepare(`PRAGMA table_info(${quote(t)})`).all().map(c => c.name);
  const sql = `INSERT INTO ${quote(t)} (${cols.map(quote).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
  for (const row of src.prepare(`SELECT ${cols.map(quote).join(", ")} FROM ${quote(t)}`).raw().all()) {
    statements.push({ sql, args: row.map(toValue) });
  }
}
process.stdout.write(`Copying (${statements.length} statements in one transaction) ... `);
try {
  await dst.batch(statements, "write");
} catch (error) {
  console.log("FAILED");
  fail(`${error.message}\nThe whole copy was rolled back, so Turso still holds exactly what it had before.`);
}
console.log("done");

// 5. Verify: every table's rows must match the local file exactly.
const norm = v => (v instanceof ArrayBuffer ? Buffer.from(v).toString("hex") : Buffer.isBuffer(v) ? v.toString("hex")
  : typeof v === "bigint" ? Number(v) : v);
const digest = rows => createHash("sha256").update(JSON.stringify(rows.map(r => r.map(norm)))).digest("hex");
let mismatches = 0;
for (const t of order) {
  const cols = src.prepare(`PRAGMA table_info(${quote(t)})`).all().map(c => c.name);
  const sel = `SELECT ${cols.map(quote).join(", ")} FROM ${quote(t)} ORDER BY ${cols.map(quote).join(", ")}`;
  const local = SKIP_DATA.has(t) ? [] : src.prepare(sel).raw().all();
  const remote = (await dst.execute(sel)).rows.map(r => cols.map((_, i) => r[i]));
  if (local.length !== remote.length || digest(local) !== digest(remote)) {
    mismatches++;
    console.log(`  MISMATCH in ${t}: local ${local.length} rows, Turso ${remote.length} rows`);
  }
}
const broken = (await dst.execute("PRAGMA foreign_key_check")).rows.length;
if (mismatches || broken) {
  fail(`The copy finished, but verification failed (${mismatches} table(s) differ, ${broken} broken reference(s)).\n` +
    "Do not use the live site yet; send this output for help.", true);
}
console.log(`Verified: all ${order.length} tables match the local file row for row, with no broken references.`);
console.log("Sign in on the live site with your local accounts. Everyone must sign in again.");
src.close();
dst.close();
