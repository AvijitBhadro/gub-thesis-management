// Changes faculty login emails in the Turso database, from a list you review first.
//
//   npm run db:turso:faculty-emails -- --export     writes out/faculty-emails.csv with a suggested
//                                                   address for every teacher; edit the new_email column
//   npm run db:turso:faculty-emails -- --export --guess-rest
//                                                   also suggests firstname@cse.green.edu.bd (marked GUESS)
//                                                   for teachers without a known address
//   npm run db:turso:faculty-emails -- --apply      checks the edited file and applies it after you
//                                                   type CHANGE
//
// If out/known-emails.csv exists (columns: name,email), --export fills new_email only for teachers it can
// match to a known address, by name or by the address itself, and leaves everyone else blank (unchanged).
// Without that file, suggestions follow name@cse.green.edu.bd but are guesses: check each one.
// out/ is ignored by Git, so the file with names and emails is never committed. Changed accounts are
// signed out; their passwords stay the same. Only FACULTY accounts can be changed.
import "dotenv/config";

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { createClient } from "@libsql/client";

import { SetupError } from "./interactive-password";

const FILE = "out/faculty-emails.csv";
const KNOWN = "out/known-emails.csv";
const DOMAIN = "cse.green.edu.bd";
const TITLES = new Set(["prof", "dr", "mr", "ms", "mrs", "md", "mohammad", "mohammed", "engr", "sr"]);
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

const csvField = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
// Tolerates spelling variants such as Jannathul/Jannatul or Maowa/Mawa.
const sameWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && editDistance(a, b) <= (a.length >= 6 ? 2 : 1));
// exact: every word of the shorter name appears as-is in the longer one (a single word needs 4+ letters).
// fuzzy: the same with spelling tolerance (a single word then needs 6+ letters).
// loose (last resort, named entries only): similar spellings such as Razzaque/Razzak also count.
const looseWord = (a: string, b: string) => sameWord(a, b) ||
  (Math.min(a.length, b.length) >= 4 && (a.slice(0, 5) === b.slice(0, 5) || 1 - editDistance(a, b) / Math.max(a.length, b.length) >= 0.6));
function namesMatch(known: string[], actual: string[], level: 0 | 1 | 2) {
  const [short, long] = known.length <= actual.length ? [known, actual] : [actual, known];
  if (short.length === 0 || (short.length === 1 && short[0].length < (level ? 6 : 4))) return false;
  const same = [(a: string, b: string) => a === b, sameWord, looseWord][level];
  return short.every(w => long.some(x => same(w, x)));
}
const GENERIC = new Set(["syed", "sheikh", "abu", "abdul", "abdur", "abdullah", "al", "umme", "mst", "kazi"]);

