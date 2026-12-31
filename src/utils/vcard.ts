import type { DoctorProfile } from '../types';

function escapeVCard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Splits a display name such as "Dr. Mohamed Ramadan" into given/family parts. */
export function splitNameParts(displayName: string): { given: string; family: string } {
  const cleaned = displayName
    .replace(/^(?:dr|prof|doctor|دكتور|أ\.?د|د)\.?(?:\s+|$)/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { given: '', family: '' };
  if (parts.length === 1) return { given: parts[0], family: '' };
  return { given: parts[0], family: parts.slice(1).join(' ') };
}

function fileSlug(value: string): string {
  return value
    .replace(/^(dr|prof|doctor)\.?\s+/i, 'Dr-')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'DentalisFolio';
}

export function buildVCardString(profile: DoctorProfile, siteUrl: string): string {
  const { given, family } = splitNameParts(profile.name.en);
  const socialLines = profile.socials
    .filter((social) => /^https?:\/\//i.test(social.href))
    .map(
      (social) =>
        `X-SOCIALPROFILE;TYPE=${social.id}:${social.href}`
    );

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN;CHARSET=UTF-8:${escapeVCard(profile.name.en)}`,
    `N;CHARSET=UTF-8:${escapeVCard(family)};${escapeVCard(given)};;;`,
    `ORG;CHARSET=UTF-8:${escapeVCard(profile.clinicName.en)}`,
    `TITLE;CHARSET=UTF-8:${escapeVCard(profile.title.en)}`,
    `TEL;TYPE=CELL,VOICE:${profile.phoneRaw}`,
    `EMAIL;TYPE=WORK,INTERNET:${profile.email}`,
    siteUrl ? `URL:${siteUrl}` : '',
    `ADR;TYPE=WORK;CHARSET=UTF-8:;;${escapeVCard(profile.clinicAddress.en)};;;;`,
    `NOTE;CHARSET=UTF-8:${escapeVCard(`${profile.name.ar} — ${profile.title.ar}`)}`,
    ...socialLines,
    'END:VCARD',
  ].filter(Boolean);

  return lines.join('\r\n');
}

export function buildVCardFilename(profile: DoctorProfile): string {
  return `${fileSlug(profile.name.en)}-DentalisFolio.vcf`;
}

export function downloadDoctorVCard(profile: DoctorProfile, siteUrl: string): void {
  const vcfContent = buildVCardString(profile, siteUrl);
  const blob = new Blob([vcfContent], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildVCardFilename(profile);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
