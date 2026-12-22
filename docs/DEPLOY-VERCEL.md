# Deploying to Vercel with Turso

This branch (`feature/vercel-deployment`) runs the application on Vercel Hobby with a Turso cloud database. Local development is unchanged: without `TURSO_DATABASE_URL` the application keeps using the local SQLite file in `DATABASE_URL`.

The cloud deployment is a fictional-data demonstration, not an official university service.

## What changed and why

| Change | Reason |
| --- | --- |
| `src/lib/prisma.ts` uses `@prisma/adapter-libsql` when `TURSO_DATABASE_URL` is set | Vercel functions have no persistent disk, so a local SQLite file would lose every write. |
| Turso transactions open in write mode (`BEGIN IMMEDIATE`) | Locally one process queues every transaction. On Vercel several instances share one database. Write mode keeps the same one-at-a-time behaviour, so competing approvals, invitations and allocations wait instead of failing with `SQLITE_BUSY`. |
| On Vercel without `TURSO_DATABASE_URL`, the app stops with a clear error | Prevents a deployment that silently loses data. |
| `vercel-build` script (`prisma generate && next build`), selected by `vercel.json` | `src/generated/` is ignored by Git, so Vercel must generate the Prisma Client before building. Local `npm run build` is unchanged. |
| `vercel.json` sets the function region to Mumbai (`bom1`) | Vercel functions default to Washington, D.C. Each transaction makes several round trips, so functions must run in the same city as the Turso database. |
| `prisma/turso-migrate.mjs` (`db:turso:status`, `db:turso:migrate`) | Applies the 16 existing migration files, unchanged and in order, to an empty Turso database, records each file's checksum and checks that foreign keys are enforced. |
| `create-admin` and `create-faculty` can target Turso | Faculty accounts can only be created by script, so the first Administrator and faculty must be provisioned in the cloud database. |

## Verification done before deployment

On the libSQL engine that Turso runs (as a local file):

- The 16 migrations produce a schema identical to the local SQLite one: 85 tables and indexes, including all 11 partial unique indexes. Foreign keys are enforced.
- `npm run typecheck`, `npm run lint` and `npm run vercel-build` (no `.env`, `VERCEL=1`, Turso variable only) pass.
- All six production HTTP suites pass with the server on the Turso adapter: review, proposal, stage, topics and transfers, interventions, and communication.
- A three-process race of 450 read-then-write transactions: default deferred mode committed 158 and failed 292 with `SQLITE_BUSY`; write mode committed all 450 with no errors. Neither mode lost an update.

Not verifiable before deployment: the real Turso network service, latency between Vercel and Turso, and real-browser checks. Section 6 covers them.

## 1. Create the accounts (you)

1. **Vercel:** sign up at vercel.com with **Continue with GitHub** as `AvijitBhadro`. Choose the Hobby plan.
2. **Turso:** sign up at turso.tech.

## 2. Create the Turso database

1. In the Turso dashboard, create a database, for example `gub-thesis-demo`.
2. Choose the region **Mumbai** if it is offered. Section 4 puts the Vercel functions in the same city. Each transaction makes several round trips, so the two must be close to each other, not just close to Bangladesh.
3. Copy the database URL (`libsql://...`) and create an auth token.
4. Never paste the token into chat, a screenshot, a commit or `.env.example`.

## 3. Initialize the schema and first accounts (your computer, PowerShell)

Use a separate PowerShell window so the Turso variables exist only in that window. Do **not** add them to `.env`: while they are set, `npm run dev` would also use the cloud database.

```powershell
git switch feature/vercel-deployment
npm.cmd ci
npm.cmd run db:generate

$env:TURSO_DATABASE_URL = "libsql://YOUR-DATABASE-URL-FROM-TURSO"
$env:TURSO_AUTH_TOKEN = Read-Host "Paste the Turso token"

npm.cmd run db:turso:status      # reports 16 pending, changes nothing
npm.cmd run db:turso:migrate     # applies them; must end with "enforcement probe PASSED" and "Schema ready."
npm.cmd run db:create-admin      # shows "Administrator provisioning target: Turso libsql://..."
npm.cmd run db:create-faculty    # repeat for each fictional faculty member

Remove-Item Env:TURSO_DATABASE_URL, Env:TURSO_AUTH_TOKEN
```

