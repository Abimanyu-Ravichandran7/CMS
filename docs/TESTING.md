# Testing

How to check this application, what the automated tests cover, the record of the last
verification, and a manual checklist to run on a real browser before go-live.

## 1. Running the checks

```bash
npm test               # every suite: shared, client (jsdom), server (supertest)
npm run typecheck      # strict TypeScript, no output files
npm run build          # website prerender, client bundles, server bundles
```

One file or folder: `npx vitest run tests/requests.test.ts` or `npx vitest run src/features/requests`.

Server tests use a throwaway SQLite database per test file, apply every migration to it,
and simulate email; they never touch `data/institute.db`, need no `.env`, and send nothing.

**On Windows** the whole suite takes 20–40 minutes. Two things can happen under that load
and are not test failures:

- a worker process crashes (exit code `3221226505`) and its file reports nothing, or its
  tests show as "pending";
- a slow client test hits the 20-second timeout.

Re-run the named file on its own. A real failure fails again when run alone.

## 2. What the automated tests cover (unification work)

| Area | Test file | What is checked |
|---|---|---|
| Two logins and the Super Admin sign-in | `tests/auth.test.ts`, `src/auth/LoginPage.test.tsx` | CRM and Interview Portal pages sign in every kind of account; the Super Admin page lets owners in and refuses everyone else (`403 NOT_SUPER_ADMIN`, no session cookie); the CRM page has no candidate tab; an invalid page name is refused |
| Menus | `src/app/navigation.test.ts` | The console only for owners (not for an Admin holding every other permission); Help & requests for staff and faculty but not owners; Help & support for students and candidates; the Interviewer role lands on My interviews |
| Roles and modules | `tests/access.test.ts`, `tests/accounts.test.ts` | Nine system roles seeded, never deletable, never holding owner-only permissions; existing people keep their exact access; role, revocation and module changes apply on the next request; notifications follow effective access; no escalation; student/candidate logins refused |
| Super Admin console | `tests/console.test.ts` | Login history records success, wrong password, unknown account, switched-off account, not-Super-Admin and sign-out, with the page used; owners only; overview and each person's activity; the all-accounts list |
| Requests and messages | `tests/requests.test.ts`, `src/features/requests/RequestsPage.test.tsx` | Owners notified and replying; unread per person and mark unread; requests private (404) to anyone but the requester and owners; candidates and students limited to support; approving a permission grants it at once with audit entries; rejection needs a reason; module requests; status rules (decisions final, closing, reopening); the forms send what the server expects; approve and reject dialogs |
| Interviewer dashboard | `tests/myInterviews.test.ts`, `src/features/interviews/MyInterviewsPage.test.tsx` | Own rounds only (others are 404); no HR notes, family details or address; resume opening audited; feedback saved, visible to HR and audited; rating and outcome checked; no rescheduling; cancelled rounds closed; notification link |
| Website search visibility (SEO) | `src/site/seo/registry.test.js`, `src/site/components/Seo.test.jsx`, `src/site/pages/learning/CourseDetailPage.test.jsx` | Every requested course has a complete page with a unique title and a full-length description; one address per page (no trailing slash, duplicates point at the course or service page); the visible FAQ is exactly the declared FAQ; a price only from a real fee; name, address and phone only from company.js, and index.html matches; no unprovable claims in new course content; the sitemap lists each page once; course pages render in the browser, fall back to the code copy for fields left empty in the admin, and a missing course is noindex |
| Everything from before | the other 23 files | CRM, finance, website, recruitment, candidates, bills, imports, exports, security |

## 3. Verification record, 27 November 2026

| Check | Result |
|---|---|
| Full suite on commit `c550153` (all code in this round; later commits change documentation only) | **394 passed, 0 failed**, 33 of 33 test files reported |
| Full suite after the SEO work (28 November 2026) | **413 passed, 0 failed**, 36 of 36 test files reported |
| Full suite after the course facts (28 November 2026) | **411 passed, 0 failed**; 3 tests in `campus.test.ts` left pending by a worker crash passed when the file was re-run alone (12 of 12) |
| `npm run typecheck` | passed, no errors |
| `npm run build` | passed |
| Earlier full runs in this round | Phase 3: 367 of 368, the one timeout passed when re-run alone (9 of 9). Phase 4: 359 of 360 with one file not reporting (worker crash); both files passed when re-run alone (42 of 42). |
| Migrations 0011–0013 on a **copy** of the local database (`data/institute.db` itself was not changed) | 6 pending migrations applied; every existing table kept every row; integrity check `ok`; no foreign-key problems; the seed then added the 9 system roles |

Not done by the automated checks, and not yet done by hand: the browser checklist below.

## 4. Manual checklist (a real browser, before go-live)

Use a copy of the production data or a fresh database with `npm run db:seed`. Tick each line.

**Logins**

- [ ] The website menu shows exactly two logins: CRM Login and Interview Portal Login.
- [ ] CRM Login: an office user, a faculty user and a student each sign in and land on their own home page.
- [ ] Interview Portal Login: a candidate (application email and mobile number) reaches the candidate overview; an interviewer reaches My interviews.
- [ ] `/app/super-admin/login` is not linked anywhere on the website; an owner lands on the console; a staff member is refused with a clear message.
- [ ] Signed out, opening `/app/interviews` or `/app/candidate` goes to the Interview Portal sign-in; other `/app` pages go to the CRM sign-in.

**Super Admin console**

- [ ] Overview figures match the data; "Open the full audit log" works.
- [ ] Users: search and filters; switching an account off signs that person out on their next action; switching it on again lets them in.
- [ ] Roles: create a custom role, add someone to it, see their menu change after a refresh; delete it.
- [ ] Module access: switch Interview Portal off for an HR user; after a page refresh Job applications is gone from their menu, and the server refuses it at once.
- [ ] Login history shows each attempt above with the right reason and page.

**Requests**

- [ ] A staff member asks for a permission; the owner sees the notification and the unread request in the Inbox.
- [ ] The owner approves it; the staff member is notified and has the access straight away.
- [ ] A rejection needs a reason and the requester sees it.
- [ ] A student and a candidate can send support requests only, and see the reply.
- [ ] Mark unread, close, and reopen behave as labelled.

**Interviewer**

- [ ] HR schedules a round for an Interviewer-role user; the notification opens My interviews on that round.
- [ ] The interviewer downloads the resume and saves an outcome, rating and feedback; HR sees them in the application.

**Unchanged features (spot checks)**

- [ ] A website contact form creates a CRM lead; a job application arrives with its resume.
- [ ] A payment receipt PDF and a bill from the bill generator print and verify on `/app/verify/receipt`.
- [ ] Reports and exports for an owner and for a user without `reports:financial`.
