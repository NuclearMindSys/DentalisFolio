import { useEffect, useState } from 'react';
import { ImagePlus, Save } from 'lucide-react';
import type { DoctorProfile, LocalizedText, SocialLink } from '../types';
import { deriveInitials } from '../utils/profileSchema';

interface ProfilePanelProps {
  profile: DoctorProfile;
  pagesUrl: string;
  saving: boolean;
  uploadingPhoto: boolean;
  onSave: (next: DoctorProfile) => Promise<{ ok: boolean; error?: string }>;
  onUploadPhoto: (file: File) => Promise<void>;
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0D5C53] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

const SOCIAL_META: Array<{ id: SocialLink['id']; label: LocalizedText }> = [
  { id: 'instagram', label: { ar: 'إنستغرام', en: 'Instagram' } },
  { id: 'facebook', label: { ar: 'فيسبوك', en: 'Facebook' } },
  { id: 'linkedin', label: { ar: 'لينكدإن', en: 'LinkedIn' } },
  { id: 'youtube', label: { ar: 'يوتيوب', en: 'YouTube' } },
  { id: 'tiktok', label: { ar: 'تيك توك', en: 'TikTok' } },
];

type LocalizedField = 'name' | 'title' | 'tagline' | 'bio' | 'clinicName' | 'clinicAddress';
type StringField =
  | 'shortInitials'
  | 'phoneDisplay'
  | 'phoneRaw'
  | 'whatsappRaw'
  | 'email'
  | 'clinicMapQuery'
  | 'clinicMapUrl'
  | 'photoUrl'
  | 'cvUrl'
  | 'bookingUrl';

