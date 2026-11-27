# Migration and cut-over

This application replaces four separate systems. This page says what happens to each
one's data, how to bring it across, and the order of the switch-over. Every import is
**re-runnable** (records already imported are skipped) and prints **counts only**,
never personal data.

Keep every export in `.migration-data/` at the repository root. Git ignores that folder:
the exports hold students', candidates' and enquirers' personal details and must never be
committed.

| Old system | Where its data was | What comes across | Import |
|---|---|---|---|
| CRM (CRM-QAROO-INDIA) | Turso (libSQL) | Everything: this application *is* the CRM, extended. Its database is migrated in place by the normal migrations. | `npm run db:migrate` (on deploy) |
| Corporate website (qaroo-react-app) | MongoDB Atlas `qaroo_cms` | Page copy, programmes, business solutions, vacancies, MOUs (with photos), CSR projects, contact messages, job applications (with resume files), website admins (as inactive accounts, no password carried over) | `scripts/etl/corporate-mongo/` |
| Receipt generator | The browser that issued the receipts (localStorage) | Completed receipts, read-only, under Finance › Earlier receipts | `scripts/etl/receipt-generator/` |
| Interview Portal | MySQL `CANDIDATE` on the computer that ran it | Candidate registrations, as job applications. **Not** their results: that portal scored tests in the browser with wrong answer keys, so every stored result is unreliable. | `scripts/etl/interview-portal/` |

## 1. Corporate website (MongoDB Atlas)

1. **Export (read-only).** Create a database user in Atlas with only the `read` role on
   `qaroo_cms`, and allow this computer's IP in Network Access. Put the connection string
   in `.env.migration` at the repository root (git-ignored; never paste it into chat or a
   commit):

   ```
   LEGACY_MONGODB_URI=mongodb+srv://<read-only-user>:<password>@<cluster>/
   ```

   Then run `node --env-file=.env.migration scripts/etl/corporate-mongo/export.mjs`. It writes
   `.migration-data/mongo/<timestamp>/` with a manifest (count and SHA-256 per collection).
   Clear the connection string from `.env.migration` afterwards, and delete the Atlas user
   after the cut-over.

2. **Import.**

   ```
   npx tsx scripts/etl/corporate-mongo/import.ts --resumes ../qaroo-react-app/server/uploads/resumes
   ```

   It uses the newest export (or `--dir <folder>`), refuses any file that does not match its
   manifest, writes to the database in `DATABASE_URL` and the file store in `STORAGE_DRIVER`,
   and brings the resume files across with their applications.

   What it deliberately does **not** do:

   - turn old contact messages into new CRM leads (they were handled on the old site; they
     stay in Website messages with their status and remarks);
   - carry over any password: the old website admins become **inactive** content-manager
     accounts. Activate one and set a temporary password under Staff & permissions if the
     person should keep access.

   A trial against a scratch database:
   `DATABASE_URL=./.migration-data/trial/institute.db STORAGE_DIR=./.migration-data/trial/storage npx tsx scripts/etl/corporate-mongo/import.ts`

## 2. Receipt generator

On the computer and browser that issued the receipts, open the receipt generator, press
F12, and in the Console run:

```
copy(localStorage.getItem('digitalReceipt_receipts'))
```

Paste into `.migration-data/receipts/receipts.json`, then:

```
npx tsx scripts/etl/receipt-generator/import.ts --file .migration-data/receipts/receipts.json
```

Drafts are left out. The receipts are kept read-only; every new receipt is a payment on an
admission.

## 3. Interview Portal

On the computer that ran the portal, export the registrations as JSON (the exact `mysql`
command is at the top of `scripts/etl/interview-portal/import.ts`), copy the file to
`.migration-data/interview-portal/registrations.json`, then:

```
npx tsx scripts/etl/interview-portal/import.ts --file .migration-data/interview-portal/registrations.json
```

Each candidate becomes a job application whose notes say where it came from. Send a new
assessment from the application if one is needed.

The portal's eight test topics (HTML, CSS, JavaScript, Python, React, SQL, Java, Excel) can be
created as empty draft assessments with `npx tsx scripts/etl/interview-portal/seed-topics.ts`.
Its questions are not copied (six of seven banks had wrong answer keys): add correct questions
under `/admin` › Assessments, then publish.

## 4. Running imports against production

The import scripts write wherever `DATABASE_URL` / `STORAGE_DRIVER` point. To import into
production, run them deliberately with the production values set in your shell (never in a
committed file), **after a backup** (Turso point-in-time restore, see
[DEPLOYMENT.md](DEPLOYMENT.md#6-backups)). Re-running is safe.

## 5. Cut-over checklist

Do these in order. Nothing here is automatic.

1. **Rotate every credential the old projects exposed** (see `SECURITY_AUDIT.md` in the
   analysis folder): the MongoDB Atlas application user, the Turso token committed in the CRM,
   the JWT secrets, the Django secret key and MySQL root password, and any SMTP/Firebase keys.
   The old live systems stay vulnerable until this is done; this application does not reuse
   any of those values.
2. Set the production environment in Vercel (see [DEPLOYMENT.md](DEPLOYMENT.md)): `JWT_SECRET`,
   `DATABASE_URL`/Turso, Blob store, `CLIENT_URL`/`APP_URL` = `https://www.qaroo.in`, email.
3. Deploy. Migrations and the reference-data seed run on deploy; a failure stops the deploy.
4. Back up the production database, then run the three imports (sections 1–3) against it.
5. Sign in as the owner at `/app/super-admin/login` (the Super Admin page; not linked from the website). Under Settings › Receipts enter CIN, the receipt note,
   terms, signatory, the first bill number (848 continues the old generator) and upload the logo
   and signature images. In Staff & permissions give content managers and HR their job roles,
   and grant **Generate bills** only to the people who should use the bill generator (no job
   role has it; only the owner can grant it).
6. Check the website end to end: pages render with the imported content; the contact form
   creates a lead; a test job application arrives under Website & hiring › Job applications, and
   its email address and mobile number sign in to the candidate portal (**Interview Portal Login**).
   The website menu shows exactly two logins: CRM Login and Interview Portal Login.
7. Point `www.qaroo.in` at the Vercel project. Old addresses keep working: `/login`, `/verify/…`,
   `/portal/…` and the other old application paths redirect permanently to `/app/…`.
8. Retire the old systems: switch off the corporate site's API and the Interview Portal,
   archive the receipt generator, and delete the read-only Atlas user.

## 6. Upgrading a database already on this application

For a database created before roles, login history and requests (migrations 0011–0013):

1. Back up first (local: `npm run db:backup`; Turso: point-in-time restore or `.dump`).
2. `npm run db:migrate`, then `npm run db:seed` (adds the nine system roles; safe to repeat).
3. Nothing about anyone's access changes: each person's existing permissions stay as their
   individual grants, with no role attached. Give roles from the Super Admin console when ready.
4. Login history starts from the upgrade; earlier sign-ins were not recorded.

