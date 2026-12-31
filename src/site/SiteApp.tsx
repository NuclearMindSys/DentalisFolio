import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Check,
  Contact,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  QrCode,
  Share2,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { specialtyLabels } from '../data/cases';
import type { ClinicalCase, DentalSpecialty, Lang } from '../types';
import { downloadDoctorVCard } from '../utils/vcard';
import { buildCaseUrl, parseRoute } from '../utils/routing';
import { buildClinicMapUrl } from '../utils/publicUrl';
import { readTrafficSource, trackEvent, trackPageview } from '../utils/analytics';
import { recordCaseEvent, type CaseEventType } from '../utils/events';
import { normalizeSiteKeyInput, type SiteData } from '../utils/siteSchema';
import {
  persistDark,
  persistLang,
  readInitialDark,
  readStoredLang,
} from '../utils/preferences';
import { CaseSpotlight } from '../components/CaseSpotlight';

// The QR Studio (and jsQR) are only downloaded when opened.
const QrStudioModal = lazy(() =>
  import('../components/QrStudioModal').then((module) => ({ default: module.QrStudioModal }))
);

function ModalLoadingFallback() {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-7 w-7 animate-spin text-white" />
    </div>
  );
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

interface SiteAppProps {
  site: SiteData;
}

/**
 * Public portfolio of a single doctor. Everything rendered here comes from the
 * doctor's own static `data/site.json` (served from his GitHub Pages repo), so
 * the site works even when Supabase is unreachable; counters are optional.
 */
