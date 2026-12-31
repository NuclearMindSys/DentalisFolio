export interface QrScanCheckResult {
  ok: boolean;
  decoded?: string;
  /** Machine-readable reason: not-detected | mismatch | unsupported | other */
  reason?: 'not-detected' | 'mismatch' | 'unsupported' | 'error';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to rasterize SVG'));
    img.src = src;
  });
}

/**
 * Rasterizes the generated QR SVG onto a canvas and decodes it with jsQR.
 * Used by the QR Studio to guarantee a poster QR is actually scannable before
 * it is sent to print. `jsqr` is loaded on demand so it never weighs on the
 * initial page bundle.
 */
export async function verifyQrSvgScannable(
  svg: string,
  expectedUrl: string,
  targetWidth = 640
): Promise<QrScanCheckResult> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { ok: false, reason: 'unsupported' };
  }

  let objectUrl = '';
  try {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    objectUrl = URL.createObjectURL(blob);
    const img = await loadImage(objectUrl);

    const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 1;
    const width = targetWidth;
    const height = Math.max(1, Math.round(width * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ok: false, reason: 'unsupported' };

    // Poster backgrounds are not always white; composite on white like print paper.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const { default: jsQR } = await import('jsqr');
    const result = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth',
    });

    if (!result) return { ok: false, reason: 'not-detected' };
    if (result.data !== expectedUrl) {
      return { ok: false, decoded: result.data, reason: 'mismatch' };
    }
    return { ok: true, decoded: result.data };
  } catch {
    return { ok: false, reason: 'error' };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
