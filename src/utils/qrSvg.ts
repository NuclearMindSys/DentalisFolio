import QRCode from 'qrcode';

export type QrThemeId = 'medical_teal' | 'luxury_gold' | 'classic_noir';
export type QrDotStyle = 'rounded' | 'classic';
export type QrCenterLogo = 'tooth' | 'monogram' | 'none';
export type QrFrameStyle = 'poster_badge' | 'compact_badge' | 'qr_only';

export interface QrRenderOptions {
  url: string;
  theme: QrThemeId;
  dotStyle: QrDotStyle;
  centerLogo: QrCenterLogo;
  frameStyle: QrFrameStyle;
  badgeTag: string;
  doctorName: string;
  doctorSubtitle: string;
  ctaText: string;
  monogram: string;
}

interface ThemePalette {
  qrFg: string;
  qrBg: string;
  eyeOuter: string;
  eyeInner: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  pillBg: string;
  pillText: string;
  titleColor: string;
  subtitleColor: string;
  ctaBg: string;
  ctaText: string;
}

/**
 * All finder "eyes" (outer ring + inner core) must stay dark with a strong
 * contrast against white. The inner eye used to be gold (#C4A052 / #B8913F),
 * which is too light for binarizers and made the QR fail to scan at many sizes.
 */
const THEMES: Record<QrThemeId, ThemePalette> = {
  medical_teal: {
    qrFg: '#0B4A43',
    qrBg: '#FFFFFF',
    eyeOuter: '#0D5C53',
    eyeInner: '#0B4A43',
    cardBg: '#FFFFFF',
    cardBorder: '#D5E5E2',
    accent: '#0D5C53',
    pillBg: '#E6F4F1',
    pillText: '#0D5C53',
    titleColor: '#0F172A',
    subtitleColor: '#475569',
    ctaBg: '#0D5C53',
    ctaText: '#FFFFFF',
  },
  luxury_gold: {
    qrFg: '#121817',
    qrBg: '#FFFFFF',
    eyeOuter: '#121817',
    eyeInner: '#121817',
    cardBg: '#101716',
    cardBorder: '#C4A052',
    accent: '#C4A052',
    pillBg: '#1E2927',
    pillText: '#E2C578',
    titleColor: '#F8FAFC',
    subtitleColor: '#CBD5E1',
    ctaBg: '#C4A052',
    ctaText: '#0F172A',
  },
  classic_noir: {
    qrFg: '#0F172A',
    qrBg: '#FFFFFF',
    eyeOuter: '#0F172A',
    eyeInner: '#0F172A',
    cardBg: '#FFFFFF',
    cardBorder: '#CBD5E1',
    accent: '#0F172A',
    pillBg: '#F1F5F9',
    pillText: '#0F172A',
    titleColor: '#0F172A',
    subtitleColor: '#475569',
    ctaBg: '#0F172A',
    ctaText: '#FFFFFF',
  },
};

/** ISO/IEC 18004 alignment pattern center coordinates per QR version. */
const ALIGNMENT_CENTERS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
  11: [6, 30, 54],
  12: [6, 32, 58],
  13: [6, 34, 62],
  14: [6, 26, 46, 66],
  15: [6, 26, 48, 70],
  16: [6, 26, 50, 74],
  17: [6, 30, 54, 78],
  18: [6, 30, 56, 82],
  19: [6, 30, 58, 86],
  20: [6, 34, 62, 90],
  21: [6, 28, 50, 72, 94],
  22: [6, 26, 50, 74, 98],
  23: [6, 30, 54, 78, 102],
  24: [6, 28, 54, 80, 106],
  25: [6, 32, 58, 84, 110],
  26: [6, 30, 58, 86, 114],
  27: [6, 34, 62, 90, 118],
  28: [6, 26, 50, 74, 98, 122],
  29: [6, 30, 54, 78, 102, 126],
  30: [6, 26, 52, 78, 104, 130],
  31: [6, 30, 56, 82, 108, 134],
  32: [6, 34, 60, 86, 112, 138],
  33: [6, 30, 58, 86, 114, 142],
  34: [6, 34, 62, 90, 118, 146],
  35: [6, 30, 54, 78, 102, 126, 150],
  36: [6, 24, 50, 76, 102, 128, 154],
  37: [6, 28, 54, 80, 106, 132, 158],
  38: [6, 32, 58, 84, 110, 136, 162],
  39: [6, 26, 54, 82, 110, 138, 166],
  40: [6, 30, 58, 86, 114, 142, 170],
};

