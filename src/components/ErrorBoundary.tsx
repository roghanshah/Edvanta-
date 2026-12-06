import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Edvanta UI boundary caught error:', error);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#111C35] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#E5E2DA] bg-white p-6 space-y-4 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 border border-amber-200">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#111C35]">Something interrupted this screen</h1>
            <p className="text-xs leading-relaxed text-[#4B556B]">
              Your recent prompt, preferences, or saved cloud data remain safe. Reload the workspace
              to continue.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4A3ED6]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Reload Edvanta Workspace</span>
          </button>
        </div>
      </div>
    );
  }
}
