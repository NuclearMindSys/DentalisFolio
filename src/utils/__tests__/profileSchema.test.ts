import { describe, expect, it } from 'vitest';
import { doctorProfile } from '../../data/profile';
import { deriveInitials, normalizeDoctorProfile } from '../profileSchema';

describe('deriveInitials', () => {
  it('derives up to two initials from the name without the title', () => {
    expect(deriveInitials('Dr. Mohamed Ramadan')).toBe('MR');
    expect(deriveInitials('Prof. Sara Ahmed Ali')).toBe('SA');
    expect(deriveInitials('د. محمد رمضان')).toBe('مر');
    expect(deriveInitials('')).toBe('');
  });
});

describe('normalizeDoctorProfile', () => {
  it('returns the local fallback untouched for empty or invalid payloads', () => {
    expect(normalizeDoctorProfile(null, doctorProfile)).toEqual(doctorProfile);
    expect(normalizeDoctorProfile('nope', doctorProfile)).toEqual(doctorProfile);
    expect(normalizeDoctorProfile({}, doctorProfile)).toEqual(doctorProfile);
  });

  it('merges a published profile over local defaults and fills missing languages', () => {
    const merged = normalizeDoctorProfile(
      {
        name: { en: 'Dr. Salma Hassan' },
        title: { ar: 'أخصائية تقويم', en: '' },
        phoneRaw: '+201112223334',
        whatsappRaw: '201112223334',
        email: 'salma@example.com',
        bookingUrl: 'https://booking.example/?src=dentalisfolio',
        cvUrl: '',
        socials: [
          { id: 'instagram', href: 'https://instagram.com/dr.salma', handle: '@dr.salma' },
          { id: 'unknown', href: 'https://x.example' },
          { id: 'tiktok', href: '' },
          { id: 'tiktok', href: 'https://tiktok.com/@salma' },
        ],
      },
      doctorProfile
    );

    expect(merged.name).toEqual({ ar: 'Dr. Salma Hassan', en: 'Dr. Salma Hassan' });
    expect(merged.title).toEqual({ ar: 'أخصائية تقويم', en: 'أخصائية تقويم' });
    expect(merged.shortInitials).toBe('SH');
    expect(merged.phoneRaw).toBe('+201112223334');
    // phoneDisplay is derived from phoneRaw when the payload omits it
    expect(merged.phoneDisplay).toBe('+201112223334');
    expect(merged.email).toBe('salma@example.com');
    expect(merged.bookingUrl).toBe('https://booking.example/?src=dentalisfolio');
    // An explicit empty string clears an optional link
    expect(merged.cvUrl).toBe('');
    // Untouched fields keep the local fallback
    expect(merged.bio).toEqual(doctorProfile.bio);
    expect(merged.clinicName).toEqual(doctorProfile.clinicName);
    expect(merged.socials).toEqual([
      {
        id: 'instagram',
        label: { ar: 'إنستغرام', en: 'Instagram' },
        handle: '@dr.salma',
        href: 'https://instagram.com/dr.salma',
      },
      {
        id: 'tiktok',
        label: { ar: 'تيك توك', en: 'TikTok' },
        handle: 'https://tiktok.com/@salma',
        href: 'https://tiktok.com/@salma',
      },
    ]);
  });

  it('allows hiding all social links with an empty array', () => {
    const merged = normalizeDoctorProfile(
      { name: { ar: 'د. أحمد', en: 'Dr. Ahmed' }, socials: [] },
      doctorProfile
    );
    expect(merged.socials).toEqual([]);
  });

  it('keeps explicit initials when provided', () => {
    const merged = normalizeDoctorProfile(
      { name: { ar: 'د. أحمد', en: 'Dr. Ahmed' }, shortInitials: 'DA' },
      doctorProfile
    );
    expect(merged.shortInitials).toBe('DA');
  });
});
