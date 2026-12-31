export type SiteStatus = 'draft' | 'provisioning' | 'live' | 'error';

/** Row of `public.sites` (one site per doctor/owner). */
export interface SiteRow {
  id: string;
  site_key: string;
  owner_id: string;
  display_name: string | null;
  /** jsonb profile payload (docs/profile.schema.json) — normalised on read. */
  profile: unknown;
  github_owner: string | null;
  github_repo: string | null;
  github_branch: string | null;
  pages_url: string | null;
  status: SiteStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}
