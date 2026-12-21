# Technical handoff and development history

## Approved application baseline

The coordinator accepted the N6 application at `59136ba4ff96f814f9a288641ec417d777ac7ed6` on `feature/final-integration-refinement` for academic submission and a supervised local demonstration. This approval covers the prototype and the scoped verification below. The [README](../README.md) is the current setup guide and the [requirements](REQUIREMENTS.md) define the current workflows and provisional policy.

### Architecture and environment

The application uses the Next.js App Router, Cache Components, Turbopack, Server Components and Server Actions. Route and action access is checked on the server. Feature services handle academic validation and atomic changes. Prisma reads and writes the local SQLite database through the native `better-sqlite3` adapter. Bcrypt protects passwords and revocable, hashed session tokens use a 12-hour lifetime. Production cookies use Secure, HttpOnly and SameSite=Lax.

N6 verified Windows with Node.js **24.13.0** and npm **11.6.2**. The locked stack includes Next.js **16.4.6**, React and React DOM **19.3.0**, TypeScript **5.9.3**, Tailwind CSS and its Turbopack integration **4.3.3**, Prisma CLI, Client and adapter **7.10.1**, and `better-sqlite3` **12.11.1**. See the [manifest](../package.json), [lockfile](../package-lock.json) and [Next.js configuration](../next.config.ts).

### Database migration sequence

The [tracked migrations](../prisma/migrations) contain 16 ordered SQL migrations. The first four establish the database, sessions, faculty selection and direct applications. Migrations five through eleven add registration approval, eligibility policy, academic periods, managed teams, research cells, proposals and review allocation. Migrations twelve through sixteen add continuing participation, topic revisions and transfers, reassignment and withdrawal, A/B/C progression, and semester communication. The [schema](../prisma/schema.prisma) contains 26 models. Partial unique indexes and other integrity constraints are maintained in SQL. Keep the migration files with the schema and generate the client during setup.

### Verification and acceptance

- N6 compared the approved source and lockfile with installed dependencies. It reused the installed versions in an isolated approved-source export. It reported passing lint, route-type generation and TypeScript, Prisma validation, migration status and comparison, a production build and selected Windows Chrome startup and role journeys.
- N6 smoke coverage included Administrator and Student sign-in, pending-account denial, role redirects and logout, scoped Research Cell Head review, faculty supervision, and student and supervisor access to authorized archived communication. Earlier milestone evidence covered mutations, concurrency, rollback, workflow boundaries and selected keyboard and browser interactions. These results describe the recorded test environments.
- N6 recorded matching migration checksums, model counts, SQLite integrity and foreign keys on the approved demonstration copies. Preservation compared the approved bytes before and after its checks.
- R1.2 reconciles these documents and the publication ignore rules. The N6 results above are historical results from the exact application baseline. R1.2's documented setup checks have their own scope. This handoff does not record a new full acceptance run.

### Known limits

The supervised demonstration uses self-reported academic data, one global eligibility policy and provisional academic rules. It has no university SSO, password reset or sign-in rate limiting. Browser evidence covers selected environments and workflows. Security, accessibility compliance, institutional integration and production hosting were outside N6 certification scope.

## Operations

### Existing-database upgrades

1. Identify the actual SQLite file from `DATABASE_URL` and make sure the app, Prisma CLI and backup procedure resolve to that same file. Stop the app and other writers. Use SQLite's backup API to make a consistent backup including committed WAL data. Verify the backup and keep the recovery copy untouched.
2. Use a separate rehearsal copy. Point the CLI at that copy, check migration status, and run `npx.cmd prisma migrate deploy`. Replay the migrations independently on a fresh database. Compare migration names and checksums, SQLite integrity, foreign keys, important records and any custom indexes.
3. On each rehearsal database, run `npx.cmd prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`. Investigate drift before proceeding. After approval, verify the intended target again, apply pending migrations, run `npm.cmd run db:generate`, and repeat status, integrity and data-preservation checks. Keep the verified recovery copy.
4. Use `npm.cmd run db:migrate` only when developing a new migration on a disposable development database. Use `npm.cmd run db:seed` only on a separate demo database whose data can be replaced. [Prisma migration workflows](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production)

### Local production and recovery

Start with the [local setup](../README.md#local-setup-on-windows) and keep the same database target for development and production checks. The first clean build requires Google Fonts access for Geist and Geist Mono. Use a compatible SQLite native binding for the target OS and Node version. Runtime needs persistent writable single-server storage for the database and sidecars, and HTTPS for production cookies outside loopback. Before a presentation, rehearse the restore into a disposable copy and review the current period against the real Asia/Dhaka clock. Keep private backups, credentials, source references and acceptance artifacts outside release content.

## Historical milestone chronology

These entries describe milestones in order. References to working-database changes mean local SQLite updates during those milestones.

| Milestone | Historical implementation and checks |
| --- | --- |
| Initial prototype and D1 | Added student registration, credential validation, pending-account approval, role redirects and Administrator provisioning. Rehearsals checked old-account compatibility, duplicate registration and approval persistence. |
| E1?E4 | Added student profile edits, global eligibility thresholds and integration with dashboard and legacy application rules. Verified preservation of existing data through the policy migration. |
| F2?F6.1 | Added academic period drafts, publication, scheduling and archives. Verified minute boundaries, stale updates, read-only history and a recovery-backed local migration. |
| G2?G7.1 | Added managed teams, invitations, cutoff rules and roster history. Exercised leader, roster and concurrency cases and preserved the legacy three-member path. |
| H2?H6.2 | Added faculty profiles, cell discovery, affiliations and Head appointments. Verified scoped access, appointment and activation flows, and adopted the additive local migration. |
| I2?I6.1 | Added separate proposals and participant snapshots, submission and withdrawal, and historical proposal reads. Rehearsed the local migration while retaining legacy applications. |
| J2?J6.1 | Added Head review, decision records, workload checks and confirmed allocation. Tested stale decisions, withdrawal, concurrency and capacity and applied the local migration. |
| K2?K7.1 | Added continuing participation, topic revisions, exceptional transfers, supervisor reassignment, withdrawals and clearance. Rehearsed on fresh and populated isolated databases, preserving original proposal and allocation histories. |
| L | Added ordered semester outcomes, A/B/C progression, completion and release of capacity. Verified rollback and access restrictions, then applied the additive local migration. |
| M | Added semester conversations, saved message audiences and historical access. Verified scoped sending, refresh, pagination and read-only history. The local schema reached 16 migrations. |
| N1?N3 | Exercised independent role acceptance, investigated registration and period issues, and ran integrated regressions for sessions and academic workflows. |
| N4 | Closed the approved interface findings and ran targeted keyboard, browser and access-boundary checks. |
| N5 | Prepared and rehearsed the supervised demonstration, verified recovery and repeated selected role and intervention journeys in Chrome. |
| N6 | Accepted the exact application baseline, consolidated verification and preservation evidence, and handed off the local academic demonstration. |
