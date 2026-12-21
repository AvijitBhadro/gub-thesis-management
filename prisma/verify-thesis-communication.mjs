import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createTransferFixture, publishNextFixturePeriod } from "./transfer-test-fixture.mjs";

process.env.NODE_ENV = "production";
const script = fileURLToPath(import.meta.url);
const asFaculty = ({ userId: id }) => ({ id, role: "FACULTY" });
const asStudent = ({ userId: id }) => ({ id, role: "STUDENT" });
const bodies = view => view.thread?.messages.map(row => row.body) ?? [];

async function worker(bundle, serialized) {
  const api = await import(pathToFileURL(bundle).href);
  const [operation, args] = JSON.parse(serialized);
  const run = {
    send: api.sendThesisMessage, transfer: api.transferOperations.execute,
    reassign: api.reassignmentOperations.decide, withdraw: api.recordThesisWithdrawal,
    complete: api.recordSemesterOutcome,
    archive: id => api.prisma.academicPeriod.update({ where: { id, status: "CURRENT" }, data: { status: "ARCHIVED" } }),
  }[operation];
  try {
    const ready = once(process, "message"); process.send("ready"); await ready;
    await run(...args);
    process.send({ ok: true });
  } catch (error) { process.send({ ok: false, message: error.message }); }
  finally { await api.prisma.$disconnect(); process.disconnect(); }
}

async function compete(bundle, jobs) {
  const children = jobs.map(job => fork(script, ["--worker", bundle, JSON.stringify(job)], { stdio: ["ignore", "inherit", "inherit", "ipc"] }));
  const receive = child => Promise.race([once(child, "message").then(([message]) => message),
    once(child, "exit").then(([code]) => { throw Error(`Communication worker exited (${code}).`); })]);
  try {
    assert.deepEqual(await Promise.all(children.map(receive)), jobs.map(() => "ready"));
    const result = Promise.all(children.map(receive));
    children.forEach(child => child.send("go"));
    return await result;
  } finally { children.forEach(child => { if (child.connected) child.disconnect(); }); }
}

