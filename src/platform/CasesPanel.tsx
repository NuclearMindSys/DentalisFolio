import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Images,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { CaseGalleryImage, ClinicalCase, DentalSpecialty } from '../types';
import { specialtyLabels } from '../data/cases';
import { normalizeClinicalCase } from '../utils/caseSchema';
import { generateNextCaseId, prepareClinicalImage } from '../utils/storage';

interface CasesPanelProps {
  cases: ClinicalCase[];
  loaded: boolean;
  loading: boolean;
  loadError: string | null;
  canUse: boolean;
  saving: boolean;
  pagesUrl: string;
  onRetryLoad: () => void;
  onSave: (next: ClinicalCase[]) => Promise<{ ok: boolean; error?: string }>;
  onUploadImage: (path: string, blob: Blob) => Promise<void>;
  onOpenQr: (caseId: string) => void;
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0D5C53] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

function createEmptyCase(nextId: string): ClinicalCase {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    id: nextId,
    code: `CASE ${nextId}`,
    specialty: 'restorative',
    date: ym,
    toothRegion: '#11',
    visits: { ar: 'جلسة واحدة', en: 'Single Visit' },
    title: { ar: '', en: '' },
    subtitle: { ar: '', en: '' },
    chiefComplaint: { ar: '', en: '' },
    examination: { ar: '', en: '' },
    diagnosis: { ar: '', en: '' },
    treatmentPlan: { ar: '', en: '' },
    procedure: { ar: [''], en: [''] },
    outcome: { ar: '', en: '' },
    beforeImage: '',
    afterImage: '',
    schematicType: 'anterior_composite',
  };
}

function sanitizeNewId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

