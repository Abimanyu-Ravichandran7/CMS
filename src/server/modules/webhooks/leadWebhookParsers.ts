/**
 * Pure parsers for incoming Justdial enquiries, Indeed job applications, and
 * generic CRM lead webhooks (supports direct JSON/query/form payloads as well
 * as forwarded Gmail alert email bodies), plus Google Apps Script codegen.
 */

import { normalisePhone, type LeadWebhookProvider } from '@ims/shared';

export interface ParsedInboundLead {
  provider: LeadWebhookProvider;
  sourceName: string;
  name: string;
  phone: string;
  phoneNormalized: string;
  email: string | null;
  interest: string | null;
  campaignName: string | null;
  externalId: string | null;
  note: string;
  /** Non-empty when a forwarded email is a digest/newsletter/receipt rather than an enquiry or applicant. */
  skippedReason?: string;
}

const clean = (value: unknown, max = 500): string => {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\r\n/g, '\n').trim().slice(0, max);
};

const pickFirst = (record: Record<string, unknown>, keys: string[], max = 500): string => {
  const lowered = new Map<string, unknown>();
  for (const [k, v] of Object.entries(record)) {
    lowered.set(k.toLowerCase().replace(/[^a-z0-9]/g, ''), v);
  }
  for (const key of keys) {
    const direct = clean(record[key], max);
    if (direct) return direct;
    const norm = clean(lowered.get(key.toLowerCase().replace(/[^a-z0-9]/g, '')), max);
    if (norm) return norm;
  }
  return '';
};

