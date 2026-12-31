/**
 * Pure helpers shared by `sync-site` and `publish-case` Edge Functions for
 * building the static `data/site.json` file of a doctor site.
 */

export interface SiteEventsJson {
  supabaseUrl: string;
  supabaseAnonKey: string;
  siteKey: string;
}

export interface SiteJsonFile {
  schemaVersion: 3;
  updatedAt: string;
  siteKey: string;
  profile: Record<string, unknown>;
  cases: Record<string, unknown>[];
  events: SiteEventsJson | null;
}

export const MAX_CASES = 200;
export const CASE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
export const IMAGE_PATH_PATTERN =
  /^(profile\.jpg|cases\/[a-z0-9_-]{1,64}-(before|after|stage-[1-9]\d?)\.jpg)$/;
const MAX_IMAGE_BYTES = 1_572_864; // 1.5 MiB decoded

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function safeImageRef(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  // Public http(s) URLs or repo-relative ./cases/... paths only — never base64.
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\.\/cases\/[A-Za-z0-9_.-]+$/.test(trimmed)) return trimmed;
  return undefined;
}

export type CaseValidation =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; error: string };

/** Validates and lightly sanitises a case payload before it is published. */
export function validateCaseForPublish(raw: unknown): CaseValidation {
  if (!isRecord(raw)) return { ok: false, error: 'case must be a JSON object.' };

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!CASE_ID_PATTERN.test(id)) {
    return {
      ok: false,
      error: 'case.id is required and may only contain letters, digits, dashes and underscores (max 64 chars).',
    };
  }

  const titleRec = isRecord(raw.title) ? raw.title : {};
  const ar = typeof titleRec.ar === 'string' ? titleRec.ar.trim() : '';
  const en = typeof titleRec.en === 'string' ? titleRec.en.trim() : '';
  if (!ar && !en) {
    return { ok: false, error: 'case.title.ar or case.title.en is required.' };
  }

  const value: Record<string, unknown> = { ...raw, id, title: { ar: ar || en, en: en || ar } };

  for (const key of ['beforeImage', 'afterImage'] as const) {
    const ref = safeImageRef(value[key]);
    if (ref) value[key] = ref;
    else delete value[key];
  }

  if (Array.isArray(value.gallery)) {
    const gallery: Array<{ image: string; caption: { ar: string; en: string } }> = [];
    for (const entry of value.gallery) {
      if (!isRecord(entry)) continue;
      const image = safeImageRef(entry.image);
      if (!image) continue;
      let cAr = '';
      let cEn = '';
      if (typeof entry.caption === 'string') {
        cAr = entry.caption.trim();
        cEn = cAr;
      } else if (isRecord(entry.caption)) {
        cAr = typeof entry.caption.ar === 'string' ? entry.caption.ar.trim() : '';
        cEn = typeof entry.caption.en === 'string' ? entry.caption.en.trim() : '';
      }
      gallery.push({ image, caption: { ar: cAr || cEn, en: cEn || cAr } });
    }
    if (gallery.length > 0) value.gallery = gallery;
    else delete value.gallery;
  } else {
    delete value.gallery;
  }

  return { ok: true, value };
}

/** Replaces a case with the same id or appends it (throws when the limit is reached). */
export function upsertCase(
  cases: Record<string, unknown>[],
  value: Record<string, unknown>
): Record<string, unknown>[] {
  const index = cases.findIndex((item) => isRecord(item) && item.id === value.id);
  if (index >= 0) {
    const next = [...cases];
    next[index] = value;
    return next;
  }
  if (cases.length >= MAX_CASES) {
    throw new Error(`Case limit reached (${MAX_CASES} cases per site).`);
  }
  return [...cases, value];
}

export function buildSiteJson(args: {
  siteKey: string;
  profile: unknown;
  cases: unknown;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  now?: string;
}): SiteJsonFile {
  const cases = Array.isArray(args.cases) ? args.cases.filter(isRecord) : [];
  const supabaseUrl = (args.supabaseUrl ?? '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (args.supabaseAnonKey ?? '').trim();
  return {
    schemaVersion: 3,
    updatedAt: args.now ?? new Date().toISOString(),
    siteKey: args.siteKey,
    profile: isRecord(args.profile) ? args.profile : {},
    cases,
    events:
      supabaseUrl && supabaseAnonKey
        ? { supabaseUrl, supabaseAnonKey, siteKey: args.siteKey }
        : null,
  };
}

export function isValidImagePath(path: string): boolean {
  return IMAGE_PATH_PATTERN.test(path);
}

/** Decoded byte length of a base64 string (without decoding it). */
export function decodedBase64Size(base64: string): number {
  const clean = base64.replace(/=+$/, '');
  return Math.floor((clean.length * 3) / 4);
}

/** JPEG files start with FF D8 FF → base64 prefix "/9j/". */
export function isJpegBase64(base64: string): boolean {
  return base64.startsWith('/9j/');
}

/** `cases/<caseId>-<slot>.jpg` (slot: before | after | stage-N). */
export function imagePathForCase(caseId: string, slot: string): string {
  const safeId =
    caseId
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'case';
  const safeSlot = slot.trim().replace(/[^a-z0-9-]/gi, '') || 'image';
  return `cases/${safeId}-${safeSlot}.jpg`;
}

export { MAX_IMAGE_BYTES };
