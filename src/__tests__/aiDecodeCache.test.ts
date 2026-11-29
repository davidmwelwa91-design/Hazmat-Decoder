import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildAiCacheSignature,
  clearAiDecodeCache,
  getCachedAiDecodeResult,
  saveCachedAiDecodeResults,
} from '../lib/aiDecodeCache';
import type { AiOrderLineResult } from '../types/fitting';

function makeResult(overrides: Partial<AiOrderLineResult> = {}): AiOrderLineResult {
  return {
    lineNumber: 1,
    originalLine: '1/2 JIC female swivel',
    extractedCode: 'JICF0808',
    matchSource: 'AI_ASSISTED',
    confidence: 'HIGH',
    uncertain: false,
    uncertaintyReason: '',
    fittingDescription: '1/2" Female JIC 37° Swivel',
    category: 'JIC',
    jachrisCode: 'JICF0808',
    regularCode: 'FJX-08-08',
    supplierItemCode: 'JICF0808',
    gatesCode: '8GS-8FJX',
    size: '-08 (1/2")',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37°',
    connectionType: 'Female JIC 37° Swivel',
    notes: 'Matched from catalogue',
    ...overrides,
  };
}

describe('aiDecodeCache', () => {
  beforeEach(() => {
    clearAiDecodeCache();
  });

  it('builds consistent watermark signatures and caches normalized order lines', () => {
    const sig = buildAiCacheSignature(500, 120);
    expect(sig).toBe('v1:500:120');

    const sample = makeResult();
    saveCachedAiDecodeResults([{ line: '  2x   jicf0808 ', result: sample }], sig);

    const hit = getCachedAiDecodeResult('2X JICF0808', sig);
    expect(hit).toEqual(sample);
  });

  it('ignores NOT_FOUND results and invalidates entries when the catalogue signature changes', () => {
    const sig1 = buildAiCacheSignature(500, 120);
    const sig2 = buildAiCacheSignature(501, 120);

    saveCachedAiDecodeResults(
      [
        { line: 'unknown widget', result: makeResult({ matchSource: 'NOT_FOUND', confidence: 'LOW' }) },
        { line: 'valid adapter', result: makeResult({ originalLine: 'valid adapter' }) },
      ],
      sig1
    );

    expect(getCachedAiDecodeResult('unknown widget', sig1)).toBeUndefined();
    expect(getCachedAiDecodeResult('valid adapter', sig1)).toBeDefined();
    expect(getCachedAiDecodeResult('valid adapter', sig2)).toBeUndefined();
  });
});
