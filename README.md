# QAROO INDIA

One application for Qaroo India: the public website, its content admin, and the
institute's back office, on one database and one sign-in. It replaces four separate
projects (the CRM, the corporate website, the receipt generator and the Interview
Portal); see [docs/MIGRATION.md](docs/MIGRATION.md) for how their data comes across.

| Page | Address | What it is |
|---|---|---|
| Public website | `/` | www.qaroo.in: programmes, business solutions, careers, MOUs, CSR; contact, brochure and job-application forms |
| Back office (CRM) | `/app` | Everything below, for staff, faculty and students. Sign in with **CRM Login** (`/app/login`). |
| Interview Portal | `/app/interviews`, `/app/candidate` | Interviewers' rounds and feedback; candidates' applications and assessments. Sign in with **Interview Portal Login** (`/app/interview/login`). |
| Super Admin | `/app/console` | Users, roles, modules, login history, activity, and the inbox of requests. Owners sign in at `/app/super-admin/login`, which the website does not link to. |
| Website admin | `/admin` | Page copy, programmes, solutions, vacancies, MOUs, CSR, applications, assessments, website messages, signed in through `/app` |

The back office covers the full student lifecycle:

- enquiries with source tracking;
- admissions;
- fees, instalments, receipts, refunds and loans;
- batches and trainers, the class schedule, attendance, online exams, study material and certificates;
- technical and non-technical placement, with hiring drives;
- a student portal and a faculty workspace, each with its own navigation;
- staff leave, tasks and an inventory of assets;
- expenses;
- dashboards and reports with PDF/Excel export and scheduled email;
- notifications, documents, bulk import, staff permissions and a full audit trail;
- the website: enquiries and brochure requests arrive as CRM leads, job applications go to HR;
- recruitment: interview rounds with feedback, and online assessments candidates take through a private link;
- an interviewer dashboard: each interviewer's own rounds, the candidate's resume, and their feedback;
- a Super Admin console: every account, roles, per-person modules and permissions, login history and activity;
- messages and requests to the Super Admin (permission, support, administrative), with approvals, notifications and read/unread.

**Stack:** React 19 · Vite 8 · Tailwind CSS 4 · TanStack Query · Recharts · Express 5 ·
SQLite via libSQL (a local file, or Turso in production) · Drizzle ORM · Zod 4 · TypeScript 7 ·
Vitest 5 · PDFKit · ExcelJS · Vercel (Serverless Functions, Blob, Cron)

> **Status:** Unified single-project architecture ready for direct Vercel deployment and
> GitHub integration. Built and verified locally (typecheck, tests, production build).
> Production persistent database connects seamlessly with Turso (hosted libSQL / SQLite).
> See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Quick start

**Prerequisites:**

- Node.js 22 or newer (24 LTS recommended; see `.nvmrc`), npm 10+, and Git.
- No database server, compiler or cloud account required for local development. The database is a local SQLite file (libSQL).

```bash
# 1. Install dependencies
npm install

# 2. Create local environment file (development defaults, no secrets)
cp .env.example .env
# On Windows PowerShell: Copy-Item .env.example .env

# 3. Create the database and load reference data (lead sources, categories, owner account)
npm run db:migrate
npm run db:seed

# 4. Optional: fill the EMPTY database with clearly labelled demo data
npm run db:demo

# 5. Start the API and the web app together in development mode
npm run dev
```

Open **http://localhost:5173** and sign in:

- **Email:** `OWNER_EMAIL` from `.env` (default `owner@institute.local`).
- **Password:** `OWNER_INITIAL_PASSWORD` (default `ChangeMe-Owner-2026`, development only).

You must choose a new password at first sign-in.

On Windows PowerShell, use `Copy-Item` instead of `cp`.

### Demo data

`npm run db:demo` loads about 7 months of realistic activity. It runs through the same business rules as the app:

- 170 enquiries, 73 admissions, fee plans and payments, a refund, a bounced cheque and scholarships;
- batches, loans, placements with interviews and offers;
- monthly expenses and a paused report schedule;
- a month of classes and attendance registers, unit tests with graded attempts, study
  material links, certificates at every stage, open placement drives, staff leave, tasks and
  an inventory with requests.

All of it is clearly marked:

- emails end in `@demo.invalid`;
- phones are `90000xxxxx`;
- notes say `[DEMO DATA]`.

It refuses to run in production, or if any admission already exists, so it never mixes
with real records. It prints a temporary password for three demo staff accounts, and one
for a demo **student portal** login and a demo **faculty** login. Everyone must choose their
own password at first sign-in.

A demo database loaded before the campus areas existed can be topped up with
`npm run db:demo:campus`. It refuses unless the database holds the
`[DEMO DATA]` batches and the campus areas are still empty.

---

## What's inside