export function CasesPanel({
  cases,
  loaded,
  loading,
  loadError,
  canUse,
  saving,
  pagesUrl,
  onRetryLoad,
  onSave,
  onUploadImage,
  onOpenQr,
}: CasesPanelProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [draft, setDraft] = useState<ClinicalCase>(() => createEmptyCase('001'));
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(createEmptyCase('001')));
  const [isNewDraft, setIsNewDraft] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isDirty = JSON.stringify(draft) !== savedSnapshot;

  // When fresh cases arrive from GitHub (and nothing is being edited), reset the editor
  useEffect(() => {
    if (JSON.stringify(draft) !== savedSnapshot) return;
    const current = cases.find((c) => c.id === selectedId) ?? cases[0];
    if (current) {
      const copy = structuredClone(current);
      setSelectedId(current.id);
      setDraft(copy);
      setSavedSnapshot(JSON.stringify(copy));
      setIsNewDraft(false);
    } else {
      const fresh = createEmptyCase(generateNextCaseId(cases));
      setSelectedId(fresh.id);
      setDraft(fresh);
      setSavedSnapshot(JSON.stringify(fresh));
      setIsNewDraft(true);
    }
    setPreviews({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cases]);

  if (!canUse) {
    return (
      <div className="rounded-2xl border border-amber-300/70 bg-amber-50 p-5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100">
        اربط حساب GitHub الخاص بك أولًا (من تبويب «البداية») لتفعيل موقعك، ثم يمكنك إضافة الحالات ورفع صورها.
      </div>
    );
  }

  if (loading && !loaded) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 p-8 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        جارٍ تحميل حالاتك من موقعك…
      </div>
    );
  }

  if (loadError && !loaded) {
    return (
      <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-xs leading-relaxed text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
        <p className="font-semibold">{loadError}</p>
        <button
          type="button"
          onClick={onRetryLoad}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          إعادة المحاولة
        </button>
      </div>
    );
  }

  const confirmIfDirty = () =>
    !isDirty ||
    window.confirm('لديك تغييرات غير محفوظة في الحالة الحالية. هل تريد تجاهلها؟');

  const selectExisting = (item: ClinicalCase) => {
    if (!confirmIfDirty()) return;
    const copy = structuredClone(item);
    setSelectedId(item.id);
    setDraft(copy);
    setSavedSnapshot(JSON.stringify(copy));
    setIsNewDraft(false);
    setConfirmDeleteId(null);
    setPreviews({});
    setError(null);
  };

  const startNew = () => {
    if (!confirmIfDirty()) return;
    const fresh = createEmptyCase(generateNextCaseId(cases));
    setSelectedId(fresh.id);
    setDraft(fresh);
    setSavedSnapshot(JSON.stringify(fresh));
    setIsNewDraft(true);
    setConfirmDeleteId(null);
    setPreviews({});
    setError(null);
  };

  const handleSave = async () => {
    setError(null);
    const cleanId = isNewDraft ? sanitizeNewId(draft.id) || generateNextCaseId(cases) : draft.id;
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
      setError('معرّف الحالة يجب أن يحتوي أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط (بدون مسافات).');
      return;
    }
    if (isNewDraft && cases.some((c) => c.id === cleanId)) {
      setError(`المعرّف "${cleanId}" مستخدم بالفعل — اختر معرّفاً مختلفاً.`);
      return;
    }
    const normalized = normalizeClinicalCase({
      ...draft,
      id: cleanId,
      code: draft.code.trim() || `CASE ${cleanId.toUpperCase()}`,
      title: {
        ar: draft.title.ar.trim() || draft.title.en.trim() || `حالة سنية ${cleanId}`,
        en: draft.title.en.trim() || draft.title.ar.trim() || `Clinical Case ${cleanId}`,
      },
    });
    if (!normalized) {
      setError('تعذّر حفظ الحالة: البيانات غير مكتملة.');
      return;
    }
    const exists = !isNewDraft && cases.some((c) => c.id === normalized.id);
    const nextCases = exists
      ? cases.map((c) => (c.id === normalized.id ? normalized : c))
      : [normalized, ...cases];
    const result = await onSave(nextCases);
    if (!result.ok) {
      setError(result.error ?? 'تعذّر الحفظ.');
      return;
    }
    setSelectedId(normalized.id);
    setDraft(normalized);
    setSavedSnapshot(JSON.stringify(normalized));
    setIsNewDraft(false);
  };

  const handleDelete = async (idToDelete: string) => {
    setError(null);
    const result = await onSave(cases.filter((c) => c.id !== idToDelete));
    setConfirmDeleteId(null);
    if (!result.ok) setError(result.error ?? 'تعذّر الحذف.');
  };

  const handleImage = async (field: 'beforeImage' | 'afterImage', file?: File) => {
    if (!file) return;
    setError(null);
    setUploading(field);
    try {
      const prepared = await prepareClinicalImage(file);
      const caseId = sanitizeNewId(draft.id) || generateNextCaseId(cases);
      const path = `cases/${caseId}-${field === 'beforeImage' ? 'before' : 'after'}.jpg`;
      await onUploadImage(path, prepared.blob);
      setDraft((prev) => ({ ...prev, [field]: `./${path}` }));
      setPreviews((prev) => ({ ...prev, [`./${path}`]: prepared.dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر رفع الصورة.');
    } finally {
      setUploading(null);
    }
  };

  const handleGallery = async (file?: File) => {
    if (!file) return;
    setError(null);
    setUploading('gallery');
    try {
      const prepared = await prepareClinicalImage(file);
      const caseId = sanitizeNewId(draft.id) || generateNextCaseId(cases);
      const existing = draft.gallery ?? [];
      let index = existing.length + 1;
      while (existing.some((item) => item.image.includes(`stage-${index}.jpg`))) index += 1;
      const path = `cases/${caseId}-stage-${index}.jpg`;
      await onUploadImage(path, prepared.blob);
      setDraft((prev) => ({
        ...prev,
        gallery: [
          ...(prev.gallery ?? []),
          { image: `./${path}`, caption: { ar: '', en: '' } },
        ],
      }));
      setPreviews((prev) => ({ ...prev, [`./${path}`]: prepared.dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر رفع صورة المرحلة.');
    } finally {
      setUploading(null);
    }
  };

  const setLoc = (
    field: 'title' | 'subtitle' | 'visits' | 'chiefComplaint' | 'examination' | 'diagnosis' | 'treatmentPlan' | 'outcome',
    lang: 'ar' | 'en',
    value: string
  ) => setDraft((prev) => ({ ...prev, [field]: { ...prev[field], [lang]: value } }));

  const locText = (
    field: 'title' | 'subtitle' | 'visits' | 'chiefComplaint' | 'examination' | 'diagnosis' | 'treatmentPlan' | 'outcome',
    lang: 'ar' | 'en',
    label: string,
    rows = 0
  ) =>
    rows > 0 ? (
      <textarea
        rows={rows}
        dir={lang === 'en' ? 'ltr' : 'rtl'}
        value={draft[field][lang]}
        onChange={(e) => setLoc(field, lang, e.target.value)}
        placeholder={label}
        aria-label={label}
        className={inputClass}
      />
    ) : (
      <input
        dir={lang === 'en' ? 'ltr' : 'rtl'}
        value={draft[field][lang]}
        onChange={(e) => setLoc(field, lang, e.target.value)}
        placeholder={label}
        aria-label={label}
        className={inputClass}
      />
    );

  const imageSlot = (field: 'beforeImage' | 'afterImage', label: string) => {
    const stored = draft[field] ?? '';
    const previewSrc = previews[stored] || stored;
    return (
      <div className="space-y-1.5">
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 text-xs font-semibold text-slate-600 hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <ImagePlus className="h-4 w-4" />
          {uploading === field ? 'جارٍ الضغط والرفع…' : label}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleImage(field, file);
            }}
          />
        </label>
        {previewSrc && (
          <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <img src={previewSrc} alt={label} className="h-24 w-full object-cover" />
            <button
              type="button"
              onClick={() => setDraft((p) => ({ ...p, [field]: '' }))}
              className="absolute top-1.5 right-1.5 rounded-full bg-slate-950/75 p-1 text-white hover:bg-red-600"
              aria-label="إزالة الصورة"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
        <input
          dir="ltr"
          value={stored}
          onChange={(e) => setDraft((p) => ({ ...p, [field]: e.target.value }))}
          placeholder="./cases/001-before.jpg أو https://..."
          aria-label={`${label} — رابط الصورة`}
          className={inputClass}
        />
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {loadError && loaded && (
        <p className="rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100">
          {loadError}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Sidebar */}
        <aside className="space-y-2 lg:col-span-4">
          <button
            type="button"
            onClick={startNew}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D5C53] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#09423C]"
          >
            <Plus className="h-4 w-4" />
            إضافة حالة سنية جديدة
          </button>
          {cases.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 p-3 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
              لا توجد حالات بعد — ابدأ بإضافة أول حالة، وستظهر في موقعك بعد ~1–2 دقيقة من الحفظ.
            </p>
          )}
          {cases.map((item) => {
            const active = !isNewDraft && selectedId === item.id;
            const confirming = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 transition ${
                  active
                    ? 'border-[#0D5C53] bg-[#E6F4F1]/70 dark:border-emerald-400 dark:bg-emerald-950/40'
                    : 'border-slate-200/80 bg-white hover:border-[#0D5C53]/40 dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <button type="button" onClick={() => selectExisting(item)} className="block w-full text-start">
                  <span className="rounded-md bg-[#0D5C53]/12 px-2 py-0.5 text-[11px] font-bold text-[#0D5C53] dark:text-emerald-300">
                    {item.code}
                  </span>
                  <span className="mt-1.5 block line-clamp-1 text-xs font-bold text-slate-900 dark:text-white">
                    {item.title.ar || item.title.en}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                    {specialtyLabels[item.specialty].ar} • {item.toothRegion}
                  </span>
                </button>
                <div className="mt-2 flex items-center justify-end gap-1">
                  {confirming ? (
                    <>
                      <span className="me-1 text-[11px] font-bold text-red-600 dark:text-red-400">تأكيد الحذف؟</span>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={saving}
                        title="تأكيد الحذف"
                        aria-label="تأكيد الحذف"
                        className="rounded-lg bg-red-600 p-1 text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        title="إلغاء"
                        aria-label="إلغاء"
                        className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenQr(item.id)}
                        title="توليد باركود لهذه الحالة"
                        aria-label="توليد باركود لهذه الحالة"
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0D5C53] dark:hover:bg-slate-800"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        title="حذف الحالة"
                        aria-label="حذف الحالة"
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Editor */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isNewDraft ? 'حالة جديدة' : `تعديل ${draft.code}`}
              </h3>
              {isDirty && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  تغييرات غير محفوظة
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!isNewDraft && pagesUrl && (
                <button
                  type="button"
                  onClick={() => onOpenQr(draft.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  باركود SVG
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || uploading !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D5C53] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#09423C] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'جارٍ النشر…' : 'حفظ ونشر'}
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">معرّف الحالة (Case ID)</label>
              <input
                dir="ltr"
                value={draft.id}
                disabled={!isNewDraft}
                onChange={(e) =>
                  setDraft((p) => {
                    const id = sanitizeNewId(e.target.value);
                    return { ...p, id, code: `CASE ${id.toUpperCase()}` };
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">التخصص</label>
              <select
                value={draft.specialty}
                onChange={(e) => setDraft((p) => ({ ...p, specialty: e.target.value as DentalSpecialty }))}
                className={inputClass}
              >
                {(Object.keys(specialtyLabels) as DentalSpecialty[]).map((key) => (
                  <option key={key} value={key}>
                    {specialtyLabels[key].ar}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">السن / المنطقة</label>
              <input
                dir="ltr"
                value={draft.toothRegion}
                onChange={(e) => setDraft((p) => ({ ...p, toothRegion: e.target.value }))}
                placeholder="#11 - #21"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">التاريخ</label>
              <input
                dir="ltr"
                value={draft.date}
                onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
                placeholder="2026-12"
                className={inputClass}
              />
            </div>
          </div>
          <p className="-mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {isNewDraft
              ? 'المعرّف يُستخدم في رابط الحالة والباركود (أحرف إنجليزية وأرقام وشرطات) ولا يمكن تغييره بعد الحفظ.'
              : 'لا يمكن تغيير المعرّف لأنه مرتبط بالباركود المطبوع.'}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">عنوان الحالة (عربي)</label>
              {locText('title', 'ar', 'عنوان الحالة')}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Case Title (English)</label>
              {locText('title', 'en', 'Case title')}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">وصف مختصر (عربي)</label>
              {locText('subtitle', 'ar', 'وصف مختصر')}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Short Subtitle (English)</label>
              {locText('subtitle', 'en', 'Short subtitle')}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">مدة العلاج / الجلسات (عربي)</label>
              {locText('visits', 'ar', 'جلسة واحدة')}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Visits (English)</label>
              {locText('visits', 'en', 'Single Visit')}
            </div>
          </div>

          {/* Before / After images */}
          <div className="rounded-2xl border border-emerald-900/10 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="mb-1 text-xs font-bold text-slate-800 dark:text-slate-200">
              صور قبل وبعد العلاج (تُضغط ويُزال EXIF، وتُرفع إلى مستودع GitHub الخاص بك)
            </div>
            <p className="mb-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              بدون صور تظهر الرسوم التوضيحية الافتراضية تلقائياً. الأسماء: <span dir="ltr" className="font-mono">cases/&lt;id&gt;-before.jpg</span> و<span dir="ltr" className="font-mono">-after.jpg</span>.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {imageSlot('beforeImage', 'صورة قبل العلاج (Before)')}
              {imageSlot('afterImage', 'صورة بعد العلاج (After)')}
            </div>
          </div>

          {/* Gallery */}
          <div className="rounded-2xl border border-emerald-900/10 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Images className="h-4 w-4 text-[#0D5C53] dark:text-emerald-400" />
                معرض مراحل العلاج (اختياري)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <ImagePlus className="h-3.5 w-3.5" />
                {uploading === 'gallery' ? 'جارٍ الرفع…' : '+ إضافة مرحلة'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploading !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handleGallery(file);
                  }}
                />
              </label>
            </div>
            {(draft.gallery ?? []).length === 0 ? (
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                أضف صور مراحل العلاج (تحضير، تجربة، تشطيب...) وستظهر في صفحة الحالة كمعرض قابل للتكبير مع وصف لكل مرحلة.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(draft.gallery ?? []).map((item, index, list) => {
                  const previewSrc = previews[item.image] || item.image;
                  const updateItem = (patch: Partial<CaseGalleryImage>) =>
                    setDraft((prev) => {
                      const next = [...(prev.gallery ?? [])];
                      next[index] = { ...next[index], ...patch };
                      return { ...prev, gallery: next };
                    });
                  const moveItem = (direction: -1 | 1) =>
                    setDraft((prev) => {
                      const next = [...(prev.gallery ?? [])];
                      const target = index + direction;
                      if (target < 0 || target >= next.length) return prev;
                      [next[index], next[target]] = [next[target], next[index]];
                      return { ...prev, gallery: next };
                    });
                  const removeItem = () =>
                    setDraft((prev) => {
                      const next = (prev.gallery ?? []).filter((_, i) => i !== index);
                      return { ...prev, gallery: next.length > 0 ? next : undefined };
                    });
                  return (
                    <div key={index} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <img src={previewSrc} alt={item.caption.ar || `مرحلة ${index + 1}`} className="h-20 w-24 shrink-0 rounded-lg object-cover" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="grid gap-1.5 sm:grid-cols-2">
                          <input
                            value={item.caption.ar}
                            onChange={(e) => updateItem({ caption: { ...item.caption, ar: e.target.value } })}
                            placeholder="وصف المرحلة (عربي)"
                            aria-label={`وصف المرحلة ${index + 1} (عربي)`}
                            className={inputClass}
                          />
                          <input
                            dir="ltr"
                            value={item.caption.en}
                            onChange={(e) => updateItem({ caption: { ...item.caption, en: e.target.value } })}
                            placeholder="Caption (English)"
                            aria-label={`وصف المرحلة ${index + 1} (إنجليزي)`}
                            className={inputClass}
                          />
                        </div>
                        <input
                          dir="ltr"
                          value={item.image}
                          onChange={(e) => updateItem({ image: e.target.value })}
                          aria-label={`رابط صورة المرحلة ${index + 1}`}
                          className={inputClass}
                        />
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => moveItem(-1)}
                          disabled={index === 0}
                          title="تحريك لأعلى"
                          aria-label="تحريك لأعلى"
                          className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(1)}
                          disabled={index === list.length - 1}
                          title="تحريك لأسفل"
                          aria-label="تحريك لأسفل"
                          className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={removeItem}
                          title="حذف المرحلة"
                          aria-label="حذف المرحلة"
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clinical details */}
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ['chiefComplaint', 'الشكوى الرئيسية (عربي)', 'Chief Complaint (English)', 'الشكوى الرئيسية', 'Chief complaint'],
                ['examination', 'الفحص السريري والشعاعي (عربي)', 'Clinical Examination (English)', 'الفحص السريري', 'Clinical examination'],
                ['diagnosis', 'التشخيص (عربي)', 'Diagnosis (English)', 'التشخيص', 'Diagnosis'],
                ['treatmentPlan', 'الخطة العلاجية (عربي)', 'Treatment Plan (English)', 'الخطة العلاجية', 'Treatment plan'],
                ['outcome', 'النتيجة النهائية (عربي)', 'Final Outcome (English)', 'النتيجة النهائية', 'Final outcome'],
              ] as const
            ).map(([field, arLabel, enLabel, arPh, enPh]) => (
              <div key={field} className="contents">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">{arLabel}</label>
                  {locText(field, 'ar', arPh, 2)}
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">{enLabel}</label>
                  {locText(field, 'en', enPh, 2)}
                </div>
              </div>
            ))}

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">خطوات الإجراء — سطر لكل خطوة (عربي)</label>
              <textarea
                rows={4}
                value={draft.procedure.ar.join('\n')}
                onChange={(e) => setDraft((p) => ({ ...p, procedure: { ...p.procedure, ar: e.target.value.split('\n') } }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Procedure Steps — 1 per line (English)</label>
              <textarea
                dir="ltr"
                rows={4}
                value={draft.procedure.en.join('\n')}
                onChange={(e) => setDraft((p) => ({ ...p, procedure: { ...p.procedure, en: e.target.value.split('\n') } }))}
                className={inputClass}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
