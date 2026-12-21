import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createTransferFixture, publishNextFixturePeriod, transferDemoAdmin } from "./transfer-test-fixture.mjs";
import { chromeContext, formAction, freePort, wait } from "./verify-review-http.mjs";

const baseline = process.argv.slice(2).find(arg => !arg.startsWith("--")) ?? "prisma/l-fresh.db";
const f = await createTransferFixture(baseline);
const { db, prisma, kamal, admin, sara } = f;
const thesis = f.theses.get(2);
const learner = await f.student(2);
const supervision = `/faculty/supervision/${thesis.id}`;
const studentPage = "/student/thesis";
const adminPage = `/admin/theses/${thesis.id}`;
const submit = "Record semester outcome";
const fields = { outcome: "PASSED", remarks: "Fictional progression remarks.", confirm: "yes" };
const processes = [], sockets = [];
const count = () => db.prepare("SELECT count(*) FROM ThesisSemesterOutcome WHERE thesisId=?").pluck().get(thesis.id);
let period = await prisma.academicPeriod.findFirstOrThrow({ where: { status: "CURRENT" } });
const advance = async () => { period = await publishNextFixturePeriod(prisma, period); };

try {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  processes.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { env: f.env, stdio: "ignore", windowsHide: true }));
  await wait(async () => (await fetch(base + "/login")).ok, "production login");

  if (process.argv.includes("--browser")) {
    const supervisor = await chromeContext(base, "l-supervisor", processes, sockets);
    const student = await chromeContext(base, "l-student", processes, sockets);
    const administrator = await chromeContext(base, "l-admin", processes, sockets);
    const login = async (browser, email, landing) => {
      await browser.go("/login"); await browser.fields({ email, password: f.password });
      await browser.click("Sign in"); await browser.at(landing);
    };
    await login(supervisor, "kamal.uddin@gub-thesis.test", "/faculty/dashboard");
    await login(student, "proposal2@gub-thesis.test", "/student/dashboard");
    await login(administrator, transferDemoAdmin, "/admin/dashboard");
    for (const [index, stage] of ["A", "B", "C"].entries()) {
      await supervisor.go(supervision);
      await supervisor.viewport(index === 1 ? 1280 : 390);
      await supervisor.see(`Thesis ${stage}`);
      await supervisor.fields({ ...fields, confirm: true }, submit);
      await supervisor.click(submit);
      await wait(() => count() === index + 1, `Thesis ${stage} persisted`);
      if (stage !== "C") { await supervisor.see("Awaiting a subsequent academic period"); await advance(); }
    }
    await supervisor.see("Completed");
    await student.go(studentPage); await student.viewport(390);
    await student.see("Completed thesis"); await student.see(fields.remarks);
    await administrator.go(adminPage); await administrator.viewport(1280);
    await administrator.see("Completed"); await administrator.see(fields.remarks);
    console.log("PASS real Chrome at 390px and 1280px: supervisor A to C, semester wait, student completion and read-only Administrator history.");
  } else {
    const mint = userId => {
      const token = randomBytes(32).toString("base64url");
      db.prepare("INSERT INTO Session(id,tokenHash,userId,expiresAt) VALUES(?,?,?,?)")
        .run(randomUUID(), createHash("sha256").update(token).digest("hex"), userId, new Date(Date.now() + 3600000).toISOString());
      return "__Host-gub_session=" + token;
    };
    const supervisor = mint(kamal.userId), student = mint(learner.userId), administrator = mint(admin.id), other = mint(sara.userId);
    const request = (route, cookie, body) => fetch(base + route, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, redirect: "manual", body });
    const page = async (route, cookie) => (await request(route, cookie)).text();
    const post = async (cookie, metadata, input) => {
      const form = new FormData();
      for (const [name, value] of [...metadata, ...Object.entries(input)]) form.append(name, value);
      const result = await request(supervision, cookie, form);
      assert.ok(result.status < 500);
      return result.text();
    };
    const metadata = formAction(await page(supervision, supervisor), submit);
    for (const cookie of [undefined, student, administrator, other]) await post(cookie, metadata, fields);
    await post(supervisor, metadata, { ...fields, confirm: "no" });
    assert.equal(count(), 0);
    await post(supervisor, metadata, { ...fields, outcome: "NOT_PASSED" });
    await post(supervisor, metadata, fields);
    assert.equal(count(), 1);
    assert.match(await page(studentPage, student), /Thesis A/);
    assert.match(await page(studentPage, student), /Not Passed/);
    assert.doesNotMatch(await page(adminPage, administrator), /Record semester outcome/);
    await advance();
    await post(supervisor, metadata, fields);
    assert.equal(count(), 1);
    const next = formAction(await page(supervision, supervisor), submit);
    await post(supervisor, next, fields);
    assert.equal(count(), 2);
    assert.match(await page(studentPage, student), /Thesis B/);
    console.log("PASS production HTTP: unauthorized direct actions, confirmation, Not Passed, duplicate and stale submission, progression and read-only Administrator access.");
  }
} finally {
  sockets.forEach(socket => socket.close());
  processes.forEach(process => process.kill());
  await prisma.$disconnect(); db.close();
}
