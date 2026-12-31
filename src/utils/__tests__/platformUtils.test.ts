import { describe, expect, it } from 'vitest';
import {
  buildPagesCaseUrl,
  buildPagesUrl,
  createEmptyProfile,
  createOAuthState,
  extractFunctionError,
  githubAuthorizeUrl,
  isPlatformOwnerEmail,
  isPlatformOwnerGithubLogin,
  profileFromGoogleUser,
  profileFromSiteRow,
} from '../../platform/platformUtils';
import type { SiteRow } from '../../platform/types';

function row(overrides: Partial<SiteRow> = {}): SiteRow {
  return {
    id: 'site-1',
    site_key: 'dr-salma',
    owner_id: 'user-1',
    display_name: null,
    profile: {},
    github_owner: null,
    github_repo: null,
    github_branch: null,
    pages_url: null,
    status: 'draft',
    error_message: null,
    created_at: '2026-12-31T00:00:00Z',
    updated_at: '2026-12-31T00:00:00Z',
    ...overrides,
  };
}

describe('buildPagesUrl', () => {
  it('returns the short user-site URL for <login>.github.io repos', () => {
    expect(buildPagesUrl('Salma', 'salma.github.io')).toBe('https://salma.github.io/');
  });

  it('returns the project-site URL for other repositories', () => {
    expect(buildPagesUrl('Salma', 'DentalisFolio')).toBe('https://salma.github.io/DentalisFolio/');
  });

  it('returns an empty string when owner or repo is missing', () => {
    expect(buildPagesUrl('', 'DentalisFolio')).toBe('');
    expect(buildPagesUrl('salma', '')).toBe('');
  });
});

describe('buildPagesCaseUrl', () => {
  it('builds the tracked QR URL of a case inside the doctor pages site', () => {
    expect(buildPagesCaseUrl('https://salma.github.io/DentalisFolio/', 'case-2026-001')).toBe(
      'https://salma.github.io/DentalisFolio/?src=qr-case-case-2026-001#/c/case-2026-001'
    );
  });
});

describe('githubAuthorizeUrl', () => {
  it('requests public_repo + workflow scopes with redirect_uri and state', () => {
    const url = new URL(
      githubAuthorizeUrl('client-123', 'https://platform.example/oauth-github.html', 'abc')
    );
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('client-123');
    expect(url.searchParams.get('redirect_uri')).toBe('https://platform.example/oauth-github.html');
    expect(url.searchParams.get('scope')).toBe('public_repo workflow');
    expect(url.searchParams.get('state')).toBe('abc');
    expect(url.searchParams.get('allow_signup')).toBe('true');
  });
});

describe('createOAuthState', () => {
  it('returns a random 32-char hex state', () => {
    const a = createOAuthState();
    const b = createOAuthState();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });
});

describe('profileFromGoogleUser', () => {
  it('prefills name, email and avatar from the Google account metadata', () => {
    const profile = profileFromGoogleUser(
      { full_name: 'Dr. Sara Ali', avatar_url: 'https://lh3.googleusercontent.com/a/abc' },
      'sara@example.com'
    );
    expect(profile.name).toEqual({ ar: 'Dr. Sara Ali', en: 'Dr. Sara Ali' });
    expect(profile.email).toBe('sara@example.com');
    expect(profile.photoUrl).toBe('https://lh3.googleusercontent.com/a/abc');
  });

  it('falls back to the name/email fields when full_name is absent', () => {
    const profile = profileFromGoogleUser({ name: 'Sara', picture: 'https://x/p.jpg' }, null);
    expect(profile.name.en).toBe('Sara');
    expect(profile.email).toBe('');
    expect(profile.photoUrl).toBe('https://x/p.jpg');
  });
});

describe('profileFromSiteRow', () => {
  it('normalises the jsonb profile over empty defaults', () => {
    const profile = profileFromSiteRow(
      row({
        profile: { name: { en: 'Dr. Salma Hassan' }, email: 'salma@example.com' },
        display_name: 'د. سلمى حسن',
      })
    );
    expect(profile.name).toEqual({ ar: 'Dr. Salma Hassan', en: 'Dr. Salma Hassan' });
    expect(profile.shortInitials).toBe('SH');
    expect(profile.email).toBe('salma@example.com');
    expect(profile.socials).toEqual([]);
  });

  it('falls back to display_name when the profile is empty', () => {
    const profile = profileFromSiteRow(row({ profile: {}, display_name: 'د. سلمى حسن' }));
    expect(profile.name).toEqual({ ar: 'د. سلمى حسن', en: 'د. سلمى حسن' });
    expect(profile.name.ar).toBe('د. سلمى حسن');
  });
});

describe('createEmptyProfile', () => {
  it('returns a complete profile object with empty defaults and overrides', () => {
    const profile = createEmptyProfile({ email: 'a@b.c' });
    expect(profile.name).toEqual({ ar: '', en: '' });
    expect(profile.email).toBe('a@b.c');
    expect(profile.socials).toEqual([]);
    expect(profile.bookingUrl).toBe('');
  });
});

describe('platform-development account guard', () => {
  it('blocks the platform owner email (case-insensitive, trimmed)', () => {
    expect(isPlatformOwnerEmail('mohammad.ah.ra@gmail.com')).toBe(true);
    expect(isPlatformOwnerEmail('  Mohammad.AH.RA@Gmail.com ')).toBe(true);
  });

  it('does not block regular doctor emails', () => {
    expect(isPlatformOwnerEmail('dr.salma@example.com')).toBe(false);
    expect(isPlatformOwnerEmail('')).toBe(false);
    expect(isPlatformOwnerEmail(null)).toBe(false);
    expect(isPlatformOwnerEmail(undefined)).toBe(false);
  });

  it('blocks the platform GitHub login (NuclearMindSys) but not doctor logins', () => {
    expect(isPlatformOwnerGithubLogin('NuclearMindSys')).toBe(true);
    expect(isPlatformOwnerGithubLogin('nuclearmindsys')).toBe(true);
    expect(isPlatformOwnerGithubLogin('dr-salma')).toBe(false);
    expect(isPlatformOwnerGithubLogin('')).toBe(false);
  });
});

describe('extractFunctionError', () => {
  it('prefers the error field returned in the response data', async () => {
    expect(await extractFunctionError(new Error('non-2xx'), { error: 'رسالة الخادم' })).toBe(
      'رسالة الخادم'
    );
  });

  it('reads the error/message from the failed response body', async () => {
    const error = {
      message: 'Edge Function returned a non-2xx status code',
      context: { json: async () => ({ error: 'GitHub authorization failed.' }) },
    };
    expect(await extractFunctionError(error, null)).toBe('GitHub authorization failed.');

    const messageOnly = { context: { json: async () => ({ message: 'boom' }) } };
    expect(await extractFunctionError(messageOnly)).toBe('boom');
  });

  it('falls back to the error message or a generic Arabic message', async () => {
    expect(await extractFunctionError(new Error('network down'))).toBe('network down');
    expect(await extractFunctionError({ message: 'Edge Function returned a non-2xx status code' })).toBe(
      'تعذّر تنفيذ الطلب على الخادم.'
    );
    expect(await extractFunctionError(null)).toBe('تعذّر تنفيذ الطلب على الخادم.');
  });
});
