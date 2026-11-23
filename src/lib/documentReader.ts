export interface PreparedDocumentPayload {
  mimeType: string;
  base64Data: string;
  plainText?: string;
  isImage: boolean;
}

const MAX_IMAGE_DIMENSION = 1800;

export function inferDocumentMimeType(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.heic') || lower.endsWith('.heif')) return 'image/heic';
  if (lower.endsWith('.tif') || lower.endsWith('.tiff')) return 'image/tiff';
  if (lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'text/plain';
  return 'application/octet-stream';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected document.'));
    reader.readAsDataURL(file);
  });
}

async function loadOrientedBitmapOrImage(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D) => void; close?: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx) => ctx.drawImage(bitmap, 0, 0),
        close: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement if imageOrientation option or format fails
    }
  }

  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx) => ctx.drawImage(img, 0, 0),
        close: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image decoding not supported in browser canvas.'));
    };
    img.src = url;
  });
}

/**
 * Prepares any uploaded document or image for orientation-agnostic OCR:
 * - Infers missing MIME types from file extensions.
 * - Reads plain text/CSV requisitions directly.
 * - For browser-decodable images, applies EXIF orientation (`from-image`),
 *   optional manual rotation (0/90/180/270 deg), and clean high-DPI scaling.
 * - For PDFs / raw scanner formats, passes base64 payload to server Vision OCR.
 */
export async function prepareDocumentForOcr(
  file: File,
  extraRotationDeg: 0 | 90 | 180 | 270 = 0
): Promise<PreparedDocumentPayload> {
  const mimeType = inferDocumentMimeType(file);

  if (mimeType.startsWith('text/')) {
    const plainText = await file.text();
    return {
      mimeType,
      base64Data: '',
      plainText,
      isImage: false,
    };
  }

  const isCanvasImage =
    mimeType === 'image/jpeg' ||
    mimeType === 'image/png' ||
    mimeType === 'image/webp' ||
    mimeType === 'image/gif' ||
    mimeType === 'image/bmp';

  if (isCanvasImage) {
    try {
      const source = await loadOrientedBitmapOrImage(file);
      try {
        const scale = Math.min(
          1,
          MAX_IMAGE_DIMENSION / Math.max(source.width || 1, source.height || 1)
        );
        const scaledW = Math.max(1, Math.round(source.width * scale));
        const scaledH = Math.max(1, Math.round(source.height * scale));
        const swapAxes = extraRotationDeg === 90 || extraRotationDeg === 270;

        const canvas = document.createElement('canvas');
        canvas.width = swapAxes ? scaledH : scaledW;
        canvas.height = swapAxes ? scaledW : scaledH;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          if (extraRotationDeg !== 0) {
            ctx.rotate((extraRotationDeg * Math.PI) / 180);
          }
          ctx.scale(scale, scale);
          ctx.translate(-source.width / 2, -source.height / 2);
          source.draw(ctx);
          ctx.restore();

          // White background already painted; JPEG 0.86 uploads much faster than huge lossless PNGs
          const outMime = 'image/jpeg';
          const dataUrl = canvas.toDataURL(outMime, 0.86);
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx >= 0) {
            return {
              mimeType: outMime,
              base64Data: dataUrl.slice(commaIdx + 1),
              isImage: true,
            };
          }
        }
      } finally {
        source.close?.();
      }
    } catch {
      // Fallback to raw file bytes below
    }
  }

  const base64Data = await readFileAsBase64(file);
  return {
    mimeType,
    base64Data,
    isImage: mimeType.startsWith('image/'),
  };
}
