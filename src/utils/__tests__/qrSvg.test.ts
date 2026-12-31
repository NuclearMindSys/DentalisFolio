import { describe, expect, it } from 'vitest';
import { Resvg } from '@resvg/resvg-js';
import jsQR from 'jsqr';
import {
  generatePosterQrSvg,
  type QrCenterLogo,
  type QrDotStyle,
  type QrFrameStyle,
  type QrRenderOptions,
  type QrThemeId,
} from '../qrSvg';

function baseOptions(overrides: Partial<QrRenderOptions> = {}): QrRenderOptions {
  return {
    url: 'https://dr-mohamed-ramadan.github.io/DentalisFolio/#/c/001',
    theme: 'medical_teal',
    dotStyle: 'rounded',
    centerLogo: 'tooth',
    frameStyle: 'poster_badge',
    badgeTag: 'CASE 001',
    doctorName: 'Dr. Mohamed Ramadan',
    doctorSubtitle: 'General Dentist • Clinical Portfolio',
    ctaText: 'Scan for Case Details & Contact',
    monogram: 'MR',
    ...overrides,
  };
}

/** Rasterizes the SVG at a given pixel width and decodes it like a phone scanner would. */
function decodeSvg(svg: string, width: number): string | null {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    background: '#ffffff',
  });
  const png = resvg.render();
  const result = jsQR(new Uint8ClampedArray(png.pixels), png.width, png.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result ? result.data : null;
}

const WIDTHS = [220, 320, 480];
const THEMES: QrThemeId[] = ['medical_teal', 'luxury_gold', 'classic_noir'];
const DOT_STYLES: QrDotStyle[] = ['rounded', 'classic'];
const LOGOS: QrCenterLogo[] = ['tooth', 'monogram', 'none'];
const FRAMES: QrFrameStyle[] = ['poster_badge', 'compact_badge', 'qr_only'];

describe('generatePosterQrSvg — scannability', () => {
  it('decodes the default QR Studio preset at multiple sizes', () => {
    const opts = baseOptions();
    const svg = generatePosterQrSvg(opts);
    for (const width of WIDTHS) {
      expect(decodeSvg(svg, width)).toBe(opts.url);
    }
  });

  it('decodes every theme × dot style × logo × frame combination', () => {
    const failures: string[] = [];
    for (const theme of THEMES) {
      for (const dotStyle of DOT_STYLES) {
        for (const centerLogo of LOGOS) {
          for (const frameStyle of FRAMES) {
            const opts = baseOptions({ theme, dotStyle, centerLogo, frameStyle });
            const svg = generatePosterQrSvg(opts);
            for (const width of WIDTHS) {
              if (decodeSvg(svg, width) !== opts.url) {
                failures.push(`${theme}/${dotStyle}/${centerLogo}/${frameStyle}@${width}px`);
              }
            }
          }
        }
      }
    }
    expect(failures).toEqual([]);
  }, 120_000);

  it('decodes profile, query-string and long case URLs', () => {
    const urls = [
      'https://dentalisfolio.dental/',
      'https://dentalisfolio.dental/?case=001',
      'https://dr-mohamed-ramadan.github.io/DentalisFolio/#/c/001',
      'https://dentalisfolio.dental/#/c/extraction-case-with-a-long-descriptive-identifier-2026',
    ];
    for (const url of urls) {
      for (const centerLogo of ['tooth', 'none'] as QrCenterLogo[]) {
        const svg = generatePosterQrSvg(baseOptions({ url, centerLogo }));
        expect(decodeSvg(svg, 360), `${url} logo=${centerLogo}`).toBe(url);
      }
    }
  }, 60_000);

  it('keeps all finder eyes dark (no gold core that breaks binarizers)', () => {
    for (const theme of THEMES) {
      const svg = generatePosterQrSvg(baseOptions({ theme, frameStyle: 'qr_only', centerLogo: 'none' }));
      expect(svg).not.toContain('#C4A052');
      expect(svg).not.toContain('#B8913F');
    }
  });
});

describe('generatePosterQrSvg — print badge text', () => {
  it('escapes user-controlled text', () => {
    const svg = generatePosterQrSvg(
      baseOptions({
        doctorName: '<script>alert(1)</script>',
        ctaText: 'Scan & "Connect" <now>',
        badgeTag: "CASE <001>",
      })
    );
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('Scan &amp; &quot;Connect&quot; &lt;now&gt;');
  });

  it('renders Arabic text without letter-spacing and with rtl direction', () => {
    const svg = generatePosterQrSvg(
      baseOptions({
        doctorName: 'د. محمد رمضان',
        doctorSubtitle: 'طبيب أسنان عام',
        ctaText: 'امسح لعرض الحالة والتواصل',
        badgeTag: 'حالة 001',
      })
    );
    expect(svg).toContain('direction="rtl"');
    expect(svg).not.toMatch(/letter-spacing="[^"]+"[^>]*>حالة/);
    expect(svg).toContain('د. محمد رمضان');
  });
});
