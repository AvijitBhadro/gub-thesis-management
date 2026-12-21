# GUB Thesis Management System

An academic prototype developed for **Integrated Development Project 2 (IDP 2)** in the Department of Computer Science and Engineering at Green University of Bangladesh. It supports a supervised local demonstration. Its academic rules are provisional, and the project carries no official university deployment or policy endorsement.

## Purpose

Manual thesis coordination spreads eligibility checks, team rosters, proposals and supervisor decisions across forms, spreadsheets and messages. This project brings those steps into one workflow. It checks academic and scheduling rules on the server, shows students the status of their own work and preserves the decisions and history each role is authorized to see.

## Roles and capabilities

| Role | Responsibilities |
| --- | --- |
| Student | Register, sign in after approval, complete an academic profile, browse research cells, form or join a team, submit a proposal as team leader and view authorized thesis and communication history. |
| Administrator | Approve registrations, configure eligibility and academic periods, manage faculty and research cells, administer transfer and reassignment cases, record withdrawals and clear qualifying restrictions. |
| Faculty supervisor | Review assigned supervision and workload, revise topics, decide transfer requests, record semester outcomes and communicate with assigned teams. |
| Research Cell Head | Start reviews, record feedback, approve and allocate proposals, and decide supervisor reassignment cases within the appointed cell. This authority comes from an active faculty appointment. |

## Academic workflow

Managed teams use the published period's formation, reorganization and proposal deadlines. Teams can have one to three students. A proposal preference reserves no supervision capacity. Approval allocates the team to an eligible supervisor, creates a continuing thesis and starts academic participation.

After allocation, the system records topic revisions, transfers, reassignment, withdrawal and clearance with their histories. The assigned supervisor records one team outcome per eligible published semester. Passing Thesis A or B advances the stage. A Not Passed outcome keeps the current stage. Passing Thesis C completes the thesis and releases capacity. Administrative ending follows a separate process. Semester communication supports group text, manual refresh and read-only historical threads with access based on saved message audiences.

The **legacy direct-application workflow** remains available to pre-existing legacy groups. It uses the original three-member and supervisor screening rules and retains its historical records. Newly formed managed teams follow the research-cell proposal workflow.

```mermaid
flowchart TD
    Register["Student registers"] --> Approval["Administrator approves"]
    Approval --> Eligibility["Complete profile and meet eligibility"]
    Eligibility --> Team["Form or join a managed team"]
    Team --> Proposal["Leader submits during the proposal window"]
    Proposal --> Review["Cell Head reviews the proposal"]
    Proposal -->|Withdrawal| History
    Review -->|Rejection or withdrawal| History["Retain attempt and release participation claim"]
    History -->|If eligible and window is open| Proposal
    Review -->|Approval and allocation| Thesis["Continuing thesis starts at Thesis A"]
    Thesis --> Semester["Assigned supervisor records an eligible semester outcome"]
    Thesis --> Records["Topic changes, exceptions and semester messages"]
    Semester -->|Not Passed| Retry["Keep stage and wait for a later eligible period"]
    Semester -->|Pass Thesis A or B| Advance["Advance one stage"]
    Retry --> Semester
    Advance --> Semester
    Semester -->|Pass Thesis C| Complete["Complete thesis and release capacity"]
    Thesis -->|Last participant withdraws| Ended["Record an administrative ending"]
```

See the [implemented requirements and policy boundaries](docs/REQUIREMENTS.md).

## Architecture and stack

```mermaid
flowchart LR
    Browser["Browser"] -->|Pages and form submissions| Next["Next.js App Router"]
    Next --> Reads["Server Components and server reads"]
    Next --> Writes["Server Actions"]
    Reads --> Auth["Session, role and record access checks"]
    Writes --> Auth
    Auth --> Services["Feature services and transactions"]
    Services --> Prisma["Prisma Client and SQLite adapter"]
    Prisma --> Database[("SQLite data, sessions and history")]
```

| Layer | Locked or verified version |
| --- | --- |
| Runtime and package manager | Windows, Node.js 24.13.0 and npm 11.6.2 verified at N6. The manifest allows `^20.19.0`, `^22.12.0` and `^24.0.0`. |
| Web framework | Next.js 16.4.6 App Router, Turbopack and Cache Components. React and React DOM 19.3.0. |
| Language and styling | TypeScript 5.9.3 and Tailwind CSS 4.3.3. |
| Database | Prisma CLI, Client and SQLite adapter 7.10.1, with `better-sqlite3` 12.11.1. |
| Authentication and checks | bcryptjs 3.0.3, database-backed sessions and ESLint 9.39.5. |

| Directory | Contents |
| --- | --- |
| [`src/app`](src/app) | App Router pages and role dashboards |
| [`src/actions`](src/actions) | Server Actions for form submissions and other writes |
| [`src/lib`](src/lib) and [`src/components`](src/components) | Business rules, session and data access, and the interface |
| [`prisma`](prisma) | Schema, 16 migrations, provisioning, synthetic fixtures and verification utilities |
| [`docs`](docs) | Requirements and technical handoff |

## Local setup on Windows

Use a fresh checkout and run the following from its root in PowerShell. The locked install needs access to the npm registry and any required native SQLite binaries or build prerequisites. The database name is unique to this run. SQLite creation uses an exclusive file open and stops if that path already exists.

