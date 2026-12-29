export function formatAuthError(err: unknown, currentHostname?: string): string | null {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || 'Sign in failed.');
  const host =
    currentHostname ??
    (typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '');

  if (code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return host
      ? `This domain (${host}) is not authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`
      : 'This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google sign-in is not enabled for this Firebase project. Enable Google under Firebase Console → Authentication → Sign-in method.';
  }
  if (
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return 'Browser storage or third-party site data required for Google sign-in is blocked in this embedded view. Allow site cookies/storage or open the app in a new tab and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google Sign-In. Check your internet connection and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled in Firebase Authentication. Contact your administrator.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many sign-in attempts in a short time. Wait a moment and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with the same email under a different sign-in method.';
  }
  if (rawMessage.includes('Pending promise was never set') || code === 'auth/internal-error') {
    return 'The sign-in popup was interrupted before finishing. Wait a moment and click "Sign in with Google" once to retry.';
  }

  return formatReadableAppError(err, 'Sign in failed.');
}

export function formatReadableAppError(
  err: unknown,
  fallback = 'An unexpected error occurred.'
): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw.trim()) return fallback;

  try {
    const parsed = JSON.parse(raw) as {
      error?: unknown;
      operationType?: unknown;
      path?: unknown;
    };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      const op = typeof parsed.operationType === 'string' ? parsed.operationType : '';
      const path = typeof parsed.path === 'string' ? parsed.path : '';
      if (op && path) {
        return `${parsed.error} (${op} on ${path})`;
      }
      return parsed.error;
    }
  } catch {
    // Plain non-JSON error message
  }

  return raw;
}
