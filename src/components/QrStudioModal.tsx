import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ImageDown,
  Loader2,
  QrCode,
  X,
} from 'lucide-react';
import type { ClinicalCase, DoctorProfile, Lang } from '../types';
import {
  downloadPngFromSvg,
  downloadSvgFile,
  generatePosterQrSvg,
  type QrCenterLogo,
  type QrDotStyle,
  type QrFrameStyle,
  type QrThemeId,
} from '../utils/qrSvg';
import { verifyQrSvgScannable } from '../utils/qrScanCheck';
import { buildQrTargetUrl, isPrintableBaseUrl } from '../utils/publicUrl';

interface QrStudioModalProps {
  isOpen: boolean;
  initialTarget: string; // 'profile' | case.id | custom case id
  /** Optional base URL prefill (deep link: #/qr-studio?case=001&base=https://...) */
  initialBaseUrl?: string;
  cases: ClinicalCase[];
  profile: DoctorProfile;
  lang: Lang;
  onClose: () => void;
}

interface ScanCheckState {
  status: 'idle' | 'checking' | 'ok' | 'failed';
  reason?: string;
}

export function QrStudioModal({
  isOpen,
  initialTarget,
  initialBaseUrl,
  cases,
  profile,
  lang,
  onClose,
}: QrStudioModalProps) {
  const defaultOrigin =
    profile.defaultBaseUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/\/$/, '')}`
      : '');

  // Deep links may target a case that is not in the local list (e.g. published
  // from an external app) — treat any unknown id as a custom case target.
  const initialIsProfile = initialTarget === 'profile';
  const initialIsKnownCase = cases.some((c) => c.id === initialTarget);
  const initialUsesCustom = !initialIsProfile && !initialIsKnownCase;

  const [target, setTarget] = useState<string>(
    initialUsesCustom ? 'custom' : initialTarget
  );
  const [customCaseId, setCustomCaseId] = useState<string>(
    initialUsesCustom ? initialTarget : '004'
  );
  const [baseUrl, setBaseUrl] = useState<string>(initialBaseUrl || defaultOrigin);
  const [theme, setTheme] = useState<QrThemeId>('medical_teal');
  const [dotStyle, setDotStyle] = useState<QrDotStyle>('rounded');
  const [centerLogo, setCenterLogo] = useState<QrCenterLogo>('tooth');
  const [frameStyle, setFrameStyle] = useState<QrFrameStyle>('poster_badge');
  const [ctaText, setCtaText] = useState<string>(
    lang === 'ar' ? 'امسح لعرض الحالة والتواصل' : 'Scan for Case Details & Contact'
  );
  const [previewSurface, setPreviewSurface] = useState<'light' | 'dark'>('light');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [scanCheck, setScanCheck] = useState<ScanCheckState>({ status: 'idle' });

  // Escape to close + lock background scroll while the modal is open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const baseValid = isPrintableBaseUrl(cleanBase);
  const resolvedCaseId = target === 'custom' ? customCaseId.trim() || '004' : target;

  // When the base URL is missing/local we still render a preview with a clearly
  // fake placeholder, but downloading is blocked so no localhost QR reaches print.
  // QR links include a `?src=qr-...` tag so analytics can attribute poster scans.
  const effectiveBase = baseValid ? cleanBase : 'https://example.invalid';
  const targetUrl = buildQrTargetUrl(
    effectiveBase,
    target === 'profile' ? 'profile' : 'case',
    resolvedCaseId
  );

  const badgeTag =
    target === 'profile'
      ? lang === 'ar'
        ? 'بطاقة رقمية'
        : 'DIGITAL CARD'
      : lang === 'ar'
        ? `حالة ${resolvedCaseId}`
        : `CASE ${resolvedCaseId.toUpperCase()}`;

  const svgString = useMemo(
    () =>
      generatePosterQrSvg({
        url: targetUrl,
        theme,
        dotStyle,
        centerLogo,
        frameStyle,
        badgeTag,
        doctorName: profile.name[lang],
        doctorSubtitle: profile.title[lang],
        ctaText: ctaText.trim() || (lang === 'ar' ? 'امسح للتواصل' : 'Scan to Connect'),
        monogram: profile.shortInitials,
      }),
    [targetUrl, theme, dotStyle, centerLogo, frameStyle, badgeTag, profile, ctaText, lang]
  );

  // Automatic scannability verification (rasterize SVG → decode with jsQR)
  useEffect(() => {
    if (!isOpen || !baseValid) {
      setScanCheck({ status: 'idle' });
      return;
    }
    let cancelled = false;
    setScanCheck({ status: 'checking' });
    const timer = window.setTimeout(async () => {
      const result = await verifyQrSvgScannable(svgString, targetUrl, 520);
      if (cancelled) return;
      setScanCheck(
        result.ok ? { status: 'ok' } : { status: 'failed', reason: result.reason ?? 'error' }
      );
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, baseValid, svgString, targetUrl]);

  if (!isOpen) return null;

  const fileSlug =
    target === 'profile'
      ? `DentalisFolio-Profile-QR-${theme}`
      : `DentalisFolio-Case-${resolvedCaseId}-QR-${theme}`;

  // Verified failures block export; "could not verify" (browser limitation) does not.
  const scanBlocked =
    scanCheck.status === 'failed' &&
    (scanCheck.reason === 'not-detected' || scanCheck.reason === 'mismatch');
  const canDownload = baseValid && !scanBlocked;

  const handleCopyUrl = async () => {
    if (!baseValid) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // ignore
    }
  };

  const optionButton = (active: boolean) =>
    `rounded-xl border px-2 py-2 text-xs font-semibold transition ${
      active
        ? 'border-[#0D5C53] bg-[#E6F4F1] text-[#0D5C53] dark:bg-emerald-950/70 dark:text-emerald-300'
        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
    }`;

  const targetButton = (active: boolean) =>
    `rounded-xl border px-3 py-2 text-xs font-semibold transition ${
      active
        ? 'border-[#0D5C53] bg-[#0D5C53] text-white'
        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0D5C53] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-studio-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#101A19]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D5C53] text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 id="qr-studio-title" className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'استوديو الباركود للبوسترات (SVG / PNG)' : 'Poster QR Studio (Print-Ready SVG)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'تصحيح أخطاء عالٍ (ECC Level H) مع فحص تلقائي لقابلية المسح قبل الطباعة'
                  : 'Error Correction Level H + automatic scannability check before printing'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-6 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-7">
            {/* Target Case */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'الوجهة المرتبطة بالباركود' : 'QR Target Destination'}
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTarget('profile')}
                  className={targetButton(target === 'profile')}
                >
                  {lang === 'ar' ? 'الصفحة الرئيسية' : 'Main Profile'}
                </button>
                {cases.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setTarget(c.id)}
                    className={targetButton(target === c.id)}
                  >
                    {c.code}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTarget('custom')}
                  className={targetButton(target === 'custom')}
                >
                  {lang === 'ar' ? '+ رقم حالة مخصص' : '+ Custom Case ID'}
                </button>
              </div>
              {target === 'custom' && (
                <input
                  type="text"
                  dir="ltr"
                  value={customCaseId}
                  onChange={(e) => setCustomCaseId(e.target.value)}
                  placeholder="004"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0D5C53] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
            </div>

            {/* Base URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {lang === 'ar'
                  ? 'الرابط الأساسي للموقع (رابط GitHub Pages أو نطاقك الخاص)'
                  : 'Website Base URL (GitHub Pages or Custom Domain)'}
              </label>
              <input
                type="url"
                dir="ltr"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://yourname.github.io/DentalisFolio"
                aria-invalid={!baseValid}
                className={`w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-white ${
                  baseValid
                    ? 'border-slate-200 focus:border-[#0D5C53] dark:border-slate-700'
                    : 'border-red-400 focus:border-red-500 dark:border-red-500'
                }`}
              />
              {!baseValid ? (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'أدخل رابط موقعك المنشور (يبدأ بـ https:// وليس localhost). الباركود المطبوع لا يمكن تغييره لاحقًا، لذا لا يمكن التنزيل قبل ضبط الرابط الصحيح.'
                      : 'Enter your published site URL (https://, not localhost). A printed QR cannot be changed later, so downloads are locked until the URL is valid.'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900/80 dark:text-slate-300">
                  <span dir="ltr" className="truncate font-mono">
                    {targetUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0D5C53] hover:underline dark:text-emerald-400"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUrl ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}
                  </button>
                </div>
              )}
            </div>

            {/* Theme & Frame */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'الهوية اللونية' : 'Color Identity'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['medical_teal', lang === 'ar' ? 'أخضر طبي' : 'Medical Teal'],
                      ['luxury_gold', lang === 'ar' ? 'أسود وذهبي' : 'Luxury Gold'],
                      ['classic_noir', lang === 'ar' ? 'كلاسيكي' : 'Monochrome'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTheme(id)}
                      className={optionButton(theme === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'نمط الإطار للبوستر' : 'Poster Frame Layout'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['poster_badge', lang === 'ar' ? 'توقيع كامل' : 'Full Card'],
                      ['compact_badge', lang === 'ar' ? 'زاوية مدمجة' : 'Compact'],
                      ['qr_only', lang === 'ar' ? 'باركود فقط' : 'QR Only'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFrameStyle(id)}
                      className={optionButton(frameStyle === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Dot Style & Center Emblem */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'شكل النقاط' : 'Module Style'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['rounded', lang === 'ar' ? 'حديث دائري' : 'Rounded'],
                      ['classic', lang === 'ar' ? 'مربع كلاسيكي' : 'Classic'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDotStyle(id)}
                      className={optionButton(dotStyle === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'الشعار في المنتصف' : 'Center Emblem'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['tooth', lang === 'ar' ? 'شعار سن' : 'Tooth'],
                      ['monogram', profile.shortInitials],
                      ['none', lang === 'ar' ? 'بدون' : 'None'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCenterLogo(id)}
                      className={optionButton(centerLogo === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Call to Action text */}
            {frameStyle !== 'qr_only' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'عبارة الدعوة للمسح (أسفل الباركود)' : 'Call-to-Action Label'}
                </label>
                <input
                  type="text"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0D5C53] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            )}

            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
              {lang === 'ar'
                ? 'للطباعة: اجعل عرض الباركود 3–4 سم على الأقل (الحد الأدنى 2.5 سم)، وحافظ على المنطقة البيضاء المحيطة به، واختبره بهاتفك بعد تصدير البوستر.'
                : 'For print: keep the QR at least 2.5 cm wide (3–4 cm recommended), preserve the white quiet zone around it, and test-scan the exported poster with your phone.'}
            </p>
          </div>

          {/* Live SVG Preview + Export */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'معاينة مباشرة للطباعة' : 'Live Print Preview'}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setPreviewSurface('light')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      previewSurface === 'light'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-500'
                    }`}
                  >
                    {lang === 'ar' ? 'بوستر فاتح' : 'Light Poster'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSurface('dark')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      previewSurface === 'dark'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-500'
                    }`}
                  >
                    {lang === 'ar' ? 'بوستر داكن' : 'Dark Poster'}
                  </button>
                </div>
              </div>

              <div
                className={`flex min-h-[340px] items-center justify-center rounded-2xl border p-5 transition ${
                  previewSurface === 'dark'
                    ? 'border-slate-800 bg-slate-950'
                    : 'border-slate-200 bg-[#EEF3F1]'
                }`}
              >
                <div
                  className="w-full max-w-[260px] drop-shadow-lg [&>svg]:h-auto [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: svgString }}
                />
              </div>

              {/* Automatic scannability check */}
              {baseValid && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold ${
                    scanCheck.status === 'ok'
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : scanCheck.status === 'failed' && scanBlocked
                        ? 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200'
                        : scanCheck.status === 'failed'
                          ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-900/70 dark:text-slate-300'
                  }`}
                >
                  {scanCheck.status === 'checking' || scanCheck.status === 'idle' ? (
                    <>
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
                      <span>
                        {lang === 'ar' ? 'جارٍ فحص قابلية مسح الباركود…' : 'Verifying QR scannability…'}
                      </span>
                    </>
                  ) : scanCheck.status === 'ok' ? (
                    <>
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'تم التحقق: الباركود قابل للمسح ويشير إلى الرابط الصحيح.'
                          : 'Verified: the QR decodes correctly and points to the right URL.'}
                      </span>
                    </>
                  ) : scanBlocked ? (
                    <>
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'فشل فحص المسح — جرّب النمط الكلاسيكي أو أزل الشعار قبل الطباعة.'
                          : 'Scan check failed — try the classic style or remove the center logo before printing.'}
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'تعذر الفحص التلقائي في هذا المتصفح — اختبر الباركود بهاتفك قبل الطباعة.'
                          : 'Automatic verification is unavailable in this browser — test-scan with your phone before printing.'}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!canDownload}
                  onClick={() => downloadSvgFile(svgString, `${fileSlug}.svg`)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D5C53] px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#09423C] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Download className="h-4 w-4" />
                  {lang === 'ar' ? 'تنزيل SVG (فيكتور)' : 'Download SVG'}
                </button>
                <button
                  type="button"
                  disabled={!canDownload}
                  onClick={() => downloadPngFromSvg(svgString, `${fileSlug}.png`, 3)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-800 transition hover:border-[#0D5C53] hover:text-[#0D5C53] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <ImageDown className="h-4 w-4" />
                  {lang === 'ar' ? 'تنزيل PNG عالي الدقة' : 'Download 3x PNG'}
                </button>
              </div>
              {!canDownload && (
                <p className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {!baseValid
                    ? lang === 'ar'
                      ? 'التنزيل مقفل حتى إدخال رابط موقع صحيح.'
                      : 'Downloads are locked until a valid public URL is entered.'
                    : lang === 'ar'
                      ? 'التنزيل مقفل لأن فحص المسح لم ينجح.'
                      : 'Downloads are locked because the scan check failed.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
