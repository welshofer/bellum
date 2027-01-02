import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

/**
 * Determines whether QuickStartTour should restore focus to a previously focused trigger
 * on dismiss/unmount, skipping restoration when disconnected or when a foreground modal is open.
 */
export function shouldRestoreTourFocus(
  prev: { isConnected?: boolean; focus?: unknown } | null | undefined,
  hasForegroundModal: boolean
): boolean {
  return Boolean(prev && prev.isConnected && typeof prev.focus === 'function' && !hasForegroundModal);
}

interface QuickStartTourProps {
  isOpen: boolean;
  onDismiss: () => void;
  onTryDDay: () => void;
  onTrySearch: () => void;
  onTryCompareStats: () => void;
  onTryQuiz: () => void;
}

export const QuickStartTour: React.FC<QuickStartTourProps> = ({
  isOpen,
  onDismiss,
  onTryDDay,
  onTrySearch,
  onTryCompareStats,
  onTryQuiz,
}) => {
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const focusNextOnStep0Ref = useRef(false);

  const restoreOriginatingFocus = useCallback(() => {
    const prev = previouslyFocusedRef.current;
    previouslyFocusedRef.current = null;
    if (!prev) return;
    window.requestAnimationFrame(() => {
      const hasModal =
        typeof document !== 'undefined' && Boolean(document.querySelector('[aria-modal="true"]'));
      if (shouldRestoreTourFocus(prev, hasModal)) {
        prev.focus();
      }
    });
  }, []);

  const handleDismiss = useCallback(() => {
    restoreOriginatingFocus();
    onDismiss();
  }, [onDismiss, restoreOriginatingFocus]);

  useEffect(() => {
    if (!isOpen) return;
    if (
      !previouslyFocusedRef.current &&
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body &&
      !dialogRef.current?.contains(document.activeElement)
    ) {
      previouslyFocusedRef.current = document.activeElement;
    }
    const rafId = window.requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  useEffect(() => {
    if (step === 0 && focusNextOnStep0Ref.current) {
      focusNextOnStep0Ref.current = false;
      const rafId = window.requestAnimationFrame(() => {
        nextBtnRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [step]);

  useEffect(() => {
    return () => {
      restoreOriginatingFocus();
    };
  }, [restoreOriginatingFocus]);

  if (!isOpen) return null;

  const steps = [
    {
      icon: <Compass className="w-4 h-4 text-[#f5cc74]" />,
      kicker: 'STEP 1 OF 4 · GLOBAL TIMELINE',
      title: '15 Years of Global WWII Day-by-Day',
      body: 'Scrub seamlessly from Japan’s 1931 Manchuria incursion through Blitzkrieg, Pearl Harbor, Stalingrad, D-Day, Hiroshima, and the 1946 Cold War dawn. Click the date plate anytime for quick jumps or press L to loop any lesson chapter.',
      ctaLabel: 'Jump to D-Day (Jun 6, 1944)',
      ctaIcon: <Play className="w-3.5 h-3.5" />,
      onAction: onTryDDay,
    },
    {
      icon: <Search className="w-4 h-4 text-[#7ec4ff]" />,
      kicker: 'STEP 2 OF 4 · INSTANT DISCOVERY',
      title: 'Search Anything (⌘K) & Click Dossiers',
      body: 'Press ⌘K (or /) to search 200+ battles, divisions, carriers, fortresses, Pacific atolls, and commanders—or type any date like "1942-06-04". Click any unit on the map to follow its multi-year odyssey!',
      ctaLabel: 'Open Global Search',
      ctaIcon: <Search className="w-3.5 h-3.5" />,
      onAction: onTrySearch,
    },
    {
      icon: <BarChart3 className="w-4 h-4 text-[#ff9d9f]" />,
      kicker: 'STEP 3 OF 4 · STRATEGIC ANALYSIS',
      title: 'Compare Frontlines & Scrub Telemetry',
      body: 'Press G to overlay dashed Ghost Frontlines (Dec ’41, Peak ’42, D-Day ’44, V-E ’45) directly over today’s map, or press S to open interactive 1931–1946 SVG sparklines you can click and scrub directly.',
      ctaLabel: 'Enable Compare + Stats',
      ctaIcon: <BarChart3 className="w-3.5 h-3.5" />,
      onAction: onTryCompareStats,
    },
    {
      icon: <Trophy className="w-4 h-4 text-[#6be0a6]" />,
      kicker: 'STEP 4 OF 4 · CLASSROOM TOOLKIT',
      title: 'Quiz Mode, Range Ruler & Slide Deck',
      body: 'Measure real great-circle distances vs B-29/Spitfire ranges (M), build custom teacher Slide Decks (B), export high-res annotated PNG slides, toggle Colorblind-Safe palettes, or test students with the live Strategy Quiz (Q)!',
      ctaLabel: 'Launch Strategy Quiz',
      ctaIcon: <Trophy className="w-3.5 h-3.5" />,
      onAction: onTryQuiz,
    },
  ];

  const active = steps[step];

  return (
    <aside
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="quick-start-tour-title"
      aria-label="BELLUM Quick-Start Interactive Tour"
      className="war-panel war-fade-in absolute top-16 left-1/2 -translate-x-1/2 z-40 w-[410px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-140px)] flex flex-col rounded-2xl border border-[#d4a857]/55 shadow-2xl overflow-hidden focus:outline-none"
    >
      <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-[#0d1521]/95">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#f5cc74]" />
          <span className="font-mono-tech text-[10px] font-bold tracking-widest uppercase text-[#f5cc74]">
            {active.kicker}
          </span>
        </div>
        <button
          onClick={handleDismiss}
          aria-label="Dismiss Quick-Start Tour"
          className="p-1 text-[#8f9cab] hover:text-white transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3 overflow-y-auto">
        <div className="flex items-center gap-2">
          {active.icon}
          <h3 id="quick-start-tour-title" className="font-display text-sm font-bold text-[#f7f2e7]">
            {active.title}
          </h3>
        </div>
        <p className="text-xs leading-relaxed text-[#d4dce6]">
          {active.body}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            onClick={active.onAction}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4a857]/50 bg-[#d4a857]/16 text-[#fae0a2] hover:bg-[#d4a857]/26 text-[11px] font-semibold transition cursor-pointer"
          >
            {active.ctaIcon}
            {active.ctaLabel}
          </button>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {step > 0 && (
              <button
                onClick={() => {
                  if (step === 1) focusNextOnStep0Ref.current = true;
                  setStep((s) => Math.max(0, s - 1));
                }}
                aria-label="Previous tour step"
                className="p-1.5 rounded-lg border border-white/10 text-[#9aa6b5] hover:text-white transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
            {step < steps.length - 1 ? (
              <button
                ref={nextBtnRef}
                onClick={() => setStep((s) => s + 1)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#d4a857] text-[#0c1118] text-[11px] font-bold hover:brightness-110 transition cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={handleDismiss}
                className="px-3 py-1.5 rounded-lg bg-[#d4a857] text-[#0c1118] text-[11px] font-bold hover:brightness-110 transition cursor-pointer"
              >
                Start Exploring
              </button>
            )}
          </div>
        </div>

        {/* Step progress dots */}
        <div className="flex items-center justify-between pt-1 border-t border-white/8">
          <div className="flex items-center gap-0.5">
            {steps.map((_, i) => (
              <button
                key={i}
                aria-label={`Go to tour step ${i + 1}`}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => setStep(i)}
                className="min-w-[24px] min-h-[24px] flex items-center justify-center rounded-full cursor-pointer group"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all ${
                    i === step ? 'w-5 bg-[#f5cc74]' : 'w-1.5 bg-white/25 group-hover:bg-white/50'
                  }`}
                />
              </button>
            ))}
          </div>
          <button
            onClick={handleDismiss}
            className="font-mono-tech text-[9.5px] text-[#8d9aa9] hover:text-[#f5cc74] cursor-pointer"
          >
            Skip Tour
          </button>
        </div>
      </div>
    </aside>
  );
};
