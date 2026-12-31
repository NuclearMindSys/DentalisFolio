import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Images,
  QrCode,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import type { ClinicalCase, Lang } from '../types';
import { specialtyLabels } from '../data/cases';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface CaseSpotlightProps {
  clinicalCase: ClinicalCase;
  lang: Lang;
  isFromDirectLink: boolean;
  caseUrl: string;
  onOpenQr: (caseId: string) => void;
  onPrev: () => void;
  onNext: () => void;
}

export function CaseSpotlight({
  clinicalCase,
  lang,
  isFromDirectLink,
  caseUrl,
  onOpenQr,
  onPrev,
  onNext,
}: CaseSpotlightProps) {
  const [copied, setCopied] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const gallery = clinicalCase.gallery ?? [];

  // Close the lightbox when switching cases
  useEffect(() => {
    setLightboxIndex(null);
  }, [clinicalCase.id]);

  // Keyboard controls for the gallery lightbox
  useEffect(() => {
    if (lightboxIndex === null || gallery.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev === null ? null : (prev - 1 + gallery.length) % gallery.length));
      } else if (event.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % gallery.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, gallery.length]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(caseUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const t = {
    activeTag: isFromDirectLink
      ? lang === 'ar'
        ? 'الحالة المرتبطة بالباركود'
        : 'Scanned QR Case'
      : lang === 'ar'
        ? 'الحالة السريرية المعروضة'
        : 'Featured Clinical Case',
    tooth: lang === 'ar' ? 'السن / المنطقة' : 'Tooth / Region',
    visits: lang === 'ar' ? 'مدة العلاج' : 'Visits',
    chiefComplaint: lang === 'ar' ? 'الشكوى الرئيسية' : 'Chief Complaint',
    examination: lang === 'ar' ? 'الفحص السريري والشعاعي' : 'Clinical Examination',
    diagnosis: lang === 'ar' ? 'التشخيص' : 'Diagnosis',
    treatmentPlan: lang === 'ar' ? 'الخطة العلاجية' : 'Treatment Plan',
    procedure: lang === 'ar' ? 'خطوات الإجراء السريري' : 'Clinical Procedure',
    outcome: lang === 'ar' ? 'النتيجة النهائية' : 'Final Outcome',
    gallery: lang === 'ar' ? 'مراحل العلاج' : 'Treatment Stages',
    stage: lang === 'ar' ? 'مرحلة' : 'Stage',
    copyLink: lang === 'ar' ? 'نسخ رابط الحالة' : 'Copy Case Link',
    copied: lang === 'ar' ? 'تم النسخ' : 'Copied',
    caseQr: lang === 'ar' ? 'باركود هذه الحالة (SVG)' : 'Case Poster QR (SVG)',
  };

  return (
    <section
      id="case-spotlight"
      className="overflow-hidden rounded-3xl border border-emerald-900/10 bg-white shadow-sm dark:border-emerald-400/15 dark:bg-[#111C1B]"
    >
      {/* Top clinical banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-[#0D5C53]/8 via-transparent to-[#C4A052]/10 px-5 py-3.5 dark:border-slate-800/80 dark:from-[#0D5C53]/25">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D5C53] px-3 py-1 text-xs font-bold tracking-wide text-white">
            <Sparkles className="h-3.5 w-3.5" />
            {clinicalCase.code}
          </span>
          <span className="rounded-full bg-[#E6F4F1] px-2.5 py-1 text-xs font-semibold text-[#0D5C53] dark:bg-emerald-950/70 dark:text-emerald-300">
            {specialtyLabels[clinicalCase.specialty][lang]}
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.activeTag}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous case"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {lang === 'ar' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next case"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {lang === 'ar' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        {/* Title & Clinical Metadata */}
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold leading-snug text-slate-900 sm:text-2xl dark:text-white">
            {clinicalCase.title[lang]}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {clinicalCase.subtitle[lang]}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
              <Stethoscope className="h-3.5 w-3.5 text-[#0D5C53] dark:text-emerald-400" />
              {t.tooth}: <strong dir="ltr">{clinicalCase.toothRegion}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
              <ClipboardList className="h-3.5 w-3.5 text-[#C4A052]" />
              {t.visits}: <strong>{clinicalCase.visits[lang]}</strong>
            </span>
          </div>
        </div>

        {/* Interactive Before / After Visual */}
        <BeforeAfterSlider clinicalCase={clinicalCase} lang={lang} />

        {/* Optional multi-step treatment gallery */}
        {gallery.length > 0 && (
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/40">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-400">
              <Images className="h-3.5 w-3.5" />
              {t.gallery}
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {gallery.map((item, index) => {
                const caption = item.caption[lang] || `${t.stage} ${index + 1}`;
                return (
                  <button
                    key={`${item.image}-${index}`}
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-start transition hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900"
                  >
                    <img
                      src={item.image}
                      alt={caption}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                    <span className="block px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span className="me-1 text-[11px] font-bold text-[#0D5C53] dark:text-emerald-400">
                        {index + 1}.
                      </span>
                      {caption}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Structured Clinical Protocol Cards */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-400">
              {t.chiefComplaint}
            </h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {clinicalCase.chiefComplaint[lang]}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-400">
              {t.examination}
            </h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {clinicalCase.examination[lang]}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-400">
              {t.diagnosis}
            </h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {clinicalCase.diagnosis[lang]}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-400">
              {t.treatmentPlan}
            </h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {clinicalCase.treatmentPlan[lang]}
            </p>
          </div>
        </div>

        {/* Clinical Procedure Steps */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-400">
            {t.procedure}
          </h3>
          <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            {clinicalCase.procedure[lang].map((step, index) => (
              <li key={index} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0D5C53]/12 text-[11px] font-bold text-[#0D5C53] dark:bg-emerald-500/20 dark:text-emerald-300">
                  {index + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Clinical Outcome Highlight */}
        <div className="rounded-2xl border border-[#0D5C53]/20 bg-[#E6F4F1]/65 p-4 dark:border-emerald-500/25 dark:bg-emerald-950/35">
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-[#0D5C53] dark:text-emerald-300">
            {t.outcome}
          </h3>
          <p className="text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
            {clinicalCase.outcome[lang]}
          </p>
        </div>

        {/* Footer actions for this specific case */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onOpenQr(clinicalCase.id)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D5C53] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#09423C]"
          >
            <QrCode className="h-4 w-4" />
            {t.caseQr}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-[#0D5C53] hover:text-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? t.copied : t.copyLink}
          </button>
        </div>
      </div>

      {/* Gallery lightbox */}
      {lightboxIndex !== null && gallery[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t.gallery}
          onClick={() => setLightboxIndex(null)}
        >
          <div className="relative w-full max-w-3xl" onClick={(event) => event.stopPropagation()}>
            <img
              src={gallery[lightboxIndex].image}
              alt={gallery[lightboxIndex].caption[lang] || `${t.stage} ${lightboxIndex + 1}`}
              className="max-h-[75vh] w-full rounded-2xl bg-slate-900 object-contain"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-white">
              <p className="text-sm font-semibold">
                {gallery[lightboxIndex].caption[lang] || `${t.stage} ${lightboxIndex + 1}`}
              </p>
              {gallery.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null ? null : (prev - 1 + gallery.length) % gallery.length
                      )
                    }
                    aria-label="Previous stage"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span dir="ltr" className="text-xs font-semibold text-slate-300">
                    {lightboxIndex + 1} / {gallery.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null ? null : (prev + 1) % gallery.length
                      )
                    }
                    aria-label="Next stage"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close"
              className="absolute -top-3 -end-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