function stripHtml(input: string): string {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractLabelledValue(text: string, labels: string[]): string {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = text.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*[:\\-]\\s*([^\\n]+)`, 'i'));
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return '';
}

const IGNORED_EMAILS = new Set([
  'customerservice@justdial.com',
  'instantemail@justdial.com',
  'noreply@justdial.com',
  'no-reply@indeed.com',
  'do-not-reply@indeed.com',
  'donotreply@indeed.com',
  'alert@indeed.com',
]);

const IGNORED_PHONES = new Set(['8888888888']);

function extractEmail(text: string): string {
  const labelled = extractLabelledValue(text, ['Email', 'E-mail', 'Email ID', 'Email Address', 'Candidate Email']);
  const candidate = labelled || text;
  const matches = candidate.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  for (const raw of matches) {
    const lower = raw.toLowerCase();
    if (IGNORED_EMAILS.has(lower)) continue;
    if (/^(?:no[-_.]?reply|donotreply|customerservice|support|alert)@/i.test(lower)) continue;
    return lower;
  }
  return '';
}

function extractPhone(text: string): string {
  const labelled = extractLabelledValue(text, [
    'Mobile',
    'Mobile No',
    'Mobile Number',
    'Phone',
    'Phone No',
    'Phone Number',
    'Contact',
    'Contact No',
    'Contact Number',
    'WhatsApp',
  ]);
  const searchSpace = labelled || text;
  const indianMatches = searchSpace.match(/(?:\+?91[\s-]*)?(?:0[\s-]*)?([6-9]\d{4}[\s-]?\d{5})\b/g) ?? [];
  for (const m of indianMatches) {
    const cleaned = m.replace(/\s+/g, ' ').trim();
    if (!IGNORED_PHONES.has(normalisePhone(cleaned))) return cleaned;
  }
  const generic = labelled.match(/\+?[\d][\d\s\-().]{6,18}\d/);
  if (generic && !IGNORED_PHONES.has(normalisePhone(generic[0]))) return generic[0].trim();
  return '';
}

function extractUrl(text: string, domainHint?: RegExp): string {
  const urls = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  if (domainHint) {
    const preferred = urls.find((u) => domainHint.test(u));
    if (preferred) return preferred;
  }
  return urls[0] ?? '';
}

function parseSenderHeader(rawFrom: string): { displayName: string; email: string } {
  const trimmed = rawFrom.trim();
  if (!trimmed) return { displayName: '', email: '' };
  const angleMatch = trimmed.match(/^(?:"?([^"<]+?)"?\s*)?<([^>\s]+@[^>\s]+)>$/);
  const email = (angleMatch?.[2] ?? trimmed.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] ?? '').toLowerCase();
  let displayName = (angleMatch?.[1] ?? '').trim().replace(/^["']|["']$/g, '');
  if (
    !displayName ||
    /\b(?:indeed|justdial|no[-_.\s]?reply|donotreply|notification|notifications|employer|job\s*alert|support|customer\s*service)\b/i.test(
      displayName,
    )
  ) {
    displayName = '';
  }
  return { displayName, email };
}

function extractHtmlAnchorUrl(rawHtml: string, textHint?: RegExp, domainHint?: RegExp): string {
  if (!rawHtml || !/<a\b/i.test(rawHtml)) return '';
  const anchors: Array<{ href: string; label: string }> = [];
  const regex = /<a\b[^>]*\bhref\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawHtml)) !== null) {
    anchors.push({
      href: match[1]!.replace(/&amp;/gi, '&').trim(),
      label: stripHtml(match[2] ?? '').trim(),
    });
  }
  if (textHint) {
    const byText = anchors.find((a) => textHint.test(a.label));
    if (byText) return byText.href;
  }
  if (domainHint) {
    const byDomain = anchors.find((a) => domainHint.test(a.href));
    if (byDomain) return byDomain.href;
  }
  return '';
}

function normaliseEmailText(record: Record<string, unknown>): { subject: string; body: string; rawHtml: string } {
  const subject = pickFirst(record, ['subject', 'emailSubject', 'title'], 300);
  const rawHtml = pickFirst(record, ['htmlBody', 'html'], 20_000);
  const rawBody = pickFirst(record, ['body', 'text', 'plainText', 'html', 'message', 'content'], 12_000);
  const effectiveRaw = rawBody || rawHtml;
  const body = /<[a-z][\s\S]*>/i.test(effectiveRaw) ? stripHtml(effectiveRaw) : effectiveRaw;
  return { subject, body, rawHtml: rawHtml || (/<[a-z][\s\S]*>/i.test(rawBody) ? rawBody : '') };
}

function normalisePhonePair(rawPhone: string, fallbackLabel: string): { phone: string; phoneNormalized: string } {
  const trimmed = rawPhone.trim();
  if (!trimmed) return { phone: fallbackLabel, phoneNormalized: '' };
  const norm = normalisePhone(trimmed);
  return {
    phone: trimmed,
    phoneNormalized: norm.length >= 7 ? norm : '',
  };
}

/**
 * Parses Justdial Lead Push API (GET/POST) OR Justdial Gmail notification emails.
 */
export function parseJustdialPayload(raw: Record<string, unknown>): ParsedInboundLead {
  const { subject, body, rawHtml } = normaliseEmailText(raw);
  const emailCombined = `${subject}\n${body}`.trim();

  const externalId = pickFirst(raw, ['leadid', 'lead_id', 'externalId', 'id', 'messageId'], 120) || null;
  const prefix = pickFirst(raw, ['prefix'], 20);
  let name = pickFirst(raw, ['name', 'callerName', 'customerName', 'leadName', 'studentName'], 120);
  if (!name && emailCombined) {
    name = extractLabelledValue(emailCombined, ['Name', 'Caller Name', 'Enquirer', 'Customer Name', 'Contact Person', 'Lead Name']);
  }

  let category = pickFirst(raw, ['category', 'course', 'interest', 'requirement', 'service', 'product'], 160);
  if (!category && emailCombined) {
    category = extractLabelledValue(emailCombined, ['Category', 'Requirement', 'Course', 'Interested In', 'Looking For', 'Service']);
  }

  // Matches real Justdial alert lines like:
  //   "Priya enquired for Tally Training Institutes."
  //   "Justdial User enquired for Qaroo Technologies India Pvt Ltd."
  if (emailCombined) {
    const enquiredMatch = emailCombined.match(/(?:^|\n)\s*([^\n:]{2,80}?)\s+enquired\s+for\s+([^\n.]{2,140})/i);
    if (enquiredMatch) {
      if (!name) name = enquiredMatch[1]!.trim();
      if (!category) category = enquiredMatch[2]!.trim();
    }
  }

  if (!name && subject) {
    const subjMatch = subject.match(/enquiry from\s+([^(\n\-|]+?)(?:\s+for|\s*[-|]|$)/i);
    if (subjMatch?.[1]) name = subjMatch[1].trim();
  }
  if (prefix && name && !name.toLowerCase().startsWith(prefix.toLowerCase())) {
    name = `${prefix} ${name}`.trim();
  }

  let rawPhone = pickFirst(raw, ['mobile', 'phone', 'phoneNumber', 'contact', 'contactNumber', 'whatsapp'], 40);
  if (!rawPhone && emailCombined) rawPhone = extractPhone(emailCombined);

  let email = pickFirst(raw, ['email', 'emailId', 'emailAddress'], 200).toLowerCase();
  if (!email && emailCombined) email = extractEmail(emailCombined);

  if (!category && subject) {
    const subjCat = subject.match(/(?:lead|enquiry|query)\s+(?:for|on|about)\s+(.+)$/i);
    if (subjCat?.[1]) category = subjCat[1].trim();
  }

  const city = pickFirst(raw, ['city'], 80) || extractLabelledValue(emailCombined, ['User City', 'City', 'Location']);
  const area = pickFirst(raw, ['area', 'brancharea'], 120) || extractLabelledValue(emailCombined, ['User Area', 'Area', 'Branch Area', 'Locality']);
  const state = pickFirst(raw, ['state'], 80) || extractLabelledValue(emailCombined, ['User State', 'State']);
  const company = pickFirst(raw, ['company'], 120);
  const detailsUrl =
    extractHtmlAnchorUrl(rawHtml, /view\s*contact\s*details|view\s*(?:more\s*)?leads?/i, /justdial\.com/i) ||
    extractUrl(emailCombined, /justdial\.com/i);
  const extraNotes = pickFirst(raw, ['notes', 'remarks', 'message'], 2_000);

  const phonePair = normalisePhonePair(rawPhone, email ? `Email only (${email})` : 'Pending phone (Justdial)');
  const resolvedName = name || (phonePair.phoneNormalized ? `Justdial Caller ${phonePair.phoneNormalized.slice(-4)}` : 'Justdial Enquiry');

  const noteLines = ['Captured automatically from Justdial'];
  if (externalId) noteLines.push(`Justdial Lead ID: ${externalId}`);
  if (category) noteLines.push(`Category / Course: ${category}`);
  if (area || city || state) noteLines.push(`Location: ${[area, city, state].filter(Boolean).join(', ')}`);
  if (company) noteLines.push(`Company: ${company}`);
  if (detailsUrl) noteLines.push(`Justdial Contact Link: ${detailsUrl}`);
  if (extraNotes) noteLines.push(extraNotes);
  else if (body) noteLines.push(`Email summary:\n${body.slice(0, 1_500)}`);

  const hasDirectFields = Boolean(pickFirst(raw, ['name', 'callerName', 'customerName', 'mobile', 'phone', 'leadid', 'lead_id']));
  const looksPromoOrSystem =
    /^(?:your business|weekly report|monthly report|upgrade|renew|subscription|otp|verification|welcome to justdial|payment|invoice|rate us|claim your)/i.test(subject) ||
    /your business performance|last week lead count|avg\.?\s*response time|popular tags|growth tip for the week|digital business card/i.test(emailCombined);
  const looksRealEnquiry =
    Boolean(phonePair.phoneNormalized) ||
    /enquired for|verified enquiry|enquiry for|new lead|requirement\s*[:\-]|caller\s*name\s*[:\-]/i.test(emailCombined);

  return {
    provider: 'justdial',
    sourceName: 'Justdial',
    name: resolvedName,
    phone: phonePair.phone,
    phoneNormalized: phonePair.phoneNormalized,
    email: email || null,
    interest: category || null,
    campaignName: category ? `Justdial · ${category}` : 'Justdial Lead',
    externalId,
    note: noteLines.join('\n').slice(0, 4_000),
    ...(!hasDirectFields && (looksPromoOrSystem || !looksRealEnquiry)
      ? { skippedReason: 'Non-enquiry Justdial email ignored' }
      : {}),
  };
}

/**
 * Parses direct Indeed webhooks (Zapier/Pabbly/ATS) OR Indeed application alert emails.
 */
export function parseIndeedPayload(raw: Record<string, unknown>): ParsedInboundLead {
  const { subject, body, rawHtml } = normaliseEmailText(raw);
  const emailCombined = `${subject}\n${body}`.trim();
  const sender = parseSenderHeader(pickFirst(raw, ['from', 'sender', 'fromEmail'], 300));
  const cleanedSubject = subject.replace(/^\s*(?:\[?\s*action required\s*\]?\s*[:\-]?\s*)+/i, '').trim();

  const externalId = pickFirst(raw, ['applicationId', 'externalId', 'indeedId', 'id', 'messageId'], 120) || null;

  let role = pickFirst(raw, ['jobTitle', 'role', 'position', 'job', 'course', 'interest', 'vacancy'], 160);
  if (!role && emailCombined) {
    role = extractLabelledValue(emailCombined, ['Job Title', 'Job', 'Role', 'Position', 'Applied For', 'Vacancy']);
  }

  let name = pickFirst(raw, ['name', 'fullName', 'candidateName', 'applicantName'], 120);
  if (!name && emailCombined) {
    name = extractLabelledValue(emailCombined, ['Candidate Name', 'Applicant Name', 'Candidate', 'Applicant', 'Name']);
  }

  let bodyLocation = '';
  // Matches real Indeed employer notification layout:
  //   "<Candidate Name> applied"
  //   "<Job Role> • <City, State>"
  if (body) {
    const bodyAppliedLine = body.match(/(?:^|\n)\s*([^\n•|]{2,80}?)\s+applied(?:\s+(?:for|to)\s+([^\n•|]{2,120}?)(?:\s+on indeed)?)?\s*(?:\n|$)/i);
    if (bodyAppliedLine) {
      const candidateFromLine = bodyAppliedLine[1]!.trim();
      if (!name && !/^\d+\s+new\s+candidates?$/i.test(candidateFromLine)) {
        name = candidateFromLine;
      }
      if (!role && bodyAppliedLine[2]) {
        role = bodyAppliedLine[2].trim();
      }
    }
    const bulletLine = body.match(/(?:^|\n)\s*([^\n•]{2,120}?)\s*[•·]\s*([^\n•]{2,120})(?:\n|$)/);
    if (bulletLine) {
      const left = bulletLine[1]!.trim();
      const right = bulletLine[2]!.trim();
      if (!/indeed|unsubscribe|privacy|terms/i.test(left)) {
        if (!role) role = left;
        if (!bodyLocation) bodyLocation = right;
      }
    }
  }

  if (!name && sender.displayName) {
    name = sender.displayName;
  }

  // Common Indeed notification email subject formats:
  //   "New application for <Role> from <Name>"
  //   "[Action required] New application for <Role>, <City>, <State>"
  //   "<Name> applied for <Role> on Indeed"
  //   "New Message from <Name> - <Role>"
  //   "Application for <Role>: <Name>"
  let subjectLocation = '';
  if (cleanedSubject) {
    const newAppWithFrom = cleanedSubject.match(/new application\s+for\s+(.+?)\s+from\s+(.+?)(?:\s*[-|].*)?$/i);
    if (newAppWithFrom) {
      if (!role) role = newAppWithFrom[1]!.trim();
      if (!name) name = newAppWithFrom[2]!.trim();
    } else {
      const newAppRoleLoc = cleanedSubject.match(/new application\s+for\s+(.+)$/i);
      if (newAppRoleLoc) {
        const rest = newAppRoleLoc[1]!.trim();
        const commaIdx = rest.indexOf(',');
        const parsedRole = commaIdx > 0 ? rest.slice(0, commaIdx).trim() : rest;
        const parsedLoc = commaIdx > 0 ? rest.slice(commaIdx + 1).trim() : '';
        if (!role) role = parsedRole;
        if (parsedLoc) subjectLocation = parsedLoc;
      }
    }
    const appliedMatch = cleanedSubject.match(/^(.+?)\s+applied\s+(?:for|to)\s+(.+?)(?:\s+on indeed|\s*[-|].*)?$/i);
    if (appliedMatch) {
      if (!name) name = appliedMatch[1]!.trim();
      if (!role) role = appliedMatch[2]!.trim();
    }
    const newMessageMatch = cleanedSubject.match(/^new message\s+from\s+(.+?)\s*[-–|]\s*(.+)$/i);
    if (newMessageMatch) {
      if (!name) name = newMessageMatch[1]!.trim();
      if (!role) role = newMessageMatch[2]!.trim();
    }
    const colonMatch = cleanedSubject.match(/application(?:\s+for)?\s*[:\-]\s*(.+?)\s*[-–|]\s*(.+)$/i);
    if (colonMatch) {
      if (!role) role = colonMatch[1]!.trim();
      if (!name) name = colonMatch[2]!.trim();
    }
  }

  let rawPhone = pickFirst(raw, ['phone', 'mobile', 'phoneNumber', 'contact', 'contactNumber', 'whatsapp'], 40);
  if (!rawPhone && emailCombined) rawPhone = extractPhone(emailCombined);

  let email = pickFirst(raw, ['email', 'candidateEmail', 'applicantEmail', 'emailAddress'], 200).toLowerCase();
  if (!email && emailCombined) email = extractEmail(emailCombined);
  if (!email && /@indeedemail\.com$/i.test(sender.email) && !/^(?:no[-_.]?reply|donotreply)/i.test(sender.email)) {
    email = sender.email;
  }

  const location =
    pickFirst(raw, ['location', 'city'], 120) ||
    extractLabelledValue(emailCombined, ['Location', 'City']) ||
    bodyLocation ||
    subjectLocation;
  let qualification = pickFirst(raw, ['qualification', 'education'], 200) || extractLabelledValue(emailCombined, ['Qualification', 'Education']);
  if (!qualification && body) {
    const qualBlock = body.match(
      /(?:^|\n)\s*Qualifications?\s*\n+([\s\S]{2,300}?)(?=\n\s*(?:See full application|View resume|Questions\?|Experience|Education|Indeed\b|$))/i,
    );
    if (qualBlock?.[1]) {
      const items = qualBlock[1]
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !/^(?:qualifications?|see full application|view resume)$/i.test(s));
      if (items.length) qualification = items.join(', ').slice(0, 200);
    }
  }
  const experience = pickFirst(raw, ['experience', 'yearsOfExperience'], 200) || extractLabelledValue(emailCombined, ['Experience', 'Relevant Experience']);
  const resumeUrl =
    pickFirst(raw, ['resumeUrl', 'applicationUrl', 'indeedUrl', 'url'], 500) ||
    extractHtmlAnchorUrl(rawHtml, /see full application|view resume|view application/i, /indeed\.com/i) ||
    extractUrl(emailCombined, /indeed\.com/i);
  const extraNotes = pickFirst(raw, ['notes', 'coverNote', 'summary', 'message'], 2_000);

  const isRelayEmail = Boolean(email && /@indeedemail\.com$/i.test(email) && !rawPhone);
  const phonePair = normalisePhonePair(
    rawPhone,
    email && !isRelayEmail ? `Email only (${email})` : 'Via Indeed',
  );
  const resolvedName = name || (email && !isRelayEmail ? email.split('@')[0]! : 'Indeed Applicant');

  const noteLines = ['Captured automatically from Indeed'];
  if (role) noteLines.push(`Applied Role / Interest: ${role}`);
  if (externalId) noteLines.push(`Application Ref: ${externalId}`);
  if (location) noteLines.push(`Location: ${location}`);
  if (qualification) noteLines.push(`Qualification: ${qualification}`);
  if (experience) noteLines.push(`Experience: ${experience}`);
  if (resumeUrl) noteLines.push(`Indeed Link / Resume: ${resumeUrl}`);
  if (extraNotes) noteLines.push(extraNotes);
  else if (body) noteLines.push(`Application summary:\n${body.slice(0, 1_500)}`);

  const hasDirectFields = Boolean(pickFirst(raw, ['name', 'fullName', 'candidateName', 'applicantName', 'phone', 'mobile', 'applicationId']));
  const fromJobAlert = /@jobalert\.indeed\.com$/i.test(sender.email);
  const isRealApplicationHeader =
    /new application\s+for|new message\s+from|submitted an application/i.test(cleanedSubject) ||
    /(?:^|\n)\s*[^\n]{2,80}\s+applied(?:\s|$)/im.test(body);
  const looksLikeDigestOrSystemMail =
    fromJobAlert ||
    /^(?:your daily|weekly|monthly|\d+\s+new candidates|daily candidates|review your|sponsor your|boost your|your job|invoice|receipt|payment|verification code|security alert|welcome to indeed|jobs you may|tips for)/i.test(
      cleanedSubject,
    ) ||
    (/indeed job alert|\b\d+\s+new\b[\s\S]{0,40}\bvacancies\b|\bmore\b[\s\S]{0,40}\bjobs in\b|\bjobs\s+1\s*[-–]\s*\d+\s+of\b|see matching results on indeed|candidates\s+applied\s+(?:today|this week)|daily\s+candidate\s+digest/i.test(
      emailCombined,
    ) &&
      !isRealApplicationHeader);
  const looksLikeCandidateApplication =
    isRealApplicationHeader ||
    /new application|applied\s+(?:for|to)|submitted an application|candidate name\s*[:\-]|applicant name\s*[:\-]/i.test(emailCombined) ||
    (Boolean(email) && /@indeedemail\.com$/i.test(email) && Boolean(name)) ||
    (Boolean(phonePair.phoneNormalized) && Boolean(name));

  return {
    provider: 'indeed',
    sourceName: 'Indeed',
    name: resolvedName,
    phone: phonePair.phone,
    phoneNormalized: phonePair.phoneNormalized,
    email: email || null,
    interest: role || null,
    campaignName: role ? `Indeed · ${role}` : 'Indeed Application',
    externalId,
    note: noteLines.join('\n').slice(0, 4_000),
    ...(!hasDirectFields && (looksLikeDigestOrSystemMail || !looksLikeCandidateApplication)
      ? { skippedReason: 'Non-application Indeed email ignored' }
      : {}),
  };
}

/**
 * Parses a generic webhook payload (for Zapier / Make / Pabbly / custom portals).
 */
export function parseGenericLeadPayload(raw: Record<string, unknown>): ParsedInboundLead {
  const sourceName = pickFirst(raw, ['sourceName', 'source', 'channel'], 80) || 'External Webhook';
  const name = pickFirst(raw, ['name', 'fullName', 'studentName'], 120) || 'Website / Webhook Lead';
  const rawPhone = pickFirst(raw, ['phone', 'mobile', 'phoneNumber', 'contact'], 40);
  const email = pickFirst(raw, ['email', 'emailAddress'], 200).toLowerCase() || null;
  const interest = pickFirst(raw, ['course', 'interest', 'category', 'program'], 160) || null;
  const campaignName = pickFirst(raw, ['campaignName', 'campaign'], 160) || null;
  const externalId = pickFirst(raw, ['externalId', 'id', 'leadId'], 120) || null;
  const notes = pickFirst(raw, ['notes', 'note', 'message'], 2_500);
  const phonePair = normalisePhonePair(rawPhone, email ? `Email only (${email})` : 'Pending phone');

  return {
    provider: 'generic',
    sourceName,
    name,
    phone: phonePair.phone,
    phoneNormalized: phonePair.phoneNormalized,
    email,
    interest,
    campaignName,
    externalId,
    note: notes || `Captured automatically from ${sourceName}`,
  };
}

function buildSingleInboxAppsScript(options: {
  title: string;
  accountHint: string;
  fnName: string;
  query: string;
  labelName: string;
  secret: string;
  webhookUrl: string;
}): string {
  return `/**
 * QAROO CRM — ${options.title}
 * Gmail Inbox: ${options.accountHint}
 *
 * Setup (2 minutes, free):
 *   1. Open https://script.google.com while signed into ${options.accountHint}.
 *   2. Click "New project", paste this entire script, and Save.
 *   3. Run "${options.fnName}" once to approve Gmail access.
 *   4. Click Triggers (clock icon) -> Add Trigger:
 *        Function: ${options.fnName}
 *        Event source: Time-driven -> Minutes timer -> Every 5 minutes
 */

const QAROO_SECRET = ${JSON.stringify(options.secret)};
const QAROO_WEBHOOK_URL = ${JSON.stringify(options.webhookUrl)};
const SYNCED_LABEL = ${JSON.stringify(options.labelName)};

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function postToQaroo_(payload) {
  const res = UrlFetchApp.fetch(QAROO_WEBHOOK_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-Webhook-Secret': QAROO_SECRET },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('QAROO webhook returned HTTP ' + code + ': ' + res.getContentText());
  }
  return JSON.parse(res.getContentText());
}

function ${options.fnName}() {
  const label = getOrCreateLabel_(SYNCED_LABEL);
  const query = ${JSON.stringify(options.query)} + ' -label:' + SYNCED_LABEL + ' newer_than:14d';
  const threads = GmailApp.search(query, 0, 25);

  for (const thread of threads) {
    const messages = thread.getMessages();
    const last = messages[messages.length - 1];
    try {
      postToQaroo_({
        subject: last.getSubject() || '',
        body: last.getPlainBody() || '',
        htmlBody: (last.getBody() || '').slice(0, 15000),
        from: last.getFrom() || '',
        messageId: last.getId(),
        receivedAt: last.getDate().toISOString(),
      });
      thread.addLabel(label);
    } catch (err) {
      Logger.log('Skipped message ' + last.getId() + ': ' + err);
    }
  }
}
`;
}

export function buildIndeedAppsScriptCode(options: {
  secret: string;
  indeedWebhookUrl: string;
}): string {
  return buildSingleInboxAppsScript({
    title: 'Indeed Applications Sync (Indeed Only)',
    accountHint: 'qaroolearnings@gmail.com',
    fnName: 'syncIndeedApplicationsToQaroo',
    query: '(from:indeed.com OR from:indeedemail.com) -from:jobalert.indeed.com (subject:application OR subject:applied OR subject:"new message from")',
    labelName: 'QAROO-Indeed-Synced',
    secret: options.secret,
    webhookUrl: options.indeedWebhookUrl,
  });
}

export function buildJustdialAppsScriptCode(options: {
  secret: string;
  justdialWebhookUrl: string;
}): string {
  return buildSingleInboxAppsScript({
    title: 'Justdial Enquiries Sync (Justdial Only)',
    accountHint: 'qarootech@gmail.com',
    fnName: 'syncJustdialLeadsToQaroo',
    query: '(from:instantemail@justdial.com OR from:jdmagicbox.com OR (from:justdial subject:enquiry)) -subject:"business performance"',
    labelName: 'QAROO-Justdial-Synced',
    secret: options.secret,
    webhookUrl: options.justdialWebhookUrl,
  });
}

export function buildGoogleAppsScriptCode(options: {
  secret: string;
  justdialWebhookUrl: string;
  indeedWebhookUrl: string;
}): string {
  const { secret, justdialWebhookUrl, indeedWebhookUrl } = options;
  return `/**
 * QAROO CRM — Automatic Gmail Sync for Justdial Enquiries & Indeed Applications
 *
 * Setup (takes ~2 minutes, completely free, no third-party tools):
 *   1. Open https://script.google.com while signed into the Gmail inbox
 *      that receives your Justdial and Indeed alert emails.
 *   2. Click "New project", paste this entire script, and Save.
 *   3. Run "syncQarooLeadsAndApplications" once to approve Gmail access.
 *   4. Click Triggers (alarm clock icon) -> Add Trigger:
 *        Function: syncQarooLeadsAndApplications
 *        Event source: Time-driven
 *        Type: Minutes timer -> Every 5 minutes
 */

const QAROO_SECRET = ${JSON.stringify(secret)};
const JUSTDIAL_WEBHOOK_URL = ${JSON.stringify(justdialWebhookUrl)};
const INDEED_WEBHOOK_URL = ${JSON.stringify(indeedWebhookUrl)};
const SYNCED_LABEL = 'QAROO-Synced';

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function postToQaroo_(url, payload) {
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-Webhook-Secret': QAROO_SECRET },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('QAROO webhook returned HTTP ' + code + ': ' + res.getContentText());
  }
  return JSON.parse(res.getContentText());
}

function syncQarooLeadsAndApplications() {
  const label = getOrCreateLabel_(SYNCED_LABEL);
  const query = '((from:instantemail@justdial.com OR from:jdmagicbox.com OR (from:justdial subject:enquiry)) -subject:"business performance") OR ((from:indeed.com OR from:indeedemail.com) -from:jobalert.indeed.com (subject:application OR subject:applied OR subject:"new message from")) -label:' + SYNCED_LABEL + ' newer_than:14d';
  const threads = GmailApp.search(query, 0, 25);

  for (const thread of threads) {
    const messages = thread.getMessages();
    const last = messages[messages.length - 1];
    const from = last.getFrom() || '';
    const subject = last.getSubject() || '';
    const body = last.getPlainBody() || '';
    const htmlBody = (last.getBody() || '').slice(0, 15000);
    const isIndeed = from.toLowerCase().includes('indeed');
    const url = isIndeed ? INDEED_WEBHOOK_URL : JUSTDIAL_WEBHOOK_URL;

    try {
      postToQaroo_(url, {
        subject: subject,
        body: body,
        htmlBody: htmlBody,
        from: from,
        messageId: last.getId(),
        receivedAt: last.getDate().toISOString(),
      });
      thread.addLabel(label);
    } catch (err) {
      Logger.log('Skipped message ' + last.getId() + ': ' + err);
    }
  }
}
`;
}
