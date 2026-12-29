import { describe, expect, it } from 'vitest';
import { formatAuthError, formatReadableAppError } from '../lib/authErrors';

describe('Firebase Auth and profile error formatting', () => {
  it('suppresses cancelled popup requests cleanly', () => {
    expect(formatAuthError({ code: 'auth/cancelled-popup-request', message: 'Cancelled' })).toBeNull();
  });

  it('formats unauthorized-domain errors with the active hostname', () => {
    const msg = formatAuthError(
      { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
      'custom.example.com'
    );
    expect(msg).toContain('custom.example.com');
    expect(msg).toContain('Authorized domains');
  });

  it('formats popup blocked, closed, storage restricted, and interrupted popup errors', () => {
    expect(formatAuthError({ code: 'auth/popup-blocked' })).toContain('blocked');
    expect(formatAuthError({ code: 'auth/popup-closed-by-user' })).toContain('closed before finishing');
    expect(formatAuthError({ code: 'auth/web-storage-unsupported' })).toContain('new tab');
    expect(formatAuthError({ code: 'auth/operation-not-supported-in-this-environment' })).toContain('new tab');
    expect(formatAuthError(new Error('Pending promise was never set'))).toContain('interrupted');
    expect(formatAuthError({ code: 'auth/internal-error' })).toContain('interrupted');
    expect(formatAuthError({ code: 'auth/network-request-failed' })).toContain('Network error');
    expect(formatAuthError({ code: 'auth/user-disabled' })).toContain('disabled');
  });

  it('unwraps structured FirestoreErrorInfo JSON strings into readable messages', () => {
    const rawJson = JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'users/abc123',
      authInfo: { userId: 'abc123', email: 'test@example.com' },
    });
    expect(formatReadableAppError(new Error(rawJson))).toBe(
      'Missing or insufficient permissions. (write on users/abc123)'
    );
    expect(formatReadableAppError(new Error('Plain failure'))).toBe('Plain failure');
    expect(formatReadableAppError(null, 'Fallback msg')).toBe('Fallback msg');
  });
});
