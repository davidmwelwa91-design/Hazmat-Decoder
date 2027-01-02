import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreConnectionError,
  OperationType,
  withFirestoreRetry,
} from '../firebase';
import {
  FlaggedItemInput,
  FlaggedItemRecord,
  FlaggedItemSeverity,
  FlaggedItemSource,
  FlaggedItemStatus,
  FlaggedItemType,
} from '../../types/fitting';
import { cleanStr, shortHash } from './catalogueCore';

export const FLAGGED_LIMITS = {
  id: 128,
  rawInput: 500,
  normalizedCode: 120,
  reason: 400,
  detectedSummary: 400,
  suggestedHazmatCode: 120,
  matchedFittingId: 128,
  investigationNotes: 1500,
  resolvedHazmatCode: 120,
  resolvedCatalogueCode: 120,
  resolvedBy: 128,
  reportedBy: 128,
  reportedByEmail: 256,
} as const;

export const ALLOWED_FLAGGED_ITEM_KEYS: ReadonlySet<string> = new Set([
  'id',
  'rawInput',
  'normalizedCode',
  'source',
  'flagType',
  'severity',
  'status',
  'reason',
  'detectedSummary',
  'suggestedHazmatCode',
  'matchedFittingId',
  'investigationNotes',
  'resolvedHazmatCode',
  'resolvedCatalogueCode',
  'resolvedBy',
  'resolvedAt',
  'reportedBy',
  'reportedByEmail',
  'createdAt',
  'updatedAt',
]);

const VALID_SOURCES: ReadonlySet<FlaggedItemSource> = new Set([
  'SINGLE_DECODE',
  'ORDER_DECODE',
  'STOCK_FLAG',
  'MANUAL_FLAG',
]);

const VALID_TYPES: ReadonlySet<FlaggedItemType> = new Set([
  'NOT_FOUND',
  'UNCONFIRMED_PATTERN',
  'MISSING_HAZMAT_CODE',
  'THREAD_MISMATCH',
  'AI_UNCERTAIN',
  'MANUAL_INVESTIGATION',
]);

const VALID_SEVERITIES: ReadonlySet<FlaggedItemSeverity> = new Set(['HIGH', 'MEDIUM', 'LOW']);
const VALID_STATUSES: ReadonlySet<FlaggedItemStatus> = new Set([
  'OPEN',
  'INVESTIGATING',
  'RESOLVED',
  'DISMISSED',
]);

const SESSION_DEDUP_STORAGE_KEY = 'hf_flagged_items_session_v1';
const sessionLoggedKeys = new Set<string>();
let sessionStorageLoaded = false;

function loadSessionDedupKeys(): void {
  if (sessionStorageLoaded) return;
  sessionStorageLoaded = true;
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const raw = window.sessionStorage.getItem(SESSION_DEDUP_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed.slice(0, 250)) {
        if (typeof item === 'string') sessionLoggedKeys.add(item);
      }
    }
  } catch {
    // Ignore storage read failures
  }
}

function recordSessionDedupKey(key: string): void {
  sessionLoggedKeys.add(key);
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const arr = Array.from(sessionLoggedKeys).slice(-250);
    window.sessionStorage.setItem(SESSION_DEDUP_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota issues
  }
}

export function safeFlaggedSource(val: unknown): FlaggedItemSource {
  return typeof val === 'string' && VALID_SOURCES.has(val as FlaggedItemSource)
    ? (val as FlaggedItemSource)
    : 'SINGLE_DECODE';
}

export function safeFlaggedType(val: unknown): FlaggedItemType {
  return typeof val === 'string' && VALID_TYPES.has(val as FlaggedItemType)
    ? (val as FlaggedItemType)
    : 'NOT_FOUND';
}

export function safeFlaggedSeverity(val: unknown): FlaggedItemSeverity {
  return typeof val === 'string' && VALID_SEVERITIES.has(val as FlaggedItemSeverity)
    ? (val as FlaggedItemSeverity)
    : 'MEDIUM';
}

export function safeFlaggedStatus(val: unknown): FlaggedItemStatus {
  return typeof val === 'string' && VALID_STATUSES.has(val as FlaggedItemStatus)
    ? (val as FlaggedItemStatus)
    : 'OPEN';
}

export function makeFlaggedLogId(rawInput: string): string {
  const slug =
    rawInput
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'ITEM';
  const hash = shortHash(rawInput.trim().toUpperCase());
  const rand = Math.random().toString(36).slice(2, 8);
  const id = `flg_${slug}_${hash}_${rand}`;
  return id.slice(0, FLAGGED_LIMITS.id);
}

export function sanitizeFlaggedItemInput(
  input: FlaggedItemInput,
  reporter: { uid: string; email?: string | null }
): Omit<FlaggedItemRecord, 'id' | 'createdAt' | 'updatedAt'> {
  const rawInput = cleanStr(input.rawInput, FLAGGED_LIMITS.rawInput) || 'UNKNOWN_INPUT';
  const normalizedCode = cleanStr(
    (input.normalizedCode || '').toUpperCase(),
    FLAGGED_LIMITS.normalizedCode
  );
  const reason =
    cleanStr(input.reason, FLAGGED_LIMITS.reason) ||
    'Flagged during decoding for Main Admin investigation.';
  const reportedByEmail = cleanStr(reporter.email || '', FLAGGED_LIMITS.reportedByEmail);

  return {
    rawInput,
    normalizedCode,
    source: safeFlaggedSource(input.source),
    flagType: safeFlaggedType(input.flagType),
    severity: safeFlaggedSeverity(input.severity),
    // Server rules enforce new reports always start OPEN with empty resolution fields
    status: 'OPEN',
    reason,
    detectedSummary: cleanStr(input.detectedSummary || '', FLAGGED_LIMITS.detectedSummary),
    suggestedHazmatCode: cleanStr(
      (input.suggestedHazmatCode || '').toUpperCase(),
      FLAGGED_LIMITS.suggestedHazmatCode
    ),
    matchedFittingId: cleanStr(input.matchedFittingId || '', FLAGGED_LIMITS.matchedFittingId),
    investigationNotes: '',
    resolvedHazmatCode: '',
    resolvedCatalogueCode: '',
    resolvedBy: '',
    resolvedAt: null,
    reportedBy: cleanStr(reporter.uid, FLAGGED_LIMITS.reportedBy),
    reportedByEmail,
  };
}

