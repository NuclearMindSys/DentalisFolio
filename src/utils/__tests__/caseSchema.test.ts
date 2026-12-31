import { describe, expect, it } from 'vitest';
import { normalizeClinicalCase, parseCasesPayload, validateImportedCases } from '../caseSchema';
import { sampleCases } from '../../data/cases';

describe('normalizeClinicalCase', () => {
  it('keeps complete sample cases unchanged', () => {
    for (const item of sampleCases) {
      expect(normalizeClinicalCase(item)).toEqual({
        ...item,
        beforeImage: item.beforeImage || undefined,
        afterImage: item.afterImage || undefined,
        gallery: undefined,
      });
    }
  });

  it('fills missing optional fields instead of crashing the renderer', () => {
    const normalized = normalizeClinicalCase({
      id: ' 009 ',
      title: { ar: 'حالة تجريبية' },
    });
    expect(normalized).not.toBeNull();
    expect(normalized?.id).toBe('009');
    expect(normalized?.code).toBe('CASE 009');
    expect(normalized?.title).toEqual({ ar: 'حالة تجريبية', en: '' });
    expect(normalized?.specialty).toBe('restorative');
    expect(normalized?.procedure).toEqual({ ar: [], en: [] });
    expect(normalized?.schematicType).toBe('anterior_composite');
    expect(normalized?.diagnosis).toEqual({ ar: '', en: '' });
  });

  it('drops unknown specialties / schematic types to safe defaults', () => {
    const normalized = normalizeClinicalCase({
      id: 'x',
      title: 'Legacy string title',
      specialty: 'orthodontics',
      schematicType: 'unknown',
    });
    expect(normalized?.specialty).toBe('restorative');
    expect(normalized?.schematicType).toBe('anterior_composite');
    expect(normalized?.title).toEqual({ ar: 'Legacy string title', en: 'Legacy string title' });
  });

  it('rejects entries without an id or title', () => {
    expect(normalizeClinicalCase(null)).toBeNull();
    expect(normalizeClinicalCase({ title: { ar: 'x', en: 'x' } })).toBeNull();
    expect(normalizeClinicalCase({ id: '001', title: { ar: '  ', en: '' } })).toBeNull();
  });

  it('normalises the optional treatment-stage gallery and drops empty entries', () => {
    const normalized = normalizeClinicalCase({
      id: '020',
      title: { ar: 'حالة', en: 'Case' },
      gallery: [
        { image: './cases/020-stage-1.jpg', caption: { ar: 'تحضير', en: 'Preparation' } },
        { image: '  ', caption: { ar: 'بدون صورة', en: 'No image' } },
        'not-an-object',
        { image: 'https://cdn.example/stage-2.jpg', caption: 'Legacy string caption' },
      ],
    });
    expect(normalized?.gallery).toEqual([
      { image: './cases/020-stage-1.jpg', caption: { ar: 'تحضير', en: 'Preparation' } },
      {
        image: 'https://cdn.example/stage-2.jpg',
        caption: { ar: 'Legacy string caption', en: 'Legacy string caption' },
      },
    ]);

    const empty = normalizeClinicalCase({
      id: '021',
      title: { ar: 'حالة', en: 'Case' },
      gallery: [{ image: '' }],
    });
    expect(empty?.gallery).toBeUndefined();
  });
});

describe('parseCasesPayload', () => {
  it('reads the versioned envelope and exposes updatedAt', () => {
    const payload = {
      version: 2,
      updatedAt: '2026-12-30T10:00:00.000Z',
      cases: sampleCases,
    };
    const parsed = parseCasesPayload(payload);
    expect(parsed.cases).toHaveLength(sampleCases.length);
    expect(parsed.updatedAt).toBe('2026-12-30T10:00:00.000Z');
    expect(parsed.skippedCount).toBe(0);
  });

  it('still accepts the legacy plain-array format', () => {
    const parsed = parseCasesPayload(sampleCases);
    expect(parsed.cases).toHaveLength(sampleCases.length);
    expect(parsed.updatedAt).toBeNull();
  });

  it('skips invalid entries and duplicate ids, and counts them', () => {
    const parsed = parseCasesPayload([
      { id: '001', title: { ar: 'أ', en: 'A' } },
      { id: '001', title: { ar: 'مكرر', en: 'Duplicate' } },
      { id: '', title: { ar: 'بدون معرّف', en: 'No id' } },
      'not-an-object',
    ]);
    expect(parsed.cases).toHaveLength(1);
    expect(parsed.cases[0].title.en).toBe('A');
    expect(parsed.skippedCount).toBe(3);
  });

  it('throws a descriptive error for unsupported payloads', () => {
    expect(() => parseCasesPayload({ foo: 'bar' })).toThrow(/Invalid cases file/);
    expect(() => parseCasesPayload('nope')).toThrow();
  });
});

describe('validateImportedCases', () => {
  it('throws when nothing valid is found', () => {
    expect(() => validateImportedCases([{ id: 'x' }])).toThrow(/No valid clinical cases/);
  });

  it('returns normalised cases for valid imports', () => {
    const cases = validateImportedCases([{ id: '010', title: { ar: 'حالة', en: 'Case' } }]);
    expect(cases).toHaveLength(1);
    expect(cases[0].procedure).toEqual({ ar: [], en: [] });
  });
});
