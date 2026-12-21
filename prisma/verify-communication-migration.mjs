import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import Database from "better-sqlite3";

const [recovery = "prisma/m-working-before-communication.db", workingCopy = "prisma/m-rehearsal.db",
  populated = "prisma/m-populated.db", fresh = "prisma/m-fresh.db", populatedBaseline] = process.argv.slice(2);
const baseline = populatedBaseline ?? JSON.parse(readFileSync("out/m-populated-baseline.json", "utf8")).path;
const latest = "20261216130000_thesis_communication";
const newTables = ["ThesisConversation", "ThesisMessage", "ThesisMessageAudience"];
const versions = readdirSync("prisma/migrations", { withFileTypes: true }).filter(item => item.isDirectory()).map(item => item.name).sort();
assert.equal(versions[15], latest);
const open = path => new Database(path, { readonly: true, fileMustExist: true });
const rows = (db, table) => db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
const schema = db => db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY name").all()
  .map(row => ({ ...row, sql: row.sql?.replace(/\r\n/g, "\n") ?? null }));
const sha = text => createHash("sha256").update(text).digest("hex");

function verify(db, count) {
  assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  const history = rows(db, "_prisma_migrations").sort((a, b) => a.migration_name.localeCompare(b.migration_name));
  assert.deepEqual(history.map(row => row.migration_name), versions.slice(0, count));
  for (const row of history) {
    const sql = readFileSync(`prisma/migrations/${row.migration_name}/migration.sql`, "utf8").replace(/\r\n/g, "\n");
    assert.ok(row.finished_at && !row.rolled_back_at && [sha(sql), sha(sql.replace(/\n/g, "\r\n"))].includes(row.checksum), row.migration_name);
  }
  if (count === 16) {
    for (const [index, table] of newTables.entries()) {
      assert.deepEqual(rows(db, table), []);
      const keys = db.pragma(`foreign_key_list(${table})`);
      assert.equal(keys.length, 2);
      assert.ok(keys.every(row => row.on_delete === "RESTRICT"), table);
      if (index !== 1) assert.ok(db.pragma(`index_list(${table})`).some(row => row.unique === 1 && (index === 0 ?
        row.name === "ThesisConversation_thesisId_academicPeriodId_key" : row.origin === "pk")), table);
    }
  }
}

const replay = open(fresh);
try {
  verify(replay, 16);
  for (const [baselineFile, migrated] of [[recovery, workingCopy], [baseline, populated]]) {
    const before = open(baselineFile), after = open(migrated);
    try {
      verify(before, 15); verify(after, 16);
      const original = schema(before);
      assert.deepEqual(schema(after).filter(row => !newTables.includes(row.tbl_name)), original);
      assert.deepEqual(schema(after), schema(replay));
      for (const { name, type } of original) if (type === "table") {
        const current = rows(after, name);
        assert.deepEqual(name === "_prisma_migrations" ? current.filter(row => row.migration_name !== latest) : current, rows(before, name), name);
      }
      console.log(`PASS ${migrated}: 16 checksums, existing rows and schema preserved, foreign keys and integrity, and empty communication tables.`);
    } finally { before.close(); after.close(); }
  }
  console.log(`PASS ${fresh}: 16 matching migration checksums and identical schema.`);
} finally { replay.close(); }
