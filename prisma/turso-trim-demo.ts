// Trims the N6 demonstration data in the Turso database to a small showcase, keeping every record
// that a demo story uses (teams, proposals, theses, transfers, withdrawals, chats).
//
//   npm run db:turso:trim-demo              preview only, changes nothing
//   npm run db:turso:trim-demo -- --apply   apply after typing TRIM
//
// Keeps 3 Research Cells and 8 appointments, removes unused cells and appointments, and removes demo
// students that have no team, invitation or other record. Teacher accounts, added students, passwords
// and emails are untouched. Everything removed can be restored from the N6 file with db:turso:import.
import "dotenv/config";

import { createInterface } from "node:readline/promises";
import { createClient, type InStatement } from "@libsql/client";

import { SetupError } from "./interactive-password";

const KEEP_APPOINTMENTS: Record<string, string[]> = {
  "DEMO-AIML": ["DEMO-H", "DEMO-X", "DEMO-Y", "DEMO-F01"],
  "DEMO-CV": ["DEMO-F17", "DEMO-F18"],
  "DEMO-BIO": ["DEMO-F38", "DEMO-F41"],
};
const REMOVE_STUDENTS = ["DEMO-213-S24", "DEMO-213-S25"];

// Every table and column that can point at a student; a student is removed only if none does.
const STUDENT_REFS: [string, string][] = [
  ["GroupMember", "studentId"], ["TeamInvitation", "inviterId"], ["TeamInvitation", "recipientId"],
  ["ThesisProposal", "submittedById"], ["ThesisProposal", "withdrawnById"], ["ThesisProposalParticipant", "studentId"],
  ["ContinuingThesisParticipant", "studentId"], ["ContinuingMembershipChange", "studentId"],
  ["WithdrawalClearance", "studentId"], ["Application", "submittedById"],
];
const USER_REFS: [string, string][] = [["ThesisMessage", "senderId"], ["ThesisMessageAudience", "userId"]];

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url) throw new SetupError("TURSO_DATABASE_URL is not set in this terminal.");
  if (!url.startsWith("file:") && !authToken) throw new SetupError("TURSO_AUTH_TOKEN is not set in this terminal.");
  const target = url.startsWith("file:") ? url : `${new URL(url).protocol}//${new URL(url).host}`;
  const db = createClient({ url, authToken });
  const one = async (sql: string, args: (string | number)[] = []) => Number((await db.execute({ sql, args })).rows[0][0]);

  try {
    const cells = (await db.execute(`SELECT id, code, name FROM "ResearchCell" ORDER BY code`)).rows
      .map(r => ({ id: String(r.id), code: String(r.code), name: String(r.name) }));
    for (const code of Object.keys(KEEP_APPOINTMENTS)) {
      if (!cells.some(c => c.code === code)) throw new SetupError(`Research Cell ${code} was not found: this is not the N6 demo data.`);
    }
    const removeCells = cells.filter(c => !(c.code in KEEP_APPOINTMENTS));
    for (const c of removeCells) {
      if (await one(`SELECT count(*) FROM "ThesisProposal" WHERE researchCellId = ?`, [c.id])) {
        throw new SetupError(`Research Cell ${c.code} has proposals, so it cannot be removed. Nothing was changed.`);
      }
    }
    const appts = (await db.execute(`
      SELECT r.researchCellId AS cellId, c.code AS cell, f.id AS facultyId, f.employeeCode AS emp, u.name, r.isHead
      FROM "ResearchCellFaculty" r JOIN "ResearchCell" c ON c.id = r.researchCellId
      JOIN "Faculty" f ON f.id = r.facultyId JOIN "User" u ON u.id = f.userId ORDER BY c.code, r.isHead DESC, f.employeeCode`)).rows
      .map(r => ({ cellId: String(r.cellId), cell: String(r.cell), facultyId: String(r.facultyId), emp: String(r.emp), name: String(r.name), head: Number(r.isHead) }));
    const keep = appts.filter(a => KEEP_APPOINTMENTS[a.cell]?.includes(a.emp));
    const drop = appts.filter(a => !KEEP_APPOINTMENTS[a.cell]?.includes(a.emp));

    const students: { code: string; studentId: string; userId: string }[] = [];
    const blocked: string[] = [];
    for (const code of REMOVE_STUDENTS) {
      const row = (await db.execute({ sql: `SELECT id, userId FROM "Student" WHERE studentCode = ?`, args: [code] })).rows[0];
      if (!row) continue;
      const s = { code, studentId: String(row.id), userId: String(row.userId) };
      let refs = 0;
      for (const [t, c] of STUDENT_REFS) refs += await one(`SELECT count(*) FROM "${t}" WHERE "${c}" = ?`, [s.studentId]);
      for (const [t, c] of USER_REFS) refs += await one(`SELECT count(*) FROM "${t}" WHERE "${c}" = ?`, [s.userId]);
      if (refs) blocked.push(code); else students.push(s);
    }

    console.log(`Target: ${target}\n`);
    console.log(`Research Cells: ${cells.length} -> ${cells.length - removeCells.length}`);
    for (const c of removeCells) console.log(`  remove cell  ${c.code.padEnd(11)} ${c.name}`);
    console.log(`\nAppointments: ${appts.length} -> ${keep.length}. Kept:`);
    for (const a of keep) console.log(`  ${a.cell.padEnd(11)} ${a.name}${a.head ? "  (Head)" : ""}`);
    console.log(`\nDemo students removed: ${students.map(s => s.code).join(", ") || "none"}` +
      (blocked.length ? ` (kept because they have records: ${blocked.join(", ")})` : ""));
    console.log("Teams, proposals, theses, transfers, withdrawals, chats, teacher accounts and added students stay.");
    if (!drop.length && !removeCells.length && !students.length) { console.log("\nAlready trimmed. Nothing to do."); return; }
    if (!process.argv.includes("--apply")) { console.log("\nPreview only: nothing was changed. Run again with --apply."); return; }

    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new SetupError("Run --apply in an interactive terminal.");
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await prompt.question("\nType TRIM to apply: ")).trim();
    prompt.close();
    if (answer !== "TRIM") throw new SetupError("Cancelled. Nothing was changed.");

    const stmts: InStatement[] = [
      ...drop.map(a => ({ sql: `DELETE FROM "ResearchCellFaculty" WHERE researchCellId = ? AND facultyId = ?`, args: [a.cellId, a.facultyId] })),
      ...removeCells.map(c => ({ sql: `DELETE FROM "ResearchCell" WHERE id = ?`, args: [c.id] })),
      ...students.flatMap(s => [
        { sql: `DELETE FROM "Session" WHERE userId = ?`, args: [s.userId] },
        { sql: `DELETE FROM "Student" WHERE id = ?`, args: [s.studentId] },
        { sql: `DELETE FROM "User" WHERE id = ?`, args: [s.userId] },
      ]),
    ];
    // One transaction: if any row is still referenced, the database refuses and nothing changes.
    await db.batch(stmts, "write");
    const broken = (await db.execute("PRAGMA foreign_key_check")).rows.length;
    console.log(`Done: ${await one(`SELECT count(*) FROM "ResearchCell"`)} cells, ` +
      `${await one(`SELECT count(*) FROM "ResearchCellFaculty"`)} appointments, ` +
      `${await one(`SELECT count(*) FROM "Student"`)} students. Broken references: ${broken}.`);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error instanceof SetupError ? error.message : error);
  process.exitCode = 1;
});