| Area | Highlights |
|---|---|
| **Leads** | Source/UTM/campaign tracking, Kanban pipeline, follow-up calendar, activity timeline, duplicate warnings, bulk assign, CSV/Excel import, Excel/CSV export |
| **Admissions** | Lead conversion with source attribution kept, fee plans (full, monthly, flexible, financing), idempotent creation |
| **Money** | Integer-paise ledger, receipts and refund vouchers (PDF), reversals, approved discounts/waivers, overdue and as-of balances, loans where approval is never cash |
| **Batches** | Trainers, capacity, assignment queue, transfers with history |
| **Teaching** | Class schedule with weekly repeats and clash checks, attendance registers with percentages, online multiple-choice exams graded on the server, study material (files or links, every open logged), completion certificates with a public verification page |
| **Accounts and portals** | The side navigation follows the login: owner/admin, counsellor, office staff, faculty (their own batches only) or student. Each office job role starts with its own permission set, menu and home page. Students see their classes, attendance, exams, material, fees and receipts, certificates and placement drives. Faculty and student logins are given from the trainer and student records; students can also activate their own by email. Forgot password by email. Staff profiles with photos. |
| **Workplace** | Leave requests and approval, tasks with daily reminders, inventory of assets and supplies with requests, issue and return |
| **Placement** | Technical and non-technical tracks, readiness, applications, interviews, offers, hiring drives students apply to from the portal. Only joining counts as placed. |
| **Dashboard and reports** | KPIs with comparisons and drill-down, 10+ charts, each with a table view. Daily, weekly, monthly, yearly and custom reports filtered by course, source and counsellor. |
| **Exports and email** | PDF and Excel (live totals, formula-injection safe), email with retry, daily/weekly/monthly schedules, history |
| **Operations** | Notifications and reminders, document center with restricted access, staff permissions, audit history, settings |
| **Website** | Content stored in the same database, edited at `/admin` with separate write and publish permissions; images checked by content; contact/brochure forms become leads (or a note on the open lead for that phone number); job applications with resumes checked by content |
| **Receipts** | Optional fee breakdown (registration, tuition, book, assessment, certification, others), CIN/GSTIN, terms and signatory on the PDF, each receipt keeps the issuer details it was given with, public check with the code printed on the receipt; the old receipt generator's receipts kept read-only |
| **Recruitment** | Interview rounds (interviewer notified, result, rating, feedback); multiple-choice assessments graded on the server, sent as an expiring private link, resumable after a refresh; **My interviews** for each interviewer's own rounds and feedback |
| **Super Admin** | Two website logins (CRM, Interview Portal) and a separate Super Admin sign-in; nine system roles plus custom roles; per-person extra and removed permissions and modules switched off, all enforced on the server on every request; login history with failure reasons; per-person activity |
| **Requests** | Everyone can write to the Super Admin (students and candidates: support only); permission requests are granted on approval, rejections carry a reason; status history, notifications, read/unread |

---

## Scripts

Run from the repository root.

| Command | What it does |
|---|---|
| `npm run dev` | API (`tsx watch`) and web app (Vite) together |
| `npm test` | Every test suite: shared, server, client |
| `npm run typecheck` | Strict TypeScript check of all workspaces |
| `npm run build` | Production builds: `server/dist` (esbuild) and `client/dist` (Vite) |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Insert missing reference data and the owner account. Safe to repeat. |
| `npm run db:demo` | Demo data into an **empty** development database |
| `npm run db:demo:campus` | Add the campus and portal demo to an existing demo database |
| `npm run db:backup` | Verified online snapshot to `server/data/backups/` (keeps 30) |
| `npm run db:generate` | Create a SQL migration from schema changes |
| `npm run db:studio` | Browse the database in a local web UI |
| `npm run setup` | `install` + `db:migrate` + `db:seed` |

Production: `npm run start:prod` runs
`migrate → seed → server` from `dist/`. Backups use
`npm run db:backup:prod`.

---

## Project structure

