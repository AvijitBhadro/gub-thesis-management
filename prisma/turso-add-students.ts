// Adds approved student accounts to the Turso database from out/students.csv (columns: student_id,name
// and optionally email). out/ is ignored by Git, so the list is never committed.
//
//   npm run db:turso:add-students                  preview only, changes nothing
//   npm run db:turso:add-students -- --apply       add them, after typing ADD and a shared password
//   add --no-academics to leave credits and CGPA empty, so each student completes their own profile
//
// Defaults: login <student_id>@student.green.edu.bd, department CSE, 120 credits, CGPA 3.00 (one neutral
// demo value for everyone), approved, no team. Students already present (same ID or email) are skipped.
import "dotenv/config";

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { createClient, type InStatement } from "@libsql/client";
import bcrypt from "bcryptjs";

import { readPassword, SetupError } from "./interactive-password";

const FILE = "out/students.csv";
const DOMAIN = "student.green.edu.bd";
const DEMO = { department: "CSE", credits: 120, cgpa: 3.0 };
const CODE = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,29}$/;
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

function parseCsv(text: string) {
  return text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim()).map(line => {
    const out: string[] = [];
    let field = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c;
      } else if (c === '"') quoted = true; else if (c === ",") { out.push(field); field = ""; } else field += c;
    }
    out.push(field);
    return out.map(f => f.trim());
  });
}

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url) throw new SetupError("TURSO_DATABASE_URL is not set in this terminal.");
  if (!url.startsWith("file:") && !authToken) throw new SetupError("TURSO_AUTH_TOKEN is not set in this terminal.");
  const target = url.startsWith("file:") ? url : `${new URL(url).protocol}//${new URL(url).host}`;
  const apply = process.argv.includes("--apply");
  const academics = !process.argv.includes("--no-academics");

  let text: string;
  try { text = readFileSync(FILE, "utf8"); } catch { throw new SetupError(`${FILE} not found. Create it first.`); }
  const [header, ...rows] = parseCsv(text);
  const col = (n: string) => header.map(h => h.toLowerCase()).indexOf(n);
  const [ci, ni, ei] = [col("student_id"), col("name"), col("email")];
  if (ci < 0 || ni < 0) throw new SetupError("The file needs student_id and name columns.");

  const db = createClient({ url, authToken });
  try {
    const existingCodes = new Set((await db.execute(`SELECT upper(studentCode) AS c FROM "Student"`)).rows.map(r => String(r.c)));
    const existingEmails = new Set((await db.execute(`SELECT lower(email) AS e FROM "User"`)).rows.map(r => String(r.e)));
    const problems: string[] = [];
    const toAdd: { code: string; name: string; email: string }[] = [];
    const skipped: string[] = [];
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      const line = i + 2;
      const code = (r[ci] ?? "").toUpperCase();
      const name = (r[ni] ?? "").replace(/\s+/g, " ");
      const email = ((ei >= 0 ? r[ei] : "") || `${code.toLowerCase()}@${DOMAIN}`).toLowerCase();
      if (!CODE.test(code)) return problems.push(`line ${line}: "${r[ci]}" is not a valid student ID`);
      if (!name || name.length > 120) return problems.push(`line ${line}: the name is missing or too long`);
      if (!EMAIL.test(email)) return problems.push(`line ${line}: "${email}" is not a valid email`);
      if (seen.has(code) || seen.has(email)) return problems.push(`line ${line}: ${code} appears twice in the file`);
      seen.add(code); seen.add(email);
      if (existingCodes.has(code) || existingEmails.has(email)) return skipped.push(`${code} ${name}`);
      toAdd.push({ code, name, email });
    });
    if (problems.length) throw new SetupError(`Nothing was changed. Fix these in ${FILE}:\n  ${problems.join("\n  ")}`);

    console.log(`Target: ${target}\n`);
    for (const s of toAdd) console.log(`  ${s.code.padEnd(12)} ${s.name.padEnd(32)} ${s.email}`);
    if (skipped.length) console.log(`\nAlready present, skipped: ${skipped.join(", ")}`);
    console.log(`\n${toAdd.length} student(s) to add: approved, department ${DEMO.department}, ` +
      (academics ? `${DEMO.credits} credits and CGPA ${DEMO.cgpa.toFixed(2)} (demo values), ` : "credits and CGPA left for them to fill, ") +
      "no team.");
    if (!toAdd.length) return;
    if (!apply) { console.log("\nPreview only: nothing was changed. Run again with --apply to add them."); return; }

    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new SetupError("Run --apply in an interactive terminal.");
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await prompt.question("\nType ADD to continue: ")).trim();
    prompt.close();
    if (answer !== "ADD") throw new SetupError("Cancelled. Nothing was changed.");
    console.log("Shared password for these students: 12 to 72 characters. Only * appears while you type.");
    const password = await readPassword("Password: ");
    if ([...password].length < 12 || Buffer.byteLength(password) > 72) {
      throw new SetupError("Use at least 12 characters and no more than 72 bytes. Nothing was changed.");
    }
    if (password !== await readPassword("Type it again: ")) throw new SetupError("The passwords do not match. Nothing was changed.");

    const hash = await bcrypt.hash(password, 12);
    const now = new Date().toISOString();
    const stmts: InStatement[] = [];
    for (const s of toAdd) {
      const userId = randomUUID();
      stmts.push({
        sql: `INSERT INTO "User" (id, email, passwordHash, name, role, isActive, studentApprovedAt, createdAt, updatedAt)
              VALUES (?, ?, ?, ?, 'STUDENT', 1, ?, ?, ?)`,
        args: [userId, s.email, hash, s.name, now, now, now],
      }, {
        sql: `INSERT INTO "Student" (id, userId, studentCode, department, completedCredits, cgpa, createdAt, updatedAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [randomUUID(), userId, s.code, DEMO.department, academics ? DEMO.credits : null, academics ? DEMO.cgpa : null, now, now],
      });
    }
    await db.batch(stmts, "write");
    const added = Number((await db.execute({
      sql: `SELECT count(*) FROM "Student" WHERE upper(studentCode) IN (${toAdd.map(() => "?").join(",")})`,
      args: toAdd.map(s => s.code) })).rows[0][0]);
    console.log(`Added ${added} of ${toAdd.length} students. They sign in with <student ID>@${DOMAIN} and the shared password.`);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error instanceof SetupError ? error.message : error);
  process.exitCode = 1;
});
