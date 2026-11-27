# Where everything from the four old projects lives now

This one project replaces CRM-QAROO-INDIA, the corporate website (qaroo-react-app), the
digital receipt generator and the Interview Portal. Every feature of those four is listed
below with its place here. "Changed" means it works differently on purpose, with the reason.

The old project folders are **not** copied into this repository: they contain live
passwords and keys, and `node_modules`, `venv` and zip archives. Their features were rebuilt
here and their data is imported (see [MIGRATION.md](MIGRATION.md)).

## Signing in

The public website's menu has exactly two logins: **CRM Login** and **Interview Portal Login**.
Both use the one account system; the page only decides the wording and where you land.

| Who | Where | How |
|---|---|---|
| Office staff (Admin, CRM Manager, CRM Staff, Accountant, Counsellor, Office staff, Website Manager, HR) | **CRM Login** `/app/login` (Office tab) | Email and password set by the Super Admin |
| Faculty | **CRM Login** (Faculty tab) | Login given from the trainer record |
| Students | **CRM Login** (Student tab) | Login given from the student record, or self-activation by email |
| Job candidates | **Interview Portal Login** `/app/interview/login` | Created from the careers application: **email** + **mobile number** |
| Interviewers | **Interview Portal Login** (or CRM Login) | Their staff or faculty login; they land on **My interviews** |
| Super Admin (owners) | `/app/super-admin/login`, **not linked** from the website | Owner email and password; anyone else is refused there. Lands on the Super Admin console. |
| Website admin | `/admin` | The same login as the office (no separate admin accounts) |

## CRM (CRM-QAROO-INDIA) — the base of this project

Everything is here unchanged except the fixes below: leads, students, admissions, fees,
instalments, receipts, refunds, loans, batches, schedule, attendance, exams, materials,
certificates, placement, workplace (leave, tasks, inventory), expenses, reports, documents,
import, notifications, staff permissions, audit, settings, student and faculty portals.

| Changed | Why |
|---|---|
| `/auth/firebase-login` and sign-in auto-provisioning removed; Firebase removed | They let people sign in without the right password |
| Forced password change restored for temporary passwords | A temporary password must not stay in use |
| Student/trainer form portal passwords can no longer overwrite other accounts | It allowed taking over the owner account (SEC-25) |
| The application lives at `/app` | The public website is at `/` |

## Corporate website (qaroo-react-app)

| Feature | Where now |
|---|---|
| All public pages (home, about, business solutions, learning programmes, careers, MOU directory, CSR, contact, legal, sitemap) and prerendered SEO pages | `/` (src/site) |
| Page copy, programmes, solutions, vacancies, MOUs, CSR projects, images | Website admin `/admin`, stored in the shared database |
| Contact form and brochure requests | Website messages in `/admin`; course and general enquiries with a phone number also become CRM leads (a repeat from the same number is a note on the open lead). Business and CSR enquiries stay as website messages, outside the admissions pipeline |
| Job applications with resumes | `/admin` › Applications, plus interviews and assessments |
| Dashboard, notifications badges, command palette, dark mode | `/admin` |
| Browser error reports | `/admin` › Error reports |
| Analytics (Firebase/Google Analytics) | Optional, set by `VITE_FIREBASE_*` |

| Changed | Why |
|---|---|
| Admin login, registration, email verification, OTPs, forgot/reset/change password, admin management | Replaced by the one login and Staff & permissions; the old flows had a master-password backdoor |
| Publishing is a separate permission from editing | A writer's draft goes live only through someone trusted to publish |
| Resumes up to 4 MB (was 5 MB), images up to 2.5 MB | One upload must fit a Vercel request |

## Digital receipt generator

| Feature | Where now |
|---|---|
| Receipt form: date, number (automatic or typed), name, course, address, fee heads, total in words, payment method, transaction reference | Finance › **Bill generator** (walk-in payers), or a payment on the admission (students) |
| Fee heads: registration, tuition, book, assessment, certification, others | Both bills and payments |
| Numbering from 848, typed numbers checked for duplicates | Settings › Receipts › First bill number |
| Drafts | Bill generator (saved without a number) |
| Logo, signature image, signatory, CIN, GSTIN, terms, receipt note | Settings › Receipts; printed on bills and receipts |
| Issued receipts keep the details they were issued with | Every bill and receipt stores its issuer snapshot |
| Receipt history, search, re-download | Bill generator history; Fees & payments |
| Income from walk-in bills | Reports: "Walk-in bills" line, included in net cash flow (cancelled bills excluded) |
| Old receipts | Finance › Earlier receipts (import: `scripts/etl/receipt-generator`) |