/** Quiet zone in modules (ISO/IEC 18004 recommends 4). */
const QUIET_ZONE = 4;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function dirAttr(text: string): string {
  return hasArabic(text) ? ' direction="rtl"' : '';
}

/** Letter-spacing visually disconnects Arabic joined letters, so skip it for Arabic. */
function spacingAttr(text: string, value: number): string {
  return hasArabic(text) ? '' : ` letter-spacing="${value}"`;
}

function fitFontSize(text: string, base: number, maxWidth: number, min = 9): number {
  const chars = [...text].length;
  if (chars === 0) return base;
  const estimate = maxWidth / (chars * 0.56);
  return Math.max(min, Math.min(base, Math.floor(estimate * 10) / 10));
}

/**
 * Marks every module that belongs to a QR function pattern (finder + separator,
 * timing, alignment, format info and the dark module). Those modules must be
 * drawn as solid, full-size squares so decoders can lock onto the grid.
 */
function buildFunctionMask(size: number, version: number): Uint8Array {
  const mask = new Uint8Array(size * size);
  const mark = (r: number, c: number) => {
    if (r >= 0 && r < size && c >= 0 && c < size) mask[r * size + c] = 1;
  };

  // Finder patterns + their 1-module separators (three 8x8 corners)
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      mark(i, j);
      mark(i, size - 1 - j);
      mark(size - 1 - i, j);
    }
  }

  // Timing patterns (row 6 and column 6)
  for (let i = 8; i < size - 8; i++) {
    mark(6, i);
    mark(i, 6);
  }

  // Alignment patterns (5x5) at every valid center combination
  const centers = ALIGNMENT_CENTERS[version] ?? [];
  const last = size - 7;
  for (const cr of centers) {
    for (const cc of centers) {
      const overlapsFinder =
        (cr === 6 && cc === 6) || (cr === 6 && cc === last) || (cr === last && cc === 6);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          mark(cr + dr, cc + dc);
        }
      }
    }
  }

  // Format information strips (row 8 / column 8 around the finders)
  for (let i = 0; i <= 8; i++) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = 0; i < 8; i++) {
    mark(8, size - 1 - i);
    mark(size - 1 - i, 8);
  }

  // Fixed dark module
  mark(size - 8, 8);

  return mask;
}

