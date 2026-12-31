import type { ClinicalCase } from '../types';

export interface PreparedClinicalImage {
  /** Compressed JPEG with EXIF/GPS metadata stripped — ready to upload to GitHub. */
  blob: Blob;
  /** Temporary in-session preview only. Never persisted into site files. */
  dataUrl: string;
}

/**
 * Compresses an uploaded clinical photo and redraws it on a Canvas,
 * which automatically strips EXIF / GPS / camera metadata for patient privacy.
 * The result is a JPEG Blob that the platform pushes to the doctor's own repo.
 */
export function prepareClinicalImage(
  file: File,
  maxWidth = 1280,
  quality = 0.82
): Promise<PreparedClinicalImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('نوع الملف غير مدعوم — اختر صورة.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّرت قراءة الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('صيغة الصورة غير صالحة.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.round(img.width * scale);
        const targetH = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('فشل ضغط الصورة.'));
              return;
            }
            resolve({ blob, dataUrl: canvas.toDataURL('image/jpeg', quality) });
          },
          'image/jpeg',
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** Next numeric case id (001, 002, …) based on the existing cases. */
export function generateNextCaseId(cases: ClinicalCase[]): string {
  const nums = cases
    .map((c) => parseInt(c.id.replace(/\D/g, ''), 10))
    .filter((n) => !Number.isNaN(n));
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return String(next).padStart(3, '0');
}
