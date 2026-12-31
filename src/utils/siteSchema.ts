import type { ClinicalCase, DoctorProfile, LocalizedText } from '../types';
import { parseCasesPayload } from './caseSchema';
import { normalizeDoctorProfile } from './profileSchema';

/** Event-counter endpoint published inside every doctor's `data/site.json`. */
export interface SiteEventsConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  siteKey: string;
}

/** Complete data file of a DentalisFolio doctor site (`data/site.json`). */
export interface SiteData {
  schemaVersion: number;
  updatedAt: string | null;
  siteKey: string;
  profile: DoctorProfile;
  cases: ClinicalCase[];
  events: SiteEventsConfig | null;
}

export const RESERVED_SITE_KEYS = new Set([
  'admin', 'api', 'login', 'logout', 'dashboard', 'onboarding', 'qr', 'qr-studio',
  'c', 'case', 'cases', 'data', 'assets', 'profile', 'settings', 'platform', 'auth',
  'github', 'site', 'sites', 'new', 'app', 'help', 'support', 'terms', 'privacy',
  'index', 'd', 'www', 'static', 'public',
]);

/** Lowercases and strips anything that is not a letter, digit or dash. */
export function normalizeSiteKeyInput(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function isValidSiteKey(value: string): boolean {
  if (!/^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/.test(value)) return false;
  return !RESERVED_SITE_KEYS.has(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function rawName(profileRaw: Record<string, unknown>): LocalizedText | null {
  const value = profileRaw.name;
  let ar = '';
  let en = '';
  if (typeof value === 'string') {
    ar = value.trim();
    en = ar;
  } else if (isRecord(value)) {
    ar = asString(value.ar);
    en = asString(value.en);
  }
  if (!ar && !en) return null;
  return { ar: ar || en, en: en || ar };
}

function emptyProfileFallback(name: LocalizedText): DoctorProfile {
  return {
    name,
    shortInitials: '',
    title: { ar: '', en: '' },
    tagline: { ar: '', en: '' },
    bio: { ar: '', en: '' },
    phoneDisplay: '',
    phoneRaw: '',
    whatsappRaw: '',
    email: '',
    clinicName: { ar: '', en: '' },
    clinicAddress: { ar: '', en: '' },
    clinicMapQuery: '',
    clinicMapUrl: '',
    photoUrl: '',
    cvUrl: '',
    bookingUrl: '',
    defaultBaseUrl: '',
    socials: [],
  };
}

function parseEventsConfig(value: unknown): SiteEventsConfig | null {
  if (!isRecord(value)) return null;
  const supabaseUrl = asString(value.supabaseUrl).replace(/\/+$/, '');
  const supabaseAnonKey = asString(value.supabaseAnonKey);
  const siteKey = normalizeSiteKeyInput(asString(value.siteKey));
  if (!/^https?:\/\//i.test(supabaseUrl) || !supabaseAnonKey || !siteKey) return null;
  return { supabaseUrl, supabaseAnonKey, siteKey };
}

/**
 * Validates and normalises a doctor's `data/site.json`. Unknown/missing optional
 * fields are filled with safe defaults; a profile name is the minimum requirement.
 * Returns `null` when the file is not a DentalisFolio site file at all.
 */
export function normalizeSiteData(raw: unknown): SiteData | null {
  if (!isRecord(raw)) return null;
  const profileRaw = isRecord(raw.profile) ? raw.profile : null;
  if (!profileRaw) return null;

  const name = rawName(profileRaw);
  if (!name) return null;

  const profile = normalizeDoctorProfile(profileRaw, emptyProfileFallback(name));

  let cases: ClinicalCase[] = [];
  try {
    cases = parseCasesPayload(raw.cases ?? []).cases;
  } catch {
    cases = [];
  }

  const events = parseEventsConfig(raw.events);
  const siteKey =
    normalizeSiteKeyInput(asString(raw.siteKey)) || events?.siteKey || 'site';

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 3,
    updatedAt: asString(raw.updatedAt) || null,
    siteKey,
    profile,
    cases,
    events,
  };
}
