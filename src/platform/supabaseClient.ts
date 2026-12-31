import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/** Public GitHub OAuth App client id (the secret lives only in the Edge Function). */
export const platformGitHubClientId = String(import.meta.env.VITE_GITHUB_CLIENT_ID ?? '').trim();

export const platformSupabaseUrl = url;
export const isPlatformConfigured = Boolean(/^https?:\/\//i.test(url) && anonKey);

/**
 * Single Supabase client for the platform portal (auth + sites + events +
 * Edge Functions). PKCE flow handles the Google OAuth callback (`?code=`).
 * GitHub's OAuth callback goes through `oauth-github.html` and returns as
 * `?gh_code=...&gh_state=...`, so it never collides with Supabase's `code`.
 */
export const supabase: SupabaseClient | null = isPlatformConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export function platformBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function googleRedirectUrl(): string {
  return platformBaseUrl();
}

/** Static callback page that forwards GitHub's code/state as gh_code/gh_state. */
export function githubCallbackUrl(): string {
  return `${platformBaseUrl()}oauth-github.html`;
}
