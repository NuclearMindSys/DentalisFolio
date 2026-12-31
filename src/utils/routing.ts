export interface AppRoute {
  caseId: string | null;
  openQr: boolean;
  openAdmin: boolean;
  /** Optional QR Studio deep-link prefill, e.g. `#/qr-studio?case=001` or `?target=profile` */
  qrTarget?: string;
  /** Optional QR Studio deep-link base URL, e.g. `#/qr-studio?base=https%3A%2F%2Fexample.com` */
  qrBase?: string;
}

/**
 * Hash/query routing compatible with static hosting (GitHub Pages):
 *   #/c/001  ·  #/case/001  ·  ?case=001  ·  #/admin
 *   #/qr-studio[?case=001|target=profile&base=https://...]
 */
export function parseRoute(location: { hash: string; search: string }): AppRoute {
  const rawHash = location.hash.replace(/^#\/?/, '');
  const queryIndex = rawHash.indexOf('?');
  const hashPath = queryIndex >= 0 ? rawHash.slice(0, queryIndex) : rawHash;
  const hashParams = new URLSearchParams(queryIndex >= 0 ? rawHash.slice(queryIndex + 1) : '');

  if (hashPath === 'qr-studio') {
    const route: AppRoute = { caseId: null, openQr: true, openAdmin: false };
    const target = (hashParams.get('case') || hashParams.get('target') || '').trim();
    const base = (hashParams.get('base') || '').trim();
    if (target) route.qrTarget = target;
    if (base) route.qrBase = base;
    return route;
  }
  if (hashPath === 'admin') {
    return { caseId: null, openQr: false, openAdmin: true };
  }

  const hashMatch = hashPath.match(/^(?:c|case|cases)\/([^/?#]+)/i);
  if (hashMatch?.[1]) {
    let id = hashMatch[1];
    try {
      id = decodeURIComponent(id);
    } catch {
      // Malformed escape sequence — keep the raw segment
    }
    return { caseId: id, openQr: false, openAdmin: false };
  }

  const params = new URLSearchParams(location.search);
  const queryCase = params.get('case') || params.get('c');
  if (queryCase) {
    return { caseId: queryCase, openQr: false, openAdmin: false };
  }

  return { caseId: null, openQr: false, openAdmin: false };
}

export function buildCaseUrl(baseUrl: string, caseId: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  return `${clean}/#/c/${encodeURIComponent(caseId)}`;
}

/**
 * Deep link that opens the DentalisFolio QR Studio pre-filled for a specific case
 * (or `profile`), optionally with a pre-set base URL. External apps (e.g. a
 * poster studio) can launch this URL to get a verified, print-ready QR.
 */
export function buildQrStudioUrl(
  baseUrl: string,
  target: 'profile' | string,
  publicBaseUrl?: string
): string {
  const clean = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (target === 'profile') params.set('target', 'profile');
  else params.set('case', target);
  if (publicBaseUrl && publicBaseUrl.trim()) params.set('base', publicBaseUrl.trim());
  return `${clean}/#/qr-studio?${params.toString()}`;
}
