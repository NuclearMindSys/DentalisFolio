import { describe, expect, it } from 'vitest';
import { doctorProfile } from '../../data/profile';
import { buildClinicMapUrl, buildQrTargetUrl, isPrintableBaseUrl } from '../publicUrl';

describe('isPrintableBaseUrl', () => {
  it('accepts public http(s) addresses', () => {
    expect(isPrintableBaseUrl('https://dr-mohamed-ramadan.github.io/DentalisFolio')).toBe(true);
    expect(isPrintableBaseUrl('https://dentalisfolio.dental')).toBe(true);
    expect(isPrintableBaseUrl('http://example.com')).toBe(true);
  });

  it('rejects localhost, loopback and .local hosts', () => {
    expect(isPrintableBaseUrl('http://localhost:5173')).toBe(false);
    expect(isPrintableBaseUrl('http://127.0.0.1:4173/DentalisFolio')).toBe(false);
    expect(isPrintableBaseUrl('http://0.0.0.0:8080')).toBe(false);
    expect(isPrintableBaseUrl('http://[::1]:5173')).toBe(false);
    expect(isPrintableBaseUrl('http://dentalisfolio.local')).toBe(false);
  });

  it('rejects relative, empty and non-http(s) values', () => {
    expect(isPrintableBaseUrl('')).toBe(false);
    expect(isPrintableBaseUrl('/DentalisFolio')).toBe(false);
    expect(isPrintableBaseUrl('javascript:alert(1)')).toBe(false);
    expect(isPrintableBaseUrl('ftp://example.com')).toBe(false);
    expect(isPrintableBaseUrl('not a url')).toBe(false);
  });
});

describe('buildQrTargetUrl', () => {
  it('adds a src attribution tag to profile and case QR links', () => {
    expect(buildQrTargetUrl('https://dentalisfolio.dental/', 'profile')).toBe(
      'https://dentalisfolio.dental/?src=qr-profile'
    );
    expect(buildQrTargetUrl('https://dentalisfolio.dental', 'case', '001')).toBe(
      'https://dentalisfolio.dental/?src=qr-case-001#/c/001'
    );
  });

  it('keeps routing intact: parseRoute reads the hash/query and ignores src', () => {
    // The QR link shape is documented here so the two helpers never drift apart
    const url = new URL(buildQrTargetUrl('https://dentalisfolio.dental', 'case', 'case two'));
    expect(url.searchParams.get('src')).toBe('qr-case-case two');
    expect(url.hash).toBe('#/c/case%20two');
  });
});

describe('buildClinicMapUrl', () => {
  it('builds a Google Maps search URL from clinicMapQuery by default', () => {
    expect(buildClinicMapUrl({ ...doctorProfile, clinicMapQuery: 'Dental Clinic, Cairo' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Dental%20Clinic%2C%20Cairo'
    );
  });

  it('prefers an explicit clinicMapUrl when configured', () => {
    expect(
      buildClinicMapUrl({
        ...doctorProfile,
        clinicMapQuery: 'Dental Clinic',
        clinicMapUrl: 'https://maps.app.goo.gl/example',
      })
    ).toBe('https://maps.app.goo.gl/example');
  });

  it('returns an empty string when neither is configured', () => {
    expect(
      buildClinicMapUrl({ ...doctorProfile, clinicMapQuery: '  ', clinicMapUrl: '' })
    ).toBe('');
  });
});
