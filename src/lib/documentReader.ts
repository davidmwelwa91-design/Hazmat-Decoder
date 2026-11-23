export interface PreparedDocumentPayload {
  mimeType: string;
  base64Data: string;
  plainText?: string;
  isImage: boolean;
}

const MAX_IMAGE_DIMENSION = 1600;
const TARGET_MAX_IMAGE_BASE64_BYTES = 2_600_000;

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

async function sniffMimeTypeFromHeader(file: File): Promise<string> {
  try {
    const slice = await file.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(slice);
    if (bytes.length >= 4) {
      // %PDF
      if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
        return 'application/pdf';
      }
      // PNG
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        return 'image/png';
      }
      // JPEG
      if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return 'image/jpeg';
      }
      // GIF
      if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
        return 'image/gif';
      }
      // BMP
      if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
        return 'image/bmp';
      }
    }
    if (bytes.length >= 12) {
      // RIFF....WEBP
      if (
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      ) {
        return 'image/webp';
      }
      // ISO BMFF (ftypheic / ftypmif1 / ftypmsf1 / ftypavif)
      if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
        const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
        if (brand.startsWith('hei') || brand === 'mif1' || brand === 'msf1') {
          return 'image/heic';
        }
        if (brand.startsWith('avi')) {
          return 'image/avif';
        }
      }
    }
  } catch {
    // Ignore header read failures and keep fallback MIME
  }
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

function renderCompressedJpeg(
  source: { width: number; height: number; draw: (ctx: CanvasRenderingContext2D) => void },
  maxDimension: number,
  quality: number,
  extraRotationDeg: 0 | 90 | 180 | 270
): string | null {
  const scale = Math.min(1, maxDimension / Math.max(source.width || 1, source.height || 1));
  const scaledW = Math.max(1, Math.round(source.width * scale));
  const scaledH = Math.max(1, Math.round(source.height * scale));
  const swapAxes = extraRotationDeg === 90 || extraRotationDeg === 270;

  const canvas = document.createElement('canvas');
  canvas.width = swapAxes ? scaledH : scaledW;
  canvas.height = swapAxes ? scaledW : scaledH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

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

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : null;
}

/**
 * Prepares any uploaded document or image for orientation-agnostic OCR:
 * - Infers missing MIME types from file extensions and file header magic bytes.
 * - Reads plain text/CSV requisitions directly.
 * - For browser-decodable images (including EXIF-rotated phone photos and Safari HEIC),
 *   applies orientation + adaptive JPEG compression so payloads stay fast and reliable.
 * - For PDFs / raw formats, passes base64 payload to server Vision OCR.
 */
export async function prepareDocumentForOcr(
  file: File,
  extraRotationDeg: 0 | 90 | 180 | 270 = 0
): Promise<PreparedDocumentPayload> {
  let mimeType = inferDocumentMimeType(file);
  if (mimeType === 'application/octet-stream') {
    mimeType = await sniffMimeTypeFromHeader(file);
  }

  if (mimeType.startsWith('text/')) {
    const plainText = await file.text();
    return {
      mimeType,
      base64Data: '',
      plainText,
      isImage: false,
    };
  }

  // Attempt canvas normalization & compression for all image/* formats (including HEIC/AVIF on Safari)
  if (mimeType.startsWith('image/')) {
    try {
      const source = await loadOrientedBitmapOrImage(file);
      try {
        const passes: Array<{ maxDim: number; quality: number }> = [
          { maxDim: MAX_IMAGE_DIMENSION, quality: 0.84 },
          { maxDim: 1350, quality: 0.76 },
          { maxDim: 1100, quality: 0.68 },
        ];
        let bestBase64: string | null = null;
        for (const pass of passes) {
          const candidate = renderCompressedJpeg(
            source,
            pass.maxDim,
            pass.quality,
            extraRotationDeg
          );
          if (candidate) {
            bestBase64 = candidate;
            if (candidate.length <= TARGET_MAX_IMAGE_BASE64_BYTES) {
              break;
            }
          }
        }
        if (bestBase64) {
          return {
            mimeType: 'image/jpeg',
            base64Data: bestBase64,
            isImage: true,
          };
        }
      } finally {
        source.close?.();
      }
    } catch {
      // Fallback to raw file bytes below when browser cannot decode format (e.g., HEIC on non-Safari)
    }
  }

  if (mimeType === 'application/octet-stream') {
    throw new Error(
      `Unsupported or unrecognized file "${file.name}". Please upload a PDF, PNG, JPEG, WEBP, or TXT/CSV file.`
    );
  }

  const base64Data = await readFileAsBase64(file);
  return {
    mimeType,
    base64Data,
    isImage: mimeType.startsWith('image/'),
  };
}

