import React from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import {
  FOCUSABLE_SELECTOR,
  isElementFocusableInTree,
  resolveFocusTrapWrapTarget,
} from '../hooks/useFocusTrap';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export const MAX_ERROR_MESSAGE_LEN = 280;

/**
 * Formats and truncates caught runtime/chunk error messages so giant minified stacks
 * never blow out recovery dialogs.
 */
export function formatBoundaryErrorMessage(
  error: unknown,
  fallback: string,
  maxLen = MAX_ERROR_MESSAGE_LEN
): string {
  const raw =
    error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message.trim()
      : typeof error === 'string'
      ? error.trim()
      : '';
  const text = raw || fallback;
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export interface RetryableLazyHandle<T extends React.ComponentType<any>> {
  getComponent: () => React.LazyExoticComponent<T>;
  reset: () => void;
}

/**
 * Wraps React.lazy() so transient chunk import rejections can be cleared via reset(),
 * producing a fresh lazy wrapper that genuinely re-invokes the dynamic import on retry.
 */
export function createRetryableLazy<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
): RetryableLazyHandle<T> {
  let cached: React.LazyExoticComponent<T> | null = null;
  return {
    getComponent() {
      if (!cached) {
        cached = React.lazy(loader);
      }
      return cached;
    },
    reset() {
      cached = null;
    },
  };
}

/**
 * Returns a sanitized `origin + pathname` URL for history.replaceState, or `null`
 * on opaque origins (`"null"`) and local `file:` URLs where replaceState would fail
 * or construct an invalid `"null/..."` path.
 */
export function resolveSafeResetUrl(loc: {
  origin: string;
  pathname: string;
  protocol: string;
}): string | null {
  if (!loc.origin || loc.origin === 'null' || loc.protocol === 'file:') {
    return null;
  }
  return `${loc.origin}${loc.pathname || '/'}`;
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
      errorMessage: formatBoundaryErrorMessage(
        error,
        'Unexpected rendering error in BELLUM Atlas.'
      ),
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
      const cleanUrl = resolveSafeResetUrl(window.location);
      if (cleanUrl) {
        window.history.replaceState({}, '', cleanUrl);
      }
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
        className="w-screen min-h-viewport max-h-screen overflow-y-auto bg-[#0a1017] text-[#efeae0] flex items-start sm:items-center justify-center p-4 sm:p-6"
      >
        <div className="war-panel my-auto max-w-md w-full rounded-2xl p-6 space-y-4 border border-[#c93b3e]/45">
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

export interface ModalErrorBoundaryProps {
  modalName: string;
  onClose: () => void;
  onRetry?: () => void;
  onErrorToast?: (message: string) => void;
  children: React.ReactNode;
}

/**
 * Isolates lazy-loaded modal chunks and modal rendering errors so a transient chunk
 * failure never tears down the interactive EuropeMap canvas.
 */
export class ModalErrorBoundary extends React.Component<
  ModalErrorBoundaryProps,
  ErrorBoundaryState
> {
  private panelRef = React.createRef<HTMLDivElement>();
  private retryBtnRef = React.createRef<HTMLButtonElement>();
  private previouslyFocused: HTMLElement | null = null;
  private focusRafId = 0;

  constructor(props: ModalErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: formatBoundaryErrorMessage(error, 'Unable to load modal module.'),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[BELLUM ModalErrorBoundary:${this.props.modalName}]`, error, info.componentStack);
    this.props.onErrorToast?.(`${this.props.modalName} failed to load — atlas session preserved`);
  }

  private restorePreviousFocus = () => {
    if (this.focusRafId) {
      window.cancelAnimationFrame(this.focusRafId);
      this.focusRafId = 0;
    }
    const prev = this.previouslyFocused;
    this.previouslyFocused = null;
    if (prev && prev.isConnected && typeof prev.focus === 'function') {
      prev.focus();
    }
  };

  componentDidUpdate(_prevProps: ModalErrorBoundaryProps, prevState: ErrorBoundaryState): void {
    if (!prevState.hasError && this.state.hasError) {
      this.previouslyFocused =
        typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      this.focusRafId = window.requestAnimationFrame(() => {
        this.focusRafId = 0;
        this.retryBtnRef.current?.focus();
      });
    }
  }

  componentWillUnmount(): void {
    this.restorePreviousFocus();
  }

  handleRetry = () => {
    if (this.focusRafId) {
      window.cancelAnimationFrame(this.focusRafId);
      this.focusRafId = 0;
    }
    this.props.onRetry?.();
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleClose = () => {
    this.restorePreviousFocus();
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onClose();
  };

  handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.handleClose();
      return;
    }
    if (e.key === 'Tab') {
      const container = this.panelRef.current;
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => isElementFocusableInTree(el, container));
      if (focusables.length === 0) return;
      const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const currentIdx = activeEl ? focusables.indexOf(activeEl) : -1;
      const nextIdx = resolveFocusTrapWrapTarget(currentIdx, focusables.length, e.shiftKey);
      if (nextIdx !== null) {
        e.preventDefault();
        focusables[nextIdx]?.focus();
      }
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={`${this.props.modalName} load error`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        onClick={this.handleClose}
        onKeyDown={this.handleDialogKeyDown}
      >
        <div
          ref={this.panelRef}
          tabIndex={-1}
          className="war-panel max-w-sm w-full rounded-2xl p-5 space-y-3 border border-[#c93b3e]/50 shadow-2xl focus:outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#ff8587] shrink-0" />
              <h3 className="font-display text-sm font-bold text-[#f7f2e7]">
                {this.props.modalName} Unavailable
              </h3>
            </div>
            <button
              onClick={this.handleClose}
              aria-label={`Close ${this.props.modalName} error`}
              className="p-1 text-[#8f9cab] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#c7d0dc] leading-relaxed">
            This dialog could not load, but your map position and timeline remain intact.
          </p>
          <div className="rounded-lg bg-[#0c121b] border border-white/10 p-2.5 font-mono-tech text-[10.5px] text-[#ffaaaa] break-words">
            {this.state.errorMessage}
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              ref={this.retryBtnRef}
              onClick={this.handleRetry}
              className="flex-1 py-1.5 px-3 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/50 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
            >
              Retry
            </button>
            <button
              onClick={this.handleClose}
              className="py-1.5 px-3 rounded-lg bg-[#16202e] border border-white/15 text-xs font-medium text-[#dce4ee] hover:border-[#d4a857]/40 transition cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    );
  }
}