| Changed | Why |
|---|---|
| Only the owner can use the bill generator, unless the owner grants "Generate bills" | The owner's decision; no job role includes it |
| Issued bills are cancelled with a reason, never deleted or edited | Money records must stay complete |
| A check code on every bill and receipt; public check page | Anyone holding one can confirm it is genuine |
| Single shared `admin/admin123` login removed | Everyone uses their own login |

## Interview Portal

| Feature | Where now |
|---|---|
| Candidate registration | The careers application form (creates the candidate login) |
| Candidate login | **Interview Portal Login** `/app/interview/login` (email + mobile number) |
| Dashboard of assessments, instructions, timed test, auto-submit | Candidate portal › Assessments (**Start assessment** button on the Careers page) |
| Assessment topics (HTML, CSS, JavaScript, Python, React, SQL, Java, Excel) | `/admin` › Assessments (HR writes and publishes the questions) |
| Results | `/admin` › Applications (office logins only); answer keys only for those who may edit assessments |
| Application outcome | Stages new › reviewed › interview scheduled › **selected** or rejected (candidates never see the outcome) |
| Candidate logins | Staff & permissions › Account: Job candidates (switch off, reset password) |

| Changed | Why |
|---|---|
| Grading on the server; correct answers never sent to the browser | The old portal scored in the browser, so any score could be faked |
| Results are never shown to candidates | The owner's decision; only office logins see them |
| Old question banks not copied | 6 of 7 had wrong answer keys and the pass mark was unreachable |
| Test-code gate removed | Each candidate's test is tied to their own login or private link |
| Answers saved as you go; a refresh resumes | The old portal lost everything on refresh |
| Interview rounds, interviewers, feedback | New (the old portal had none). Interviewers see only their own rounds on **My interviews** (`/app/interviews`) and record their outcome, rating and feedback there. |

## Super Admin and communication (new across all four)

None of the four projects had these; the unification brief asked for them.

| Feature | Where |
|---|---|
| Super Admin console: overview of accounts, sign-ins and recent activity | `/app/console` (owners only, also enforced on the server) |
| Every account in one list (staff, faculty, students, candidates): switch on or off, recent sign-ins and actions | Console › Users |
| Roles: nine system roles (permissions editable) and custom roles | Console › Roles |
| Per person: roles, extra permissions, removed permissions, modules switched off, with a preview of the result | Console › Users › a person |
| Modules (CRM, Website, Receipts & bills, Interview Portal, Super Admin) switched on or off per person | Console › Module access |
| Login history: every sign-in, failed attempt (with the reason) and sign-out, the page used, IP and browser; kept one year | Console › Login history |
| Audit log of every change | Console › Overview links to **Audit history** (`/app/audit`) |
| Messages and requests to the Super Admin: message, permission (or a module back), technical support, administrative | **Help & requests** (`/app/requests`) for staff and faculty; **Help & support** for students and candidates (support only) |
| Inbox: filters, unread, reply, approve (a permission is granted at once, audited), reject with a reason, resolve, close, reopen | Console › Inbox |
| Notifications both ways, read/unread per person, status history in each conversation | The bell, and the request itself |

| Rule | Why |
|---|---|
| Effective access = (roles ∪ individual grants) − removed, minus switched-off modules; recomputed on every request | A change applies at once, and switching a module off cannot be undone by a role |
| Existing staff kept their exact access: their permissions became individual grants, with no role attached | Nothing anyone could do before changed silently |
| No role may contain "Generate bills" or "Create and edit roles"; only an owner grants them, person by person | The owner's decision on the bill generator, extended to role management |
| Nobody grants access they do not hold, and nobody but an owner changes an owner or their own access | No privilege escalation |
