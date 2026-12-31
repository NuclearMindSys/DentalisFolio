import { describe, expect, it } from 'vitest';
import {
  buildSiteJson,
  decodedBase64Size,
  imagePathForCase,
  isJpegBase64,
  isValidImagePath,
  MAX_CASES,
  upsertCase,
  validateCaseForPublish,
} from '../siteJson';

describe('validateCaseForPublish', () => {
  it('accepts a valid case, trims the id and fills the missing title language', () => {
    const result = validateCaseForPublish({
      id: ' case-2026-001 ',
      title: { en: 'Direct composite' },
      specialty: 'restorative',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe('case-2026-001');
      expect(result.value.title).toEqual({ ar: 'Direct composite', en: 'Direct composite' });
    }
  });

  it('rejects missing/invalid ids and missing titles', () => {
    expect(validateCaseForPublish(null).ok).toBe(false);
    expect(validateCaseForPublish({ title: 'x' }).ok).toBe(false);
    const badId = validateCaseForPublish({ id: 'has space', title: { en: 'x' } });
    expect(badId.ok).toBe(false);
    if (!badId.ok) expect(badId.error).toMatch(/id is required/);
    const longId = validateCaseForPublish({ id: 'a'.repeat(65), title: { en: 'x' } });
    expect(longId.ok).toBe(false);
    const noTitle = validateCaseForPublish({ id: '001', title: { ar: '  ', en: '' } });
    expect(noTitle.ok).toBe(false);
  });

  it('strips base64/data images and keeps only public URLs or ./cases paths', () => {
    const result = validateCaseForPublish({
      id: '001',
      title: { ar: 'حالة', en: 'Case' },
      beforeImage: 'data:image/jpeg;base64,/9j/AAAA',
      afterImage: './cases/001-after.jpg',
      gallery: [
        { image: 'data:image/jpeg;base64,AAAA', caption: { en: 'drop me' } },
        { image: 'https://cdn.example/stage.jpg', caption: { ar: 'تحضير' } },
        { image: './cases/001-stage-2.jpg', caption: 'legacy caption' },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.beforeImage).toBeUndefined();
      expect(result.value.afterImage).toBe('./cases/001-after.jpg');
      expect(result.value.gallery).toEqual([
        { image: 'https://cdn.example/stage.jpg', caption: { ar: 'تحضير', en: 'تحضير' } },
        {
          image: './cases/001-stage-2.jpg',
          caption: { ar: 'legacy caption', en: 'legacy caption' },
        },
      ]);
    }

    const noGallery = validateCaseForPublish({
      id: '002',
      title: { en: 'x' },
      gallery: [{ image: 'javascript:alert(1)' }],
    });
    expect(noGallery.ok && noGallery.value.gallery).toBeUndefined();
  });
});

describe('upsertCase', () => {
  it('replaces an existing case by id or appends a new one', () => {
    const base = [{ id: '001', title: { ar: 'أ', en: 'A' } }];
    const replaced = upsertCase(base, { id: '001', title: { ar: 'جديد', en: 'New' } });
    expect(replaced).toHaveLength(1);
    expect(replaced[0].title).toEqual({ ar: 'جديد', en: 'New' });

    const appended = upsertCase(base, { id: '002', title: { ar: 'ب', en: 'B' } });
    expect(appended.map((item) => item.id)).toEqual(['001', '002']);
    expect(base).toHaveLength(1); // original array is not mutated
  });

  it('throws when appending beyond the case limit', () => {
    const full = Array.from({ length: MAX_CASES }, (_, index) => ({ id: `c-${index}` }));
    expect(() => upsertCase(full, { id: 'one-more' })).toThrow(/limit/i);
    expect(upsertCase(full, { id: 'c-0', title: 'updated' })).toHaveLength(MAX_CASES);
  });
});

describe('buildSiteJson', () => {
  it('builds a complete v3 site file with the event sink', () => {
    const json = buildSiteJson({
      siteKey: 'dr-salma',
      profile: { name: { en: 'Dr. Salma Hassan' } },
      cases: [{ id: '001' }, 'not-an-object'],
      supabaseUrl: 'https://demo.supabase.co/',
      supabaseAnonKey: 'anon',
      now: '2026-12-31T10:00:00.000Z',
    });
    expect(json).toEqual({
      schemaVersion: 3,
      updatedAt: '2026-12-31T10:00:00.000Z',
      siteKey: 'dr-salma',
      profile: { name: { en: 'Dr. Salma Hassan' } },
      cases: [{ id: '001' }],
      events: { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'anon', siteKey: 'dr-salma' },
    });
  });

  it('omits the event sink when env values are missing and tolerates bad inputs', () => {
    const json = buildSiteJson({ siteKey: 'dr-salma', profile: 'x', cases: 'nope' });
    expect(json.profile).toEqual({});
    expect(json.cases).toEqual([]);
    expect(json.events).toBeNull();
  });
});

describe('image helpers', () => {
  it('validates allowed image paths only', () => {
    expect(isValidImagePath('profile.jpg')).toBe(true);
    expect(isValidImagePath('cases/001-before.jpg')).toBe(true);
    expect(isValidImagePath('cases/case-2026-001-stage-3.jpg')).toBe(true);
    expect(isValidImagePath('cases/001-stage-0.jpg')).toBe(false);
    expect(isValidImagePath('cases/UPPER-before.jpg')).toBe(false);
    expect(isValidImagePath('../secrets.jpg')).toBe(false);
    expect(isValidImagePath('cases/001-before.png')).toBe(false);
    expect(isValidImagePath('.github/workflows/deploy.yml')).toBe(false);
  });

  it('builds sanitized case image paths', () => {
    expect(imagePathForCase('case 2026/01', 'before')).toBe('cases/case-2026-01-before.jpg');
    expect(imagePathForCase('001', 'stage-2')).toBe('cases/001-stage-2.jpg');
  });

  it('detects JPEG base64 and estimates decoded size', () => {
    expect(isJpegBase64('/9j/4AAQSkZJRg')).toBe(true);
    expect(isJpegBase64('iVBORw0KGgo')).toBe(false); // PNG
    expect(decodedBase64Size('AAAA')).toBe(3);
    expect(decodedBase64Size('/9j/AAAA==')).toBe(6);
  });
});
