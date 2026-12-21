# GUB Thesis Management System requirements

This document describes the implemented academic prototype. The [technical handoff](DEVELOPMENT_HANDOFF.md) identifies the approved application baseline and verification scope.

## Implemented behavior

### Registration, accounts and academic eligibility

- Public registration creates a pending student account. It collects name, student ID, email, phone and a password with confirmation. Server validation and database constraints enforce unique student IDs and normalized email addresses. Passwords are stored as bcrypt hashes.
- An Administrator approves student accounts. Students must be active and approved to sign in and use student features. Faculty and Administrator accounts are provisioned separately. Account activation, student approval and academic eligibility are independent checks.
- Students can edit department, completed credits and CGPA. Account identity fields are read-only on the profile. Administrators can independently enable minimum-credit and minimum-CGPA thresholds in one global policy. A complete academic profile is required for eligibility even when both thresholds are disabled.

### Academic periods and managed teams

- Academic periods use a unique year and semester (Spring, Summer or Fall). An Administrator can create a draft, publish it as current, replace it or archive it. Replacement archives the previous current period in the same transaction. Archived periods are read-only, and their year and semester remain fixed.
- Publishing requires a complete schedule with formation and proposal opening and closing times and a reorganization deadline. Times are entered at minute precision in Asia/Dhaka and stored as UTC instants. Openings are inclusive and closings and the reorganization deadline are exclusive. The two windows can overlap, and the reorganization deadline can extend past either closing. Current schedule edits and publication decisions reject stale state.
- A managed team belongs to a period, supports one to three members, and has exactly one active leader while live. A student can belong to only one active team across periods. Students may join across batches. Leaders send invitations by exact student code and the recipient explicitly accepts. The system rechecks eligibility, capacity, scheduling and access on mutation.
- First-time formation and admission require the formation window. Between formation closing and the reorganization cutoff, admission is limited to eligible former managed-team members from the same period with no active membership. The reorganization cutoff blocks departures, transfers between forming teams and solo dissolution. Invitation outcomes and membership intervals are retained.

### Research cells, faculty and workload

- Administrators manage research cells, faculty profiles, affiliations, cell Heads and supervision settings. A cell can have several affiliates and one active affiliated Head. A faculty member can affiliate with and lead more than one cell. Faculty can edit their own research interests.
- Deactivating a cell clears the appointment. Deactivating faculty clears their appointments and sessions. History and affiliations are retained, and reactivation requires an explicit Head appointment. Approved, active students can browse available cells and affiliates before they join a team.
- The revised capacity is faculty-wide and measured in confirmed teams across periods. A blank limit leaves capacity uncapped, zero blocks new assignments and a positive limit caps assignments. Confirmed workload counts distinct ongoing managed teams and known active legacy final allocations. Proposal preferences reserve no places. Legacy direct-application capacity remains separate.

### Managed proposal submission, review and allocation

- During the current team's open proposal window, its active leader submits a proposal for the eligible roster to an active research cell with an active Head. The selected preference must be an active affiliated supervisor eligible for selection. Submission saves the proposal and participant snapshots, locks the roster and cancels pending invitations. The database prevents multiple active proposals for one team or unreleased proposal claims for one student.
- A current leader can withdraw a submitted or under-review proposal after confirmation, including after closing or archival. Rejection or withdrawal preserves the attempt and releases the active claim. A new attempt requires a currently eligible roster, selection and open window.
- The current Head of the proposal's cell starts review and records approval or rejection after declaring offline consultation. A rejection includes student-visible feedback. Approval rechecks the active roster, policy, supervisor affiliation and capacity. An alternative allocation requires a student-visible explanation and offline agreement. A preferred Head allocating to themselves must consult another relevant faculty member.
- Approval records the preference and initial assignment separately, creates the continuing thesis and its participation intervals, and releases pending claims in one transaction. The continuing thesis retains its originating period even if the approval is recorded later.

### Continuing participation, topics and exceptions