```powershell
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed." }

$env:DATABASE_URL = "file:./prisma/local-$([guid]::NewGuid()).db"
Write-Host "New SQLite database: $env:DATABASE_URL"
node -e "const fs = require('node:fs'); const DB = require('better-sqlite3'); const path = process.env.DATABASE_URL.slice(5); fs.closeSync(fs.openSync(path, 'wx')); const db = new DB(path, { fileMustExist: true }); try { db.pragma('user_version = 0'); } finally { db.close(); }"
if ($LASTEXITCODE -ne 0) { throw "Fresh SQLite initialization failed." }

npm.cmd run db:validate
if ($LASTEXITCODE -ne 0) { throw "Schema validation failed." }
npx.cmd prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw "Migration failed." }
npx.cmd prisma migrate status
if ($LASTEXITCODE -ne 0) { throw "Migration status check failed." }
npm.cmd run db:generate
if ($LASTEXITCODE -ne 0) { throw "Prisma Client generation failed." }
npm.cmd run db:create-admin
if ($LASTEXITCODE -ne 0) { throw "Administrator provisioning failed." }
```

The Administrator command asks for an email, name and masked password confirmation in an interactive terminal. Use at least 12 characters and at most 72 UTF-8 bytes. Ordinary setup needs only `DATABASE_URL`. In a new terminal, set the same URL again or persist it in the ignored `.env` file using [`.env.example`](.env.example) as a template. Keep the path consistent for the app and Prisma CLI.

Start development from the same environment and open `http://127.0.0.1:3000`.

```powershell
npm.cmd run dev -- -H 127.0.0.1 -p 3000
```

For a local production run, stop the development server first. The build downloads Geist and Geist Mono through `next/font/google`.

```powershell
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Production build failed." }
npm.cmd run start -- -H 127.0.0.1 -p 3000
```

For a populated database, follow the [existing-database upgrade procedure](docs/DEVELOPMENT_HANDOFF.md#existing-database-upgrades).

## Synthetic demonstration and verification

Use a separate disposable database with fictional identities. For the legacy walkthrough, run the fresh setup through client generation, set a locally chosen `SEED_USER_PASSWORD` in the ignored `.env`, then run `npm.cmd run db:seed`. The seed deletes existing application, roster and account data before creating the fictional baseline. Run it only in the disposable database, then provision an Administrator there if needed.

For a managed-workflow walkthrough, use a fresh migrated database to provision an Administrator and fictional faculty (`npm.cmd run db:create-faculty`), create a cell and appoint a Head, publish a period with suitable Asia/Dhaka times, and approve fictional student registrations. Walk through team formation, submission, allocation and progression with those accounts. The tracked [team fixture](prisma/setup-team-demo.mjs) and [review fixture](prisma/review-test-fixture.mjs) support repeatable testing on isolated databases. Review each helper's input guards before use. Start from a fresh copy when repeating a state-changing scenario.

| Check | Run from the repository root |
| --- | --- |
| Lint, route types and schema | `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run db:validate` |
| Migration state | `npx.cmd prisma migrate status` with the intended disposable `DATABASE_URL` |
| Legacy seed checks | `npm.cmd run db:verify` on the freshly seeded disposable baseline, before adding other accounts |
| Review and communication backend | `node prisma/verify-review.mjs <seeded-baseline.db>` and `node prisma/verify-thesis-communication.mjs <seeded-baseline.db>` |
| Communication over HTTP / Chrome | Build first, then run `node prisma/verify-thesis-communication-http.mjs <seeded-baseline.db>`. Add `--browser` for Chrome and set `PROPOSAL_CHROME` if Chrome is outside the verifier's default location. |

Replace `<seeded-baseline.db>` with the path to the six-account baseline created by the basic seed before provisioning an Administrator. The listed review and communication verifiers make working copies. See the [verification scope](docs/DEVELOPMENT_HANDOFF.md#verification-and-acceptance) for previously reported N6 results.

## Security and deployment limits

- Server checks enforce role, account and record scope. Passwords use bcrypt. Session tokens are hashed at rest, and production cookies use Secure, HttpOnly and SameSite=Lax. Use HTTPS for non-local production access.
- The prototype uses self-reported academic data and one global eligibility policy. It has no university SSO, password reset or sign-in rate limiting. N6 evidence covers a supervised academic demonstration and does not establish production security, accessibility compliance or institutional readiness.
- Use a single server with persistent writable storage for the SQLite database and its sidecars. Ordinary Vercel Functions use instance-local temporary writable storage, which cannot maintain the shared durable database required by this application. Review native bindings, backups, HTTPS and data handling before considering any hosted use. [Vercel Functions file system support](https://vercel.com/docs/functions/runtimes#file-system-support)
- For a fictional-data demonstration on Vercel, the application can instead use a Turso (libSQL) cloud database. See [Deploying to Vercel with Turso](docs/DEPLOY-VERCEL.md).

## Academic attribution and status

This student project's academic context is IDP 2 at Green University of Bangladesh. The [technical handoff](docs/DEVELOPMENT_HANDOFF.md) records the approved N6 baseline and the scope of verification. Authentic contributor attribution is recorded in Git history. The project has no selected open-source license. Redistribution terms and any required academic assistance disclosure remain subject to the applicable rights-holder and course decisions.