export default function SiteApp({ site }: SiteAppProps) {
  const profile = site.profile;
  const cases = site.cases;
  const eventSink = useMemo(() => {
    if (!site.events) return null;
    const siteKey = normalizeSiteKeyInput(site.events.siteKey) || site.siteKey;
    return { url: site.events.supabaseUrl, anonKey: site.events.supabaseAnonKey, siteKey };
  }, [site.events, site.siteKey]);

  const initialRoute = useMemo(
    () => parseRoute(typeof window !== 'undefined' ? window.location : { hash: '', search: '' }),
    []
  );

  const [lang, setLang] = useState<Lang>(readStoredLang);
  const [dark, setDark] = useState<boolean>(readInitialDark);
  const [requestedCaseId, setRequestedCaseId] = useState<string | null>(initialRoute.caseId);
  const [activeCaseId, setActiveCaseId] = useState<string>(() => {
    if (initialRoute.caseId && cases.some((c) => c.id === initialRoute.caseId)) {
      return initialRoute.caseId;
    }
    return cases[0]?.id ?? '';
  });
  const [selectedSpecialty, setSelectedSpecialty] = useState<DentalSpecialty | 'all'>('all');
  const [qrModalOpen, setQrModalOpen] = useState<boolean>(initialRoute.openQr);
  const [qrInitialTarget, setQrInitialTarget] = useState<string>(
    initialRoute.qrTarget ?? initialRoute.caseId ?? cases[0]?.id ?? 'profile'
  );
  const [qrInitialBaseUrl, setQrInitialBaseUrl] = useState<string>(initialRoute.qrBase ?? '');
  const [sharedFeedback, setSharedFeedback] = useState<boolean>(false);
  const [photoFailed, setPhotoFailed] = useState<boolean>(false);
  const toastTimer = useRef<number | null>(null);
  const qrScanTracked = useRef<boolean>(false);
  const trafficSource = useMemo(() => readTrafficSource(), []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    persistLang(lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    persistDark(dark);
  }, [dark]);

  useEffect(() => {
    const onRouteChange = () => {
      const parsed = parseRoute(window.location);
      if (parsed.openQr) {
        setQrInitialTarget(parsed.qrTarget ?? parsed.caseId ?? cases[0]?.id ?? 'profile');
        setQrInitialBaseUrl(parsed.qrBase ?? '');
        setQrModalOpen(true);
        return;
      }
      setQrModalOpen(false);
      if (parsed.caseId) {
        setRequestedCaseId(parsed.caseId);
        if (cases.some((c) => c.id === parsed.caseId)) {
          setActiveCaseId(parsed.caseId);
        }
      } else {
        setRequestedCaseId(null);
      }
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, [cases]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    []
  );

  const activeCaseIndex = Math.max(0, cases.findIndex((c) => c.id === activeCaseId));
  const activeCase = cases[activeCaseIndex] ?? cases[0];
  const notFound = requestedCaseId !== null && !cases.some((c) => c.id === requestedCaseId);
  const isFromDirectLink = requestedCaseId !== null && activeCase?.id === requestedCaseId;

  const baseUrl =
    profile.defaultBaseUrl.trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/\/$/, '')}`
      : '');
  const activeCaseUrl = activeCase ? buildCaseUrl(baseUrl, activeCase.id) : `${baseUrl}/`;

  // Document title + social meta follow the active case & language
  useEffect(() => {
    const doctorName = profile.name[lang];
    const title =
      activeCase && !notFound
        ? `${activeCase.code}: ${activeCase.title[lang]} | ${doctorName}`
        : `${doctorName} — ${profile.title[lang]}`;
    const description =
      activeCase && !notFound
        ? `${activeCase.title[lang]} — ${activeCase.subtitle[lang]} · ${doctorName}`
        : `${doctorName} — ${profile.title[lang]}. ${profile.bio[lang]}`;
    document.title = title;
    setMetaTag('name', 'description', description);
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', description);
  }, [lang, activeCase, notFound, profile]);

  const trackCounter = (event: CaseEventType, caseId: string, channel?: string) => {
    if (!eventSink) return;
    void recordCaseEvent(eventSink, { caseId, event, channel }).catch(() => {
      // Counter endpoint missing / offline — never surface errors to visitors
    });
  };

  const trackContact = (channel: string) => {
    trackEvent('contact_click', { channel });
    trackCounter('contact', notFound ? 'profile' : (activeCase?.id ?? 'profile'), channel);
  };

  // Analytics pageviews follow the active case (declared after the title effect)
  const viewKey = notFound ? '__not-found__' : (activeCase?.id ?? '__home__');
  useEffect(() => {
    const path = `${window.location.pathname}${
      notFound || !activeCase ? '' : `#/c/${encodeURIComponent(activeCase.id)}`
    }`;
    trackPageview(path, document.title);
    if (!notFound && activeCase) trackCounter('view', activeCase.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  // Poster scan attribution: QR links carry `?src=qr-profile` / `?src=qr-case-001`
  useEffect(() => {
    if (!trafficSource || qrScanTracked.current) return;
    qrScanTracked.current = true;
    const scanCase = notFound ? 'missing' : (activeCase?.id ?? 'profile');
    trackEvent('qr_scan', { source: trafficSource, case: scanCase });
    trackCounter('qr_scan', scanCase, trafficSource);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trafficSource]);

  const cvUrl = profile.cvUrl?.trim() ?? '';
  const bookingUrl = profile.bookingUrl?.trim() ?? '';
  const mapUrl = buildClinicMapUrl(profile);
  const photoSrc = profile.photoUrl?.trim() ?? '';

  const selectCase = (caseId: string, scrollToSpotlight = true) => {
    setRequestedCaseId(null);
    setActiveCaseId(caseId);
    window.history.pushState(null, '', `#/c/${encodeURIComponent(caseId)}`);
    if (scrollToSpotlight) {
      document.getElementById('case-spotlight')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenQr = (targetId: string, initialBase = '') => {
    setQrInitialTarget(targetId);
    setQrInitialBaseUrl(initialBase);
    setQrModalOpen(true);
  };

  const closeQrModal = () => {
    setQrModalOpen(false);
    if (window.location.hash === '#/qr-studio') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  };

  const handleShare = async () => {
    if (!activeCase) return;
    const shareData = {
      title: `${profile.name[lang]} — ${activeCase.code}`,
      text: activeCase.title[lang],
      url: activeCaseUrl,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        trackContact('share');
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(activeCaseUrl);
      trackContact('share');
      setSharedFeedback(true);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setSharedFeedback(false), 1800);
    } catch {
      // ignore
    }
  };

  const filteredCases =
    selectedSpecialty === 'all'
      ? cases
      : cases.filter((c) => c.specialty === selectedSpecialty);
  const availableSpecialties = Array.from(new Set(cases.map((c) => c.specialty)));

  return (
    <div className="min-h-screen bg-[#F6F8F7] bg-clinical-grid text-slate-900 transition-colors dark:bg-[#0B1312] dark:text-slate-100">
      {/* Compact Sticky Identity Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-white/88 backdrop-blur-md dark:border-emerald-400/10 dark:bg-[#0D1716]/88">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D5C53] to-[#083B35] font-display text-sm font-bold text-white shadow-sm ring-2 ring-[#C4A052]/35">
              {profile.shortInitials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                {profile.name[lang]}
              </div>
              <div className="truncate text-[11px] font-medium text-[#0D5C53] dark:text-emerald-400">
                DentalisFolio {activeCase ? `• ${activeCase.code}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                trackContact('vcard');
                downloadDoctorVCard(profile, baseUrl);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D5C53] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#09423C]"
            >
              <Contact className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {lang === 'ar' ? 'حفظ جهة الاتصال' : 'Save Contact'}
              </span>
              <span className="sm:hidden">vCard</span>
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label="Toggle language"
            >
              <Globe className="h-3.5 w-3.5 text-[#0D5C53] dark:text-emerald-400" />
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>

            <button
              type="button"
              onClick={() => setDark((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:py-8">
        {/* 1. Doctor Identity Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-900/12 bg-gradient-to-br from-[#0D5C53] via-[#0B4B44] to-[#082E2A] p-6 text-white shadow-md sm:p-7">
          <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#C4A052]/18 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              {photoSrc && !photoFailed ? (
                <img
                  src={photoSrc}
                  alt={profile.name[lang]}
                  onError={() => setPhotoFailed(true)}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-white/25 object-cover shadow-inner sm:h-20 sm:w-20"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/12 font-display text-2xl font-bold text-white shadow-inner backdrop-blur-sm sm:h-20 sm:w-20">
                  {profile.shortInitials || 'Dr'}
                </div>
              )}
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-emerald-100">
                  {lang === 'ar' ? 'الهوية الرقمية المهنية' : 'Digital Dental Identity'}
                </span>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {profile.name[lang]}
                </h1>
                {profile.title[lang] && (
                  <p className="text-sm font-medium text-emerald-100/95">{profile.title[lang]}</p>
                )}
                {profile.bio[lang] && (
                  <p className="max-w-xl text-xs leading-relaxed text-emerald-100/80">
                    {profile.bio[lang]}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Instant 1-Tap Action Row */}
          <div className="relative mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {profile.whatsappRaw && (
              <a
                href={`https://wa.me/${profile.whatsappRaw}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackContact('whatsapp')}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#0D5C53] shadow-sm transition hover:bg-emerald-50"
              >
                <MessageCircle className="h-4 w-4" />
                {lang === 'ar' ? 'واتساب' : 'WhatsApp'}
              </a>
            )}

            {profile.phoneRaw && (
              <a
                href={`tel:${profile.phoneRaw}`}
                onClick={() => trackContact('call')}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                <Phone className="h-4 w-4" />
                {lang === 'ar' ? 'اتصال مباشر' : 'Call Now'}
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                trackContact('vcard');
                downloadDoctorVCard(profile, baseUrl);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#C4A052]/55 bg-[#C4A052]/20 px-3.5 py-2.5 text-xs font-bold text-amber-100 transition hover:bg-[#C4A052]/30"
            >
              <Contact className="h-4 w-4" />
              {lang === 'ar' ? 'حفظ الرقم (vCard)' : 'Save vCard'}
            </button>

            {activeCase && (
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                {sharedFeedback ? <Check className="h-4 w-4 text-emerald-300" /> : <Share2 className="h-4 w-4" />}
                {sharedFeedback
                  ? lang === 'ar'
                    ? 'تم نسخ الرابط'
                    : 'Link Copied'
                  : lang === 'ar'
                    ? 'مشاركة'
                    : 'Share'}
              </button>
            )}
          </div>

          {/* Optional secondary links */}
          {(cvUrl || bookingUrl || mapUrl) && (
            <div className="relative mt-2.5 flex flex-wrap gap-2">
              {cvUrl && (
                <a
                  href={cvUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackContact('cv')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-[11px] font-bold text-white/90 transition hover:bg-white/15"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {lang === 'ar' ? 'السيرة الذاتية (CV)' : 'View CV'}
                </a>
              )}
              {bookingUrl && (
                <a
                  href={bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackContact('booking')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-[11px] font-bold text-white/90 transition hover:bg-white/15"
                >
                  <CalendarCheck className="h-3.5 w-3.5" />
                  {lang === 'ar' ? 'حجز موعد' : 'Book Appointment'}
                </a>
              )}
              {mapUrl && (
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackContact('map')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-[11px] font-bold text-white/90 transition hover:bg-white/15"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {lang === 'ar' ? 'موقع العيادة على الخريطة' : 'Clinic Location'}
                </a>
              )}
            </div>
          )}
        </section>

        {/* 2. Dynamic Case Spotlight (or a clear "not found" state for stale QR links) */}
        {notFound ? (
          <section className="rounded-3xl border border-amber-300/70 bg-white p-6 text-center shadow-sm sm:p-8 dark:border-amber-500/30 dark:bg-[#111C1B]">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'لم نعثر على الحالة المطلوبة' : 'Clinical case not found'}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? (
                <>
                  الرابط <span dir="ltr" className="font-mono">#{requestedCaseId}</span> لا يطابق أي حالة
                  منشورة حاليًا. قد تكون الحالة حُذفت أو تغيّر معرّفها.
                </>
              ) : (
                <>
                  The link <span dir="ltr" className="font-mono">#{requestedCaseId}</span> does not match
                  any published case. It may have been removed or renamed.
                </>
              )}
            </p>
            {cases.length > 0 && (
              <button
                type="button"
                onClick={() => selectCase(cases[0].id)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0D5C53] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#09423C]"
              >
                {lang === 'ar' ? 'استعراض الحالات المتاحة' : 'Browse available cases'}
              </button>
            )}
          </section>
        ) : activeCase ? (
          <CaseSpotlight
            clinicalCase={activeCase}
            lang={lang}
            isFromDirectLink={isFromDirectLink}
            caseUrl={activeCaseUrl}
            onOpenQr={handleOpenQr}
            onPrev={() => {
              const prevIdx = (activeCaseIndex - 1 + cases.length) % cases.length;
              selectCase(cases[prevIdx].id, false);
            }}
            onNext={() => {
              const nextIdx = (activeCaseIndex + 1) % cases.length;
              selectCase(cases[nextIdx].id, false);
            }}
          />
        ) : (
          <section className="rounded-3xl border border-dashed border-slate-300 bg-white/70 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111C1B]/60 dark:text-slate-400">
            {lang === 'ar'
              ? 'لم تُنشر أي حالات سريرية بعد — تابع قريبًا.'
              : 'No clinical cases published yet — check back soon.'}
          </section>
        )}

        {/* 3. Social & Clinic Channels */}
        {(profile.socials.length > 0 || profile.email || profile.clinicName[lang] || profile.clinicAddress[lang]) && (
          <section className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm sm:p-6 dark:border-emerald-400/15 dark:bg-[#111C1B]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'قنوات التواصل والعيادة' : 'Connect & Clinic Info'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'كل الوسائل التي يمكنك التواصل بها مباشرة'
                    : 'Every channel to reach the clinic directly'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenQr('profile')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E6F4F1] px-3 py-1.5 text-xs font-bold text-[#0D5C53] transition hover:bg-[#0D5C53] hover:text-white dark:bg-emerald-950/70 dark:text-emerald-300"
              >
                <QrCode className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'باركود الصفحة الرئيسية' : 'Profile QR'}
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {profile.socials.map((social) => (
                <a
                  key={social.id}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackContact(social.id)}
                  className="group flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 transition hover:border-[#0D5C53]/40 hover:bg-[#E6F4F1]/45 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-emerald-500/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {social.label[lang]}
                    </div>
                    <div dir="ltr" className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {social.handle}
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-[#0D5C53] dark:group-hover:text-emerald-400" />
                </a>
              ))}

              {profile.email && (
                <a
                  href={`mailto:${profile.email}`}
                  onClick={() => trackContact('email')}
                  className="group flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 transition hover:border-[#0D5C53]/40 hover:bg-[#E6F4F1]/45 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}
                    </div>
                    <div dir="ltr" className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {profile.email}
                    </div>
                  </div>
                  <Mail className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-[#0D5C53]" />
                </a>
              )}

              {mapUrl ? (
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackContact('map')}
                  className="group flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 transition hover:border-[#0D5C53]/40 hover:bg-[#E6F4F1]/45 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-emerald-500/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {profile.clinicName[lang] || (lang === 'ar' ? 'العيادة' : 'Clinic')}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {profile.clinicAddress[lang]}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#C4A052]">
                    {lang === 'ar' ? 'الخريطة' : 'Map'}
                    <MapPin className="h-4 w-4" />
                  </span>
                </a>
              ) : (
                <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {profile.clinicName[lang]}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {profile.clinicAddress[lang]}
                    </div>
                  </div>
                  <MapPin className="h-4 w-4 shrink-0 text-[#C4A052]" />
                </div>
              )}
            </div>
          </section>
        )}

        {/* 4. Explore Full Clinical Portfolio */}
        {cases.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'استكشف بقية الحالات السنية' : 'Explore All Clinical Cases'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'اضغط على أي حالة لعرض تفاصيلها وتحديث الرابط المباشر تلقائياً'
                    : 'Select any case to load its clinical protocol and direct QR link'}
                </p>
              </div>

              {availableSpecialties.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSpecialty('all')}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      selectedSpecialty === 'all'
                        ? 'bg-[#0D5C53] text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'ar' ? 'الكل' : 'All'}
                  </button>
                  {availableSpecialties.map((spec) => (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => setSelectedSpecialty(spec)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                        selectedSpecialty === spec
                          ? 'bg-[#0D5C53] text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {specialtyLabels[spec][lang]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredCases.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {lang === 'ar' ? 'لا توجد حالات منشورة في هذا التصنيف بعد.' : 'No published cases in this category yet.'}
              </p>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-3">
                {filteredCases.map((item) => {
                  const isSelected = !notFound && activeCase?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectCase(item.id)}
                      className={`flex flex-col justify-between rounded-2xl border p-4 text-start transition ${
                        isSelected
                          ? 'border-[#0D5C53] bg-[#E6F4F1]/60 ring-2 ring-[#0D5C53]/20 dark:border-emerald-400 dark:bg-emerald-950/40'
                          : 'border-slate-200/80 bg-white hover:border-[#0D5C53]/50 hover:shadow-sm dark:border-slate-800 dark:bg-[#111C1B]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-[#0D5C53]/10 px-2 py-0.5 text-[11px] font-bold text-[#0D5C53] dark:bg-emerald-500/20 dark:text-emerald-300">
                            {item.code}
                          </span>
                          <span dir="ltr" className="text-[11px] font-semibold text-slate-400">
                            {item.toothRegion}
                          </span>
                        </div>
                        <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                          {item.title[lang]}
                        </h3>
                        <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                          {item.subtitle[lang]}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] font-semibold text-[#0D5C53] dark:border-slate-800 dark:text-emerald-400">
                        <span>{specialtyLabels[item.specialty][lang]}</span>
                        <span>
                          {isSelected
                            ? lang === 'ar'
                              ? 'معروضة الآن'
                              : 'Viewing'
                            : lang === 'ar'
                              ? 'عرض الحالة'
                              : 'View Case'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Footer with Privacy Notice & QR Studio trigger */}
      <footer className="mt-8 border-t border-slate-200/80 bg-white/70 py-6 dark:border-slate-800 dark:bg-[#0D1716]/70">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-3 px-4 text-center text-xs text-slate-500 sm:flex-row sm:text-start dark:text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0D5C53] dark:text-emerald-400" />
            <span>
              {lang === 'ar'
                ? 'توثيق علمي سريري مع احترام كامل لخصوصية المرضى (بدون بيانات تعريفية).'
                : 'Educational clinical documentation with strict patient privacy (de-identified).'}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleOpenQr(activeCase?.id ?? 'profile')}
              className="inline-flex items-center gap-1.5 font-bold text-[#0D5C53] hover:underline dark:text-emerald-400"
            >
              <QrCode className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'استوديو الباركود' : 'QR Studio'}
            </button>
            <span className="font-semibold text-slate-400 dark:text-slate-500">
              DentalisFolio
            </span>
          </div>
        </div>
      </footer>

      {/* Poster QR Studio Modal */}
      <Suspense fallback={<ModalLoadingFallback />}>
        {qrModalOpen && (
          <QrStudioModal
            key={`${qrInitialTarget}-${qrInitialBaseUrl}`}
            isOpen={qrModalOpen}
            initialTarget={qrInitialTarget}
            initialBaseUrl={qrInitialBaseUrl || undefined}
            cases={cases}
            profile={profile}
            lang={lang}
            onClose={closeQrModal}
          />
        )}
      </Suspense>
    </div>
  );
}
