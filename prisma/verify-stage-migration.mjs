import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import Database from "better-sqlite3";

const [backup = "prisma/l-working-backup.db", rehearsal = "prisma/l-rehearsal.db",
  populatedBefore = "prisma/i-owner-73d21397-bb70-49a1-bfd6-71ffd1b7c9df.db",
  populatedAfter = "prisma/l-k-populated.db", fresh = "prisma/l-fresh.db"] = process.argv.slice(2);
const versions = readdirSync("prisma/migrations", { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
const latest = "20261216120000_thesis_stage_progression";
assert.equal(versions[14], latest);
const open = file => new Database(file, { readonly: true, fileMustExist: true });
const rows = (db, table) => db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
const objects = db => db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY name").all()
  .map(row => ({ ...row, sql: row.sql?.replace(/\r\n/g, "\n") ?? null }));
const digest = text => createHash("sha256").update(text).digest("hex");

function verify(db, count) {
  assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  const history = rows(db, "_prisma_migrations").sort((a, b) => a.migration_name.localeCompare(b.migration_name));
  assert.deepEqual(history.map(row => row.migration_name), versions.slice(0, count));
  for (const row of history) {
    const sql = readFileSync(`prisma/migrations/${row.migration_name}/migration.sql`, "utf8").replace(/\r\n/g, "\n");
    assert.ok(row.finished_at && !row.rolled_back_at && [digest(sql), digest(sql.replace(/\n/g, "\r\n"))].includes(row.checksum));
  }
  if (count === 15) {
    assert.deepEqual(rows(db, "ThesisSemesterOutcome"), []);
    assert.equal(db.pragma("foreign_key_list(ThesisSemesterOutcome)").filter(row => row.on_delete === "RESTRICT").length, 3);
    assert.ok(db.pragma("index_list(ThesisSemesterOutcome)").some(row => row.unique && row.name === "ThesisSemesterOutcome_thesisId_academicPeriodId_key"));
  }
}

const replay = open(fresh);
try {
  verify(replay, 15);
  for (const [source, migrated] of [[backup, rehearsal], [populatedBefore, populatedAfter]]) {
    const before = open(source), after = open(migrated);
    try {
      verify(before, 14);
      verify(after, 15);
      const original = objects(before);
      assert.deepEqual(objects(after).filter(row => row.tbl_name !== "ThesisSemesterOutcome"), original);
      assert.deepEqual(objects(after), objects(replay));
      for (const { name, type } of original) if (type === "table") {
        const preserved = rows(after, name);
        assert.deepEqual(name === "_prisma_migrations" ? preserved.filter(row => row.migration_name !== latest) : preserved, rows(before, name), name);
      }
      console.log(`PASS ${migrated}: 15 checksums, original rows and schema objects, integrity, foreign keys and empty outcome ledger.`);
    } finally { before.close(); after.close(); }
  }
  console.log(`PASS ${fresh}: 15 checksums and matching replay schema.`);
} finally { replay.close(); }