async function verify(baseline) {
  const f = await createTransferFixture(baseline);
  const { prisma, api, db, bundle, admin, kamal, sara, farhana, rafi } = f;
  const source = f.theses.get(2), receiving = f.theses.get(14), unrelated = f.theses.get(15);
  const leader = asStudent(await f.student(2)), mover = asStudent(await f.student(3)), peer = asStudent(await f.student(14));
  const administrator = { id: admin.id, role: "ADMIN" };
  const { sendThesisMessage: send, readThesisCommunication: read } = api;
  const snapshot = () => ["ThesisConversation", "ThesisMessage", "ThesisMessageAudience"].map(table =>
    db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all());
  const conversation = async (thesisId, periodId = period.id) => (await prisma.thesisConversation.findUniqueOrThrow({
    where: { thesisId_academicPeriodId: { thesisId, academicPeriodId: periodId } }, select: { id: true },
  })).id;
  let period = await prisma.academicPeriod.findFirstOrThrow({ where: { status: "CURRENT" } });
  const target = async thesis => ({ thesisId: thesis.id, periodId: period.id,
    revision: (await prisma.continuingThesis.findUniqueOrThrow({ where: { id: thesis.id } })).managementRevision });
  const view = (actor, id) => read(actor, { conversationId: id });
  const raceChange = async (topic, actor, draft, operation, args) => {
    const marker = `Fictional message during ${topic}`;
    const result = await compete(bundle, [["send", [actor, draft, marker]], [operation, args]]);
    assert.equal(result[1].ok, true, JSON.stringify(result));
    assert.equal(await prisma.thesisMessage.count({ where: { body: marker } }), result[0].ok ? 1 : 0);
    await assert.rejects(send(actor, draft, "Stale form after academic change"), /unavailable/);
  };
  try {
    const first = await target(source);
    assert.ok((await read(leader)).thread.target);
    assert.deepEqual(snapshot(), [[], [], []]);
    for (const content of ["", "   \r\n", "x".repeat(2001), "C\0H"]) await assert.rejects(send(leader, first, content));
    for (const actor of [administrator, peer, asFaculty(farhana), asFaculty(rafi)]) await assert.rejects(send(actor, first, "Forbidden"), /unavailable/);
    assert.equal(await read(administrator), null);
    assert.equal(await read(asFaculty(farhana), { thesisId: source.id }), null);
    db.exec("CREATE TRIGGER fail_audience BEFORE INSERT ON ThesisMessageAudience BEGIN SELECT RAISE(ABORT, 'audience failure'); END");
    await assert.rejects(send(leader, first, "This message must roll back"));
    db.exec("DROP TRIGGER fail_audience");
    assert.deepEqual(snapshot(), [[], [], []]);
    const results = await compete(bundle, [["send", [leader, first, "First student message"]], ["send", [asFaculty(kamal), first, "First supervisor message"]]]);
    assert.ok(results.every(row => row.ok), JSON.stringify(results));
    const sourceHistory = await conversation(source.id);
    assert.equal(await prisma.thesisConversation.count(), 1);
    assert.equal(await prisma.thesisMessage.count(), 2);
    assert.equal(await view(peer, sourceHistory), null);
    assert.equal(await view(asFaculty(farhana), sourceHistory), null);
    assert.deepEqual(new Set(bodies(await view(mover, sourceHistory))), new Set(["First student message", "First supervisor message"]));
    console.log("PASS role and team authorization, lazy reads, validation, audience rollback, and unique concurrent first messages.");

    const plain = "<strong>Fictional plain text</strong>\nAnother line";
    const firstMessage = await send(asFaculty(kamal), first, ` ${plain.replace("\n", "\r\n")} `);
    for (let index = 0; index < 31; index++) await send(leader, first, `Page message ${index}`);
    const page = await read(mover, { thesisId: source.id });
    assert.equal(page.thread.messages.length, 30);
    assert.ok(page.thread.older);
    const older = await read(mover, { thesisId: source.id, before: page.thread.older });
    assert.equal(older.thread.messages.length, 4);
    assert.ok(bodies(older).includes(plain));
    const hidden = await send(asFaculty(rafi), await target(unrelated), "Other thesis private text");
    assert.equal(await read(mover, { thesisId: source.id, before: hidden.id }), null);
    assert.equal(await read(peer, { thesisId: receiving.id, before: firstMessage.id }), null);
    assert.equal(await prisma.thesisMessageAudience.count({ where: { messageId: hidden.id, userId: mover.id } }), 0);
    assert.deepEqual(page.thread.messages.map(row => row.sentAt.getTime()), page.thread.messages.map(row => row.sentAt.getTime()).sort((a, b) => a - b));
    console.log("PASS bounded keyset pagination, deterministic chronology, escaped-text payload storage, and private cursor rejection.");

    const previous = period;
    await send(peer, await target(receiving), "Receiving team before transfer");
    const transfer = await api.transferOperations.create(admin.id, await f.plan(2, 14, 3), "Fictional compatibility case.");
    for (const supervisor of [kamal, sara]) await api.transferOperations.decide(supervisor.userId, transfer.id, "APPROVED", "", true);
    await raceChange("transfer", mover, first, "transfer", [admin.id, transfer.id, true]);
    await send(leader, await target(source), "Source text after transfer");
    assert.ok(!(bodies(await view(mover, sourceHistory))).includes("Source text after transfer"));
    assert.ok(!(bodies(await read(mover))).includes("Receiving team before transfer"));
    assert.equal((await view(mover, sourceHistory)).thread.target, null);
    const receivingHistory = await conversation(receiving.id);
    const draft = await target(receiving);
    await send(mover, draft, "Receiving text after transfer and before reassignment");
    const reassignment = await api.reassignmentOperations.open(admin.id, receiving.id, draft.revision, "Fictional reassignment.");
    await raceChange("reassignment", asFaculty(sara), draft, "reassign", [farhana.userId, reassignment.id,
      { decision: "APPROVE", replacementId: rafi.id, explanation: "Fictional consultation.", confirmed: true, consulted: true }]);
    await send(asFaculty(rafi), await target(receiving), "Receiving text from new supervisor");
    assert.ok(bodies(await view(asFaculty(sara), receivingHistory)).includes("Receiving text after transfer and before reassignment"));
    assert.ok(!bodies(await view(asFaculty(sara), receivingHistory)).includes("Receiving text from new supervisor"));
    assert.ok(!bodies(await read(asFaculty(rafi), { thesisId: receiving.id })).includes("Receiving text after transfer and before reassignment"));
    assert.equal((await view(asFaculty(sara), receivingHistory)).thread.target, null);
    console.log("PASS transfer and reassignment races and historical audience boundaries on both sides of each change.");

    const leaving = await f.participation(3);
    const withdrawingDraft = await target(receiving);
    const withdrawal = { reason: "Fictional withdrawal", consulted: true, confirmed: true, confirmEnding: false, replacementLeaderId: null };
    await raceChange("withdrawal", mover, withdrawingDraft, "withdraw", [admin.id,
      { thesisId: receiving.id, participationId: leaving.id, revision: withdrawingDraft.revision }, withdrawal]);
    await send(peer, await target(receiving), "Receiving text after withdrawal");
    assert.ok(!bodies(await view(mover, receivingHistory)).includes("Receiving text after withdrawal"));
    assert.equal((await read(mover)).thread, null);
    assert.ok((await read(mover)).history.some(row => row.id === receivingHistory));
    const ending = await f.participation(2);
    const adminEnd = await target(source);
    await api.recordThesisWithdrawal(admin.id, { thesisId: source.id, participationId: ending.id, revision: adminEnd.revision },
      { ...withdrawal, confirmEnding: true });
    await assert.rejects(send(asFaculty(kamal), adminEnd, "Closed by ending"), /unavailable/);
    assert.equal((await view(leader, sourceHistory)).thread.target, null);
    console.log("PASS withdrawal race, personal read-only history, and administrative ending.");

    const completionInput = { outcome: "PASSED", remarks: "Fictional result", confirmed: true };
    await api.recordSemesterOutcome(rafi.userId, { ...await target(receiving), stage: "A" }, completionInput);
    const afterStage = await target(receiving);
    await send(peer, afterStage, "Current semester stays open after passing A");
    await raceChange("period archive", peer, afterStage, "archive", [period.id]);
    assert.equal((await read(peer)).thread.target, null);
    assert.equal((await view(peer, receivingHistory)).thread.target, null);
    period = await publishNextFixturePeriod(prisma, previous);
    await send(peer, await target(receiving), "Next semester thread");
    const nextHistory = await conversation(receiving.id);
    assert.notEqual(nextHistory, receivingHistory);
    assert.equal((await view(peer, receivingHistory)).thread.target, null);
    assert.deepEqual(bodies(await view(peer, nextHistory)), ["Next semester thread"]);
    await api.recordSemesterOutcome(rafi.userId, { ...await target(receiving), stage: "B" }, completionInput);
    period = await publishNextFixturePeriod(prisma, period);
    const completion = await target(receiving);
    await send(asFaculty(rafi), completion, "Current participants' final semester text");
    const finalHistory = await conversation(receiving.id);
    await raceChange("completion", peer, completion, "complete", [rafi.userId, { ...completion, stage: "C" }, completionInput]);
    assert.equal((await view(peer, finalHistory)).thread.target, null);
    assert.equal(await view(mover, finalHistory), null);
    await prisma.user.update({ where: { id: peer.id }, data: { isActive: false } });
    assert.equal(await view(peer, finalHistory), null);
    await prisma.user.update({ where: { id: peer.id }, data: { isActive: true, studentApprovedAt: null } });
    assert.equal(await view(peer, finalHistory), null);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
    assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
    console.log("PASS period race, separate and read-only semesters, stage pass continuity, completion race and inactive/pending denial.");
  } finally { await prisma.$disconnect(); db.close(); }
}

if (process.argv[2] === "--worker") await worker(process.argv[3], process.argv[4]);
else await verify(process.argv[2] ?? "prisma/m-fresh.db");