function nameWords(name: string) {
  return name.toLowerCase().replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(w => w && !TITLES.has(w));
}

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url) throw new SetupError("TURSO_DATABASE_URL is not set in this terminal.");
  if (!url.startsWith("file:") && !authToken) throw new SetupError("TURSO_AUTH_TOKEN is not set in this terminal.");
  const target = url.startsWith("file:") ? url : `${new URL(url).protocol}//${new URL(url).host}`;
  const db = createClient({ url, authToken });
  const args = process.argv.slice(2);

  try {
    const faculty = (await db.execute(`
      SELECT u.id, u.email, u.name, COALESCE(f.employeeCode, '') AS code
      FROM "User" u LEFT JOIN "Faculty" f ON f.userId = u.id
      WHERE u.role = 'FACULTY' ORDER BY code, u.name`)).rows.map(r => ({
        id: String(r.id), email: String(r.email), name: String(r.name), code: String(r.code) }));
    if (!faculty.length) throw new SetupError("There are no faculty accounts.");

    if (args.includes("--export") && existsSync(KNOWN)) {
      const [, ...known] = parseCsv(readFileSync(KNOWN, "utf8").replace(/^\uFEFF/, ""));
      const entries = known.map(r => ({ name: (r[0] ?? "").trim(), email: (r[1] ?? "").trim().toLowerCase() }))
        .filter(e => e.email);
      const chosen = new Map<string, { email: string; why: string }>();
      const taken = new Set<string>();
      const unmatched: string[] = [];
      const words = faculty.map(f => nameWords(f.name));
      // Named entries first, then bare addresses matched through their local part (farhad@ -> ... Farhad).
      for (const e of [...entries.filter(e => e.name), ...entries.filter(e => !e.name)]) {
        if (taken.has(e.email)) continue;
        const key = e.name ? nameWords(e.name) : e.email.split("@")[0].split(/[._-]+/).filter(w => w.length >= 4);
        const find = (level: 0 | 1 | 2) => faculty.filter((_, i) => namesMatch(key, words[i], level) && !chosen.has(faculty[i].id));
        let hits = find(0);
        let level = 0;
        if (hits.length === 0) { hits = find(1); level = 1; }
        if (hits.length === 0 && e.name) { hits = find(2); level = 2; }
        if (hits.length !== 1) {
          unmatched.push(`${e.name || "(no name)"} <${e.email}>${hits.length > 1 ? " - matches several teachers" : ""}`);
          continue;
        }
        const how = level === 2 ? "closest name" : "matched name";
        chosen.set(hits[0].id, { email: e.email, why: e.name ? `${how} "${e.name}"` : `matched address ${e.email.split("@")[0]}` });
        taken.add(e.email);
      }
      // Optional guesses for everyone else: firstname@, or firstname_lastname@ where that would clash.
      const guesses = new Map<string, string>();
      if (args.includes("--guess-rest")) {
        const used = new Set([...taken, ...(await db.execute(`SELECT lower(email) AS e FROM "User"`)).rows.map(r => String(r.e))]);
        const rest = faculty.map((f, i) => ({ f, w: words[i].filter(x => !GENERIC.has(x)) }))
          .filter(x => !chosen.has(x.f.id) && x.w.length);
        const firstCount = new Map<string, number>();
        for (const x of rest) firstCount.set(x.w[0], (firstCount.get(x.w[0]) ?? 0) + 1);
        for (const x of rest) {
          const first = x.w[0];
          const options = [first, `${first}_${x.w.at(-1)}`, x.w.join("_")].filter((v, i, a) => a.indexOf(v) === i);
          const pick = options.find((o, i) => (i > 0 || (firstCount.get(first) ?? 0) === 1) && !used.has(`${o}@${DOMAIN}`));
          if (pick) { guesses.set(x.f.id, `${pick}@${DOMAIN}`); used.add(`${pick}@${DOMAIN}`); }
        }
      }
      const lines = ["code,name,current_email,new_email,note"];
      for (const f of faculty) {
        const c = chosen.get(f.id);
        const g = guesses.get(f.id);
        const note = c ? `CHECK: ${c.why}` : g ? "GUESS from name - verify or clear" : "no known address - unchanged";
        lines.push([f.code, f.name, f.email, c?.email ?? g ?? "", note].map(csvField).join(","));
      }
      mkdirSync("out", { recursive: true });
      writeFileSync(FILE, lines.join("\n") + "\n");
      console.log(`Matched ${chosen.size} of ${faculty.length} teachers to a known address.`);
      console.log(guesses.size ? `Guessed an address for ${guesses.size} more (marked GUESS in the file).`
        : "The rest stay unchanged.");
      if (unmatched.length) console.log(`Not used (no single clear match):\n  ${unmatched.join("\n  ")}`);
      console.log(`\nWrote ${FILE}. Open it in VS Code, check every filled new_email, save, then run with --apply.`);
      return;
    }

    if (args.includes("--export")) {
      // Suggest the last name word; where two teachers would share it, use given.last instead.
      const last = faculty.map(f => nameWords(f.name).at(-1) ?? "");
      const counts = new Map<string, number>();
      for (const l of last) counts.set(l, (counts.get(l) ?? 0) + 1);
      const lines = ["code,name,current_email,new_email,note"];
      faculty.forEach((f, i) => {
        const words = nameWords(f.name);
        const clash = (counts.get(last[i]) ?? 0) > 1;
        const local = clash && words.length > 1 ? `${words.at(-2)}.${last[i]}` : last[i];
        const note = clash ? "CHECK: name shared with another teacher" : "check";
        lines.push([f.code, f.name, f.email, local ? `${local}@${DOMAIN}` : "", note].map(csvField).join(","));
      });
      mkdirSync("out", { recursive: true });
      writeFileSync(FILE, lines.join("\n") + "\n");
      console.log(`Wrote ${faculty.length} teachers to ${FILE}`);
      console.log("Open it in VS Code, correct the new_email column, save, then run with --apply.");
      console.log("Leave new_email empty, or equal to current_email, to keep a teacher's address unchanged.");
      return;
    }

    if (!args.includes("--apply")) throw new SetupError("Use --export first, then --apply.");
    let text: string;
    try { text = readFileSync(FILE, "utf8").replace(/^\uFEFF/, ""); }
    catch { throw new SetupError(`${FILE} not found. Run with --export first.`); }
    const [header, ...rows] = parseCsv(text);
    const col = (n: string) => header.map(h => h.trim().toLowerCase()).indexOf(n);
    const [ci, ni] = [col("current_email"), col("new_email")];
    if (ci < 0 || ni < 0) throw new SetupError("The file must keep its current_email and new_email columns.");

    const byEmail = new Map(faculty.map(f => [f.email.toLowerCase(), f]));
    const everyone = new Map((await db.execute(`SELECT id, lower(email) AS e FROM "User"`)).rows
      .map(r => [String(r.e), String(r.id)]));
    const changes: { id: string; from: string; to: string; name: string }[] = [];
    const problems: string[] = [];
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      const line = i + 2;
      const from = (r[ci] ?? "").trim().toLowerCase();
      const to = (r[ni] ?? "").trim().toLowerCase();
      const teacher = byEmail.get(from);
      if (!teacher && to && byEmail.has(to)) return; // already applied earlier
      if (!teacher) return problems.push(`line ${line}: ${from || "(empty)"} is not a faculty account`);
      if (!to || to === from) return;
      if (!EMAIL.test(to) || to.length > 254) return problems.push(`line ${line}: "${to}" is not a valid email address`);
      if (seen.has(to)) return problems.push(`line ${line}: ${to} appears more than once in the file`);
      seen.add(to);
      changes.push({ id: teacher.id, from, to, name: teacher.name });
    });
    // A new address may free an old one; reject only if the taken address is not itself being changed away.
    const freed = new Set(changes.map(c => c.from));
    for (const c of changes) {
      const owner = everyone.get(c.to);
      if (owner && owner !== c.id && !freed.has(c.to)) problems.push(`${c.to} already belongs to another account`);
    }
    if (problems.length) throw new SetupError(`Nothing was changed. Fix these in ${FILE}:\n  ${problems.join("\n  ")}`);
    if (!changes.length) { console.log("No addresses differ from the current ones. Nothing to do."); return; }

    console.log(`Target: ${target}\n`);
    for (const c of changes) console.log(`  ${c.name.padEnd(34)} ${c.from}  ->  ${c.to}`);
    console.log(`\n${changes.length} faculty email(s) will change. Passwords stay the same; these teachers are signed out.`);
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await prompt.question("Type CHANGE to apply: ")).trim();
    prompt.close();
    if (answer !== "CHANGE") throw new SetupError("Cancelled. Nothing was changed.");

    // Two steps inside one transaction so that swapping addresses between teachers cannot collide.
    const stmts = [
      ...changes.map(c => ({ sql: `UPDATE "User" SET email = ? WHERE id = ?`, args: [`__moving__${c.id}`, c.id] })),
      ...changes.map(c => ({ sql: `UPDATE "User" SET email = ? WHERE id = ?`, args: [c.to, c.id] })),
      ...changes.map(c => ({ sql: `DELETE FROM "Session" WHERE "userId" = ?`, args: [c.id] })),
    ];
    await db.batch(stmts, "write");
    const confirmed = Number((await db.execute({
      sql: `SELECT count(*) FROM "User" WHERE email IN (${changes.map(() => "?").join(",")})`, args: changes.map(c => c.to) })).rows[0][0]);
    console.log(`Done: ${confirmed} of ${changes.length} teachers now sign in with their new address.`);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error instanceof SetupError ? error.message : error);
  process.exitCode = 1;
});
