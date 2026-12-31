import type { DoctorProfile, LocalizedText, SocialLink } from '../types';

const SOCIAL_IDS: SocialLink['id'][] = ['instagram', 'facebook', 'linkedin', 'youtube', 'tiktok'];

const SOCIAL_LABELS: Record<SocialLink['id'], LocalizedText> = {
  instagram: { ar: 'إنستغرام', en: 'Instagram' },
  facebook: { ar: 'فيسبوك', en: 'Facebook' },
  linkedin: { ar: 'لينكدإن', en: 'LinkedIn' },
  youtube: { ar: 'يوتيوب', en: 'YouTube' },
  tiktok: { ar: 'تيك توك', en: 'TikTok' },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function pickLocalized(value: unknown, fallback: LocalizedText): LocalizedText {
  if (typeof value === 'string' && value.trim()) {
    const text = value.trim();
    return { ar: text, en: text };
  }
  if (isRecord(value)) {
    const ar = asString(value.ar);
    const en = asString(value.en);
    if (ar || en) return { ar: ar || en, en: en || ar };
  }
  return { ...fallback };
}

/** Required single-value field: falls back when missing or empty. */
function pickRequired(value: unknown, fallback: string): string {
  return asString(value) || fallback;
}

/** Optional link field: an explicit empty string clears the link, missing keeps the fallback. */
function pickOptional(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value.trim();
  return fallback;
}

/** Derives up to two initials from a display name ("Dr. Mohamed Ramadan" → "MR"). */
export function deriveInitials(displayName: string): string {
  const cleaned = displayName
    .replace(/^(?:dr|prof|doctor|دكتور|أ\.?د|د)\.?(?:\s+|$)/i, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  return words
    .slice(0, 2)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toUpperCase();
}

function normalizeSocials(value: unknown): SocialLink[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const result: SocialLink[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const id = asString(entry.id).toLowerCase() as SocialLink['id'];
    if (!SOCIAL_IDS.includes(id) || seen.has(id)) continue;
    const href = asString(entry.href);
    if (!href) continue;
    seen.add(id);
    result.push({
      id,
      label: pickLocalized(entry.label, SOCIAL_LABELS[id]),
      handle: asString(entry.handle) || href,
      href,
    });
  }
  return result;
}

/**
 * Merges a remote / partial public-profile payload (e.g. published by an
 * external app through `public.publish_public_profile`) over the local
 * `profile.ts` defaults. Missing fields keep their fallback value; optional
 * links may be cleared by sending an empty string.
 */
export function normalizeDoctorProfile(raw: unknown, fallback: DoctorProfile): DoctorProfile {
  const rec = isRecord(raw) ? raw : {};

  const name = pickLocalized(rec.name, fallback.name);
  const phoneRaw = pickRequired(rec.phoneRaw, fallback.phoneRaw);
  const socials = normalizeSocials(rec.socials);

  return {
    name,
    shortInitials: pickRequired(rec.shortInitials, deriveInitials(name.en) || fallback.shortInitials).slice(0, 4),
    title: pickLocalized(rec.title, fallback.title),
    tagline: pickLocalized(rec.tagline, fallback.tagline),
    bio: pickLocalized(rec.bio, fallback.bio),
    phoneDisplay: pickRequired(rec.phoneDisplay, asString(rec.phoneRaw) || fallback.phoneDisplay),
    phoneRaw,
    whatsappRaw: pickRequired(rec.whatsappRaw, fallback.whatsappRaw),
    email: pickRequired(rec.email, fallback.email),
    clinicName: pickLocalized(rec.clinicName, fallback.clinicName),
    clinicAddress: pickLocalized(rec.clinicAddress, fallback.clinicAddress),
    clinicMapQuery: pickRequired(rec.clinicMapQuery, fallback.clinicMapQuery),
    clinicMapUrl: pickOptional(rec.clinicMapUrl, fallback.clinicMapUrl ?? ''),
    photoUrl: pickOptional(rec.photoUrl, fallback.photoUrl ?? ''),
    cvUrl: pickOptional(rec.cvUrl, fallback.cvUrl ?? ''),
    bookingUrl: pickOptional(rec.bookingUrl, fallback.bookingUrl ?? ''),
    defaultBaseUrl: pickOptional(rec.defaultBaseUrl, fallback.defaultBaseUrl),
    socials: socials ?? fallback.socials.map((item) => ({ ...item, label: { ...item.label } })),
  };
}