Use a new, strong password for the cloud Administrator, not one used locally. If `db:turso:migrate` fails partway, delete the Turso database, create a fresh one and run it again.

The `setup-*-demo.mjs` fixtures write to local SQLite files only. Prepare cloud demonstration data through the application itself: Research Cells, Head appointments, an academic period with suitable Asia/Dhaka windows, and fictional student registrations.

### Optional: copy an existing local database instead

To put an existing local SQLite database online, run this after `db:turso:migrate`, with the Turso variables set as above. Stop the local app first.

```powershell
npm.cmd run db:turso:import -- ..\gub-thesis-management\prisma\YOUR-FILE.db             # check only
npm.cmd run db:turso:import -- ..\gub-thesis-management\prisma\YOUR-FILE.db --replace   # type REPLACE
```

- It **replaces** everything in the Turso database, including any accounts made with `db:create-admin`.
- It runs as one transaction: if any row fails, Turso is left unchanged. Afterwards it compares every table with the local file.
- It refuses if the local file is on a different migration version, or if Turso has no schema yet.
- Accounts keep their local passwords. Login sessions are not copied.
- Only copy data about real people with their consent; the live site is on the public internet.

## 4. Import the project into Vercel

1. Open vercel.com/new and choose **Import Git Repository**.
2. When GitHub asks, install the Vercel GitHub App with **Only select repositories** and pick `AvijitBhadro/gub-thesis-management`.
3. Configure:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | `./` |
| Build command | leave as shown; `vercel.json` sets `npm run vercel-build` |
| Output directory | default (do **not** set `out`) |
| Install command | default |
| Node.js version (Settings → Build and Deployment) | 22.x (the version tested) |
| Function region | set to Mumbai (`bom1`) by `vercel.json`; check it under Settings → Functions |

4. Environment variables, scope **Production**:
   - `TURSO_DATABASE_URL` = the `libsql://...` URL
   - `TURSO_AUTH_TOKEN` = the token (mark it Sensitive)

   Do not set `DATABASE_URL`. Never give a secret a `NEXT_PUBLIC_` prefix.

5. **Production branch:** set it to `feature/vercel-deployment` (Settings → Git), or merge this branch into `main` once you approve it.
6. Deploy and watch the build log.

**Preview deployments:** do not give Preview the production token. Without Turso variables a preview build stops with "TURSO_DATABASE_URL is not set", which is intended. To test previews, create a second Turso database and give its URL and token to the Preview scope only.

## 5. Cost

GitHub Free, Vercel Hobby and Turso's free plan, with the `*.vercel.app` domain and HTTPS included: $0 a month within free-tier limits. Vercel Hobby is for personal, non-commercial projects.

## 6. Check after the first deployment

- [ ] `/login` and `/register` load on desktop and phone.
- [ ] The Administrator signs in, and a new student registration can be approved.
- [ ] Create a Research Cell, appoint a Head, publish an academic period.
- [ ] Student eligibility, team invitation and acceptance, proposal submission.
- [ ] Head review and allocation; a full supervisor (for example 3/3) is refused.
- [ ] Supervisor records a stage outcome; group chat works.
- [ ] Records are still there after a redeploy (Deployments → Redeploy).
- [ ] Opening another role's page directly is refused.
- [ ] The browser's developer tools show no Turso URL or token in any page or request.
- [ ] Pages respond in acceptable time. If they feel slow, confirm the function region and the Turso region are the same city.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Build: Prisma Client or `@/generated/prisma` not found | A dashboard override replaced the `vercel.json` build command; remove the override. |
| Runtime error "TURSO_DATABASE_URL is not set for this Vercel deployment" | Variable missing for this environment (Production or Preview). |
| `SERVER_ERROR` or 401 from Turso | Wrong URL, or an expired or revoked token. |
| "no such table" | `db:turso:migrate` was not run against this database. |
| Login fails right after deployment | No Administrator in the Turso database: run `db:create-admin` with the Turso variables set. |
| Build fails fetching Geist fonts | Temporary Google Fonts outage; redeploy. |
| Very slow pages | Vercel function region (`bom1`) and Turso region differ. If Turso has no Mumbai region, change `regions` in `vercel.json` to the Vercel region nearest your Turso database. |
