export interface FieldDef {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
  aliases: string[];
}

/** Strips Excel's leading text apostrophe (e.g. `'+91 90808 01346`) from phone cells. */
export function cleanImportedPhone(raw: string): string {
  return raw.trim().replace(/^'+/, '').trim();
}

const INDEED_SOURCE_CHANNELS = new Set(['indeed', 'sponsored job link', 'indeed apply', 'organic']);

/** Maps Indeed sub-channel labels (like "Sponsored Job Link") back to CRM's "Indeed" source. */
export function normaliseLeadSourceAlias(
  rawSource: string,
  hasIndeedContext = false,
): { lookupName: string; subChannelNote?: string; isIndeedChannel: boolean } {
  const trimmed = rawSource.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed) return { lookupName: '', isIndeedChannel: false };
  if (lower === 'indeed') return { lookupName: 'Indeed', isIndeedChannel: true };
  if (
    INDEED_SOURCE_CHANNELS.has(lower) &&
    (lower !== 'organic' || hasIndeedContext)
  ) {
    return {
      lookupName: 'Indeed',
      subChannelNote: `Source channel: ${trimmed}`,
      isIndeedChannel: true,
    };
  }
  return { lookupName: trimmed, isIndeedChannel: false };
}

/** Merges base Remarks/Notes plus Indeed/portal metadata columns into a concise bounded note string. */
export function assembleLeadNotes(raw: Record<string, string | undefined>, subChannelNote?: string): string | undefined {
  const parts: string[] = [];
  const push = (label: string | null, value?: string) => {
    const clean = value?.trim();
    if (!clean) return;
    parts.push(label ? `${label}: ${clean}` : clean);
  };
  push(null, raw.notes);
  push('Portal status', raw.portalStatus);
  push('Candidate location', raw.candidateLocation);
  push('Job location', raw.jobLocation);
  push('Education', raw.education);
  push('Relevant experience', raw.relevantExperience);
  push('Interest level', raw.interestLevel);
  if (subChannelNote) parts.push(subChannelNote);
  if (parts.length === 0) return undefined;
  return parts.join(' | ').slice(0, 4000);
}
