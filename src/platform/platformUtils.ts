import type { DoctorProfile, LocalizedText } from '../types';
import { normalizeDoctorProfile } from '../utils/profileSchema';
import { buildQrTargetUrl } from '../utils/publicUrl';
import type { SiteRow } from './types';

export const PLATFORM_BRAND = 'DentalisFolio';

/**
 * Platform-development accounts must NEVER own a public doctor site: the
 * platform portal (NuclearMindSys/DentalisFolio) and a doctor's site are two
 * separate roles. If one of these accounts signs in, the portal shows a clear
 * block screen and the `github-link` Edge Function refuses to link their
 * GitHub account. To allow one of them later, remove it from these lists (and
 * from the PLATFORM_OWNER_EMAILS / PLATFORM_OWNER_LOGINS Edge Function secrets)
 * then redeploy.
 */
export const PLATFORM_OWNER_EMAILS = ['mohammad.ah.ra@gmail.com'];
export const PLATFORM_OWNER_GITHUB_LOGINS = ['nuclearmindsys'];

export function isPlatformOwnerEmail(email: string | null | undefined): boolean {
  return PLATFORM_OWNER_EMAILS.includes((email ?? '').trim().toLowerCase());
}

export function isPlatformOwnerGithubLogin(login: string | null | undefined): boolean {
  return PLATFORM_OWNER_GITHUB_LOGINS.includes((login ?? '').trim().toLowerCase());
}

/** Complete profile object with empty defaults; pass overrides for partial data. */
export function createEmptyProfile(overrides: Partial<DoctorProfile> = {}): DoctorProfile {
  return {
    name: { ar: '', en: '' },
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
    ...overrides,
  };
}

/** Profile row → complete DoctorProfile (remote profile jsonb is normalised over generic defaults). */
export function profileFromSiteRow(row: SiteRow): DoctorProfile {
  const raw = row.profile && typeof row.profile === 'object' ? (row.profile as Record<string, unknown>) : {};
  const rawName = raw.name;
  let name: LocalizedText = { ar: '', en: '' };
  if (typeof rawName === 'string') {
    name = { ar: rawName, en: rawName };
  } else if (rawName && typeof rawName === 'object') {
    const rec = rawName as Record<string, unknown>;
    const ar = typeof rec.ar === 'string' ? rec.ar.trim() : '';
    const en = typeof rec.en === 'string' ? rec.en.trim() : '';
    name = { ar: ar || en, en: en || ar };
  }
  if (!name.ar && !name.en && row.display_name) {
    name = { ar: row.display_name, en: row.display_name };
  }
  return normalizeDoctorProfile(raw, createEmptyProfile({ name }));
}

/** Google account metadata → prefill values for the onboarding form. */
export function profileFromGoogleUser(
  metadata: Record<string, unknown> | null | undefined,
  email: string | null | undefined
): DoctorProfile {
  const fullName =
    (typeof metadata?.full_name === 'string' && metadata.full_name.trim()) ||
    (typeof metadata?.name === 'string' && metadata.name.trim()) ||
    '';
  const avatar =
    (typeof metadata?.avatar_url === 'string' && metadata.avatar_url.trim()) ||
    (typeof metadata?.picture === 'string' && metadata.picture.trim()) ||
    '';
  return createEmptyProfile({
    name: { ar: fullName, en: fullName },
    email: (email ?? '').trim(),
    photoUrl: avatar,
  });
}

/** URL of the doctor's public GitHub Pages site. */
export function buildPagesUrl(githubOwner: string, repo: string): string {
  const owner = githubOwner.trim().toLowerCase();
  const cleanRepo = repo.trim();
  if (!owner || !cleanRepo) return '';
  if (cleanRepo.toLowerCase() === `${owner}.github.io`) {
    return `https://${owner}.github.io/`;
  }
  return `https://${owner}.github.io/${cleanRepo}/`;
}

/** QR/share URL of a case inside the doctor's own Pages site. */
export function buildPagesCaseUrl(pagesUrl: string, caseId: string): string {
  return buildQrTargetUrl(pagesUrl, 'case', caseId);
}

/**
 * GitHub OAuth authorize URL.
 * Scopes: `public_repo` (create & write the doctor's public repository) and
 * `workflow` (required by GitHub to commit `.github/workflows/deploy.yml`,
 * which powers the automatic GitHub Pages deployment of the doctor's site).
 */
export function githubAuthorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'public_repo workflow',
    state,
    allow_signup: 'true',
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export function createOAuthState(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.onload = () => {
      const result = String(reader.result);
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

interface FunctionErrorLike {
  message?: string;
  context?: { json?: () => Promise<unknown>; text?: () => Promise<string> };
}

/**
 * Extracts a readable error message from a supabase.functions.invoke failure
 * (Edge Functions return `{ error: "..." }` bodies with non-2xx statuses).
 */
export async function extractFunctionError(
  error: unknown,
  data?: unknown
): Promise<string> {
  if (data && typeof data === 'object' && 'error' in data) {
    const message = (data as { error?: unknown }).error;
    if (typeof message === 'string' && message) return message;
  }
  const like = (error ?? null) as FunctionErrorLike | null;
  const context = like?.context;
  if (context?.json) {
    try {
      const body = await context.json();
      if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        if (typeof record.error === 'string' && record.error) return record.error;
        if (typeof record.message === 'string' && record.message) return record.message;
      }
    } catch {
      // body was not JSON
    }
  }
  if (like?.message && !/non-2xx/i.test(like.message)) return like.message;
  return 'تعذّر تنفيذ الطلب على الخادم.';
}
