import { describe, expect, it } from 'vitest';
import { isValidSiteKey, normalizeSiteData, normalizeSiteKeyInput } from '../siteSchema';
import { sampleCases } from '../../data/cases';

describe('site keys', () => {
  it('normalises input to lowercase letters, digits and dashes', () => {
    expect(normalizeSiteKeyInput('  Dr Ahmed!! ')).toBe('dr-ahmed');
    expect(normalizeSiteKeyInput('--a__b--')).toBe('a-b');
    expect(normalizeSiteKeyInput('')).toBe('');
  });

  it('validates site keys and rejects reserved / short / edge-dash keys', () => {
    expect(isValidSiteKey('dr-ahmed')).toBe(true);
    expect(isValidSiteKey('a1')).toBe(false);
    expect(isValidSiteKey('-abc')).toBe(false);
    expect(isValidSiteKey('abc-')).toBe(false);
    expect(isValidSiteKey('admin')).toBe(false);
    expect(isValidSiteKey('qr-studio')).toBe(false);
    expect(isValidSiteKey('Dr-Ahmed')).toBe(false);
    expect(isValidSiteKey('a'.repeat(33))).toBe(false);
  });
});

describe('normalizeSiteData', () => {
  const raw = {
    schemaVersion: 3,
    updatedAt: '2026-12-31T00:00:00Z',
    siteKey: 'dr-salma',
    profile: {
      name: { ar: 'د. سلمى حسن', en: 'Dr. Salma Hassan' },
      title: { en: 'Restorative Dentist' },
      phoneRaw: '+201112223334',
      whatsappRaw: '201112223334',
    },
    cases: sampleCases,
    events: {
      supabaseUrl: 'https://demo.supabase.co/',
      supabaseAnonKey: 'anon',
      siteKey: 'dr-salma',
    },
  };

  it('parses a complete site file (profile, cases, event sink)', () => {
    const parsed = normalizeSiteData(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.siteKey).toBe('dr-salma');
    expect(parsed?.updatedAt).toBe('2026-12-31T00:00:00Z');
    expect(parsed?.profile.name).toEqual({ ar: 'د. سلمى حسن', en: 'Dr. Salma Hassan' });
    // Missing language is filled from the other language
    expect(parsed?.profile.title).toEqual({ ar: 'Restorative Dentist', en: 'Restorative Dentist' });
    expect(parsed?.profile.shortInitials).toBe('SH');
    expect(parsed?.profile.phoneDisplay).toBe('+201112223334');
    expect(parsed?.cases).toHaveLength(sampleCases.length);
    expect(parsed?.events).toEqual({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseAnonKey: 'anon',
      siteKey: 'dr-salma',
    });
  });

  it('returns null for non-site payloads and those without a profile name', () => {
    expect(normalizeSiteData(null)).toBeNull();
    expect(normalizeSiteData([])).toBeNull();
    expect(normalizeSiteData({ cases: [] })).toBeNull();
    expect(normalizeSiteData({ profile: { bio: 'x' } })).toBeNull();
  });

  it('tolerates missing cases/events and fills safe defaults', () => {
    const parsed = normalizeSiteData({ profile: { name: 'Dr. Omar' } });
    expect(parsed?.cases).toEqual([]);
    expect(parsed?.events).toBeNull();
    expect(parsed?.siteKey).toBe('site');
    expect(parsed?.profile.name).toEqual({ ar: 'Dr. Omar', en: 'Dr. Omar' });
  });

  it('rejects unsafe event sinks and invalid cases gracefully', () => {
    const parsed = normalizeSiteData({
      ...raw,
      cases: [{ id: '', title: {} }, 'bad'],
      events: { supabaseUrl: 'javascript:alert(1)', supabaseAnonKey: 'a', siteKey: 'b' },
    });
    expect(parsed?.events).toBeNull();
    expect(parsed?.cases).toEqual([]);
  });
});
