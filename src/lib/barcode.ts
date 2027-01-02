import QRCode from 'qrcode';

export interface BinLabelItem {
  id: string;
  itemCode: string;
  secondaryCode: string;
  description: string;
  binLocation: string;
  brand?: string;
  qrPayload?: string;
}

// Code 128B patterns (codes 0..106) encoded as 6 bar/space widths; Stop = 106 (7 widths)
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

export interface Code128EncodedBars {
  normalizedText: string;
  totalModules: number;
  bars: Array<{ x: number; width: number }>;
}

export function sanitizeCode128Text(raw: string): string {
  const ascii = raw
    .trim()
    .replace(/[^\x20-\x7E]/g, '-')
    .slice(0, 32);
  return ascii || 'HYDRAFORGE';
}

export function encodeCode128B(rawText: string): Code128EncodedBars {
  const text = sanitizeCode128Text(rawText);
  const startCode = 104; // Code B start
  const codes: number[] = [startCode];
  let checksum = startCode;

  for (let i = 0; i < text.length; i++) {
    const codeVal = text.charCodeAt(i) - 32;
    const clamped = codeVal >= 0 && codeVal <= 94 ? codeVal : 13; // '-' fallback
    codes.push(clamped);
    checksum += clamped * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(106); // Stop symbol

  const bars: Array<{ x: number; width: number }> = [];
  let cursor = 0;
  for (const sym of codes) {
    const pattern = CODE128_PATTERNS[sym] || CODE128_PATTERNS[0];
    for (let j = 0; j < pattern.length; j++) {
      const w = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  }

  return {
    normalizedText: text,
    totalModules: cursor,
    bars,
  };
}

export async function generateQrDataUrl(text: string, sizePx = 140): Promise<string> {
  const payload = text.trim() || 'HYDRAFORGE';
  return QRCode.toDataURL(payload, {
    width: sizePx,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111111',
      light: '#FFFFFF',
    },
  });
}
