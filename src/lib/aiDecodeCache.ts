import type { AiOrderLineResult } from '../types/fitting';

const STORAGE_KEY = 'hazmat_ai_decode_cache_v1';
const MAX_ENTRIES = 300;

interface CachedAiDecodeEntry {
  sig: string;
  updatedAt: number;
  result: AiOrderLineResult;
}

const memoryCache = new Map<string, CachedAiDecodeEntry>();
let hydrated = false;

function normalizeLineKey(rawLine: string): string {
  return (rawLine || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function hydrateFromStorage(): void {
  if (hydrated) return;
  hydrated = true;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedAiDecodeEntry>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object' && v.result && typeof v.sig === 'string') {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // Ignore storage parse failures
  }
}

function persistToStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (memoryCache.size > MAX_ENTRIES) {
      const sorted = Array.from(memoryCache.entries()).sort(
        (a, b) => a[1].updatedAt - b[1].updatedAt
      );
      const excess = memoryCache.size - MAX_ENTRIES;
      for (let i = 0; i < excess; i++) {
        memoryCache.delete(sorted[i][0]);
      }
    }
    const obj: Record<string, CachedAiDecodeEntry> = {};
    for (const [k, v] of memoryCache.entries()) {
      obj[k] = v;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota/private-mode failures
  }
}

export function buildAiCacheSignature(catalogueSize: number, hazmatSize: number): string {
  return `v1:${catalogueSize}:${hazmatSize}`;
}

export function getCachedAiDecodeResult(
  rawLine: string,
  sig: string
): AiOrderLineResult | undefined {
  hydrateFromStorage();
  const key = normalizeLineKey(rawLine);
  if (!key) return undefined;
  const entry = memoryCache.get(key);
  if (!entry || entry.sig !== sig) return undefined;
  entry.updatedAt = Date.now();
  return entry.result;
}

export function saveCachedAiDecodeResults(
  items: Array<{ line: string; result: AiOrderLineResult }>,
  sig: string
): void {
  hydrateFromStorage();
  let changed = false;
  const now = Date.now();
  for (const { line, result } of items) {
    if (!result || result.matchSource === 'NOT_FOUND') continue;
    const key = normalizeLineKey(line);
    if (!key) continue;
    memoryCache.set(key, {
      sig,
      updatedAt: now,
      result,
    });
    changed = true;
  }
  if (changed) {
    persistToStorage();
  }
}

export function clearAiDecodeCache(): void {
  memoryCache.clear();
  hydrated = true;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}
