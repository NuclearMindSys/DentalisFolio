import { describe, expect, it } from 'vitest';
import { doctorProfile } from '../../data/profile';
import { buildVCardFilename, buildVCardString, splitNameParts } from '../vcard';

describe('splitNameParts', () => {
  it('strips common doctor titles and splits given/family names', () => {
    expect(splitNameParts('Dr. Mohamed Ramadan')).toEqual({ given: 'Mohamed', family: 'Ramadan' });
    expect(splitNameParts('Prof. Sara Ahmed Ali')).toEqual({ given: 'Sara', family: 'Ahmed Ali' });
    expect(splitNameParts('د. محمد رمضان')).toEqual({ given: 'محمد', family: 'رمضان' });
    expect(splitNameParts('Dr.')).toEqual({ given: '', family: '' });
  });
});

describe('buildVCardString', () => {
  const vcard = buildVCardString(doctorProfile, 'https://dentalisfolio.dental');

  it('derives N and FN from the profile instead of hardcoding a name', () => {
    expect(vcard).toContain('N;CHARSET=UTF-8:Ramadan;Mohamed;;;');
    expect(vcard).toContain('FN;CHARSET=UTF-8:Dr. Mohamed Ramadan');
  });

  it('is a valid CRLF-separated vCard 3.0 with UTF-8 charset on Arabic text', () => {
    expect(vcard.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')).toBe(true);
    expect(vcard.endsWith('END:VCARD')).toBe(true);
    expect(vcard).toContain('NOTE;CHARSET=UTF-8:');
    expect(vcard.split('\r\n').every((line) => !line.includes('\n'))).toBe(true);
  });

  it('includes the website URL and only real http(s) social profiles', () => {
    expect(vcard).toContain('URL:https://dentalisfolio.dental');
    // The sample profile only has placeholder "#social-..." links → none included
    expect(vcard).not.toContain('X-SOCIALPROFILE;TYPE=instagram:#social-instagram');

    const withRealSocial = buildVCardString(
      {
        ...doctorProfile,
        socials: [
          ...doctorProfile.socials,
          {
            id: 'tiktok',
            label: { ar: 'تيك توك', en: 'TikTok' },
            handle: '@dr.ramadan',
            href: 'https://tiktok.com/@dr.ramadan',
          },
        ],
      },
      ''
    );
    expect(withRealSocial).toContain('X-SOCIALPROFILE;TYPE=tiktok:https://tiktok.com/@dr.ramadan');
    expect(withRealSocial).not.toContain('\r\nURL:');
  });
});

describe('buildVCardFilename', () => {
  it('derives a safe filename from the doctor name', () => {
    expect(buildVCardFilename(doctorProfile)).toBe('Dr-Mohamed-Ramadan-DentalisFolio.vcf');
  });
});
