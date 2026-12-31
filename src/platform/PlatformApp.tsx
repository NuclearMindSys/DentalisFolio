import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BarChart3,
  Github,
  Loader2,
  LogIn,
  LogOut,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { DoctorProfile } from '../types';
import { deriveInitials, normalizeDoctorProfile } from '../utils/profileSchema';
import { isValidSiteKey, normalizeSiteKeyInput } from '../utils/siteSchema';
import { Dashboard } from './Dashboard';
import { Onboarding } from './Onboarding';
import {
  createEmptyProfile,
  createOAuthState,
  extractFunctionError,
  githubAuthorizeUrl,
  isPlatformOwnerEmail,
} from './platformUtils';
import {
  githubCallbackUrl,
  googleRedirectUrl,
  isPlatformConfigured,
  platformGitHubClientId,
  supabase,
} from './supabaseClient';
import type { SiteRow } from './types';

const GH_STATE_KEY = 'dentalisfolio_gh_state';

type Notice = { type: 'ok' | 'err'; text: string };

/**
 * Reads OAuth callback errors that Supabase puts in the URL (query or hash),
 * removes them from the address bar and reports whether an auth `code` was
 * present (so a failed code exchange can be surfaced instead of silently
 * showing the landing page again). The `code` itself is left untouched for
 * supabase-js to exchange.
 */
function readInitialAuthState(): { error: string | null; hadCode: boolean } {
  if (typeof window === 'undefined') return { error: null, hadCode: false };
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const error =
    search.get('error_description') ||
    hash.get('error_description') ||
    search.get('error') ||
    hash.get('error');
  const hadCode = search.has('code') || hash.has('access_token');

  if (error || search.has('error') || hash.has('error')) {
    for (const key of ['error', 'error_description', 'error_code']) {
      search.delete(key);
      hash.delete(key);
    }
    const qs = search.toString();
    const hs = hash.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}${hs ? `#${hs}` : ''}`
    );
  }
  return { error: error ? String(error) : null, hadCode };
}

function BrandMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const cls =
    size === 'lg'
      ? 'h-16 w-16 rounded-3xl text-2xl'
      : 'h-10 w-10 rounded-2xl text-sm';
  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-[#0D5C53] to-[#083B35] font-display font-bold text-white ring-2 ring-[#C4A052]/35 ${cls}`}
    >
      DF
    </div>
  );
}

