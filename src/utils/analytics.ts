/**
 * Privacy-friendly, optional analytics (Plausible · Umami · GoatCounter).
 *
 * Everything is build-time configured through `.env` and is a no-op when no
 * provider is set, so the site ships with zero tracking by default and no
 * third-party script is loaded without explicit configuration.
 *
 * Pageviews are tracked manually so they follow the SPA's hash routes
 * (case switches count; language switches do not). Calls made before the
 * async provider script finishes loading are queued and flushed on load.
 */
type AnalyticsProvider = 'plausible' | 'umami' | 'goatcounter';

interface AnalyticsWindow extends Window {
  plausible?: (event: string, options?: { props?: Record<string, string> }) => void;
  umami?: {
    track: (
      event: string | ((props: Record<string, unknown>) => Record<string, unknown>),
      data?: Record<string, unknown>
    ) => void;
  };
  goatcounter?: { count?: (options: Record<string, unknown>) => void };
}

let provider: AnalyticsProvider | null = null;
let sdkReady = false;
const pendingCalls: Array<() => void> = [];

function runWhenReady(call: () => void): void {
  if (sdkReady) call();
  else pendingCalls.push(call);
}

function flushPending(): void {
  sdkReady = true;
  const calls = pendingCalls.splice(0, pendingCalls.length);
  for (const call of calls) {
    try {
      call();
    } catch {
      // Never let analytics break the page
    }
  }
}

/** Injects the configured analytics script once (safe to call multiple times). */
export function initAnalytics(): void {
  if (typeof document === 'undefined' || provider) return;

  const env = import.meta.env;
  const plausibleDomain = String(env.VITE_PLAUSIBLE_DOMAIN ?? '').trim();
  const umamiId = String(env.VITE_UMAMI_WEBSITE_ID ?? '').trim();
  const goatCode = String(env.VITE_GOATCOUNTER_CODE ?? '').trim();

  let src = '';
  const attrs: Record<string, string> = {};

  if (plausibleDomain) {
    provider = 'plausible';
    // manual script: we send pageviews ourselves on every SPA route/case change
    src =
      String(env.VITE_PLAUSIBLE_SCRIPT_URL ?? '').trim() ||
      'https://plausible.io/js/script.manual.js';
    attrs['data-domain'] = plausibleDomain;
  } else if (umamiId) {
    provider = 'umami';
    src =
      String(env.VITE_UMAMI_SCRIPT_URL ?? '').trim() || 'https://cloud.umami.is/script.js';
    attrs['data-website-id'] = umamiId;
    attrs['data-auto-track'] = 'false';
  } else if (goatCode) {
    provider = 'goatcounter';
    src = 'https://gc.zgo.at/count.js';
    attrs['data-goatcounter'] = `https://${goatCode}.goatcounter.com/count`;
    attrs['data-goatcounter-settings'] = JSON.stringify({ no_onload: true });
  }

  if (!provider) return;

  const script = document.createElement('script');
  script.async = true;
  script.defer = true;
  script.src = src;
  for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
  script.onload = flushPending;
  script.onerror = () => {
    // Script blocked (ad-blocker / offline): drop the queue silently
    pendingCalls.length = 0;
  };
  document.head.appendChild(script);
}

export function analyticsProvider(): AnalyticsProvider | null {
  return provider;
}

export function trackPageview(path: string, title: string): void {
  if (!provider || typeof window === 'undefined') return;
  const activeProvider = provider;
  runWhenReady(() => {
    const w = window as AnalyticsWindow;
    if (activeProvider === 'plausible') {
      w.plausible?.('pageview');
    } else if (activeProvider === 'umami') {
      w.umami?.track((props) => ({ ...props, url: path, title }));
    } else {
      w.goatcounter?.count?.({ path, title });
    }
  });
}

/** Custom events: contact clicks, QR exports, poster scans (`qr_scan` with `source`). */
export function trackEvent(name: string, props?: Record<string, string>): void {
  if (!provider || typeof window === 'undefined') return;
  const activeProvider = provider;
  runWhenReady(() => {
    const w = window as AnalyticsWindow;
    if (activeProvider === 'plausible') {
      w.plausible?.(name, props && Object.keys(props).length > 0 ? { props } : undefined);
    } else if (activeProvider === 'umami') {
      w.umami?.track(name, props);
    } else {
      const query =
        props && Object.keys(props).length > 0 ? `?${new URLSearchParams(props).toString()}` : '';
      w.goatcounter?.count?.({ path: `${name}${query}`, title: name, event: true });
    }
  });
}

/** Reads the optional `?src=` attribution tag added by QR poster links. */
export function readTrafficSource(): string | null {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get('src');
  const clean = value?.trim().slice(0, 64);
  return clean || null;
}
