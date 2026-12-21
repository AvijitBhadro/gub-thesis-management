import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createTransferFixture, publishNextFixturePeriod } from "./transfer-test-fixture.mjs";

const script = fileURLToPath(import.meta.url);
process.env.NODE_ENV = "production";

async function runWorker(bundle, serialized) {
  const api = await import(pathToFileURL(bundle).href);
  try {
    const [operation, args] = JSON.parse(serialized);
    const go = once(process, "message");
    process.send("ready");
    await go;
    if (operation === "outcome") await api.recordSemesterOutcome(...args);
    else if (operation === "withdraw") await api.recordThesisWithdrawal(...args);
    else await api.reassignmentOperations.decide(...args);
    process.send({ ok: true });
  } catch (error) { process.send({ ok: false, message: error.message }); }
  finally { await api.prisma.$disconnect(); process.disconnect(); }
}

async function compete(bundle, jobs) {
  const children = jobs.map(job => fork(script, ["--worker", bundle, JSON.stringify(job)], { stdio: ["ignore", "inherit", "inherit", "ipc"] }));
  const receive = child => Promise.race([once(child, "message").then(([message]) => message),
    once(child, "exit").then(([code]) => { throw Error(`Stage worker exited (${code}).`); })]);
  try {
    assert.deepEqual(await Promise.all(children.map(receive)), jobs.map(() => "ready"));
    const result = Promise.all(children.map(receive));
    children.forEach(child => child.send("go"));
    const outcomes = await result;
    assert.equal(outcomes.filter(row => row.ok).length, 1, JSON.stringify(outcomes));
    return outcomes;
  } finally { children.forEach(child => { if (child.connected) child.disconnect(); }); }
}

