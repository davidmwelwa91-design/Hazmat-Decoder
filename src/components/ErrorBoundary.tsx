import React from 'react';
import { AlertTriangle, ExternalLink, RotateCcw } from 'lucide-react';
import {
  FIRESTORE_PRICING_URL,
  FIRESTORE_UPGRADE_URL,
  isFirestoreQuotaError,
} from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let parsedDetail = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error) {
          parsedDetail = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'unknown path'})`;
        }
      } catch {
        // Plain error message
      }

      const isQuota = isFirestoreQuotaError(this.state.message);
      const isChunkError =
        /failed to fetch dynamically imported module|loading chunk|importing a module script failed/i.test(
          this.state.message
        );

      return (
        <div className="min-h-screen bg-surface-0 text-text flex items-center justify-center p-6">
          <div className="max-w-xl w-full bg-surface-1 border border-line rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold text-text">
                {isQuota
                  ? 'Firestore Daily Quota Limit Reached'
                  : isChunkError
                    ? 'Update Available / View Failed to Load'
                    : 'Application Error'}
              </h1>
            </div>

            {isQuota ? (
              <div className="space-y-3 text-sm text-text leading-relaxed">
                <p>
                  This Firebase project has exceeded its free-tier daily Firestore read units (50,000 read units/day on the Spark plan). Free-tier daily quotas automatically reset tomorrow, or you can upgrade the Firestore database billing tier in the Firebase Console.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={FIRESTORE_UPGRADE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium rounded-md transition-colors"
                  >
                    Upgrade Firestore Plan
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={FIRESTORE_PRICING_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-surface-2 hover:bg-line text-text border border-line text-sm font-medium rounded-md transition-colors"
                  >
                    Spark Quota Details
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : isChunkError ? (
              <p className="text-sm text-text leading-relaxed">
                A view could not be loaded because the app was just updated or the connection was briefly interrupted. Reload the application to fetch the latest version.
              </p>
            ) : (
              <p className="text-sm text-text leading-relaxed break-words">{parsedDetail}</p>
            )}

            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