function buildQrMatrixGroup(
  url: string,
  palette: ThemePalette,
  dotStyle: QrDotStyle,
  centerLogo: QrCenterLogo,
  monogram: string,
  originX: number,
  originY: number,
  qrDrawSize: number
): string {
  const qr = QRCode.create(url || 'https://dentalisfolio.local', {
    errorCorrectionLevel: 'H',
  });
  const count = qr.modules.size;
  const version = qr.version;
  const totalModules = count + QUIET_ZONE * 2;
  const cell = qrDrawSize / totalModules;
  const functionMask = buildFunctionMask(count, version);

  // Safe center cutout (~26% of QR width, well inside the ~30% ECC-H budget)
  const hasLogo = centerLogo !== 'none';
  const clearRadius = hasLogo ? count * 0.13 : 0;
  const centerIdx = (count - 1) / 2;

  const parts: string[] = [];

  // Crisp white backing for guaranteed camera contrast (quiet zone included)
  parts.push(
    `<rect x="${originX}" y="${originY}" width="${qrDrawSize}" height="${qrDrawSize}" rx="16" fill="${palette.qrBg}" />`
  );

  // Render the 3 finder patterns cleanly (always dark, strong contrast)
  const finderCoords = [
    [0, 0],
    [0, count - 7],
    [count - 7, 0],
  ];

  for (const [fr, fc] of finderCoords) {
    const fx = originX + (fc + QUIET_ZONE) * cell;
    const fy = originY + (fr + QUIET_ZONE) * cell;
    const outerRx = dotStyle === 'rounded' ? cell * 1.75 : 0;
    const midRx = dotStyle === 'rounded' ? cell * 1.1 : 0;
    const innerRx = dotStyle === 'rounded' ? cell * 0.8 : 0;

    parts.push(
      `<rect x="${fx.toFixed(2)}" y="${fy.toFixed(2)}" width="${(7 * cell).toFixed(2)}" height="${(7 * cell).toFixed(2)}" rx="${outerRx.toFixed(2)}" fill="${palette.eyeOuter}" />`,
      `<rect x="${(fx + cell).toFixed(2)}" y="${(fy + cell).toFixed(2)}" width="${(5 * cell).toFixed(2)}" height="${(5 * cell).toFixed(2)}" rx="${midRx.toFixed(2)}" fill="${palette.qrBg}" />`,
      `<rect x="${(fx + 2 * cell).toFixed(2)}" y="${(fy + 2 * cell).toFixed(2)}" width="${(3 * cell).toFixed(2)}" height="${(3 * cell).toFixed(2)}" rx="${innerRx.toFixed(2)}" fill="${palette.eyeInner}" />`
    );
  }

  // Render data + function modules
  const overlap = 0.15; // tiny overlap to avoid hairline seams between solid modules
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!qr.modules.get(r, c)) continue;

      const isFunction = functionMask[r * count + c] === 1;
      const x = originX + (c + QUIET_ZONE) * cell;
      const y = originY + (r + QUIET_ZONE) * cell;

      // Finder zones are drawn separately above
      if (isFunction && r < 8 && c < 8) continue;
      if (isFunction && r < 8 && c >= count - 8) continue;
      if (isFunction && r >= count - 8 && c < 8) continue;

      // Never cut out function modules with the logo; only data modules are masked
      if (!isFunction && hasLogo) {
        const dr = r - centerIdx;
        const dc = c - centerIdx;
        if (Math.hypot(dr, dc) < clearRadius) continue;
      }

      if (dotStyle === 'rounded' && !isFunction) {
        const pad = cell * 0.07;
        const s = cell - pad * 2;
        parts.push(
          `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" rx="${(s * 0.36).toFixed(2)}" fill="${palette.qrFg}" />`
        );
      } else {
        parts.push(
          `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell + overlap).toFixed(2)}" height="${(cell + overlap).toFixed(2)}" fill="${palette.qrFg}" />`
        );
      }
    }
  }

  // Render center dental emblem or monogram
  if (hasLogo) {
    const cx = originX + qrDrawSize / 2;
    const cy = originY + qrDrawSize / 2;
    const badgeR = qrDrawSize * 0.105;

    parts.push(
      `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(badgeR + 3).toFixed(2)}" fill="${palette.qrBg}" />`,
      `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${badgeR.toFixed(2)}" fill="${palette.eyeOuter}" />`
    );

    if (centerLogo === 'tooth') {
      // Minimalist vector tooth silhouette centered at (cx, cy)
      const scale = badgeR / 18;
      parts.push(
        `<g transform="translate(${cx.toFixed(2)}, ${(cy - 0.5).toFixed(2)}) scale(${scale.toFixed(3)})">
          <path d="M-7.5 -9.5 C-11.5 -9.5 -13 -5.2 -11.5 -1 C-10.4 2.2 -9.3 5.5 -8.2 10.2 C-7.5 13 -5.2 13.4 -4.1 10.8 L-2.1 5.6 C-1.4 3.8 1.4 3.8 2.1 5.6 L4.1 10.8 C5.2 13.4 7.5 13 8.2 10.2 C9.3 5.5 10.4 2.2 11.5 -1 C13 -5.2 11.5 -9.5 7.5 -9.5 C4.6 -9.5 2.4 -7.7 0 -7.7 C-2.4 -7.7 -4.6 -9.5 -7.5 -9.5 Z" fill="#FFFFFF" />
        </g>`
      );
    } else if (centerLogo === 'monogram') {
      const fontSize = Math.round(badgeR * 0.88);
      parts.push(
        `<text x="${cx.toFixed(2)}" y="${(cy + fontSize * 0.34).toFixed(2)}" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="${fontSize}" fill="#FFFFFF" letter-spacing="0.5">${escapeXml(monogram.slice(0, 3).toUpperCase())}</text>`
      );
    }
  }

  return parts.join('\n  ');
}

