import { describe, expect, it } from 'vitest';
import { buildCaseUrl, buildQrStudioUrl, parseRoute } from '../routing';

describe('parseRoute', () => {
  it('returns an empty route for the home page', () => {
    expect(parseRoute({ hash: '', search: '' })).toEqual({
      caseId: null,
      openQr: false,
      openAdmin: false,
    });
  });

  it('parses hash case routes (#/c, #/case, #/cases)', () => {
    expect(parseRoute({ hash: '#/c/001', search: '' }).caseId).toBe('001');
    expect(parseRoute({ hash: '#/case/Case-X', search: '' }).caseId).toBe('Case-X');
    expect(parseRoute({ hash: '#/cases/abc-123', search: '' }).caseId).toBe('abc-123');
  });

  it('decodes URL-encoded ids and tolerates malformed escapes', () => {
    expect(parseRoute({ hash: '#/c/case%20one', search: '' }).caseId).toBe('case one');
    expect(parseRoute({ hash: '#/c/%E0%A4%A', search: '' }).caseId).toBe('%E0%A4%A');
  });

  it('parses query-string routes (?case= / ?c=)', () => {
    expect(parseRoute({ hash: '', search: '?case=002' }).caseId).toBe('002');
    expect(parseRoute({ hash: '', search: '?c=003' }).caseId).toBe('003');
  });

  it('prefers the hash over the query string', () => {
    expect(parseRoute({ hash: '#/c/001', search: '?case=002' }).caseId).toBe('001');
  });

  it('recognises the QR studio and admin hash routes', () => {
    expect(parseRoute({ hash: '#/qr-studio', search: '' })).toEqual({
      caseId: null,
      openQr: true,
      openAdmin: false,
    });
    expect(parseRoute({ hash: '#/admin', search: '' })).toEqual({
      caseId: null,
      openQr: false,
      openAdmin: true,
    });
  });

  it('parses QR Studio deep-link prefill params (case / target / base)', () => {
    expect(parseRoute({ hash: '#/qr-studio?case=001', search: '' })).toEqual({
      caseId: null,
      openQr: true,
      openAdmin: false,
      qrTarget: '001',
    });
    expect(
      parseRoute({
        hash: '#/qr-studio?target=profile&base=https%3A%2F%2Fdentalisfolio.dental',
        search: '',
      })
    ).toEqual({
      caseId: null,
      openQr: true,
      openAdmin: false,
      qrTarget: 'profile',
      qrBase: 'https://dentalisfolio.dental',
    });
    // No params → identical to the plain route (no extra keys)
    expect(parseRoute({ hash: '#/qr-studio', search: '' })).toEqual({
      caseId: null,
      openQr: true,
      openAdmin: false,
    });
  });

  it('ignores unknown hashes (e.g. placeholder social anchors)', () => {
    expect(parseRoute({ hash: '#social-instagram', search: '' })).toEqual({
      caseId: null,
      openQr: false,
      openAdmin: false,
    });
  });
});

describe('buildCaseUrl', () => {
  it('normalises trailing slashes and encodes the id', () => {
    expect(buildCaseUrl('https://example.com/DentalisFolio/', 'case one')).toBe(
      'https://example.com/DentalisFolio/#/c/case%20one'
    );
    expect(buildCaseUrl('https://example.com/DentalisFolio///', '001')).toBe(
      'https://example.com/DentalisFolio/#/c/001'
    );
  });
});

describe('buildQrStudioUrl', () => {
  it('builds prefill deep links for a case (with optional base) and for the profile', () => {
    expect(buildQrStudioUrl('https://dentalisfolio.dental/', '001', 'https://dentalisfolio.dental')).toBe(
      'https://dentalisfolio.dental/#/qr-studio?case=001&base=https%3A%2F%2Fdentalisfolio.dental'
    );
    expect(buildQrStudioUrl('https://dentalisfolio.dental', 'profile')).toBe(
      'https://dentalisfolio.dental/#/qr-studio?target=profile'
    );
  });
});
