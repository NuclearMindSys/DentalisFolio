import type { DoctorProfile } from '../types';

/**
 * A QR code is only printable if it points to a real, public http(s) address.
 * Localhost, loopback, `.local` hosts and malformed/relative URLs are rejected
 * so a poster QR can never be printed pointing at a dev machine.
 */
export function isPrintableBaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const host = url.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host === '::1' ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Google Maps search URL derived from the clinic info, unless an explicit URL is configured. */
export function buildClinicMapUrl(profile: DoctorProfile): string {
  const explicit = profile.clinicMapUrl?.trim();
  if (explicit) return explicit;
  const query = profile.clinicMapQuery.trim();
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * QR destination URLs carry a `?src=` tag so analytics can tell poster scans
 * apart from direct visits:
 *   profile → https://site/?src=qr-profile
 *   case    → https://site/?src=qr-case-001#/c/001
 * The app ignores `src` for routing (hash routing keeps working on GitHub Pages).
 */
export function buildQrTargetUrl(
  baseUrl: string,
  target: 'profile' | 'case',
  caseId?: string
): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (target === 'profile') {
    return `${clean}/?src=qr-profile`;
  }
  const id = (caseId ?? '').trim();
  return `${clean}/?src=${encodeURIComponent(`qr-case-${id}`)}#/c/${encodeURIComponent(id)}`;
}