async function verify(baseline) {
  const f = await createTransferFixture(baseline);
  const { prisma, api, db, admin, kamal, sara, farhana, rafi } = f;
  const thesis = f.theses.get(2), withdrawalRaceThesis = f.theses.get(4), administrativeThesis = f.theses.get(16);
  const participant = await f.student(2), outsider = await f.student(14);
  const original = () => prisma.thesisProposal.findUniqueOrThrow({ where: { id: thesis.proposalId }, include: { participants: true } });
  const priorProposal = await original();
  const state = id => prisma.continuingThesis.findUniqueOrThrow({ where: { id } });
  const latest = id => prisma.thesisSemesterOutcome.findMany({ where: { thesisId: id }, orderBy: { recordedAt: "asc" } });
  const workload = async supervisor => (await api.supervisionWorkloads(prisma, [supervisor.id])).get(supervisor.id).teams.size;
  const input = { outcome: "PASSED", remarks: "Fictional semester remarks.", confirmed: true };
  const reassignmentDecision = { decision: "APPROVE", replacementId: rafi.id, explanation: "Fictional consultation outcome.", confirmed: true, consulted: true };
  let period = await prisma.academicPeriod.findFirstOrThrow({ where: { status: "CURRENT" } });
  const firstPeriod = period;
  const target = async (stage, id = thesis.id) => ({ thesisId: id, periodId: period.id, stage, revision: (await state(id)).managementRevision });
  async function nextPeriod() {
    period = await publishNextFixturePeriod(prisma, period);
  }
  try {
    const first = await target("A");
    assert.equal((await api.getCurrentStudentThesis(participant.userId)).stage, "A");
    assert.deepEqual(await latest(thesis.id), []);
    for (const actor of [admin.id, participant.userId, sara.userId]) await assert.rejects(api.recordSemesterOutcome(actor, first, input), /unavailable/);
    await assert.rejects(api.recordSemesterOutcome(kamal.userId, first, { ...input, confirmed: false }), /confirm/i);
    await assert.rejects(api.recordSemesterOutcome(kamal.userId, { ...first, stage: "B" }, input), /changed/);
    await assert.rejects(api.recordSemesterOutcome(kamal.userId, { ...first, periodId: "obsolete" }, input), /period changed/);
    const transferPlan = await f.plan(2, 14, 3);
    const transfer = await api.transferOperations.create(admin.id, transferPlan, "Fictional transfer before outcomes.");
    await api.recordSemesterOutcome(kamal.userId, first, { ...input, outcome: "NOT_PASSED" });
    assert.equal((await api.getCurrentStudentThesis(participant.userId)).stage, "A");
    await assert.rejects(api.recordSemesterOutcome(kamal.userId, await target("A"), input), /subsequent/);
    assert.match((await api.getTransferCase(transfer.id, { id: admin.id, role: "ADMIN" })).blocker, /changed|stale/i);
    await api.transferOperations.cancel(admin.id, transfer.id, "Fictional stale case cancellation.");
    await assert.rejects(api.transferOperations.create(admin.id, transferPlan, "Fictional incompatible semester."), /compatible current-semester/);
    await api.recordSemesterOutcome(sara.userId, await target("A", withdrawalRaceThesis.id), input);
    console.log("PASS initial A, role and confirmation guards, period and stage validation, Not Passed, duplicate, stale case and semester transfer guard.");

    await nextPeriod();
    assert.equal((await api.getCurrentStudentThesis(participant.userId)).stage, "A");
    const approval = await target("A");
    await compete(f.bundle, [["outcome", [kamal.userId, approval, input]], ["outcome", [kamal.userId, approval, input]]]);
    assert.equal((await api.getCurrentStudentThesis(participant.userId)).stage, "B");
    assert.equal((await latest(thesis.id)).length, 2);
    await assert.rejects(api.transferOperations.create(admin.id, transferPlan, "Fictional incompatible stages."), /same thesis stage/);
    await api.recordSemesterOutcome(sara.userId, await target("B", withdrawalRaceThesis.id), input);
    await nextPeriod();
    await api.recordSemesterOutcome(kamal.userId, await target("B"), input);
    assert.equal((await api.getCurrentStudentThesis(participant.userId)).stage, "C");
    const open = await api.reassignmentOperations.open(admin.id, thesis.id, (await state(thesis.id)).managementRevision, "Fictional supervisor change.");
    await api.reassignmentOperations.decide(farhana.userId, open.id, reassignmentDecision);
    await nextPeriod();
    const final = await target("C");
    await assert.rejects(api.recordSemesterOutcome(kamal.userId, final, input), /unavailable/);
    const pending = await api.reassignmentOperations.open(admin.id, thesis.id, final.revision, "Fictional pending reassignment.");
    console.log("PASS A to B to C across later periods, independent duplicate race, stage transfer guard and former-supervisor denial.");

    const tables = ["ContinuingThesis", "ThesisSemesterOutcome", "ContinuingThesisParticipant", "GroupMember", "ThesisGroup", "TeamInvitation"];
    const snapshot = () => tables.map(name => db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all());
    const before = snapshot();
    db.exec(`CREATE TRIGGER fail_stage_completion BEFORE UPDATE OF "endedAt" ON "ContinuingThesis"
      WHEN NEW."endReason" = 'COMPLETED' BEGIN SELECT RAISE(ABORT, 'forced late completion failure'); END;`);
    await assert.rejects(api.recordSemesterOutcome(rafi.userId, final, input));
    db.exec("DROP TRIGGER fail_stage_completion");
    assert.deepEqual(snapshot(), before);
    const capacity = await workload(rafi);
    const completedRace = await compete(f.bundle, [["outcome", [rafi.userId, final, input]],
      ["reassign", [farhana.userId, pending.id, { ...reassignmentDecision, replacementId: sara.id }]]]);
    const finalSupervisor = completedRace[0].ok ? rafi : sara;
    if (!completedRace[0].ok) await api.recordSemesterOutcome(sara.userId, await target("C"), input);
    const ended = await state(thesis.id);
    assert.equal(ended.endReason, "COMPLETED");
    assert.equal((await workload(rafi)), capacity - 1);
    assert.equal((await prisma.thesisGroup.findUniqueOrThrow({ where: { id: thesis.teamId } })).status, "DISBANDED");
    const intervals = await prisma.continuingThesisParticipant.findMany({ where: { thesisId: thesis.id }, include: { membership: true } });
    assert.equal(intervals.length, 2);
    for (const row of intervals) {
      assert.equal(row.endReason, "COMPLETED");
      assert.deepEqual(row.endedAt, ended.endedAt);
      assert.equal(row.membership.status, "LEFT");
      assert.deepEqual(row.membership.leftAt, ended.endedAt);
    }
    assert.equal(await prisma.continuingThesisWithdrawal.count(), 0);
    assert.equal((await api.getOwnWithdrawalHistory(participant.userId)).hold, false);
    assert.equal(await api.getCurrentStudentThesis(participant.userId), null);
    assert.deepEqual(await api.getStudentThesisHistory(outsider.userId), []);
    assert.equal((await api.getStudentThesisHistory(participant.userId))[0].outcomes.length, 4);
    assert.deepEqual(await original(), priorProposal);
    const ledger = await latest(thesis.id);
    assert.deepEqual(ledger.map(row => row.stage), ["A", "A", "B", "C"]);
    assert.equal(ledger[0].academicPeriodId, firstPeriod.id);
    assert.equal(ledger[0].supervisorId, kamal.id);
    assert.equal(ledger.at(-1).supervisorId, finalSupervisor.id);
    assert.deepEqual(ledger.at(-1).recordedAt, ended.endedAt);
    await assert.rejects(api.recordSemesterOutcome(finalSupervisor.userId, await target("C"), input), /unavailable/);
    console.log("PASS late rollback, completion versus reassignment across processes, capacity release, paired intervals, history and privacy.");

    const departing = await f.participation(5);
    const raceTarget = await target("C", withdrawalRaceThesis.id);
    const withdrawalOptions = { reason: "Fictional withdrawal in completion race", consulted: true, confirmed: true,
      confirmEnding: false, replacementLeaderId: null };
    const results = await compete(f.bundle, [["outcome", [sara.userId, raceTarget, input]], ["withdraw", [admin.id, {
      thesisId: withdrawalRaceThesis.id, participationId: departing.id, revision: raceTarget.revision,
    }, withdrawalOptions]]]);
    if (results[1].ok) await api.recordSemesterOutcome(sara.userId, await target("C", withdrawalRaceThesis.id), input);
    const participation = await prisma.continuingThesisParticipant.findUniqueOrThrow({ where: { id: departing.id } });
    assert.equal(participation.endReason, results[1].ok ? "WITHDRAWN" : "COMPLETED");
    assert.equal(await prisma.continuingThesisParticipant.count({ where: { thesisId: withdrawalRaceThesis.id, endedAt: null } }), 0);
    assert.equal((await latest(withdrawalRaceThesis.id)).length, 3);
    console.log("PASS independent processes: completion versus withdrawal, one winner and consistent participation after completion.");

    const ending = await f.participation(16);
    await api.recordThesisWithdrawal(admin.id, { thesisId: administrativeThesis.id, participationId: ending.id, revision: 0 }, {
      reason: "Fictional administrative ending", consulted: true, confirmed: true, confirmEnding: true, replacementLeaderId: null,
    });
    assert.equal((await state(administrativeThesis.id)).endReason, "NO_PARTICIPANTS_AFTER_WITHDRAWAL");
    assert.deepEqual(await latest(administrativeThesis.id), []);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
    assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
    console.log("PASS separate administrative ending with no fabricated outcomes and SQLite integrity.");
  } finally { await prisma.$disconnect(); db.close(); }
}