export function ProfilePanel({
  profile,
  pagesUrl,
  saving,
  uploadingPhoto,
  onSave,
  onUploadPhoto,
}: ProfilePanelProps) {
  const [draft, setDraft] = useState<DoctorProfile>(profile);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const setStr = (field: StringField, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const setLoc = (field: LocalizedField, lang: 'ar' | 'en', value: string) => {
    setDraft((prev) => ({ ...prev, [field]: { ...prev[field], [lang]: value } }));
  };

  const toggleSocial = (id: SocialLink['id'], label: LocalizedText, enabled: boolean) => {
    setDraft((prev) => {
      if (enabled) {
        if (prev.socials.some((item) => item.id === id)) return prev;
        return { ...prev, socials: [...prev.socials, { id, label, handle: '', href: '' }] };
      }
      return { ...prev, socials: prev.socials.filter((item) => item.id !== id) };
    });
  };

  const patchSocial = (id: SocialLink['id'], label: LocalizedText, patch: { handle?: string; href?: string }) => {
    setDraft((prev) => ({
      ...prev,
      socials: prev.socials.map((item) =>
        item.id === id ? { ...item, ...patch, label } : item
      ),
    }));
  };

  const effectiveBase = pagesUrl || draft.defaultBaseUrl;
  const normalizedDraft: DoctorProfile = {
    ...draft,
    shortInitials: draft.shortInitials.trim() || deriveInitials(draft.name.en) || 'Dr',
    defaultBaseUrl: effectiveBase,
  };
  const dirty = JSON.stringify(normalizedDraft) !== JSON.stringify(profile);

  const handleSave = async () => {
    setError(null);
    if (!normalizedDraft.name.ar.trim() && !normalizedDraft.name.en.trim()) {
      setError('أدخل اسم الطبيب (عربي أو إنجليزي) على الأقل.');
      return;
    }
    const result = await onSave(normalizedDraft);
    if (!result.ok) setError(result.error ?? 'تعذّر الحفظ.');
  };

  const locInput = (field: LocalizedField, lang: 'ar' | 'en', label: string, multiline = false) =>
    multiline ? (
      <textarea
        rows={3}
        dir={lang === 'en' ? 'ltr' : 'rtl'}
        value={draft[field][lang]}
        onChange={(e) => setLoc(field, lang, e.target.value)}
        placeholder={label}
        className={inputClass}
      />
    ) : (
      <input
        dir={lang === 'en' ? 'ltr' : 'rtl'}
        value={draft[field][lang]}
        onChange={(e) => setLoc(field, lang, e.target.value)}
        placeholder={label}
        className={inputClass}
      />
    );

  const strInput = (field: StringField, label: string, ltr = true, placeholder = '') => (
    <input
      dir={ltr ? 'ltr' : 'rtl'}
      value={draft[field] ?? ''}
      onChange={(e) => setStr(field, e.target.value)}
      placeholder={placeholder || label}
      aria-label={label}
      className={inputClass}
    />
  );

  return (
    <div className="space-y-5">
      {/* Identity */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">الهوية المهنية</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الاسم (عربي)</label>
            {locInput('name', 'ar', 'د. محمد رمضان')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Name (English)</label>
            {locInput('name', 'en', 'Dr. Mohamed Ramadan')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">المسمى المهني (عربي)</label>
            {locInput('title', 'ar', 'طبيب أسنان عام | معرض الحالات السريرية')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Professional Title (English)</label>
            {locInput('title', 'en', 'General Dentist | Clinical Cases Portfolio')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">نبذة (عربي)</label>
            {locInput('bio', 'ar', 'نبذة مختصرة عن الطبيب واهتماماته', true)}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Bio (English)</label>
            {locInput('bio', 'en', 'Short professional bio', true)}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الشعار النصي (عربي)</label>
            {locInput('tagline', 'ar', 'اختياري')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Tagline (English)</label>
            {locInput('tagline', 'en', 'Optional')}
          </div>
        </div>

        {/* Photo */}
        <div className="mt-4 grid items-start gap-3 sm:grid-cols-[auto_1fr_1fr]">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
            {draft.photoUrl ? (
              <img src={draft.photoUrl} alt={draft.name.ar || draft.name.en} className="h-full w-full object-cover" />
            ) : (
              <span className="font-display text-xl font-bold text-[#0D5C53] dark:text-emerald-300">
                {deriveInitials(draft.name.en || draft.name.ar) || 'Dr'}
              </span>
            )}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الصورة الشخصية</label>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <ImagePlus className="h-4 w-4" />
              {uploadingPhoto ? 'جارٍ الرفع والضغط…' : 'رفع صورة (تُضغط ويُزال EXIF)'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void onUploadPhoto(file);
                }}
              />
            </label>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              تُرفع كملف <span dir="ltr" className="font-mono">profile.jpg</span> إلى مستودعك الخاص.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">أو رابط الصورة / المونوجرام</label>
            {strInput('photoUrl', 'رابط الصورة', true, './profile.jpg أو https://...')}
            <div className="mt-1.5">{strInput('shortInitials', 'المونوجرام (حرفان)', true, deriveInitials(draft.name.en || draft.name.ar) || 'Dr')}</div>
          </div>
        </div>
      </section>

      {/* Contact */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">بيانات التواصل</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الهاتف (للعرض)</label>
            {strInput('phoneDisplay', 'رقم الهاتف للعرض', true, '+20 100 123 4567')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الهاتف (رابط الاتصال)</label>
            {strInput('phoneRaw', 'رقم الهاتف للاتصال', true, '+201001234567')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">واتساب (أرقام فقط مع كود الدولة)</label>
            {strInput('whatsappRaw', 'رقم واتساب', true, '201001234567')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">البريد الإلكتروني</label>
            {strInput('email', 'البريد الإلكتروني', true, 'dr@example.com')}
          </div>
        </div>
      </section>

      {/* Clinic & links */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">العيادة والروابط</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">اسم العيادة (عربي)</label>
            {locInput('clinicName', 'ar', 'اسم العيادة')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Clinic Name (English)</label>
            {locInput('clinicName', 'en', 'Clinic name')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">عنوان العيادة (عربي)</label>
            {locInput('clinicAddress', 'ar', 'العنوان')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Clinic Address (English)</label>
            {locInput('clinicAddress', 'en', 'Address')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">نص البحث في خرائط Google</label>
            {strInput('clinicMapQuery', 'نص البحث في خرائط Google', true, 'Dental Clinic, Cairo')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">رابط خريطة مخصص (اختياري)</label>
            {strInput('clinicMapUrl', 'رابط خريطة مخصص', true, 'https://maps.app.goo.gl/...')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">السيرة الذاتية CV (اختياري)</label>
            {strInput('cvUrl', 'رابط السيرة الذاتية', true, './cv.pdf أو https://...')}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">رابط حجز المواعيد (اختياري)</label>
            {strInput('bookingUrl', 'رابط حجز المواعيد', true, 'https://booking.example/?src=dentalisfolio')}
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">الرابط الأساسي للموقع (يُضبط تلقائياً من موقعك على GitHub)</label>
            <input
              dir="ltr"
              readOnly
              value={effectiveBase || 'سيُضبط بعد ربط GitHub'}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      {/* Socials */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">حسابات التواصل</h3>
        <div className="space-y-2.5">
          {SOCIAL_META.map((meta) => {
            const existing = draft.socials.find((item) => item.id === meta.id);
            const enabled = Boolean(existing);
            return (
              <div key={meta.id} className="grid items-center gap-2 sm:grid-cols-[130px_1fr_1fr]">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => toggleSocial(meta.id, meta.label, e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0D5C53]"
                  />
                  {meta.label.ar}
                </label>
                <input
                  dir="ltr"
                  disabled={!enabled}
                  value={existing?.handle ?? ''}
                  onChange={(e) => existing && patchSocial(meta.id, meta.label, { handle: e.target.value })}
                  placeholder="الحساب / @handle"
                  aria-label={`${meta.label.ar} — الحساب`}
                  className={inputClass}
                />
                <input
                  dir="ltr"
                  disabled={!enabled}
                  value={existing?.href ?? ''}
                  onChange={(e) => existing && patchSocial(meta.id, meta.label, { href: e.target.value })}
                  placeholder="https://..."
                  aria-label={`${meta.label.ar} — الرابط`}
                  className={inputClass}
                />
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          أدخل رابط الحساب الكامل (مثل https://instagram.com/dr.example) واسم الحساب للعرض. الحسابات غير المفعلة لا تظهر في صفحتك.
        </p>
      </section>

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {dirty ? 'لديك تغييرات غير محفوظة.' : 'كل التغييرات محفوظة.'}
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || uploadingPhoto || !dirty}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D5C53] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#09423C] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'جارٍ الحفظ والنشر…' : 'حفظ ونشر التغييرات'}
        </button>
      </div>
    </div>
  );
}
