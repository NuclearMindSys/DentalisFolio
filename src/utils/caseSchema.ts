import type { CaseGalleryImage, ClinicalCase, DentalSpecialty, LocalizedText } from '../types';

export const SPECIALTIES: DentalSpecialty[] = [
  'restorative',
  'endodontics',
  'implantology',
  'oral_surgery',
  'prosthodontics',
];

const SCHEMATIC_TYPES: ClinicalCase['schematicType'][] = [
  'anterior_composite',
  'endo_retreatment',
  'immediate_implant',
];

/** Versioned envelope written to `public/data/cases.json` and exported from the admin panel. */
export interface CasesEnvelope {
  version: 2;
  updatedAt: string;
  cases: ClinicalCase[];
}

export interface ParsedCasesPayload {
  cases: ClinicalCase[];
  skippedCount: number;
  /** `updatedAt` from the envelope, if the payload provides one. */
  updatedAt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asLocalized(value: unknown): LocalizedText {
  if (typeof value === 'string') {
    const text = value.trim();
    return { ar: text, en: text };
  }
  if (isRecord(value)) {
    return { ar: asString(value.ar), en: asString(value.en) };
  }
  return { ar: '', en: '' };
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
}

/** Normalises the optional treatment-stages gallery; entries without an image are dropped. */
function asGallery(value: unknown): CaseGalleryImage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: CaseGalleryImage[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const image = asString(entry.image);
    if (!image) continue;
    items.push({ image, caption: asLocalized(entry.caption) });
  }
  return items.length > 0 ? items : undefined;
}

/**
 * Coerces arbitrary JSON (old drafts, imported files, Supabase rows, hand-edited
 * `cases.json`) into a complete, render-safe `ClinicalCase`.
 * Returns `null` when the entry cannot be identified as a clinical case.
 */
export function normalizeClinicalCase(raw: unknown): ClinicalCase | null {
  if (!isRecord(raw)) return null;

  const id = asString(raw.id);
  if (!id) return null;

  const title = asLocalized(raw.title);
  if (!title.ar && !title.en) return null;

  const specialty = SPECIALTIES.includes(raw.specialty as DentalSpecialty)
    ? (raw.specialty as DentalSpecialty)
    : 'restorative';

  const procedureRaw = isRecord(raw.procedure) ? raw.procedure : {};
  const schematicType = SCHEMATIC_TYPES.includes(raw.schematicType as ClinicalCase['schematicType'])
    ? (raw.schematicType as ClinicalCase['schematicType'])
    : 'anterior_composite';

  const beforeImage = asString(raw.beforeImage);
  const afterImage = asString(raw.afterImage);

  return {
    id,
    code: asString(raw.code) || `CASE ${id.toUpperCase()}`,
    specialty,
    date: asString(raw.date),
    toothRegion: asString(raw.toothRegion),
    visits: asLocalized(raw.visits),
    title,
    subtitle: asLocalized(raw.subtitle),
    chiefComplaint: asLocalized(raw.chiefComplaint),
    examination: asLocalized(raw.examination),
    diagnosis: asLocalized(raw.diagnosis),
    treatmentPlan: asLocalized(raw.treatmentPlan),
    procedure: {
      ar: asStringArray(procedureRaw.ar),
      en: asStringArray(procedureRaw.en),
    },
    outcome: asLocalized(raw.outcome),
    beforeImage: beforeImage || undefined,
    afterImage: afterImage || undefined,
    gallery: asGallery(raw.gallery),
    schematicType,
  };
}

/**
 * Parses either a raw array of cases or a `{ version, updatedAt, cases }`
 * envelope. Invalid entries are skipped (and counted) instead of crashing the UI.
 */
export function parseCasesPayload(raw: unknown): ParsedCasesPayload {
  let list: unknown[];
  let updatedAt: string | null = null;

  if (Array.isArray(raw)) {
    list = raw;
  } else if (isRecord(raw) && Array.isArray(raw.cases)) {
    list = raw.cases;
    updatedAt = asString(raw.updatedAt) || null;
  } else {
    throw new Error('Invalid cases file: expected an array of cases or a { cases: [...] } object.');
  }

  const seen = new Set<string>();
  const cases: ClinicalCase[] = [];
  let skippedCount = 0;

  for (const item of list) {
    const normalized = normalizeClinicalCase(item);
    if (!normalized || seen.has(normalized.id)) {
      skippedCount += 1;
      continue;
    }
    seen.add(normalized.id);
    cases.push(normalized);
  }

  return { cases, skippedCount, updatedAt };
}

/** Parses a cases file for import; throws a descriptive error when nothing valid is found. */
export function validateImportedCases(raw: unknown): ClinicalCase[] {
  const parsed = parseCasesPayload(raw);
  if (parsed.cases.length === 0) {
    throw new Error('No valid clinical cases found in the JSON file.');
  }
  return parsed.cases;
}
