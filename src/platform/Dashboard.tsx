import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BarChart3,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Github,
  Home,
  Loader2,
  LogOut,
  MousePointerClick,
  QrCode,
  RefreshCw,
  User,
  LayoutGrid,
} from 'lucide-react';
import type { ClinicalCase } from '../types';
import {
  statsRangeSince,
  summarizeCaseEvents,
  type CountedItem,
  type StatsRange,
} from '../utils/caseStats';
import type { CaseEventRecord } from '../utils/events';
import { prepareClinicalImage } from '../utils/storage';
import { normalizeDoctorProfile } from '../utils/profileSchema';
import { normalizeSiteData } from '../utils/siteSchema';
import { ProfilePanel } from './ProfilePanel';
import { CasesPanel } from './CasesPanel';
import {
  blobToBase64,
  createEmptyProfile,
  extractFunctionError,
  profileFromSiteRow,
} from './platformUtils';
import { supabase } from './supabaseClient';
import type { SiteRow } from './types';

const QrStudioModal = lazy(() =>
  import('../components/QrStudioModal').then((module) => ({ default: module.QrStudioModal }))
);

type DashTab = 'start' | 'profile' | 'cases' | 'insights';

interface DashboardProps {
  session: Session;
  site: SiteRow;
  notice?: { type: 'ok' | 'err'; text: string } | null;
  githubBusy: boolean;
  onLinkGitHub: () => void;
  onRefreshSite: () => Promise<void>;
  onSiteChange: (updates: Partial<SiteRow>) => void;
  onLogout: () => void;
}

const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: 'واتساب',
  call: 'اتصال هاتفي',
  vcard: 'حفظ جهة الاتصال (vCard)',
  share: 'مشاركة الرابط',
  email: 'البريد الإلكتروني',
  map: 'خريطة العيادة',
  cv: 'السيرة الذاتية (CV)',
  booking: 'حجز موعد',
  instagram: 'إنستغرام',
  facebook: 'فيسبوك',
  linkedin: 'لينكدإن',
  youtube: 'يوتيوب',
  tiktok: 'تيك توك',
  other: 'أخرى',
};

