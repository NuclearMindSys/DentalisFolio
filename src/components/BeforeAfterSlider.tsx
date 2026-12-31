import { useState, useRef, type KeyboardEvent } from 'react';
import { MoveHorizontal } from 'lucide-react';
import type { ClinicalCase, Lang } from '../types';

interface BeforeAfterSliderProps {
  clinicalCase: ClinicalCase;
  lang: Lang;
}

function ClinicalSchematic({
  type,
  stage,
}: {
  type: ClinicalCase['schematicType'];
  stage: 'before' | 'after';
}) {
  if (type === 'anterior_composite') {
    const isAfter = stage === 'after';
    return (
      <svg viewBox="0 0 640 360" className="h-full w-full object-cover" aria-hidden="true">
        <defs>
          <linearGradient id={`bg-ant-${stage}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isAfter ? '#0D4A43' : '#1E293B'} />
            <stop offset="100%" stopColor={isAfter ? '#092B27' : '#0F172A'} />
          </linearGradient>
          <linearGradient id={`tooth-${stage}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFDF9" />
            <stop offset="72%" stopColor="#F3EFE6" />
            <stop offset="100%" stopColor={isAfter ? '#E2EBE9' : '#DFD8C8'} />
          </linearGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#bg-ant-${stage})`} />
        {/* Gingival arch */}
        <path
          d="M0 0 H640 V125 Q540 148 470 124 Q395 156 320 122 Q245 156 170 124 Q100 148 0 125 Z"
          fill={isAfter ? '#C97B84' : '#B56B74'}
          opacity="0.92"
        />
        {/* Lateral incisors */}
        <rect x="92" y="122" width="76" height="122" rx="22" fill={`url(#tooth-${stage})`} opacity="0.88" />
        <rect x="472" y="122" width="76" height="122" rx="22" fill={`url(#tooth-${stage})`} opacity="0.88" />

        {/* Central incisors (#11 & #21) */}
        {isAfter ? (
          <>
            <rect x="184" y="114" width="132" height="154" rx="26" fill={`url(#tooth-${stage})`} />
            <rect x="324" y="114" width="132" height="154" rx="26" fill={`url(#tooth-${stage})`} />
            {/* Subtle specular highlights */}
            <path d="M210 142 V234" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" opacity="0.55" />
            <path d="M350 142 V234" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" opacity="0.55" />
          </>
        ) : (
          <>
            {/* #11 with Class IV incisal fracture + wider midline diastema */}
            <path
              d="M174 140 C174 120 188 114 210 114 H276 C296 114 304 124 304 142 V222 L274 236 L252 252 L222 266 H198 C182 266 174 256 174 240 Z"
              fill={`url(#tooth-${stage})`}
            />
            {/* Fracture outline indicator */}
            <path
              d="M304 222 L274 236 L252 252 L222 266"
              stroke="#F59E0B"
              strokeWidth="3"
              strokeDasharray="6 5"
              fill="none"
            />
            {/* #21 shifted slightly creating midline diastema */}
            <rect x="336" y="114" width="130" height="154" rx="26" fill={`url(#tooth-${stage})`} />
            {/* Diastema indicator */}
            <line x1="306" y1="186" x2="334" y2="186" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="4 4" />
          </>
        )}

        <text
          x="320"
          y="326"
          textAnchor="middle"
          fontSize="14"
          fontFamily="Segoe UI, sans-serif"
          fill="#E2E8F0"
          opacity="0.85"
        >
          {isAfter
            ? 'POST-OP • Anatomical Composite Stratification (#11–#21)'
            : 'PRE-OP • Class IV Fracture & 1.6 mm Midline Diastema'}
        </text>
      </svg>
    );
  }

  if (type === 'endo_retreatment') {
    const isAfter = stage === 'after';
    return (
      <svg viewBox="0 0 640 360" className="h-full w-full object-cover" aria-hidden="true">
        <rect width="640" height="360" fill={isAfter ? '#0B1F1D' : '#111827'} />
        {/* Radiograph frame grid */}
        <rect x="170" y="28" width="300" height="270" rx="18" fill="#090D12" stroke="#334155" strokeWidth="2" />
        {/* Molar crown & roots silhouette */}
        <path
          d="M250 72 C250 56 268 48 320 48 C372 48 390 56 390 72 L382 142 C380 185 372 232 356 262 C346 274 334 268 332 248 L322 178 H318 L308 248 C306 268 294 274 284 262 C268 232 260 185 258 142 Z"
          fill="#CBD5E1"
          opacity="0.22"
          stroke="#94A3B8"
          strokeWidth="2.5"
        />
        {isAfter ? (
          <>
            {/* Dense 3D obturation to full working length */}
            <path d="M276 92 L292 256" stroke="#F8FAFC" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M294 96 L300 250" stroke="#E2E8F0" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M364 92 L348 256" stroke="#F8FAFC" strokeWidth="7" strokeLinecap="round" />
            {/* Coronal fiber-reinforced core */}
            <rect x="258" y="54" width="124" height="44" rx="10" fill="#2DD4BF" opacity="0.55" />
          </>
        ) : (
          <>
            {/* Underfilled canals + periapical radiolucency */}
            <path d="M278 96 L286 190" stroke="#CBD5E1" strokeWidth="4" strokeDasharray="10 6" strokeLinecap="round" />
            <path d="M362 96 L354 210" stroke="#CBD5E1" strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="294" cy="268" r="24" fill="#EF4444" opacity="0.24" stroke="#F87171" strokeWidth="2" strokeDasharray="5 4" />
          </>
        )}
        <text
          x="320"
          y="330"
          textAnchor="middle"
          fontSize="14"
          fontFamily="Segoe UI, sans-serif"
          fill="#E2E8F0"
          opacity="0.85"
        >
          {isAfter
            ? 'POST-OP • 3D Warm Vertical Obturation & Coronal Seal (#46)'
            : 'PRE-OP • Underfilled Canals & Mesial Periapical Lesion (#46)'}
        </text>
      </svg>
    );
  }

  // immediate_implant
  const isAfter = stage === 'after';
  return (
    <svg viewBox="0 0 640 360" className="h-full w-full object-cover" aria-hidden="true">
      <rect width="640" height="360" fill={isAfter ? '#0A2E2A' : '#181E29'} />
      {/* Alveolar bone level */}
      <rect x="120" y="185" width="400" height="118" rx="14" fill="#334155" opacity="0.35" />
      <path d="M120 185 Q320 175 520 185" stroke="#94A3B8" strokeWidth="2" fill="none" />
      {isAfter ? (
        <>
          {/* Titanium implant fixture + threads */}
          <rect x="296" y="176" width="48" height="106" rx="10" fill="#94A3B8" />
          {[192, 206, 220, 234, 248, 262].map((y) => (
            <line key={y} x1="292" y1={y} x2="348" y2={y + 4} stroke="#E2E8F0" strokeWidth="3.5" />
          ))}
          {/* Zirconia screw-retained crown */}
          <path
            d="M272 174 C266 126 278 86 320 86 C362 86 374 126 368 174 Z"
            fill="#FFFDF9"
            stroke="#0D5C53"
            strokeWidth="2.5"
          />
          <circle cx="320" cy="126" r="5" fill="#CBD5E1" />
        </>
      ) : (
        <>
          {/* Fractured premolar root */}
          <path
            d="M284 166 C282 122 292 92 320 92 C348 92 358 122 356 166 L342 270 C338 280 302 280 298 270 Z"
            fill="#E2E8F0"
            opacity="0.72"
          />
          <path d="M324 110 L314 176 L326 254" stroke="#F59E0B" strokeWidth="3.5" fill="none" />
        </>
      )}
      <text
        x="320"
        y="330"
        textAnchor="middle"
        fontSize="14"
        fontFamily="Segoe UI, sans-serif"
        fill="#E2E8F0"
        opacity="0.85"
      >
        {isAfter
          ? 'POST-OP • Immediate Implant & Screw-Retained Zirconia Crown (#14)'
          : 'PRE-OP • Vertical Root Fracture within Intact Socket (#14)'}
      </text>
    </svg>
  );
}

export function BeforeAfterSlider({ clinicalCase, lang }: BeforeAfterSliderProps) {
  const [position, setPosition] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(4, Math.min(96, ratio)));
  };

  const clamp = (value: number) => Math.max(4, Math.min(96, value));

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 4;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setPosition((prev) => clamp(prev - step));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setPosition((prev) => clamp(prev + step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setPosition(4);
    } else if (event.key === 'End') {
      event.preventDefault();
      setPosition(96);
    }
  };

  return (
    <div className="space-y-2">
      {/* Force dir="ltr" inside the visual slider frame so pointer math is identical in AR & EN */}
      <div
        ref={containerRef}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={
          lang === 'ar'
            ? 'مقارنة قبل وبعد العلاج — استخدم الأسهم أو اسحب'
            : 'Before and after treatment comparison — drag or use arrow keys'
        }
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        aria-valuetext={`${Math.round(position)}% ${lang === 'ar' ? 'قبل' : 'before'}`}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1 || e.pointerType === 'touch') {
            updateFromClientX(e.clientX);
          }
        }}
        className="relative aspect-[16/9] w-full cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 shadow-inner focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C53] dark:border-slate-700/70"
      >
        {/* After layer (right / full background) */}
        <div className="absolute inset-0">
          {clinicalCase.afterImage ? (
            <img
              src={clinicalCase.afterImage}
              alt="After"
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <ClinicalSchematic type={clinicalCase.schematicType} stage="after" />
          )}
        </div>

        {/* Before layer (clipped from left to position%) */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          {clinicalCase.beforeImage ? (
            <img
              src={clinicalCase.beforeImage}
              alt="Before"
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <ClinicalSchematic type={clinicalCase.schematicType} stage="before" />
          )}
        </div>

        {/* Divider line & handle */}
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.6)]"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0D5C53] text-white shadow-lg">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>

        {/* Corner labels */}
        <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
          {lang === 'ar' ? 'قبل العلاج' : 'Before'}
        </span>
        <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-[#0D5C53]/90 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
          {lang === 'ar' ? 'بعد العلاج' : 'After'}
        </span>
      </div>

      {/* Caption + keyboard hint (the frame itself is a focusable ARIA slider) */}
      <div className="flex items-center justify-between gap-3 px-1 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {lang === 'ar'
            ? 'اسحب أو استخدم أسهم الكيبورد للمقارنة بين قبل وبعد العلاج'
            : 'Drag or use the arrow keys to compare Before & After'}
        </span>
        <span className="font-mono text-[11px] opacity-75">
          {clinicalCase.beforeImage
            ? clinicalCase.code
            : lang === 'ar'
              ? 'رسم توضيحي تجريبي — استبدله بصورك السريرية'
              : 'Demo clinical graphic — swap with real photos'}
        </span>
      </div>
    </div>
  );
}
