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

      return (
        <div className="min-h-screen bg-[#0B0D11] text-[#E6E9EF] flex items-center justify-center p-6">
          <div className="max-w-xl w-full bg-[#12161F] border border-[#252B38] rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold text-white">
                {isQuota ? 'Firestore Daily Quota Limit Reached' : 'Application Error'}
              </h1>
            </div>

            {isQuota ? (
              <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1A202D] hover:bg-[#232B3B] text-slate-200 border border-[#2C3547] text-sm font-medium rounded-md transition-colors"
                  >
                    Spark Quota Details
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-300 leading-relaxed break-words">{parsedDetail}</p>
            )}

            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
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
