import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createTransferFixture, publishNextFixturePeriod } from "./transfer-test-fixture.mjs";
import { chromeContext, formAction, freePort, wait } from "./verify-review-http.mjs";

const baseline = process.argv.slice(2).find(arg => !arg.startsWith("--")) ?? "prisma/m-fresh.db";
const f = await createTransferFixture(baseline);
const { api, db, prisma, admin, kamal, farhana, sara } = f;
const thesis = f.theses.get(2), other = f.theses.get(14);
const student = await f.student(2), outsider = await f.student(14);
let period = await prisma.academicPeriod.findFirstOrThrow({ where: { status: "CURRENT" } });
const processes = [], sockets = [];
const studentRoute = "/student/communication", facultyRoute = "/faculty/supervision/communication";
const facultyThread = `${facultyRoute}?thesis=${thesis.id}`;
const contents = "<em data-fictional>Fictional literal markup</em>\nSecond line";
const message = db.prepare("SELECT * FROM ThesisMessage WHERE body=?");

try {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  processes.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { env: f.env, stdio: "ignore", windowsHide: true }));
  await wait(async () => (await fetch(base + "/login")).ok, "production login");
  if (process.argv.includes("--browser")) {
    const participant = await chromeContext(base, "m-student", processes, sockets);
    const supervisor = await chromeContext(base, "m-supervisor", processes, sockets);
    const login = async (browser, email, landing) => {
      await browser.go("/login"); await browser.fields({ email, password: f.password });
      await browser.click("Sign in"); await browser.at(landing);
    };
    await login(participant, "proposal2@gub-thesis.test", "/student/dashboard");
    await login(supervisor, "kamal.uddin@gub-thesis.test", "/faculty/dashboard");
    await participant.go(studentRoute); await participant.viewport(390);
    await participant.fields({ message: contents }, "Send message");
    await participant.click("Send message");
    await participant.see("Fictional literal markup");
    assert.equal(await participant.evaluate("document.querySelector('[data-fictional]') === null"), true);
    assert.equal(await participant.evaluate(`Array.from(document.querySelectorAll('li p')).some(p=>p.textContent===${JSON.stringify(contents)})`), true);
    await supervisor.go(facultyThread, facultyRoute); await supervisor.viewport(1280);
    await supervisor.see("Fictional literal markup");
    await supervisor.fields({ message: "Fictional supervisor reply" }, "Send message");
    await supervisor.click("Send message");
    await wait(() => message.get("Fictional supervisor reply"), "supervisor reply persisted");
    await participant.click("Refresh messages");
    await participant.see("Fictional supervisor reply");
    const id = message.get(contents).conversationId;
    period = await publishNextFixturePeriod(prisma, period);
    await participant.go(`${studentRoute}?conversation=${id}`, studentRoute);
    await participant.see("Read-only conversation");
    await participant.see("Fictional supervisor reply");
    assert.equal(await participant.evaluate("Array.from(document.querySelectorAll('button')).some(b=>b.innerText==='Send message')"), false);
    await participant.go(studentRoute);
    await participant.see("No messages to display");
    console.log("PASS Chrome at 390px and 1280px: protected student and faculty conversations, escaped multiline text, send, refresh, and read-only period history.");
  } else {
    const mint = userId => {
      const token = randomBytes(32).toString("base64url");
      db.prepare("INSERT INTO Session(id,tokenHash,userId,expiresAt) VALUES(?,?,?,?)")
        .run(randomUUID(), createHash("sha256").update(token).digest("hex"), userId, new Date(Date.now() + 3600000).toISOString());
      return "__Host-gub_session=" + token;
    };
    const learner = mint(student.userId), notMember = mint(outsider.userId), supervisor = mint(kamal.userId), administrator = mint(admin.id), head = mint(farhana.userId);
    const request = (route, cookie, body) => fetch(base + route, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, redirect: "manual", body });
    const page = async (route, cookie) => (await request(route, cookie)).text();
    const post = async (route, cookie, metadata, entries) => {
      const body = new FormData();
      for (const [key, value] of [...metadata, ...entries]) body.append(key, value);
      const response = await request(route, cookie, body);
      assert.ok(response.status < 500, `Unexpected HTTP ${response.status}`);
      return response.text();
    };
    assert.equal((await request(studentRoute)).status, 307);
    const metadata = formAction(await page(studentRoute, learner), "Send message");
    for (const cookie of [undefined, notMember, administrator, head]) await post(studentRoute, cookie, metadata, [["message", "Blocked message"]]);
    await post(studentRoute, learner, metadata, [["message", "  "], ["message", "duplicate field"]]);
    assert.equal(await prisma.thesisMessage.count(), 0);
    await post(studentRoute, learner, metadata, [["message", contents], ["senderId", admin.id]]);
    assert.equal(message.get(contents).senderId, student.userId);
    const id = message.get(contents).conversationId;
    const own = await page(facultyThread, supervisor);
    assert.match(own, /Fictional literal markup/);
    assert.doesNotMatch(own, /<em data-fictional>/);
    assert.match(own, /&lt;em data-fictional&gt;/);
    const foreignCursor = await api.sendThesisMessage({ id: sara.userId, role: "FACULTY" }, {
      thesisId: other.id, periodId: period.id, revision: other.managementRevision,
    }, "Fixture cursor of another team");
    assert.doesNotMatch(await page(`${studentRoute}?before=${foreignCursor.id}`, learner), /Fixture cursor of another team/);
    for (const [route, cookie] of [[studentRoute, notMember], [facultyRoute, head], [facultyRoute, administrator]]) {
      const html = await page(`${route}?conversation=${id}`, cookie);
      assert.doesNotMatch(html, /Fictional literal markup|Demo Proposal Pair|Dr\. Kamal Uddin/);
    }
    period = await publishNextFixturePeriod(prisma, period);
    await post(studentRoute, learner, metadata, [["message", "Stale period message"]]);
    assert.equal(await prisma.thesisMessage.count(), 2);
    assert.match(await page(`${studentRoute}?conversation=${id}`, learner), /Read-only conversation/);
    await prisma.session.deleteMany({ where: { userId: student.userId } });
    const freshForm = formAction(await page(facultyThread, supervisor), "Send message");
    await post(studentRoute, learner, freshForm, [["message", "Revoked session message"]]);
    assert.equal(await prisma.thesisMessage.count(), 2);
    console.log("PASS production HTTP: anonymous and role guards, cross-team metadata isolation, validation, server sender attribution, literal text, stale period and revoked session rejection.");
  }
} finally {
  sockets.forEach(socket => socket.close());
  processes.forEach(process => process.kill());
  await prisma.$disconnect(); db.close();
}
