import { describe, expect, it, vi } from 'vitest';
import {
  isFirestoreConnectionError,
  isFirestorePermissionError,
  isFirestoreQuotaError,
  withFirestoreRetry,
} from '../lib/firebase';

describe('Firestore error classifiers', () => {
  it('classifies connection failures separately from permission and quota errors', () => {
    expect(isFirestoreConnectionError(new Error('Connection failed.'))).toBe(true);
    expect(isFirestoreConnectionError({ code: 'unavailable', message: 'The service is currently unavailable.' })).toBe(true);
    expect(isFirestoreConnectionError(new Error('Failed to get document because the client is offline.'))).toBe(true);
    expect(isFirestoreConnectionError(new Error('Missing or insufficient permissions.'))).toBe(false);
    expect(isFirestoreConnectionError(new Error('Quota exceeded.'))).toBe(false);
  });

  it('classifies permission and quota errors accurately', () => {
    expect(isFirestorePermissionError(new Error('Missing or insufficient permissions.'))).toBe(true);
    expect(isFirestorePermissionError({ code: 'permission-denied' })).toBe(true);
    expect(isFirestorePermissionError(new Error('Connection failed.'))).toBe(false);

    expect(isFirestoreQuotaError({ code: 'resource-exhausted', message: 'Quota exceeded.' })).toBe(true);
    expect(isFirestoreQuotaError(new Error('Connection failed.'))).toBe(false);
  });
});

describe('withFirestoreRetry', () => {
  it('retries once on transient connection failures and succeeds', async () => {
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('Connection failed.'))
      .mockResolvedValueOnce('ok');

    await expect(withFirestoreRetry(op, 2, 1)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
  });

  it('does not retry on permission denials or quota exhaustion', async () => {
    const permOp = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new Error('Missing or insufficient permissions.'));
    await expect(withFirestoreRetry(permOp, 2, 1)).rejects.toThrow('permissions');
    expect(permOp).toHaveBeenCalledTimes(1);

    const quotaOp = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new Error('Quota exceeded.'));
    await expect(withFirestoreRetry(quotaOp, 2, 1)).rejects.toThrow('Quota');
    expect(quotaOp).toHaveBeenCalledTimes(1);
  });
});
