# Where everything from the four old projects lives now

This one project replaces CRM-QAROO-INDIA, the corporate website (qaroo-react-app), the
digital receipt generator and the Interview Portal. Every feature of those four is listed
below with its place here. "Changed" means it works differently on purpose, with the reason.

The old project folders are **not** copied into this repository: they contain live
passwords and keys, and `node_modules`, `venv` and zip archives. Their features were rebuilt
here and their data is imported (see [MIGRATION.md](MIGRATION.md)).

## Signing in

| Who | Where | How |
|---|---|---|
| Owner (super admin), administrator, accountant, counsellor, office staff, content manager, HR | `/app/login` (Office tab) | Email and password set by the owner |
| Faculty | `/app/login` (Faculty tab) | Login given from the trainer record |
| Students | `/app/login` (Student tab) | Login given from the student record, or self-activation by email |
| Job candidates | `/app/login` (Candidate tab) | Created from the careers application: **email** + **mobile number** |
| Website admin | `/admin` | The same login as the office (no separate admin accounts) |

The public website's main menu has a **Login** button listing all of these.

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
| Candidate login | `/app/login` › Candidate (email + mobile number) |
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
| Interview rounds, interviewers, feedback | New (the old portal had none) |
