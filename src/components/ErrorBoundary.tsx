import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error in BELLUM Atlas.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[BELLUM ErrorBoundary]', error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleResetAtlas = () => {
    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, '', cleanUrl);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="w-screen h-screen bg-[#0a1017] text-[#efeae0] flex items-center justify-center p-6"
      >
        <div className="war-panel max-w-md w-full rounded-2xl p-6 space-y-4 border border-[#c93b3e]/45">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#c93b3e]/20 border border-[#ff7a7d]/40 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#ff8587]" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-[#f7f2e7]">
                War Room Render Interrupted
              </h1>
              <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                BELLUM Recovery Console
              </p>
            </div>
          </div>

          <p className="text-xs text-[#c7d0dc] leading-relaxed">
            An unexpected display error occurred while rendering the interactive atlas. Your session can recover immediately without losing access.
          </p>

          <div className="rounded-lg bg-[#0c121b] border border-white/10 p-3 font-mono-tech text-[11px] text-[#ffaaaa] break-words">
            {this.state.errorMessage}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={this.handleRetry}
              className="flex-1 py-2 px-3 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/50 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
            >
              Retry Render
            </button>
            <button
              onClick={this.handleResetAtlas}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#16202e] border border-white/15 text-xs font-medium text-[#dce4ee] hover:border-[#d4a857]/40 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
