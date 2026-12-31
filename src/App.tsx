import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { normalizeSiteData, type SiteData } from './utils/siteSchema';
import SiteApp from './site/SiteApp';

// The platform portal (auth + dashboard + supabase-js) is only downloaded on
// the platform deployment (no data/site.json), never on a doctor's public site.
// Its chunk is also excluded from the doctor-site template & service worker.
const PlatformApp = lazy(() => import('./platform/PlatformApp'));

type AppPhase = 'loading' | 'site' | 'platform' | 'missing';

/**
 * One static bundle serves two deployments:
 *  - Doctor site repos contain `data/site.json` → render the doctor's public portfolio.
 *  - The platform repo (NuclearMindSys/DentalisFolio) has no site file → render the portal.
 */
export default function App() {
  const [phase, setPhase] = useState<AppPhase>('loading');
  const [site, setSite] = useState<SiteData | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('./data/site.json', { cache: 'no-store' });
        if (!res.ok) {
          // 404 → no site file → this is the platform deployment
          if (!cancelled) setPhase('platform');
          return;
        }
        let parsed: SiteData | null = null;
        try {
          parsed = normalizeSiteData(await res.json());
        } catch {
          // SPA preview servers answer unknown paths with index.html — treat as "no site file"
          parsed = null;
        }
        if (cancelled) return;
        if (!parsed) {
          setPhase('platform');
          return;
        }
        setSite(parsed);
        setPhase('site');
      } catch {
        // Network failure on a real doctor site → ask to retry instead of showing the portal
        if (!cancelled) setPhase('missing');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (phase === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] text-slate-600 dark:bg-[#0B1312] dark:text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-[#0D5C53] dark:text-emerald-400" />
      </div>
    );
  }

  if (phase === 'site' && site) {
    return <SiteApp site={site} />;
  }

  if (phase === 'platform') {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] text-slate-600 dark:bg-[#0B1312] dark:text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D5C53] dark:text-emerald-400" />
          </div>
        }
      >
        <PlatformApp />
      </Suspense>
    );
  }

  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F6F8F7] p-6 text-slate-900">
      <div className="max-w-md space-y-3 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-extrabold">تعذّر تحميل بيانات الموقع</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          لم نتمكن من قراءة ملف <span dir="ltr" className="font-mono">data/site.json</span> الخاص بهذا
          الموقع. تحقق من اكتمال أول نشر على GitHub Pages ثم أعد تحميل الصفحة.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-xl bg-[#0D5C53] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#09423C]"
        >
          إعادة المحاولة
        </button>
      </div>
    </div>
  );
}
