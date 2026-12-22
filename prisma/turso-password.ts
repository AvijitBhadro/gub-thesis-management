// Lists accounts in the Turso database, or sets new passwords for them.
// Passwords are stored one-way (bcrypt), so a forgotten password cannot be read back, only replaced.
//
//   npm run db:turso:accounts                           list every account (email, role, name, code)
//   npm run db:turso:password -- <email>                set a new password for one account
//   npm run db:turso:password -- --all-except-admin     one shared password for every faculty and student
//
// Uses TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from this terminal. Existing sign-ins of changed accounts end.
import "dotenv/config";

import { createInterface } from "node:readline/promises";
import { createClient, type InValue } from "@libsql/client";
import bcrypt from "bcryptjs";

import { readPassword, SetupError } from "./interactive-password";

const { stdin, stdout } = process;

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url) throw new SetupError("TURSO_DATABASE_URL is not set in this terminal.");
  if (!url.startsWith("file:") && !authToken) throw new SetupError("TURSO_AUTH_TOKEN is not set in this terminal.");
  const target = url.startsWith("file:") ? url : `${new URL(url).protocol}//${new URL(url).host}`;
  const db = createClient({ url, authToken });
  const args = process.argv.slice(2);

  try {
    if (args.includes("--list")) {
      const rows = (await db.execute(`
        SELECT u.role, u.email, u.name, u.isActive, COALESCE(s.studentCode, f.employeeCode, '') AS code
        FROM "User" u LEFT JOIN "Student" s ON s.userId = u.id LEFT JOIN "Faculty" f ON f.userId = u.id
        ORDER BY CASE u.role WHEN 'ADMIN' THEN 0 WHEN 'FACULTY' THEN 1 ELSE 2 END, code, u.email`)).rows;
      console.log(`Accounts in ${target}\n`);
      console.log("Role".padEnd(9) + "Code".padEnd(14) + "Email".padEnd(40) + "Name");
      for (const r of rows) {
        console.log(String(r.role).padEnd(9) + String(r.code).padEnd(14) + String(r.email).padEnd(40) +
          String(r.name) + (Number(r.isActive) ? "" : "  (inactive)"));
      }
      console.log(`\n${rows.length} accounts.`);
      return;
    }

    if (!stdin.isTTY || !stdout.isTTY) throw new SetupError("Run this command in an interactive terminal.");
    const all = args.includes("--all-except-admin");
    const email = args.find(a => !a.startsWith("--"))?.trim().toLowerCase();
    if (!all && !email) throw new SetupError("Give an email address, or --all-except-admin.");

    const where = all ? `role IN ('FACULTY', 'STUDENT')` : `lower(trim(email)) = ?`;
    const params: InValue[] = all ? [] : [email!];
    const users = (await db.execute({ sql: `SELECT id, email, role FROM "User" WHERE ${where} ORDER BY email`, args: params })).rows;
    if (!users.length) throw new SetupError(all ? "There are no faculty or student accounts." : `No account has the email ${email}.`);

    console.log(`Target: ${target}`);
    console.log(all ? `This sets ONE shared password for ${users.length} faculty and student accounts. Admin accounts are not changed.`
      : `Account: ${users[0].email} (${users[0].role})`);
    const prompt = createInterface({ input: stdin, output: stdout });
    const word = all ? "SET ALL" : "SET";
    const answer = (await prompt.question(`Type ${word} to continue: `)).trim();
    prompt.close();
    if (answer !== word) throw new SetupError("Cancelled. Nothing was changed.");

    console.log("Use 12 to 72 characters. Nothing appears while you type except *.");
    const password = await readPassword("New password: ");
    if ([...password].length < 12 || Buffer.byteLength(password) > 72) {
      throw new SetupError("Use at least 12 characters and no more than 72 bytes. Nothing was changed.");
    }
    if (password !== await readPassword("Type it again: ")) throw new SetupError("The passwords do not match. Nothing was changed.");

    const hash = await bcrypt.hash(password, 12);
    const ids = users.map(u => String(u.id));
    const marks = ids.map(() => "?").join(", ");
    await db.batch([
      { sql: `UPDATE "User" SET "passwordHash" = ? WHERE "id" IN (${marks})`, args: [hash, ...ids] },
      { sql: `DELETE FROM "Session" WHERE "userId" IN (${marks})`, args: ids },
    ], "write");
    console.log(`Password updated for ${ids.length} account(s). Sign in with it on the live site.`);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error instanceof SetupError ? error.message : error);
  process.exitCode = 1;
});