export function Dashboard({
  session,
  site,
  notice,
  githubBusy,
  onLinkGitHub,
  onRefreshSite,
  onSiteChange,
  onLogout,
}: DashboardProps) {
  const sb = supabase!;
  const [tab, setTab] = useState<DashTab>('start');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [cases, setCases] = useState<ClinicalCase[] | null>(null);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [casesSaving, setCasesSaving] = useState(false);

  const [profileSaving, setProfileSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

  const [statsEvents, setStatsEvents] = useState<CaseEventRecord[] | null>(null);
  const [statsBusy, setStatsBusy] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [statsRange, setStatsRange] = useState<StatsRange>('all');

  const [qrOpen, setQrOpen] = useState(false);
  const [qrTarget, setQrTarget] = useState(site.pages_url ? 'profile' : 'profile');
  const [copied, setCopied] = useState(false);

  const profile = useMemo(() => profileFromSiteRow(site), [site]);
  const live = Boolean(site.pages_url && site.github_repo);
  const displayName = profile.name.ar || profile.name.en || 'طبيب';
  const userEmail = session.user.email ?? '';

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 7000);
  };

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    []
  );

  // Notices raised by the platform layer (e.g. GitHub linking result)
  useEffect(() => {
    if (!notice) return;
    showToast(notice.type, notice.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice]);

  // Load the doctor's cases from his public site file (data/site.json)
  const loadCases = async () => {
    if (!site.pages_url) return;
    setCasesLoading(true);
    setCasesError(null);
    try {
      const res = await fetch(`${site.pages_url}data/site.json?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = normalizeSiteData(await res.json());
      if (!parsed) throw new Error('invalid site file');
      setCases(parsed.cases);
    } catch {
      setCasesError(
        'لم نتمكن من تحميل حالاتك من موقعك بعد. إن كان ربط GitHub تم للتو فقد يستغرق أول نشر 1–2 دقيقة — اضغط «إعادة المحاولة» بعد قليل.'
      );
    } finally {
      setCasesLoading(false);
    }
  };

  useEffect(() => {
    if (site.pages_url && cases === null) void loadCases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site.pages_url]);

  const uploadImage = async (path: string, blob: Blob): Promise<void> => {
    const base64 = await blobToBase64(blob);
    const { data, error } = await sb.functions.invoke('sync-site', {
      body: { action: 'upload-image', path, base64 },
    });
    const result = data as { ok?: boolean } | null;
    if (error || !result?.ok) throw new Error(await extractFunctionError(error, data));
  };

  const saveProfile = async (next: typeof profile): Promise<{ ok: boolean; error?: string }> => {
    setProfileSaving(true);
    try {
      const normalized = normalizeDoctorProfile(next, createEmptyProfile({ name: next.name }));
      const name = normalized.name.ar || normalized.name.en;
      const { error } = await sb
        .from('sites')
        .update({ profile: normalized, display_name: name })
        .eq('id', site.id);
      if (error) throw error;

      onSiteChange({ profile: normalized, display_name: name });

      const { data, error: fnError } = await sb.functions.invoke('sync-site', {
        body: { action: 'save-profile' },
      });
      const result = data as { ok?: boolean } | null;
      if (fnError || !result?.ok) {
        const message = await extractFunctionError(fnError, data);
        showToast('err', `حُفظ ملفك في المنصة، لكن تعذّر دفعه إلى موقعك: ${message}`);
        return { ok: false, error: message };
      }
      showToast('ok', 'تم حفظ ملفك الشخصي — سيظهر التحديث على موقعك خلال ~1–2 دقيقة.');
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذّر الحفظ.';
      showToast('err', `تعذّر حفظ الملف الشخصي: ${message}`);
      return { ok: false, error: message };
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePhotoUpload = async (file: File) => {
    setPhotoUploading(true);
    try {
      const prepared = await prepareClinicalImage(file);
      await uploadImage('profile.jpg', prepared.blob);
      const result = await saveProfile({ ...profile, photoUrl: './profile.jpg' });
      if (result.ok) {
        showToast('ok', 'تم رفع صورتك إلى مستودعك — ستظهر على موقعك بعد اكتمال النشر (~1–2 دقيقة).');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذّر رفع الصورة.';
      showToast('err', message);
    } finally {
      setPhotoUploading(false);
    }
  };

  const saveCases = async (next: ClinicalCase[]): Promise<{ ok: boolean; error?: string }> => {
    setCasesSaving(true);
    try {
      const { data, error } = await sb.functions.invoke('sync-site', {
        body: { action: 'save-cases', cases: next },
      });
      const result = data as { ok?: boolean } | null;
      if (error || !result?.ok) {
        const message = await extractFunctionError(error, data);
        showToast('err', message);
        return { ok: false, error: message };
      }
      setCases(next);
      setCasesError(null);
      showToast('ok', 'تم حفظ الحالات في مستودعك — سيظهر التحديث على موقعك خلال ~1–2 دقيقة.');
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذّر حفظ الحالات.';
      showToast('err', message);
      return { ok: false, error: message };
    } finally {
      setCasesSaving(false);
    }
  };

  // Insights: the doctor's own site events (RLS: owner only)
  const loadStats = async () => {
    setStatsBusy(true);
    setStatsError(null);
    try {
      const { data, error } = await sb
        .from('case_events')
        .select('case_id,event,channel,created_at')
        .eq('site_key', site.site_key)
        .order('created_at', { ascending: false })
        .limit(5000);
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []).map((raw) => {
        const row = raw as Record<string, unknown>;
        return {
          case_id: typeof row.case_id === 'string' ? row.case_id : '',
          event: (row.event === 'qr_scan' || row.event === 'contact' ? row.event : 'view') as CaseEventRecord['event'],
          channel: typeof row.channel === 'string' ? row.channel : null,
          created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
        };
      });
      setStatsEvents(rows.filter((row) => row.case_id.length > 0));
    } catch (err) {
      setStatsError(
        `تعذّر تحميل الإحصائيات: ${err instanceof Error ? err.message : 'خطأ غير معروف'}`
      );
    } finally {
      setStatsBusy(false);
    }
  };

  useEffect(() => {
    if (tab !== 'insights' || statsEvents !== null || statsBusy || statsError) return;
    void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, statsEvents, statsBusy, statsError]);

  const statsSummary = summarizeCaseEvents(statsEvents ?? [], statsRangeSince(statsRange));
  const sumCounts = (items: CountedItem[]) => items.reduce((acc, item) => acc + item.count, 0);
  const caseLabel = (id: string) => {
    const found = (cases ?? []).find((item) => item.id === id);
    return found ? `${found.code} — ${found.title.ar || found.title.en}` : id;
  };
  const channelLabel = (key: string) => CHANNEL_LABELS[key] ?? key;

  const renderRanked = (
    items: CountedItem[],
    labelFor: (key: string) => string,
    emptyText: string
  ) =>
    items.length === 0 ? (
      <p className="rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
        {emptyText}
      </p>
    ) : (
      <ul className="space-y-1.5">
        {items.slice(0, 8).map((item, idx) => (
          <li
            key={item.key}
            className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/60"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0D5C53]/10 text-[10px] font-bold text-[#0D5C53] dark:bg-emerald-500/20 dark:text-emerald-300">
                {idx + 1}
              </span>
              <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                {labelFor(item.key)}
              </span>
            </span>
            <span className="shrink-0 rounded-lg bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#0D5C53] dark:bg-slate-800 dark:text-emerald-300">
              {item.count}
            </span>
          </li>
        ))}
      </ul>
    );

  const handleCopyUrl = async () => {
    if (!site.pages_url) return;
    try {
      await navigator.clipboard.writeText(site.pages_url);
      setCopied(true);
      showToast('ok', 'تم نسخ رابط موقعك.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('err', 'تعذّر النسخ من المتصفح.');
    }
  };

  const tabs: Array<{ id: DashTab; label: string; icon: typeof Home }> = [
    { id: 'start', label: 'البداية', icon: Home },
    { id: 'profile', label: 'الملف الشخصي', icon: User },
    { id: 'cases', label: 'الحالات', icon: LayoutGrid },
    { id: 'insights', label: 'الإحصائيات', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-slate-900 dark:bg-[#0B1312] dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-white/90 backdrop-blur-md dark:border-emerald-400/10 dark:bg-[#0D1716]/90">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D5C53] to-[#083B35] font-display text-sm font-bold text-white ring-2 ring-[#C4A052]/35">
              DF
            </div>
            <div>
              <div className="text-sm font-extrabold">DentalisFolio</div>
              <div className="text-[11px] font-medium text-[#0D5C53] dark:text-emerald-400">
                لوحة الطبيب — {displayName}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden max-w-[200px] truncate text-xs text-slate-500 sm:block dark:text-slate-400">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === id
                    ? 'bg-[#0D5C53] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setQrTarget('profile');
              setQrOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <QrCode className="h-4 w-4" />
            استوديو الباركود
          </button>
        </div>

        {toast && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              toast.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-200'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Start tab */}
        {tab === 'start' && (
          <div className="space-y-5">
            {!live && (
              <section className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-xl space-y-2">
                    <h2 className="flex items-center gap-2 text-base font-extrabold">
                      <Github className="h-5 w-5 text-[#0D5C53] dark:text-emerald-400" />
                      اربط حساب GitHub الخاص بك لتفعيل موقعك
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      سينشئ DentalisFolio مستودعاً باسمك داخل حساب GitHub الخاص بك (وليس حساباً مشتركاً)،
                      ويضيف إليه موقعك الثابت، ويفعّل GitHub Pages تلقائياً. تصبح صفحتك جاهزة على رابط
                      من نوع <span dir="ltr" className="font-mono">username.github.io</span> خلال دقيقة إلى دقيقتين.
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      نطلب فقط صلاحية إنشاء وتعديل المستودعات العامة (<span dir="ltr" className="font-mono">public_repo</span>).
                      يمكنك إلغاء الربط من إعدادات GitHub في أي وقت، وموقعك المنشور يبقى كما هو.
                    </p>
                    {site.status === 'error' && site.error_message && (
                      <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
                        آخر محاولة فشلت: {site.error_message}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onLinkGitHub}
                    disabled={githubBusy}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#0D5C53] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#09423C] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {githubBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Github className="h-4 w-4" />}
                    {githubBusy ? 'جارٍ تجهيز موقعك…' : site.github_owner ? 'إعادة المحاولة / إعادة الربط' : 'ربط GitHub وتفعيل الموقع'}
                  </button>
                </div>
              </section>
            )}

            {live && (
              <section className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <h2 className="flex items-center gap-2 text-base font-extrabold">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      موقعك جاهز
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800">
                      <a
                        href={site.pages_url ?? '#'}
                        target="_blank"
                        rel="noreferrer"
                        dir="ltr"
                        className="truncate font-mono text-xs font-semibold text-[#0D5C53] hover:underline dark:text-emerald-300"
                      >
                        {site.pages_url}
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-slate-600 hover:text-[#0D5C53] dark:text-slate-300"
                      >
                        {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'نُسخ' : 'نسخ'}
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      المستودع: <span dir="ltr" className="font-mono">{site.github_owner}/{site.github_repo}</span> — ملكك داخل حساب GitHub الخاص بك.
                      بعد أول ربط قد يستغرق ظهور الموقع ~1–2 دقيقة. أي حفظ لاحق (ملف شخصي/حالات/صور) يُنشر تلقائياً خلال نفس المدة.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={site.pages_url ?? '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#0D5C53] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#09423C]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      فتح موقعي
                    </a>
                    <button
                      type="button"
                      onClick={() => void onRefreshSite()}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      تحديث الحالة
                    </button>
                  </div>
                </div>
              </section>
            )}

            <section className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  n: '1',
                  title: 'اربط GitHub',
                  text: 'مرة واحدة فقط — يُنشأ مستودعك ويفعّل GitHub Pages تلقائياً.',
                },
                {
                  n: '2',
                  title: 'أضف ملفك وحالاتك',
                  text: 'من تبويب «الملف الشخصي» و«الحالات»: بياناتك، صور قبل/بعد ومراحل العلاج، وكل حفظ يُنشر تلقائياً.',
                },
                {
                  n: '3',
                  title: 'شارك رابطك وباركوداتك',
                  text: 'من «استوديو الباركود» ولّد باركوداً لكل حالة (مع فحص مسح تلقائي) وضعه على بوستر الحالة.',
                },
              ].map((step) => (
                <div
                  key={step.n}
                  className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0D5C53]/10 text-xs font-bold text-[#0D5C53] dark:bg-emerald-500/20 dark:text-emerald-300">
                    {step.n}
                  </div>
                  <h3 className="text-sm font-extrabold">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{step.text}</p>
                </div>
              ))}
            </section>
          </div>
        )}

        {tab === 'profile' && (
          <ProfilePanel
            profile={profile}
            pagesUrl={site.pages_url ?? ''}
            saving={profileSaving}
            uploadingPhoto={photoUploading}
            onSave={saveProfile}
            onUploadPhoto={handlePhotoUpload}
          />
        )}

        {tab === 'cases' && (
          <CasesPanel
            cases={cases ?? []}
            loaded={cases !== null}
            loading={casesLoading}
            loadError={casesError}
            canUse={live}
            saving={casesSaving}
            pagesUrl={site.pages_url ?? ''}
            onRetryLoad={() => {
              setCasesError(null);
              void loadCases();
            }}
            onSave={saveCases}
            onUploadImage={uploadImage}
            onOpenQr={(caseId) => {
              setQrTarget(caseId);
              setQrOpen(true);
            }}
          />
        )}

        {tab === 'insights' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold">إحصائيات التفاعل</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  مشاهدات الحالات، مسحات QR، ونقرات التواصل المسجّلة لموقعك (بدون بيانات شخصية).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                  {(
                    [
                      ['all', 'كل الوقت'],
                      ['30d', 'آخر 30 يومًا'],
                      ['7d', 'آخر 7 أيام'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStatsRange(id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        statsRange === id
                          ? 'bg-[#0D5C53] text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void loadStats()}
                  disabled={statsBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D5C53] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#09423C] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${statsBusy ? 'animate-spin' : ''}`} />
                  تحديث
                </button>
              </div>
            </div>

            {statsError ? (
              <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs leading-relaxed text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
                <p className="font-semibold">{statsError}</p>
                <p className="text-[11px]">
                  تأكد من تنفيذ نسخة <span dir="ltr" className="font-mono">supabase/schema.sql</span> المحدّثة (جدول <span dir="ltr" className="font-mono">case_events</span>).
                </p>
                <button
                  type="button"
                  onClick={() => void loadStats()}
                  className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : statsEvents === null ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 p-8 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                جارٍ تحميل الإحصائيات…
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(
                    [
                      [Eye, 'مشاهدات الحالات', sumCounts(statsSummary.views)],
                      [QrCode, 'مسحات QR', sumCounts(statsSummary.scans)],
                      [MousePointerClick, 'نقرات التواصل', sumCounts(statsSummary.contacts)],
                    ] as const
                  ).map(([Icon, label, value]) => (
                    <div
                      key={label}
                      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                        <Icon className="h-4 w-4 text-[#0D5C53] dark:text-emerald-400" />
                        {label}
                      </div>
                      <div className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
                        {value.toLocaleString('en-US')}
                      </div>
                    </div>
                  ))}
                </div>

                {statsEvents.length === 0 && (
                  <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                    لا توجد أحداث مسجّلة بعد. ستظهر الإحصائيات تلقائياً بمجرد أن يبدأ الزوار بفتح صفحتك (عبر روابط QR التي تحمل
                    <span dir="ltr" className="font-mono"> ?src= </span>) والضغط على أزرار التواصل.
                  </p>
                )}

                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                    <h3 className="mb-3 text-xs font-bold">أكثر الحالات مشاهدة</h3>
                    {renderRanked(statsSummary.views, caseLabel, 'لا توجد مشاهدات في هذه الفترة.')}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                    <h3 className="mb-3 text-xs font-bold">أكثر الحالات مسحًا عبر QR</h3>
                    {renderRanked(
                      statsSummary.scans,
                      caseLabel,
                      'لا توجد مسحات مسجّلة في هذه الفترة — تأكد من طباعة باركودات جديدة من الاستوديو (تحمل وسم ?src=).'
                    )}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                    <h3 className="mb-3 text-xs font-bold">أكثر قنوات التواصل نقرًا</h3>
                    {renderRanked(
                      statsSummary.contacts,
                      channelLabel,
                      'لا توجد نقرات تواصل في هذه الفترة.'
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200/80 py-5 text-center text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
        DentalisFolio — منصة المواقع المهنية لأطباء الأسنان · موقعك، بياناتك، ومستودعك في حساب GitHub الخاص بك.
      </footer>

      <Suspense
        fallback={
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
            <Loader2 className="h-7 w-7 animate-spin text-white" />
          </div>
        }
      >
        {qrOpen && (
          <QrStudioModal
            key={`${qrTarget}-${site.pages_url ?? ''}`}
            isOpen={qrOpen}
            initialTarget={qrTarget}
            initialBaseUrl={site.pages_url || undefined}
            cases={cases ?? []}
            profile={profile}
            lang="ar"
            onClose={() => setQrOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