export function generatePosterQrSvg(options: QrRenderOptions): string {
  const palette = THEMES[options.theme];
  const tag = escapeXml(options.badgeTag);
  const name = escapeXml(options.doctorName);
  const subtitle = escapeXml(options.doctorSubtitle);
  const cta = escapeXml(options.ctaText);

  if (options.frameStyle === 'qr_only') {
    const size = 320;
    const qrContent = buildQrMatrixGroup(
      options.url,
      palette,
      options.dotStyle,
      options.centerLogo,
      options.monogram,
      0,
      0,
      size
    );
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  ${qrContent}
</svg>`;
  }

  if (options.frameStyle === 'compact_badge') {
    const w = 340;
    const h = 415;
    const qrSize = 276;
    const qrX = (w - qrSize) / 2;
    const qrY = 58;
    const qrContent = buildQrMatrixGroup(
      options.url,
      palette,
      options.dotStyle,
      options.centerLogo,
      options.monogram,
      qrX,
      qrY,
      qrSize
    );
    const ctaFont = fitFontSize(options.ctaText, 13.5, w - 76);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="28" fill="${palette.cardBg}" stroke="${palette.cardBorder}" stroke-width="3" />
  <rect x="${(w - 132) / 2}" y="18" width="132" height="28" rx="14" fill="${palette.pillBg}" />
  <text x="${w / 2}" y="36.5" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-weight="700" font-size="12.5"${spacingAttr(options.badgeTag, 1.2)} fill="${palette.pillText}"${dirAttr(options.badgeTag)}>${tag}</text>
  ${qrContent}
  <rect x="28" y="352" width="${w - 56}" height="42" rx="14" fill="${palette.ctaBg}" />
  <text x="${w / 2}" y="378" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-weight="700" font-size="${ctaFont}" fill="${palette.ctaText}"${dirAttr(options.ctaText)}>${cta}</text>
</svg>`;
  }

  // Full Poster Signature Badge
  const w = 400;
  const h = 528;
  const qrSize = 296;
  const qrX = (w - qrSize) / 2;
  const qrY = 74;
  const qrContent = buildQrMatrixGroup(
    options.url,
    palette,
    options.dotStyle,
    options.centerLogo,
    options.monogram,
    qrX,
    qrY,
    qrSize
  );
  const nameFont = fitFontSize(options.doctorName, 22, w - 44);
  const subtitleFont = fitFontSize(options.doctorSubtitle, 13.5, w - 44);
  const ctaFont = fitFontSize(options.ctaText, 14, w - 84);
  const nameFamily = hasArabic(options.doctorName)
    ? 'Segoe UI, Tahoma, Arial, sans-serif'
    : 'Georgia, Segoe UI, serif';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="32" fill="${palette.cardBg}" stroke="${palette.cardBorder}" stroke-width="3" />
  <rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="22" fill="none" stroke="${palette.accent}" stroke-opacity="0.22" stroke-width="1.2" />
  <rect x="${(w - 154) / 2}" y="28" width="154" height="30" rx="15" fill="${palette.pillBg}" />
  <text x="${w / 2}" y="47.5" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-weight="700" font-size="13"${spacingAttr(options.badgeTag, 1.4)} fill="${palette.pillText}"${dirAttr(options.badgeTag)}>${tag}</text>
  ${qrContent}
  <text x="${w / 2}" y="408" text-anchor="middle" font-family="${nameFamily}" font-weight="700" font-size="${nameFont}" fill="${palette.titleColor}"${dirAttr(options.doctorName)}>${name}</text>
  <text x="${w / 2}" y="432" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-weight="500" font-size="${subtitleFont}" fill="${palette.subtitleColor}"${dirAttr(options.doctorSubtitle)}>${subtitle}</text>
  <rect x="34" y="454" width="${w - 68}" height="44" rx="15" fill="${palette.ctaBg}" />
  <text x="${w / 2}" y="481" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-weight="700" font-size="${ctaFont}" fill="${palette.ctaText}"${dirAttr(options.ctaText)}>${cta}</text>
</svg>`;
}

export function downloadSvgFile(svgContent: string, filename: string): void {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPngFromSvg(svgContent: string, filename: string, scale = 3): void {
  const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const pngUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