async function verifyParticipationHistory(baseline) {
  const f = await createTransferFixture(baseline);
  const { prisma, api, db, admin, kamal, sara } = f;
  const source = f.theses.get(2), destination = f.theses.get(14);
  const transferred = await f.student(3), original = await f.student(14), withdrawing = await f.student(2);
  let period = await prisma.academicPeriod.findFirstOrThrow({ where: { status: "CURRENT" } });
  const originalPeriod = period;
  const marker = (actor, thesis, stage, remarks) => prisma.continuingThesis.findUniqueOrThrow({ where: { id: thesis.id } })
    .then(row => api.recordSemesterOutcome(actor.userId, { thesisId: row.id, periodId: period.id, stage,
      revision: row.managementRevision }, { outcome: "PASSED", remarks, confirmed: true }));
  try {
    period = await prisma.$transaction(async tx => {
      await tx.academicPeriod.update({ where: { id: originalPeriod.id }, data: { status: "ARCHIVED" } });
      const dates = Object.fromEntries(Object.entries(originalPeriod).filter(([key]) => key !== "updatedAt" && /At$/.test(key)));
      const earliest = await tx.academicPeriod.findFirstOrThrow({ orderBy: { academicYear: "asc" } });
      return tx.academicPeriod.create({ data: { ...dates, status: "CURRENT", academicYear: earliest.academicYear - 1, semester: originalPeriod.semester } });
    });
    await assert.rejects(marker(kamal, source, "A", "Earlier period"), /precedes the original allocation/);
    await prisma.$transaction([
      prisma.academicPeriod.update({ where: { id: period.id }, data: { status: "ARCHIVED" } }),
      prisma.academicPeriod.update({ where: { id: originalPeriod.id }, data: { status: "CURRENT" } }),
    ]);
    period = originalPeriod;
    await marker(kamal, source, "A", "Source outcome while enrolled");
    await marker(sara, destination, "A", "Destination outcome before transfer");
    period = await publishNextFixturePeriod(prisma, period);

    const change = await api.transferOperations.create(admin.id, await f.plan(2, 14, 3), "Fictional compatible transfer");
    for (const supervisor of [kamal, sara]) await api.transferOperations.decide(supervisor.userId, change.id, "APPROVED", "", true);
    await api.transferOperations.execute(admin.id, change.id, true);
    await marker(kamal, source, "B", "Source outcome after transfer");
    await marker(sara, destination, "B", "Destination outcome after transfer");
    const past = await api.getStudentThesisHistory(transferred.userId);
    assert.deepEqual(past.map(row => [row.endReason, row.outcomes.map(outcome => outcome.remarks)]),
      [["TRANSFERRED", ["Source outcome while enrolled"]]]);
    assert.deepEqual((await api.getCurrentStudentThesis(transferred.userId)).outcomes.map(row => row.remarks), ["Destination outcome after transfer"]);

    const participation = await f.participation(2);
    const remaining = await prisma.continuingThesis.findUniqueOrThrow({ where: { id: source.id } });
    await api.recordThesisWithdrawal(admin.id, { thesisId: source.id, participationId: participation.id, revision: remaining.managementRevision },
      { reason: "Fictional final withdrawal", consulted: true, confirmed: true, confirmEnding: true, replacementLeaderId: null });
    const departure = (await api.getStudentThesisHistory(withdrawing.userId))[0];
    assert.equal(departure.endReason, "WITHDRAWN");
    assert.equal(departure.completion, null);
    assert.deepEqual(departure.outcomes.map(row => row.remarks), ["Source outcome after transfer", "Source outcome while enrolled"]);

    period = await publishNextFixturePeriod(prisma, period);
    await marker(sara, destination, "C", "Completion for the current roster");
    for (const [student, remarks] of [[transferred, ["Completion for the current roster", "Destination outcome after transfer"]],
      [original, ["Completion for the current roster", "Destination outcome after transfer", "Destination outcome before transfer"]]]) {
      const entry = (await api.getStudentThesisHistory(student.userId)).find(row => row.completion);
      assert.deepEqual(entry.outcomes.map(row => row.remarks), remarks);
      assert.equal(await api.getCurrentStudentThesis(student.userId), null);
    }
    const closed = await prisma.continuingThesisParticipant.findMany({ where: { thesisId: destination.id }, include: { membership: true } });
    assert.equal(closed.length, 2);
    assert.ok(closed.every(row => row.endReason === "COMPLETED" && row.membership.status === "LEFT"));
    assert.deepEqual(db.pragma("foreign_key_check"), []);
    console.log("PASS earlier published period rejected, transfer and withdrawal history privacy, and completion of original and transferred members.");
  } finally { await prisma.$disconnect(); db.close(); }
}

if (process.argv[2] === "--worker") await runWorker(process.argv[3], process.argv[4]);
else {
  const baseline = process.argv[2] ?? "prisma/l-fresh.db";
  await verify(baseline);
  await verifyParticipationHistory(baseline);
}