export function buildFlaggedSessionKey(input: FlaggedItemInput): string {
  const codeKey = (input.normalizedCode || input.rawInput || '').trim().toUpperCase();
  return `${safeFlaggedSource(input.source)}|${safeFlaggedType(input.flagType)}|${codeKey}`;
}

export async function logFlaggedItem(
  input: FlaggedItemInput,
  options: { skipSessionDedup?: boolean } = {}
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user?.uid) return false;
  const rawTrimmed = (input.rawInput || '').trim();
  if (!rawTrimmed) return false;

  loadSessionDedupKeys();
  const dedupKey = buildFlaggedSessionKey(input);
  if (!options.skipSessionDedup && sessionLoggedKeys.has(dedupKey)) {
    return false;
  }

  const id = makeFlaggedLogId(rawTrimmed);
  const path = `flaggedItems/${id}`;
  const cleanPayload = sanitizeFlaggedItemInput(input, {
    uid: user.uid,
    email: user.email,
  });

  try {
    await setDoc(doc(db, 'flaggedItems', id), {
      id,
      ...cleanPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    recordSessionDedupKey(dedupKey);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchFlaggedItems(maxDocs = 200): Promise<FlaggedItemRecord[]> {
  const capped = Math.max(1, Math.min(500, Math.round(maxDocs)));
  const path = 'flaggedItems';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(capped));
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs.map((d) => ({
      ...(d.data() as FlaggedItemRecord),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOpenFlaggedCount(): Promise<number> {
  const path = 'flaggedItems';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['OPEN', 'INVESTIGATING'])
    );
    const snap = await withFirestoreRetry(() => getCountFromServer(q));
    return snap.data().count;
  } catch (error) {
    if (isFirestoreConnectionError(error)) {
      console.warn('Skipping open flagged count while Firestore connection is unavailable.');
      return 0;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface FlaggedItemUpdatePatch {
  severity?: FlaggedItemSeverity;
  status?: FlaggedItemStatus;
  reason?: string;
  detectedSummary?: string;
  suggestedHazmatCode?: string;
  matchedFittingId?: string;
  investigationNotes?: string;
  resolvedHazmatCode?: string;
  resolvedCatalogueCode?: string;
}

export async function updateFlaggedItem(
  id: string,
  patch: FlaggedItemUpdatePatch
): Promise<FlaggedItemRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Main Admin authentication required.');
  const path = `flaggedItems/${id}`;
  const ref = doc(db, 'flaggedItems', id);

  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.severity !== undefined) {
    updates.severity = safeFlaggedSeverity(patch.severity);
  }
  if (patch.status !== undefined) {
    const nextStatus = safeFlaggedStatus(patch.status);
    updates.status = nextStatus;
    if (nextStatus === 'RESOLVED' || nextStatus === 'DISMISSED') {
      updates.resolvedBy = cleanStr(uid, FLAGGED_LIMITS.resolvedBy);
      updates.resolvedAt = serverTimestamp();
    } else {
      updates.resolvedBy = '';
      updates.resolvedAt = null;
    }
  }
  if (patch.reason !== undefined) {
    const cleanedReason = cleanStr(patch.reason, FLAGGED_LIMITS.reason);
    if (cleanedReason) updates.reason = cleanedReason;
  }
  if (patch.detectedSummary !== undefined) {
    updates.detectedSummary = cleanStr(patch.detectedSummary, FLAGGED_LIMITS.detectedSummary);
  }
  if (patch.suggestedHazmatCode !== undefined) {
    updates.suggestedHazmatCode = cleanStr(
      patch.suggestedHazmatCode.toUpperCase(),
      FLAGGED_LIMITS.suggestedHazmatCode
    );
  }
  if (patch.matchedFittingId !== undefined) {
    updates.matchedFittingId = cleanStr(patch.matchedFittingId, FLAGGED_LIMITS.matchedFittingId);
  }
  if (patch.investigationNotes !== undefined) {
    updates.investigationNotes = cleanStr(
      patch.investigationNotes,
      FLAGGED_LIMITS.investigationNotes
    );
  }
  if (patch.resolvedHazmatCode !== undefined) {
    updates.resolvedHazmatCode = cleanStr(
      patch.resolvedHazmatCode.toUpperCase(),
      FLAGGED_LIMITS.resolvedHazmatCode
    );
  }
  if (patch.resolvedCatalogueCode !== undefined) {
    updates.resolvedCatalogueCode = cleanStr(
      patch.resolvedCatalogueCode.toUpperCase(),
      FLAGGED_LIMITS.resolvedCatalogueCode
    );
  }

  try {
    await updateDoc(ref, updates);
    const fresh = await getDoc(ref);
    if (fresh.exists()) {
      return { ...(fresh.data() as FlaggedItemRecord), id: fresh.id };
    }
    throw new Error('Updated log entry could not be reloaded.');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFlaggedItem(id: string): Promise<void> {
  const path = `flaggedItems/${id}`;
  try {
    await deleteDoc(doc(db, 'flaggedItems', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