/** Landing page shown before signing in (Google only). */
function Landing({
  notice,
  onGoogleLogin,
  busy,
}: {
  notice: Notice | null;
  onGoogleLogin: () => void;
  busy: boolean;
}) {
  const features = [
    { icon: Github, title: 'موقعك في حساب GitHub الخاص بك', text: 'يُنشأ مستودع باسمك داخل حسابك عند الربط، ويُفعَّل GitHub Pages تلقائياً — بلا حساب مشترك ولا استضافة مدفوعة.' },
    { icon: QrCode, title: 'باركود لكل حالة', text: 'استوديو باركود بمعيار ECC Level H وفحص مسح تلقائي، مع روابط تحمل وسم ?src= لتمييز المسحات.' },
    { icon: BarChart3, title: 'إحصائيات تفاعل', text: 'مشاهدات الحالات، مسحات QR، ونقرات التواصل — بأرقام مجهولة الهوية وبلا بيانات مرضى.' },
    { icon: User, title: 'ملف شخصي غني', text: 'صورة، نبذة، هاتف/واتساب، خريطة العيادة، CV، رابط حجز، وحسابات التواصل — صورة واحدة ثنائية اللغة.' },
    { icon: ShieldCheck, title: 'خصوصية المرضى', text: 'الصور تُضغط ويُزال منها EXIF قبل النشر، ولا يُنشر إلا ما تختاره أنت بوعي.' },
    { icon: QrCode, title: 'دخول بجوجل فقط', text: 'حساب واحد بجوجل — بلا كلمات سر إضافية ولا تسجيل معقّد.' },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F7] bg-clinical-grid text-slate-900 dark:bg-[#0B1312] dark:text-slate-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-3">
          <BrandMark />
          <span className="font-display text-lg font-bold">DentalisFolio</span>
        </div>
        <button
          type="button"
          onClick={onGoogleLogin}
          disabled={busy}
          className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#0D5C53] sm:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <LogIn className="h-3.5 w-3.5" />
          تسجيل الدخول
        </button>
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-4 pb-16">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-900/12 bg-gradient-to-br from-[#0D5C53] via-[#0B4B44] to-[#082E2A] p-7 text-white shadow-md sm:p-10">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#C4A052]/20 blur-3xl" />
          <div className="relative max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-emerald-100">
              منصة المواقع المهنية لأطباء الأسنان
            </span>
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
              هويتك الرقمية وحالاتك السريرية… في موقع خاص بك على GitHub
            </h1>
            <p className="text-sm leading-relaxed text-emerald-100/90">
              سجّل بحساب Google، اربط حساب GitHub الخاص بك مرة واحدة، وأضف حالاتك وصورك.
              DentalisFolio ينشئ موقعك وباركوداتك تلقائياً — مجاناً بالكامل، ومستودعك يبقى ملكك.
            </p>
            {notice && (
              <p
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  notice.type === 'ok'
                    ? 'bg-emerald-100/15 text-emerald-100'
                    : 'bg-red-500/20 text-red-100'
                }`}
              >
                {notice.text}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={busy}
                className="inline-flex items-center gap-2.5 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-[#0D5C53] shadow-lg transition hover:bg-emerald-50 disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                ابدأ صفحتك مجاناً — تسجيل الدخول بجوجل
              </button>
              <span className="text-[11px] text-emerald-100/75">
                مجاني · بلا بطاقة ائتمان · حساب GitHub واحد
              </span>
            </div>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F4F1] text-[#0D5C53] dark:bg-emerald-950/60 dark:text-emerald-300">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-extrabold">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p>
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-extrabold">ثلاث خطوات فقط</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              ['1', 'سجّل بجوجل', 'واختر اسمك ومعرّف موقعك (مثل dr-ahmed).'],
              ['2', 'اربط GitHub', 'يفعّل نظامنا مستودعك وGitHub Pages تلقائياً — موقعك يصبح حياً خلال 1–2 دقيقة.'],
              ['3', 'أضف حالاتك', 'ملفك، صور قبل/بعد ومراحل العلاج، ثم استخرج باركود كل حالة من الاستوديو.'],
            ].map(([n, title, text]) => (
              <div key={n} className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0D5C53]/10 text-xs font-bold text-[#0D5C53] dark:bg-emerald-500/20 dark:text-emerald-300">
                  {n}
                </div>
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 py-6 text-center text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
        DentalisFolio — كل طبيب له موقعه ومستودعه في حسابه الخاص على GitHub.
      </footer>
    </div>
  );
}

function SetupNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] p-6 text-slate-900 dark:bg-[#0B1312] dark:text-slate-100">
      <div className="w-full max-w-xl space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <BrandMark />
          <h1 className="text-lg font-extrabold">DentalisFolio — المنصة غير مهيأة بعد</h1>
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          هذه نسخة المنصة، وتحتاج إلى متغيرات البيئة التالية وقت البناء لتشغيل تسجيل الدخول بجوجل وربط GitHub:
        </p>
        <pre
          dir="ltr"
          className="overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200"
        >{`VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
VITE_GITHUB_CLIENT_ID=<GitHub OAuth App client id>`}</pre>
        <ol className="list-inside list-decimal space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <li>نفّذ <span dir="ltr" className="font-mono">supabase/schema.sql</span> في مشروع Supabase.</li>
          <li>فعّل مزوّد Google في Supabase Auth وضع عنوان المنصة في Site URL.</li>
          <li>انشر الدوال <span dir="ltr" className="font-mono">github-link</span> و<span dir="ltr" className="font-mono">sync-site</span> و<span dir="ltr" className="font-mono">publish-case</span> مع أسرارها.</li>
          <li>اضبط ملف <span dir="ltr" className="font-mono">.env</span> وأعد البناء والنشر — التفاصيل في <span dir="ltr" className="font-mono">docs/DEPLOYMENT.md</span>.</li>
        </ol>
      </div>
    </div>
  );
}

/** Shown when a platform-development account signs in by mistake. */
function BlockedAccountScreen({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] bg-clinical-grid p-6 text-slate-900 dark:bg-[#0B1312] dark:text-slate-100">
      <div className="w-full max-w-lg space-y-4 rounded-3xl border border-amber-300/70 bg-white p-6 text-center shadow-sm dark:border-amber-500/30 dark:bg-slate-900">
        <div className="flex justify-center">
          <BrandMark size="lg" />
        </div>
        <h1 className="text-xl font-extrabold">هذا حساب تطوير المنصة — لا يمكن إنشاء موقع طبيب عليه</h1>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          أنت مسجّل الدخول بالبريد <span dir="ltr" className="font-mono">{email}</span>، وهو حساب
          مخصّص لتطوير وإدارة منصة DentalisFolio فقط.
        </p>
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          المنصة (بوابة الإدارة) وموقع الطبيب العام يجب أن يكونا بحسابين منفصلين. سجّل الخروج ثم ادخل
          بحساب Google طبيب مختلف، واربط حساب GitHub طبيبًا آخر (وليس حساب تطوير المنصة{' '}
          <span dir="ltr" className="font-mono">NuclearMindSys</span>).
        </p>
        <p className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          لتغيير هذا الشرط لاحقًا: عدّل <span dir="ltr" className="font-mono">PLATFORM_OWNER_EMAILS</span>{' '}
          في <span dir="ltr" className="font-mono">src/platform/platformUtils.ts</span> و{' '}
          <span dir="ltr" className="font-mono">PLATFORM_OWNER_LOGINS</span> في أسرار الدوال.
        </p>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#0D5C53] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#09423C]"
        >
          <LogOut className="h-4 w-4" />
          تسجيل الخروج
        </button>
      </div>
    </div>
  );
}

function LoadingScreen({ text }: { text: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] text-slate-600 dark:bg-[#0B1312] dark:text-slate-300">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Loader2 className="h-5 w-5 animate-spin text-[#0D5C53] dark:text-emerald-400" />
        {text}
      </div>
    </div>
  );
}

/**
 * DentalisFolio platform portal: Google sign-in → onboarding → doctor dashboard.
 * (Rendered only when the deployment has no `data/site.json`, i.e. the platform repo.)
 */
export default function PlatformApp() {
  const sb = supabase;
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [site, setSite] = useState<SiteRow | null>(null);
  const [siteLoading, setSiteLoading] = useState(false);
  const [githubBusy, setGithubBusy] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const initialAuth = useRef(readInitialAuthState()).current;
  const [notice, setNotice] = useState<Notice | null>(() =>
    initialAuth.error
      ? { type: 'err', text: `تعذّر إكمال تسجيل الدخول: ${initialAuth.error}` }
      : null
  );
  const ghHandled = useRef(false);
  const authCodeChecked = useRef(false);

  useEffect(() => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    document.title = 'DentalisFolio — منصة المواقع المهنية لأطباء الأسنان';
  }, []);

  // Auth state (Google OAuth through Supabase, PKCE)
  useEffect(() => {
    if (!sb) return;
    let active = true;
    sb.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setAuthReady(true);
      })
      .catch(() => {
        if (active) setAuthReady(true);
      });
    const { data: listener } = sb.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession ?? null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [sb]);

  // If we came back from the OAuth provider with a code but no session was
  // created (e.g. signups disabled / code expired), show a clear message
  // instead of silently returning to the landing page.
  useEffect(() => {
    if (!authReady || authCodeChecked.current) return;
    authCodeChecked.current = true;
    if (initialAuth.hadCode) {
      if (!session) {
        setNotice({
          type: 'err',
          text: 'تعذّر إكمال تسجيل الدخول بجوجل — أعد المحاولة، وإن تكرر الخطأ أخبرنا بما يظهر.',
        });
      }
      const search = new URLSearchParams(window.location.search);
      if (search.has('code') || search.has('state')) {
        search.delete('code');
        search.delete('state');
        const qs = search.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
        );
      }
    }
  }, [authReady, session, initialAuth]);

  const loadSite = useCallback(
    async (userId: string) => {
      if (!sb) return;
      setSiteLoading(true);
      try {
        const { data, error } = await sb
          .from('sites')
          .select('*')
          .eq('owner_id', userId)
          .maybeSingle();
        if (!error) setSite((data as SiteRow | null) ?? null);
      } finally {
        setSiteLoading(false);
      }
    },
    [sb]
  );

  useEffect(() => {
    if (!session?.user?.id) {
      setSite(null);
      setSiteLoading(false);
      return;
    }
    void loadSite(session.user.id);
  }, [session?.user?.id, loadSite]);

  // Handle the GitHub OAuth return (?gh_code=&gh_state= forwarded by oauth-github.html)
  useEffect(() => {
    if (!sb || !authReady || !session || ghHandled.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('gh_code');
    const state = params.get('gh_state');
    const ghError = params.get('gh_error');
    if (!code && !ghError) return;

    ghHandled.current = true;
    params.delete('gh_code');
    params.delete('gh_state');
    params.delete('gh_error');
    const qs = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
    );

    const expected = sessionStorage.getItem(GH_STATE_KEY);
    sessionStorage.removeItem(GH_STATE_KEY);

    if (ghError) {
      setNotice({ type: 'err', text: 'أُلغي ربط GitHub أو رُفض الطلب. جرّب مرة أخرى.' });
      return;
    }
    if (!state || !expected || state !== expected) {
      setNotice({
        type: 'err',
        text: 'انتهت صلاحية طلب ربط GitHub — أعد المحاولة من زر «ربط GitHub».',
      });
      return;
    }

    const userId = session.user.id;
    void (async () => {
      setGithubBusy(true);
      setNotice(null);
      try {
        const { data, error } = await sb.functions.invoke('github-link', { body: { code } });
        const result = data as { ok?: boolean; provisioned?: boolean } | null;
        if (error || !result?.ok) {
          const message = await extractFunctionError(error, data);
          setNotice({ type: 'err', text: `تعذّر تجهيز موقعك على GitHub: ${message}` });
        } else {
          setNotice({
            type: 'ok',
            text: result.provisioned
              ? 'تم إنشاء موقعك على GitHub بنجاح — قد يستغرق أول نشر دقيقة إلى دقيقتين.'
              : 'تم تحديث موقعك على GitHub بنجاح.',
          });
        }
      } catch (err) {
        setNotice({
          type: 'err',
          text: `تعذّر تجهيز موقعك: ${err instanceof Error ? err.message : 'خطأ غير متوقع'}`,
        });
      } finally {
        setGithubBusy(false);
        await loadSite(userId);
      }
    })();
  }, [sb, authReady, session, loadSite]);

  const handleGoogleLogin = async () => {
    if (!sb) return;
    setNotice(null);
    setLoginBusy(true);
    try {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: googleRedirectUrl(),
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) setNotice({ type: 'err', text: error.message });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر بدء تسجيل الدخول بجوجل.',
      });
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!sb) return;
    await sb.auth.signOut();
    ghHandled.current = false;
    setSite(null);
    setNotice(null);
  };

  const handleLinkGitHub = () => {
    if (!platformGitHubClientId) {
      setNotice({
        type: 'err',
        text: 'لم يُضبط VITE_GITHUB_CLIENT_ID في إعدادات المنصة — راجع docs/DEPLOYMENT.md.',
      });
      return;
    }
    const state = createOAuthState();
    sessionStorage.setItem(GH_STATE_KEY, state);
    window.location.assign(githubAuthorizeUrl(platformGitHubClientId, githubCallbackUrl(), state));
  };

  const handleCreateSite = async (input: {
    siteKey: string;
    profile: DoctorProfile;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!sb || !session) return { ok: false, error: 'انتهت الجلسة — سجّل الدخول مجدداً.' };
    const key = normalizeSiteKeyInput(input.siteKey);
    if (!isValidSiteKey(key)) {
      return { ok: false, error: 'اختر معرّفاً من 3 إلى 32 حرفاً (أحرف إنجليزية وأرقام وشرطات) وغير محجوز.' };
    }
    const normalized = normalizeDoctorProfile(input.profile, createEmptyProfile({ name: input.profile.name }));
    if (!normalized.name.ar.trim() && !normalized.name.en.trim()) {
      return { ok: false, error: 'أدخل اسم الطبيب.' };
    }
    normalized.shortInitials =
      normalized.shortInitials.trim() ||
      deriveInitials(normalized.name.en || normalized.name.ar) ||
      'Dr';
    const displayName = normalized.name.ar || normalized.name.en;

    const { data, error } = await sb
      .from('sites')
      .insert({
        owner_id: session.user.id,
        site_key: key,
        display_name: displayName,
        profile: normalized,
      })
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505') {
        return { ok: false, error: 'هذا المعرّف مستخدم بالفعل — جرّب معرّفاً آخر.' };
      }
      return { ok: false, error: error.message };
    }
    setSite(data as SiteRow);
    setNotice({
      type: 'ok',
      text: 'تم إنشاء موقعك — الخطوة التالية: اربط حساب GitHub الخاص بك من تبويب «البداية».',
    });
    return { ok: true };
  };

  if (!isPlatformConfigured || !sb) return <SetupNotice />;
  if (!authReady) return <LoadingScreen text="جارٍ التحقق من الجلسة…" />;
  if (!session) {
    return <Landing notice={notice} onGoogleLogin={handleGoogleLogin} busy={loginBusy} />;
  }
  // Platform-development accounts can sign in to work on the platform, but they
  // must never create/own a public doctor site.
  if (isPlatformOwnerEmail(session.user.email)) {
    return (
      <BlockedAccountScreen email={session.user.email ?? ''} onLogout={handleLogout} />
    );
  }
  if (siteLoading && !site) return <LoadingScreen text="جارٍ تحميل بيانات موقعك…" />;

  if (!site) {
    return <Onboarding session={session} onCreate={handleCreateSite} onLogout={handleLogout} />;
  }

  return (
    <Dashboard
      session={session}
      site={site}
      notice={notice}
      githubBusy={githubBusy}
      onLinkGitHub={handleLinkGitHub}
      onRefreshSite={() => loadSite(session.user.id)}
      onSiteChange={(updates) => setSite((prev) => (prev ? { ...prev, ...updates } : prev))}
      onLogout={handleLogout}
    />
  );
}
