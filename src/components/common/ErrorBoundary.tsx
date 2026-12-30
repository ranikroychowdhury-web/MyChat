import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('MyChat ErrorBoundary caught runtime error:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetSessionAndReload = async () => {
    try {
      window.localStorage.clear();
    } catch {
      // Ignore storage errors
    }
    try {
      window.sessionStorage.clear();
    } catch {
      // Ignore storage errors
    }
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
    } catch {
      // Ignore cache/SW cleanup errors
    }
    window.location.href = '/';
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message = this.state.error?.message || 'An unexpected runtime error occurred.';
    const stackText = [
      this.state.error?.stack,
      this.state.errorInfo?.componentStack
        ? `Component Stack:${this.state.errorInfo.componentStack}`
        : null,
    ]
      .filter(Boolean)
      .join('\n\n');

    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center overflow-y-auto bg-[#121218] p-4 text-zinc-100">
        <div className="w-full max-w-2xl rounded-2xl border border-[#9D4EDD]/45 bg-[#1E1B2E] p-6 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold text-white">
                MyChat ran into a rendering error
              </h1>
              <p className="mt-1 text-xs text-zinc-300">
                Use &ldquo;Reset Session &amp; Reload&rdquo; if a stale local session or cache caused this screen.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-rose-500/30 bg-[#121218] p-3.5">
            <p className="text-xs font-semibold text-rose-300">{message}</p>
            {stackText && (
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-zinc-400">
                {stackText}
              </pre>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void this.handleResetSessionAndReload()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-4 py-2 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] transition hover:brightness-110"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Session &amp; Reload
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-[#121218] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-[#9D4EDD] hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
              Reload Page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