- Live team membership and leadership determine the roster. Continuing participation records the academic duration of each membership, with a single active continuing participation per student. The assigned supervisor sees the live roster and initial proposal context. A student who joins later can view their own continuing thesis context.
- The currently assigned active supervisor can revise the research topic of an ongoing thesis. Each revision records the title, description, reason, author and time. Earlier revisions and the approved topic are retained.
- An Administrator opens a student transfer case between ongoing theses in the same original period and cell. The source and receiving supervisors approve separately, with one approval for a shared supervisor. Rejection requires feedback. An Administrator explicitly executes an approved case or cancels it with a reason. Execution rechecks the live rosters, case revision, necessary replacement leadership, receiving capacity, eligibility, matching stages and current-semester availability. The outgoing team keeps a participant and the receiving team remains within its limit. Execution closes source intervals and opens destination intervals while preserving both allocations.
- An Administrator opens or cancels a supervisor reassignment case. The current Head decides for an active cell. Approval requires consultation, an active affiliated replacement with capacity, and a replacement other than the deciding Head. The change moves occupied workload atomically and retains preference, original allocation and thesis history.
- An Administrator records an individual withdrawal with consultation and confirmation. Academic and membership intervals close together. A continuing team needs a replacement if its leader withdraws. Withdrawal of the last participant requires confirmation of an administrative ending, releases capacity and leaves no academic completion result.
- The second and each later qualifying continuing withdrawal requires clearance before renewed participation. Clearance is recorded against the latest qualifying interval. Pre-approval proposal withdrawal, rejection and transfer do not count. Managed admission, proposal submission and approval, legacy application and exceptional transfer enforce the restriction. Authorized historical reads remain available.

### Thesis A, B and C progression

- An ongoing thesis starts at Thesis A. Only its active assigned supervisor can confirm a Passed or Not Passed team outcome. The published current period must be at or after allocation and later than the last outcome in Spring, Summer, Fall order. A thesis can record one outcome per eligible semester. Finalized outcomes have no ordinary editing path.
- Passing A or B advances one stage. Not Passed retains the stage for a later eligible semester. Published periods alone do not advance stages. Passing C records successful completion, closes live participation and membership, retires the group and releases capacity in the same transaction. Administrative ending remains a separate status. Administrators have read-only progression views.

### Semester communication and historical access

- Each conversation belongs to one continuing thesis and period. The first authorized message initializes it. An active approved participant or active assigned supervisor can send up to 2,000 characters of plain text when the thesis is ongoing and the current published period is eligible. Messages preserve sender attribution and time. Student and faculty views support refresh and pagination.
- The send transaction saves the audience for each message. Later membership and supervisor changes preserve each eligible reader's earlier access. New participants and replacements see messages for their own intervals. Past-period and ended-thesis conversations are read-only. An institutional role alone grants no access to a conversation or its metadata.
- Original proposal history remains visible to its historical participants, with contact fields restricted to their owner in student views. Personal thesis history, applicable topic revisions and semester outcomes are scoped to the viewer's participation interval, including the final outcome recorded at completion. Case reasons and supervisor feedback stay within the authorized case role. Access requires a valid session and an eligible active account.

### Legacy direct applications

Pre-existing legacy groups retain their original three-member, leader-only direct application path and supervisor-specific screening. It is independent of managed academic period windows. Its records are preserved alongside revised proposals, and both submission paths enforce participation conflict and applicable withdrawal restrictions. New managed teams use the research-cell proposal workflow.

## Provisional academic policy

The prototype starts with a 105-credit minimum enabled and a 0.00 CGPA threshold stored with the criterion disabled. Academic data are self-reported. The single global policy, one-to-three member managed teams, role and period constraints, team-level CSE 400 A/B/C stages, optional faculty workloads and exceptional transfer and clearance rules are the implemented demonstration policies. Institutional owners would need to validate these policies before academic use.

## Excluded scope

- Official student records, transcripts, grading, course registration, individual examination outcomes, defense scheduling, panels and university integrations.
- Persistent proposal drafts and general self-service release of previous-period team memberships. Reviewed continuing-thesis transfers and withdrawals support the specific transitions described above.
- Private chats, attachments, live transport, notifications, reactions, receipts and message editing or deletion.
- University single sign-on, password reset, sign-in rate limiting and production hosting certification.
