# Bills and certificates

How QAROO's bills (fee receipts) and certificates look and work in the CRM, and
how the old certificate generator ("certgen") was brought in.

## 1. Bills: the receipt template

The bill generator (CRM → Finance → Bill generator) prints on the receipt
template of the old digital receipt generator:

- the **QAROO logo** at the top, the institute's legal name, CIN and GSTIN, and
  "RECEIPT";
- the student, course and address; the fee table, total and amount in words;
  how it was paid;
- the **terms and conditions** in two columns ("TERMS & CONDITIONS" and
  "REFUND OF FEE"). The standard text is in Settings → Receipts; it can be
  changed for one bill before it is issued, and an issued bill keeps the terms
  it was issued with;
- the **signature with the company stamp** at "Authorized Signatory". The
  signature over the round "QAROO LEARNINGS INDIA PRIVATE LIMITED" stamp is
  built in. Settings → Receipts → Signature image replaces it with an upload;
  "Use the built-in one" goes back.

The name, CIN and GSTIN printed come from Settings → Institute. The stamp and
the terms say **QAROO LEARNINGS INDIA PRIVATE LIMITED**: set the legal name to
that, with the CIN and GSTIN, so the bill and the stamp agree.

## 2. Certificates: one design for all

Every certificate is printed on the QAROO certificate design (A4 landscape):
the QAROO logo at the top, "CERTIFICATE", the award badge, the signature and the
red company seal, with the person's details written on it. The design file is
`assets/certificates/qaroo-certificate.jpg` (see its README to change it).

Two kinds, in one register (CRM → Certificates):

| Tab | For | How it is issued |
|---|---|---|
| **Course completion** | A student who completed a course | The student requests it in their portal (or staff start it); it is reviewed and issued |
| **Internships, workshops & seminars** | Anyone who did an internship, workshop, webinar or seminar with QAROO, a CRM student or not (for example college students at a webinar) | From an Excel sheet, or one at a time |

Both get a reference from one series (`CERT-2026-00012`), and each certificate
carries a **QR code** and its reference at the bottom left. Scanning the QR code
opens the public check.

### What the certificate says

- Internship: "Student of (PSG College of Technology), has completed an
  Internship in the field of (Web Development) from 01/06/2026 to 31/07/2026
  under guidance of QAROO India Pvt.Ltd."
- Workshop, webinar, seminar: "... has attended a Webinar in the field of
  (AI & ML) on 10/08/2026 ..."
- Course completion: "has successfully completed the course (UI/UX Design)
  from 06/04/2026 to 25/07/2026 under guidance of QAROO India Pvt.Ltd.", with the
  student ID under the reference.

The college, the field and an end date appear only when given. Long names are
set smaller so they stay on one line.

## 3. Internships, workshops and seminars, step by step

### From an Excel sheet

1. CRM → Certificates → **Internships, workshops & seminars** → **Issue from
   Excel**.
2. Give the batch a name ("Web Development Internship, Aug 2026"), the type and
   field for rows that do not say, and the issue date.
3. Choose the sheet (.xlsx or .csv, up to 2,000 rows) and press **Check the
   sheet**. Nothing is issued yet. You see:
   - how each column was read;
   - every row that will be issued, and which ones match a CRM student;
   - rows **already issued** (the same person, college, type, field and dates),
     which are skipped;
   - rows that **cannot be issued**, with the reason (no name, a date that is not
     a date, a date in the future ...).
4. Press **Issue N certificates**.

Sheet columns, in any order (the first row holds the names; capitals and
spelling variations are fine, and certgen's sheets work as they are):

| Column | Needed | Notes |
|---|---|---|
| Student Name | Yes | As it should be printed |
| Attend Date | Yes | The webinar day, or the internship start. DD-MM-YYYY, 10/8/26, 10 Aug 2026 or an Excel date |
| University/College Name | | Printed as "Student of (...)" |
| End Date | | For internships and multi-day events |
| Issuance Date | | Otherwise the issue date chosen in step 2 |
| Email | | To email the certificate; also matches a CRM student |
| Phone | | Matches a CRM student |
| Certificate Type | | Internship, Workshop, Webinar or Seminar; otherwise the type chosen in step 2 |
| Field | | Otherwise the field chosen in step 2 |
| ID | | A roll or register number, kept with the certificate |

"Download a sample sheet" in the dialog gives a ready example.

### One at a time

**Issue one**: the name, college, type, field, dates and email. The same
person cannot get the same certificate twice.

### Printing, downloading, emailing

- Each certificate: the download button in its row.
- A whole batch: **Print all** on the batch card gives one PDF, a page each. A
  batch of more than 300 prints in parts of 300 (**Print…** → "Certificates
  1–300", "301–600" …), so each PDF is quick to make.
- **Email N** on the batch card emails each person their certificate (the PDF
  attached, with the verification link). The list shows "Emailed" or "Not
  delivered" with the reason; **Email it again** in a row's menu retries one.
  The server must have email set up (EMAIL_TRANSPORT=smtp and the SMTP_
  settings); otherwise nothing is sent and the page says so.

### Mistakes

Certificates are never deleted. **Revoke…** (with a reason) withdraws one: it
can no longer be downloaded, and the public check says it was revoked. The
reason stays in the audit history. Then issue a correct one.

### Students

When a row's email or phone matches a CRM student, the certificate also appears
in that student's portal (Certificates), and they get a notification.

## 4. The public check

`www.qaroo.in/verify/CERT-2026-00012`, or by scanning the QR code:

- **With the QR code**: everything printed on it (name, college, type, field,
  dates).
- **With the reference typed alone**: that it is genuine, with the name masked
  ("A*** K****"), so nobody can collect names by trying references.
- A revoked certificate is shown as revoked, not valid.

Course completion certificates show the student and course with the reference
alone, as before.

## 5. From certgen

certgen (Django: Excel upload → WeasyPrint PDF → QR → email) is replaced by the
tab above:

| certgen | In the CRM |
|---|---|
| Batch from an Excel sheet | The same, with a check before anything is issued, and duplicates skipped |
| Internship, Webinar, Seminar | The same, plus Workshop, and an end date for internships |
| The certificate artwork | The same artwork; the reference and a QR code are now printed on it |
| Verification by a hidden UUID | The reference, plus a code inside the QR link for the full details |
| Email each PDF | The same, a few at a time, with the result per person |
| Its own staff login | CRM permissions: certificates:read (see), certificates:issue (issue, email, revoke) |

certgen's database held two test certificates (for "Abimanyu", sent from
`127.0.0.1:8000`); they were not brought over.

## 6. Setup (developer)

- `npm run db:migrate` on each database: migration `0002_activity_certificates`
  adds `certificate_batches` and `activity_certificates`.
- For email: EMAIL_TRANSPORT=smtp with SMTP_HOST, SMTP_PORT, SMTP_USER,
  SMTP_PASSWORD and EMAIL_FROM.
- The certificate design and the default bill signature are in `assets/`;
  `scripts/build.mjs` embeds them in the server bundle. Both carry a real
  signature and seal, so neither is in `public/`.
- QR codes are made by `src/server/pdf/qr.ts` (no package); `tests/qr.test.ts`
  checks it symbol by symbol against the python `qrcode` package certgen used.
