import { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogOut, Rocket } from 'lucide-react';
import type { DoctorProfile } from '../types';
import { deriveInitials } from '../utils/profileSchema';
import { isValidSiteKey, normalizeSiteKeyInput } from '../utils/siteSchema';
import { profileFromGoogleUser } from './platformUtils';

interface OnboardingProps {
  session: Session;
  onCreate: (input: { siteKey: string; profile: DoctorProfile }) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  onLogout: () => void;
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0D5C53] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white';

type LocField = 'name' | 'title' | 'clinicName' | 'clinicAddress';
type StrField = 'phoneDisplay' | 'phoneRaw' | 'whatsappRaw' | 'email' | 'clinicMapQuery';

export function Onboarding({ session, onCreate, onLogout }: OnboardingProps) {
  const user = session.user;
  const [profile, setProfile] = useState<DoctorProfile>(() =>
    profileFromGoogleUser(user.user_metadata, user.email)
  );
  const [siteKey, setSiteKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setLoc = (field: LocField, lang: 'ar' | 'en', value: string) =>
    setProfile((prev) => ({ ...prev, [field]: { ...prev[field], [lang]: value } }));
  const setStr = (field: StrField, value: string) =>
    setProfile((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async () => {
    setError(null);
    const key = normalizeSiteKeyInput(siteKey);
    if (!isValidSiteKey(key)) {
      setError('اختر معرّفاً للموقع من 3 إلى 32 حرفاً (أحرف إنجليزية صغيرة وأرقام وشرطات، وليس كلمة محجوزة).');
      return;
    }
    if (!profile.name.ar.trim() && !profile.name.en.trim()) {
      setError('أدخل اسم الطبيب (عربي أو إنجليزي).');
      return;
    }
    setBusy(true);
    const result = await onCreate({
      siteKey: key,
      profile: {
        ...profile,
        shortInitials: profile.shortInitials.trim() || deriveInitials(profile.name.en || profile.name.ar) || 'Dr',
      },
    });
    setBusy(false);
    if (!result.ok) setError(result.error ?? 'تعذّر إنشاء الموقع.');
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] bg-clinical-grid px-4 py-8 text-slate-900 dark:bg-[#0B1312] dark:text-slate-100">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D5C53] to-[#083B35] font-display text-sm font-bold text-white ring-2 ring-[#C4A052]/35">
              DF
            </div>
            <div>
              <div className="text-sm font-extrabold">DentalisFolio</div>
              <div className="text-[11px] text-[#0D5C53] dark:text-emerald-400">خطوة أخيرة: بيانات موقعك</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="max-w-[220px] truncate">{user.email}</span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              خروج
            </button>
          </div>
        </header>

        <section className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-700 dark:bg-slate-900">
          <h1 className="text-lg font-extrabold">مرحباً بك! جهّز صفحتك المهنية في خطوة واحدة</h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            هذه البيانات تظهر على صفحتك العامة. بعد الحفظ ستربط حساب GitHub الخاص بك لتُفعَّل صفحتك تلقائياً.
            يمكنك تعديل كل شيء لاحقاً من لوحة التحكم.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1.4fr]">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                معرّف موقعك (يُستخدم في الإحصائيات وعزل بياناتك)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">@</span>
                <input
                  dir="ltr"
                  value={siteKey}
                  onChange={(e) => setSiteKey(normalizeSiteKeyInput(e.target.value))}
                  placeholder="dr-ahmed"
                  className={inputClass}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                رابط صفحتك نفسه سيأتي من اسم مستخدم GitHub الخاص بك (مثل <span dir="ltr" className="font-mono">username.github.io</span>).
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الاسم (عربي)</label>
                <input
                  value={profile.name.ar}
                  onChange={(e) => setLoc('name', 'ar', e.target.value)}
                  placeholder="د. أحمد علي"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Name (English)</label>
                <input
                  dir="ltr"
                  value={profile.name.en}
                  onChange={(e) => setLoc('name', 'en', e.target.value)}
                  placeholder="Dr. Ahmed Ali"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">المسمى المهني (عربي)</label>
                <input
                  value={profile.title.ar}
                  onChange={(e) => setLoc('title', 'ar', e.target.value)}
                  placeholder="طبيب أسنان عام"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Professional Title (English)</label>
                <input
                  dir="ltr"
                  value={profile.title.en}
                  onChange={(e) => setLoc('title', 'en', e.target.value)}
                  placeholder="General Dentist"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">رقم الهاتف / واتساب</label>
                <input
                  dir="ltr"
                  value={profile.phoneRaw}
                  onChange={(e) => {
                    setStr('phoneRaw', e.target.value);
                    setProfile((prev) => ({
                      ...prev,
                      phoneDisplay: prev.phoneDisplay || e.target.value,
                    }));
                  }}
                  placeholder="+201001234567"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">واتساب (أرقام فقط مع كود الدولة)</label>
                <input
                  dir="ltr"
                  value={profile.whatsappRaw}
                  onChange={(e) => setStr('whatsappRaw', e.target.value)}
                  placeholder="201001234567"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">البريد الإلكتروني</label>
                <input
                  dir="ltr"
                  type="email"
                  value={profile.email}
                  onChange={(e) => setStr('email', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">نص البحث في خرائط Google (اختياري)</label>
                <input
                  dir="ltr"
                  value={profile.clinicMapQuery}
                  onChange={(e) => setStr('clinicMapQuery', e.target.value)}
                  placeholder="Dental Clinic, Cairo"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0D5C53] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#09423C] disabled:opacity-60"
            >
              <Rocket className="h-4 w-4" />
              {busy ? 'جارٍ إنشاء موقعك…' : 'إنشاء موقعي والمتابعة'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
