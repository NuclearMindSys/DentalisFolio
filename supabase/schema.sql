-- DentalisFolio — platform schema (Supabase Free plan)
-- Idempotent: safe to run again on an existing project.
--
-- Setup steps:
--   1. Run this whole script once in the Supabase SQL Editor.
--   2. Authentication → Providers → Google: enable it with your Google OAuth
--      Client ID/Secret; Authentication → URL Configuration: Site URL =
--      https://nuclearmindsys.github.io/DentalisFolio/ (plus local dev URL).
--      Turn off email sign-ups (Google sign-in only).
--   3. Deploy the Edge Functions (github-link, sync-site, publish-case) and set
--      their secrets — see docs/DEPLOYMENT.md.
--   4. Platform `.env`: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY,
--      VITE_GITHUB_CLIENT_ID — then build & deploy to GitHub Pages.
--
-- Model: ONE site row per doctor (owner = auth.users). The doctor's public
-- site (cases, images, profile) lives in HIS OWN GitHub repository, created by
-- the `github-link` Edge Function. Supabase keeps only the platform control
-- plane: sites + encrypted GitHub credentials + anonymous event counters.

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  site_key text not null unique check (site_key ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$'),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text,
  profile jsonb not null default '{}'::jsonb,
  github_owner text,
  github_repo text,
  github_branch text,
  pages_url text,
  status text not null default 'draft' check (status in ('draft', 'provisioning', 'live', 'error')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe migration if the table was created by an earlier build
alter table public.sites add column if not exists profile jsonb not null default '{}'::jsonb;
alter table public.sites add column if not exists github_branch text;

-- Encrypted GitHub OAuth tokens. Service-role only: RLS is enabled with NO
-- policies and every client privilege is revoked — only Edge Functions read it.
create table if not exists public.github_credentials (
  site_id uuid primary key references public.sites (id) on delete cascade,
  token_enc text not null,
  github_login text not null,
  scopes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep updated_at accurate on every write
create or replace function public.dentalisfolio_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists sites_touch_updated_at on public.sites;
create trigger sites_touch_updated_at
  before insert or update on public.sites
  for each row execute function public.dentalisfolio_touch_updated_at();

alter table public.sites enable row level security;
alter table public.github_credentials enable row level security;

-- ---------------------------------------------------------------------------
-- sites policies: each doctor (owner_id = auth.uid()) manages only his row.
-- Column privileges below also make github_*/pages_url/status/error_message
-- read-only for owners — only Edge Functions (service role) write them.
-- ---------------------------------------------------------------------------
drop policy if exists "Owner reads own site" on public.sites;
create policy "Owner reads own site"
  on public.sites
  for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "Owner creates own site" on public.sites;
create policy "Owner creates own site"
  on public.sites
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Owner updates own site" on public.sites;
create policy "Owner updates own site"
  on public.sites
  for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

revoke all on public.sites from anon, authenticated;
grant select on public.sites to authenticated;
grant insert (site_key, owner_id, display_name, profile) on public.sites to authenticated;
grant update (display_name, profile) on public.sites to authenticated;

revoke all on public.github_credentials from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Anonymous event counters (views, QR scans, contact clicks) per site_key.
-- No personal data. Visitors may only INSERT; owners read only their site.
-- ---------------------------------------------------------------------------
create table if not exists public.case_events (
  id bigint generated always as identity primary key,
  site_key text not null check (char_length(site_key) between 1 and 64),
  case_id text not null check (char_length(case_id) between 1 and 64),
  event text not null check (event in ('view', 'qr_scan', 'contact')),
  channel text check (channel is null or char_length(channel) <= 32),
  created_at timestamptz not null default now()
);

-- Safe migration for projects created with an earlier schema
alter table public.case_events add column if not exists site_key text not null default 'default';

create index if not exists case_events_created_at_idx on public.case_events (created_at desc);
create index if not exists case_events_site_created_idx on public.case_events (site_key, created_at desc);

alter table public.case_events enable row level security;

drop policy if exists "Public record case events" on public.case_events;
create policy "Public record case events"
  on public.case_events
  for insert
  to anon, authenticated
  with check (
    event in ('view', 'qr_scan', 'contact')
    and char_length(case_id) between 1 and 64
    and (channel is null or char_length(channel) <= 32)
    and char_length(site_key) between 1 and 64
  );

drop policy if exists "Admin read case events" on public.case_events;
drop policy if exists "Owner reads own site events" on public.case_events;
create policy "Owner reads own site events"
  on public.case_events
  for select
  to authenticated
  using (
    exists (
      select 1 from public.sites s
      where s.site_key = case_events.site_key
        and s.owner_id = auth.uid()
    )
  );

revoke all on public.case_events from anon;
grant insert on public.case_events to anon, authenticated;
grant select on public.case_events to authenticated;
grant usage on sequence public.case_events_id_seq to anon, authenticated;

-- Aggregated stats view (security_invoker → RLS of case_events applies)
create or replace view public.case_event_stats
with (security_invoker = true) as
  select
    site_key,
    case_id,
    event,
    coalesce(channel, '') as channel,
    count(*)::bigint as total,
    max(created_at) as last_at
  from public.case_events
  group by site_key, case_id, event, coalesce(channel, '');

revoke all on public.case_event_stats from anon;
grant select on public.case_event_stats to authenticated;

-- ---------------------------------------------------------------------------
-- Legacy single-site tables from earlier DentFolio builds are no longer used
-- by the platform (cases/profile/images live in each doctor's GitHub repo).
-- They are left untouched for backward compatibility; you may drop them:
--   drop table if exists public.dental_cases, public.public_profiles, public.dental_admins;
-- ---------------------------------------------------------------------------