```
├── api/             Vercel serverless function entry (api/index.ts)
├── index.html       Public website page        → src/site/main.jsx
├── app.html         Back-office application     → src/main.tsx (router basename /app)
├── admin.html       Website admin              → src/site/admin/main.jsx
├── src/
│   ├── site/        Public website (React + Bootstrap) and, in site/admin, the website admin
│   ├── app/         React router, layout, and shell navigation
│   ├── auth/        Authentication pages, login, password reset
│   ├── components/  Reusable UI components, dialogs, forms
│   ├── features/    Domain features (leads, admissions, payments, campus, etc.)
│   ├── shared/      Money, dates, ids, permissions, Zod schemas and response DTOs
│   └── server/      Express 5 API:
│       ├── config/      Validated env, paths, logger
│       ├── db/          Schema, dialect boundary, migrate / seed / demo / backup
│       ├── middleware/  Auth, CSRF, security headers, rate limiting, error envelope
│       ├── modules/     Auth · users · settings · audit · courses · leads · students ·
│       │                admissions · finance · expenses · batches · placements · reports ·
│       │                website (public + cms APIs) · recruitment
│       ├── services/    Ledger, mailer, storage, clock, audit
│       ├── pdf/         Receipt and report generation (Inter font embedded)
│       └── jobs.ts      Scheduled reports and reminder sweep
├── drizzle/         SQL migrations
├── scripts/etl/     One-off imports from the old systems (see docs/MIGRATION.md)
├── scripts/site/    Website sitemap and prerendering for search engines
├── tests/           Integration test suite
├── vite.config.ts   Vite configuration (three pages, routing in dev/preview, chunking)
├── vercel.json      Vercel single-project hosting, /api rewrite, cron, security headers
├── .env.example     Unified environment template
└── .github/         GitHub Actions CI and deployment workflows
```

---

## Testing

```bash
npm test                         # all suites: shared, client, server
npm run typecheck                # strict TypeScript verification
npm run build                    # build client (dist/) and bundle server
```

Server tests use a **throwaway SQLite database** per test file (`DATABASE_URL=:memory:`
becomes a temporary file, deleted on exit). They never touch
`data/`, need no `.env`, and simulate email with an injected transport, so
nothing is sent.

[docs/TESTING.md](docs/TESTING.md) lists what the tests cover, the last verification
results, Windows notes, and a manual checklist for a real browser.

### Upgrading an existing database

```bash
npm run db:backup      # a verified copy in data/backups/ (local file); on Turso, see DEPLOYMENT.md
npm run db:migrate     # adds the new tables; existing rows are kept
npm run db:seed        # adds what is missing (e.g. the nine system roles); safe to repeat
```

---

## Configuration

Every server variable is validated at startup. A bad value stops the server with a
message naming the variable.

- `server/.env` and `client/.env` are git-ignored. **Never commit them.**
- Anything prefixed `VITE_` is compiled into public JavaScript. Never put secrets there.
- **Email:** `EMAIL_TRANSPORT=log` (the development default) writes to the log and **sends nothing**. The app labels such deliveries "not delivered (dev mode)". Use `smtp` with `SMTP_*` for real email.
- `.npmrc` disables dependency install scripts on purpose; see the comment in that file.

---

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Status page says **API unreachable** | The API isn't running, or stopped on a config error. Check the `npm run dev` terminal: env errors name the exact variable. |
| `Port 5000 is already in use` | Stop the other process, or set `PORT` in `server/.env` **and** `VITE_API_PROXY_TARGET` in `client/.env` to the same new port. |
| Status page says **Setup incomplete** | Run the command shown on the card: `npm run db:migrate` or `npm run db:seed`. |
| `gyp ERR! find VS` during install | Something bypassed `.npmrc` (for example a global `ignore-scripts=false`). No dependency needs compiling: run `npm install --ignore-scripts`. |
| `Could not locate the bindings file` | Node's platform or architecture changed after installing. Run `npm ci` again. |
| `SQLITE_BUSY` / database locked | Another process (e.g. `db:studio`) holds a write lock. Close it; the API waits up to 5 s. |
| `ECONNREFUSED ::1:5000` in the Vite terminal | Keep `VITE_API_PROXY_TARGET` as `127.0.0.1`, not `localhost`. |
| Locked out after wrong passwords | The account unlocks after 15 minutes. An owner can reset a staff password from Staff & permissions. |
| `db:demo` refuses to run | It loads only into a database with no admissions. Point `DATABASE_URL` at a fresh file, e.g. `DATABASE_URL=./data/demo.db`. |
| Report emails "not delivered (dev mode)" | Expected with `EMAIL_TRANSPORT=log`. Configure SMTP to send. |

Production problems are covered in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#7-troubleshooting-production).

---

## Documentation

- [Where everything from the four old projects lives](docs/FEATURES.md)
- [Migration and cut-over](docs/MIGRATION.md): bringing the old systems' data across, and the switch-over checklist
- [Architecture](docs/ARCHITECTURE.md): decisions, data model, financial definitions, known limitations
- [API reference](docs/API.md): conventions, error codes, every endpoint with its permission
- [Testing](docs/TESTING.md): what is covered, the latest results, the manual checklist
- [Search visibility (SEO)](docs/SEO.md): what is set up, the keyword map, and what the institute must do
- [Deployment](docs/DEPLOYMENT.md): Vercel (services, Turso, Blob, Cron) step by step, limits, backups, restore drill
- [Security review](docs/SECURITY.md): controls, how each is verified, residual risks
- [Design system](docs/DESIGN-SYSTEM.md): tokens, verified contrast, charts, components
