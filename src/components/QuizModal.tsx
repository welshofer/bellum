import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, Compass, RotateCcw, Shuffle, Timer, Trophy, X, XCircle } from 'lucide-react';
import {
  QUIZ_QUESTIONS,
  QuizDifficulty,
  QuizQuestion,
  QuizTheaterBucket,
  matchesQuizTheater,
} from '../data/quizQuestions';
import { readStorage, writeStorage } from '../utils/storage';
import { playQuizCorrect, playQuizWrong } from '../utils/sound';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface QuizModalProps {
  isOpen: boolean;
  suspended?: boolean;
  onClose: () => void;
  onFocusQuestion: (date: string, center: [number, number], zoom: number) => void;
}

const LEGACY_BEST_SCORE_KEY = 'quiz_best_pct';
const BEST_SCORES_KEY = 'quiz_best_scores';
const QUIZ_DECK_KEY_RE = /^(all|standard|ap_history):(all|europe|pacific|global)$/;
const BLITZ_SECONDS = 30;

export type QuizBestScoreMap = Record<string, number>;

export function getQuizDeckKey(
  difficulty: 'all' | QuizDifficulty,
  theaterFilter: QuizTheaterBucket
): string {
  return `${difficulty}:${theaterFilter}`;
}

function isValidScoreMap(v: unknown): v is QuizBestScoreMap {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Loads per-deck best quiz scores keyed by `${difficulty}:${theaterFilter}`,
 * migrating any legacy numeric `quiz_best_pct` record into `all:all`.
 */
export function loadQuizBestScores(): QuizBestScoreMap {
  const rawMap = readStorage<QuizBestScoreMap>(BEST_SCORES_KEY, {}, isValidScoreMap);
  const cleaned: QuizBestScoreMap = {};
  for (const [k, v] of Object.entries(rawMap)) {
    if (
      QUIZ_DECK_KEY_RE.test(k) &&
      typeof v === 'number' &&
      Number.isFinite(v) &&
      v >= 0 &&
      v <= 100
    ) {
      cleaned[k] = Math.round(v);
    }
  }
  if (cleaned['all:all'] === undefined) {
    const legacy = readStorage<number>(
      LEGACY_BEST_SCORE_KEY,
      0,
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100
    );
    if (legacy > 0) {
      cleaned['all:all'] = Math.round(legacy);
    }
  }
  return cleaned;
}

/**
 * Updates the active deck's personal best percentage only when strictly improved.
 */
export function recordQuizBestScore(
  scores: QuizBestScoreMap,
  difficulty: 'all' | QuizDifficulty,
  theaterFilter: QuizTheaterBucket,
  pct: number
): { next: QuizBestScoreMap; improved: boolean } {
  const safePct = Number.isFinite(pct) ? Math.min(100, Math.max(0, Math.round(pct))) : 0;
  const key = getQuizDeckKey(difficulty, theaterFilter);
  const prev = scores[key] ?? 0;
  if (safePct <= prev) {
    return { next: scores, improved: false };
  }
  return {
    next: { ...scores, [key]: safePct },
    improved: true,
  };
}

export type QuizKeyAction =
  | { type: 'none' }
  | { type: 'pick'; index: number }
  | { type: 'next' }
  | { type: 'restart' }
  | { type: 'reframe' };

export function shouldResetQuizForFilterChange<T>(current: T, next: T): boolean {
  return current !== next;
}

export interface MissedQuizItem {
  question: QuizQuestion;
  pickedIndex: number; // -1 for Timed Blitz expiration
}

/**
 * Deterministically shuffles a quiz deck with a seeded Fisher-Yates pass
 * without mutating the source array or dropping/duplicating questions.
 */
export function shuffleQuizDeck(
  questions: readonly QuizQuestion[],
  seed: number
): QuizQuestion[] {
  const copy = [...questions];
  if (copy.length <= 1) return copy;
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 1) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  for (let i = copy.length - 1; i > 0; i--) {
    // Mulberry32 step
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const rand = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    const j = Math.floor(rand * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function selectQuizDeck(
  questions: readonly QuizQuestion[],
  difficulty: 'all' | QuizDifficulty,
  theaterFilter: QuizTheaterBucket
): { questions: QuizQuestion[]; fellBackToAll: boolean } {
  const filtered = questions.filter(
    (q) =>
      (difficulty === 'all' || q.difficulty === difficulty) &&
      matchesQuizTheater(q, theaterFilter)
  );
  if (filtered.length > 0) {
    return { questions: filtered, fellBackToAll: false };
  }
  return {
    questions: [...questions],
    fellBackToAll: difficulty !== 'all' || theaterFilter !== 'all',
  };
}

export function resolveQuizKeyAction(
  key: string,
  state: {
    picked: number | null;
    finished: boolean;
    optionCount: number;
    hasModifier?: boolean;
    isEditableTarget?: boolean;
    isButtonTarget?: boolean;
  }
): QuizKeyAction {
  if (state.hasModifier || state.isEditableTarget) return { type: 'none' };

  if (key === 'Enter') {
    if (state.isButtonTarget) return { type: 'none' };
    if (state.finished) return { type: 'restart' };
    if (state.picked !== null) return { type: 'next' };
    return { type: 'none' };
  }

  const lower = key.toLowerCase();
  if (!state.finished && lower === 'r') {
    return { type: 'reframe' };
  }

  if (state.finished || state.picked !== null) return { type: 'none' };

  let optionIdx = -1;
  if (lower >= '1' && lower <= '9') {
    optionIdx = Number(lower) - 1;
  } else if (lower >= 'a' && lower <= 'z' && lower.length === 1) {
    optionIdx = lower.charCodeAt(0) - 97;
  }

  if (optionIdx >= 0 && optionIdx < state.optionCount) {
    return { type: 'pick', index: optionIdx };
  }
  return { type: 'none' };
}

export const QuizModal: React.FC<QuizModalProps> = ({
  isOpen,
  suspended = false,
  onClose,
  onFocusQuestion,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const playAgainBtnRef = useRef<HTMLButtonElement>(null);
  const [difficulty, setDifficulty] = useState<'all' | QuizDifficulty>('all');
  const [theaterFilter, setTheaterFilter] = useState<QuizTheaterBucket>('all');
  const [shuffled, setShuffled] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [blitzMode, setBlitzMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(BLITZ_SECONDS);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [missedAnswers, setMissedAnswers] = useState<MissedQuizItem[]>([]);
  const [finished, setFinished] = useState(false);
  const [bestScores, setBestScores] = useState<QuizBestScoreMap>(() => loadQuizBestScores());
  const bestPct = bestScores[getQuizDeckKey(difficulty, theaterFilter)] ?? 0;

  const { questions: deck, fellBackToAll } = useMemo(() => {
    const selected = selectQuizDeck(QUIZ_QUESTIONS, difficulty, theaterFilter);
    return {
      questions: shuffled ? shuffleQuizDeck(selected.questions, shuffleSeed) : selected.questions,
      fellBackToAll: selected.fellBackToAll,
    };
  }, [difficulty, shuffleSeed, shuffled, theaterFilter]);

  const current = deck[idx] || deck[0];
  const lastFocusedKeyRef = useRef<string>('');

  // Focus dialog container (not the first header filter button) so Enter advances cleanly instead of resetting
  useFocusTrap(isOpen && !suspended, dialogRef, dialogRef);

  // Move focus cleanly to Next Question / Play Again after answering, and restore to dialog on next question
  useEffect(() => {
    if (!isOpen || suspended) return;
    if (finished) {
      const rafId = window.requestAnimationFrame(() => playAgainBtnRef.current?.focus());
      return () => window.cancelAnimationFrame(rafId);
    }
    if (picked !== null) {
      const rafId = window.requestAnimationFrame(() => nextBtnRef.current?.focus());
      return () => window.cancelAnimationFrame(rafId);
    }
    if (
      typeof document !== 'undefined' &&
      dialogRef.current &&
      (!dialogRef.current.contains(document.activeElement) ||
        document.activeElement === document.body)
    ) {
      dialogRef.current.focus();
    }
    return undefined;
  }, [finished, idx, isOpen, picked, suspended]);

  // Auto-frame the live map once per question change (guarded against parent callback churn)
  useEffect(() => {
    if (!isOpen || finished || !current) {
      lastFocusedKeyRef.current = '';
      return;
    }
    const key = `${difficulty}:${theaterFilter}:${current.id}`;
    if (lastFocusedKeyRef.current === key) return;
    lastFocusedKeyRef.current = key;
    onFocusQuestion(current.date, current.camera.center, current.camera.zoom);
  }, [current, difficulty, finished, isOpen, onFocusQuestion, theaterFilter]);

  // Reset countdown cleanly whenever Blitz starts or question changes
  useEffect(() => {
    if (!isOpen || !blitzMode || finished) return;
    setSecondsLeft(BLITZ_SECONDS);
  }, [blitzMode, current?.id, finished, isOpen]);

  // Pure Timed Blitz tick interval (zero side effects inside state updater for StrictMode safety)
  useEffect(() => {
    if (!isOpen || suspended || !blitzMode || finished || picked !== null || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [blitzMode, current?.id, finished, isOpen, picked, secondsLeft > 0, suspended]);

  // Dedicated expiration effect so buzzer audio & timeout state fire once cleanly
  useEffect(() => {
    if (!isOpen || suspended || !blitzMode || finished || picked !== null || secondsLeft > 0) return;
    setPicked(-1);
    setStreak(0);
    if (current) {
      setMissedAnswers((prev) =>
        prev.some((m) => m.question.id === current.id)
          ? prev
          : [...prev, { question: current, pickedIndex: -1 }]
      );
    }
    playQuizWrong();
  }, [blitzMode, current, finished, isOpen, picked, secondsLeft, suspended]);

  const resetQuiz = useCallback(
    (nextDiff?: 'all' | QuizDifficulty, nextTheater?: QuizTheaterBucket, nextShuffled?: boolean) => {
      if (nextDiff) setDifficulty(nextDiff);
      if (nextTheater) setTheaterFilter(nextTheater);
      if (nextShuffled !== undefined) setShuffled(nextShuffled);
      const willShuffle = nextShuffled ?? shuffled;
      if (willShuffle) {
        setShuffleSeed((s) => s + 1);
      }
      setIdx(0);
      setPicked(null);
      setScore(0);
      setStreak(0);
      setMissedAnswers([]);
      setFinished(false);
      setSecondsLeft(BLITZ_SECONDS);
    },
    [shuffled]
  );

  const handleAnswer = useCallback(
    (optIdx: number) => {
      if (!current || picked !== null) return;
      setPicked(optIdx);
      const isRight = optIdx === current.correctIndex;
      if (isRight) {
        playQuizCorrect();
        setScore((s) => s + 1);
        setStreak((st) => st + 1);
      } else {
        playQuizWrong();
        setStreak(0);
        setMissedAnswers((prev) => [...prev, { question: current, pickedIndex: optIdx }]);
      }
    },
    [current, picked]
  );

  const handleNext = useCallback(() => {
    if (idx + 1 >= deck.length) {
      const pct = Math.round((score / Math.max(1, deck.length)) * 100);
      const { next, improved } = recordQuizBestScore(bestScores, difficulty, theaterFilter, pct);
      if (improved) {
        setBestScores(next);
        writeStorage(BEST_SCORES_KEY, next);
      }
      setFinished(true);
    } else {
      setIdx((i) => i + 1);
      setPicked(null);
      setSecondsLeft(BLITZ_SECONDS);
    }
  }, [bestScores, deck.length, difficulty, idx, score, theaterFilter]);

  // Keyboard answering (1-4 / A-D) and Enter advancement while quiz modal is active and unobscured
  useEffect(() => {
    if (!isOpen || suspended || !current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target instanceof Element ? e.target : null;
      const tag = target?.tagName?.toUpperCase();
      const isEditableTarget = Boolean(
        tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          (target instanceof HTMLElement && target.isContentEditable)
      );
      const action = resolveQuizKeyAction(e.key, {
        picked,
        finished,
        optionCount: current.options.length,
        hasModifier: e.metaKey || e.ctrlKey || e.altKey,
        isEditableTarget,
        isButtonTarget: tag === 'BUTTON',
      });
      if (action.type === 'none') return;
      e.preventDefault();
      if (action.type === 'pick') {
        handleAnswer(action.index);
      } else if (action.type === 'next') {
        handleNext();
      } else if (action.type === 'restart') {
        resetQuiz();
      } else if (action.type === 'reframe') {
        onFocusQuestion(current.date, current.camera.center, current.camera.zoom);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, finished, handleAnswer, handleNext, isOpen, onFocusQuestion, picked, resetQuiz, suspended]);

  if (!isOpen || !current) return null;

  const finalPct = Math.round((score / Math.max(1, deck.length)) * 100);
  const rankTitle =
    finalPct >= 90
      ? 'Supreme Allied Commander'
      : finalPct >= 75
      ? 'Theater Field Marshal'
      : finalPct >= 55
      ? 'Corps Operations Officer'
      : 'War College Cadet';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal={!suspended ? true : undefined}
      aria-labelledby="quiz-modal-title"
      aria-label="Classroom WWII Strategy Quiz Challenge"
      aria-hidden={suspended || undefined}
      className={`war-panel absolute top-16 left-1/2 -translate-x-1/2 z-40 w-[470px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-88px)] flex flex-col rounded-2xl border border-[#d4a857]/55 shadow-2xl overflow-hidden focus:outline-none${
        suspended ? ' invisible pointer-events-none' : ''
      }`}
    >
      {/* Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-3 sm:px-4 py-2.5 border-b border-white/10 bg-[#0d1521]/95">
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 text-[#f5cc74] shrink-0" />
          <span id="quiz-modal-title" className="font-display text-sm font-bold text-[#f7f2e7] truncate">
            WWII Strategy Challenge
          </span>
          {bestPct > 0 && (
            <span className="shrink-0 whitespace-nowrap font-mono-tech text-[9.5px] px-1.5 py-0.5 rounded bg-[#d4a857]/18 text-[#f5d58c]">
              BEST {bestPct}%
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {(['all', 'standard', 'ap_history'] as const).map((d) => (
            <button
              key={d}
              aria-pressed={difficulty === d}
              onClick={() => {
                if (finished || shouldResetQuizForFilterChange(difficulty, d)) resetQuiz(d);
              }}
              className={`px-1.5 py-0.5 rounded font-mono-tech text-[9px] uppercase whitespace-nowrap transition cursor-pointer ${
                difficulty === d
                  ? 'bg-[#d4a857] text-[#0c1118] font-bold'
                  : 'bg-white/6 text-[#9aa6b5] hover:text-white'
              }`}
            >
              {d === 'ap_history' ? 'AP' : d}
            </button>
          ))}
          <button
            onClick={onClose}
            aria-label="Close Quiz Mode"
            className="shrink-0 p-1 text-[#8f9cab] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Theater Filter, Shuffle & Timed Blitz Strip (remains accessible on completion for instant new rounds) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-white/8 bg-[#0b121d]/90">
        <div className="flex flex-wrap items-center gap-1">
          {([
            { id: 'all', label: 'All' },
            { id: 'europe', label: 'Europe/Med' },
            { id: 'pacific', label: 'Pacific/Asia' },
            { id: 'global', label: 'Global' },
          ] as const).map((t) => (
            <button
              key={t.id}
              aria-pressed={theaterFilter === t.id}
              onClick={() => {
                if (finished || shouldResetQuizForFilterChange(theaterFilter, t.id)) {
                  resetQuiz(undefined, t.id);
                }
              }}
              className={`px-2 py-0.5 rounded font-mono-tech text-[9.5px] uppercase whitespace-nowrap transition cursor-pointer ${
                theaterFilter === t.id
                  ? 'bg-[#d4a857]/25 border border-[#d4a857]/60 text-[#ffe094] font-semibold'
                  : 'text-[#8c9aa9] hover:text-[#e7e1d3] border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => resetQuiz(undefined, undefined, !shuffled)}
            aria-pressed={shuffled}
            title="Shuffle question order for repeat classroom rounds"
            className={`flex items-center gap-1 px-2 py-0.5 rounded font-mono-tech text-[9.5px] uppercase whitespace-nowrap shrink-0 border transition cursor-pointer ${
              shuffled
                ? 'bg-[#3b82c4]/25 border-[#7ec4ff]/65 text-[#cde8ff]'
                : 'bg-white/5 border-white/10 text-[#9aa6b5] hover:text-white'
            }`}
          >
            <Shuffle className="w-3 h-3" />
            <span>{shuffled ? 'Shuffled' : 'Shuffle'}</span>
          </button>
          <button
            onClick={() => {
              setBlitzMode((v) => !v);
              setSecondsLeft(BLITZ_SECONDS);
            }}
            aria-pressed={blitzMode}
            title="Toggle 30-second Timed Blitz per question"
            className={`flex items-center gap-1 px-2 py-0.5 rounded font-mono-tech text-[9.5px] uppercase whitespace-nowrap shrink-0 border transition cursor-pointer ${
              blitzMode
                ? secondsLeft <= 8 && picked === null && !finished
                  ? 'bg-[#c9383c]/30 border-[#ff7a7d] text-[#ffd4d4] animate-pulse'
                  : 'bg-[#d4a857]/22 border-[#d4a857]/65 text-[#ffe082]'
                : 'bg-white/5 border-white/10 text-[#9aa6b5] hover:text-white'
            }`}
          >
            <Timer className="w-3 h-3" />
            <span>{blitzMode && !finished ? `BLITZ ${secondsLeft}s` : 'Timed Blitz'}</span>
          </button>
        </div>
      </div>

      {finished ? (
        <div className="p-5 text-center space-y-3.5 overflow-y-auto">
          <Award className="w-10 h-10 text-[#f5cc74] mx-auto" />
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#d4a857]">
              Campaign Assessment Complete
            </div>
            <h3 className="font-display text-xl font-bold text-[#f7f2e7] mt-0.5">
              {rankTitle}
            </h3>
          </div>
          <div className="font-mono-tech text-2xl font-bold text-[#ffe082]">
            {score} / {deck.length} ({finalPct}%)
          </div>
          {missedAnswers.length === 0 ? (
            <div className="rounded-lg bg-[#2a6046]/35 border border-[#5ee8a7]/50 px-3 py-2 text-xs text-[#d9ffeb]">
              Flawless Campaign — zero missed questions! Switch theater or AP mode above for a fresh challenge.
            </div>
          ) : (
            <div className="text-left space-y-2 pt-1">
              <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-wider text-[#f5cc74]">
                <span>Review Missed Questions ({missedAnswers.length})</span>
                <span className="text-[#8f9cab]">Click map cue to inspect</span>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {missedAnswers.map(({ question: mq, pickedIndex }) => (
                  <div
                    key={mq.id}
                    className="rounded-lg bg-[#111925]/95 border border-white/10 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11.5px] font-semibold text-[#f7f2e7] leading-snug">
                        {mq.prompt}
                      </p>
                      <button
                        type="button"
                        onClick={() => onFocusQuestion(mq.date, mq.camera.center, mq.camera.zoom)}
                        className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#182638] border border-[#7ec4ff]/35 font-mono-tech text-[9.5px] text-[#7ec4ff] hover:text-[#bce2ff] cursor-pointer"
                      >
                        <Compass className="w-3 h-3" /> Show on Map
                      </button>
                    </div>
                    <div className="text-[10.5px] text-[#ff9ea0]">
                      Your answer:{' '}
                      {pickedIndex < 0
                        ? 'Time expired'
                        : `${String.fromCharCode(65 + pickedIndex)}. ${mq.options[pickedIndex]}`}
                    </div>
                    <div className="text-[10.5px] text-[#7ef0b5]">
                      Correct: {String.fromCharCode(65 + mq.correctIndex)}. {mq.options[mq.correctIndex]}
                    </div>
                    <p className="text-[10.5px] leading-relaxed text-[#c6d0dc]">
                      {mq.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              ref={playAgainBtnRef}
              onClick={() => resetQuiz()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#d4a857] text-[#0c1118] text-xs font-bold hover:brightness-110 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Play Again
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/15 text-xs text-[#dce4ee] hover:border-[#d4a857]/45 transition cursor-pointer"
            >
              Return to Atlas
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-3 overflow-y-auto">
          {/* Progress & Score */}
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech">
            <span className="text-[#d4a857] uppercase">
              Q{idx + 1}/{deck.length} · {current.theater} · {current.date}
            </span>
            <div className="flex items-center gap-2">
              {picked === null && (
                <button
                  type="button"
                  onClick={() => onFocusQuestion(current.date, current.camera.center, current.camera.zoom)}
                  aria-label="Reframe map on this question's location"
                  title="Reframe Map Clue (R)"
                  className="inline-flex items-center gap-1 text-[#7ec4ff] hover:underline cursor-pointer"
                >
                  <Compass className="w-3 h-3" /> Reframe
                </button>
              )}
              <span className="text-[#9eb0c4]">
                Score <strong className="text-[#f7f2e7]">{score}</strong>
                {streak >= 2 && <span className="text-[#6be0a6] ml-1.5">🔥 {streak} streak</span>}
              </span>
            </div>
          </div>

          {fellBackToAll && (
            <div
              role="status"
              className="rounded-lg bg-[#d4a857]/12 border border-[#d4a857]/35 px-2.5 py-1.5 font-mono-tech text-[10px] text-[#f5d58e]"
            >
              No questions matched that filter combination — showing the full {deck.length}-question deck.
            </div>
          )}

          {blitzMode && picked === null && (
            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-1000 ease-linear ${
                  secondsLeft <= 8 ? 'bg-[#ff6b6b]' : 'bg-[#d4a857]'
                }`}
                style={{ width: `${(secondsLeft / BLITZ_SECONDS) * 100}%` }}
              />
            </div>
          )}

          {picked === -1 && (
            <div className="rounded-lg bg-[#7f1d20]/45 border border-[#ff7a7d]/60 px-3 py-1.5 font-mono-tech text-[10.5px] text-[#ffd4d4]">
              ⏱ Time expired! Review the historical explanation below.
            </div>
          )}

          <p className="text-[13px] font-semibold text-[#f7f2e7] leading-snug">
            {current.prompt}
          </p>

          <div className="space-y-1.5">
            {current.options.map((opt, optIdx) => {
              const isSelected = picked === optIdx;
              const isCorrect = optIdx === current.correctIndex;
              let style =
                'bg-[#111925]/90 border-white/10 text-[#e4dfd2] hover:border-[#d4a857]/55 hover:bg-[#172334]';
              if (picked !== null) {
                if (isCorrect) {
                  style = 'bg-[#2a6046]/45 border-[#5ee8a7]/75 text-[#d9ffeb]';
                } else if (isSelected) {
                  style = 'bg-[#7f1d20]/50 border-[#ff7a7d]/75 text-[#ffe3e4]';
                } else {
                  style = 'bg-[#0e1520]/60 border-white/6 text-[#8d9bad]';
                }
              }
              return (
                <button
                  key={optIdx}
                  disabled={picked !== null}
                  onClick={() => handleAnswer(optIdx)}
                  className={`w-full text-left flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition cursor-pointer disabled:cursor-default ${style}`}
                >
                  <span>
                    <strong className="font-mono-tech mr-2 opacity-75">
                      {String.fromCharCode(65 + optIdx)}.
                    </strong>
                    {opt}
                  </span>
                  {picked !== null && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-[#5ee8a7] shrink-0" />
                  )}
                  {picked !== null && isSelected && !isCorrect && (
                    <XCircle className="w-4 h-4 text-[#ff7a7d] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {picked !== null && (
            <div className="rounded-lg bg-[#142030]/95 border border-[#d4a857]/35 p-3 space-y-2">
              <p className="text-[11.5px] leading-relaxed text-[#ece5d5]">
                {current.explanation}
              </p>
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => onFocusQuestion(current.date, current.camera.center, current.camera.zoom)}
                  className="flex items-center gap-1 text-[10.5px] font-mono-tech text-[#7ec4ff] hover:underline cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" /> Reframe Map Clue
                </button>
                <button
                  ref={nextBtnRef}
                  onClick={handleNext}
                  className="px-3.5 py-1.5 rounded-lg bg-[#d4a857] text-[#0c1118] text-xs font-bold hover:brightness-110 transition cursor-pointer"
                >
                  {idx + 1 >= deck.length ? 'See Final Rank' : 'Next Question →'}
                </button>
              </div>
            </div>
          )}
          <div aria-live="polite" className="sr-only">
            {picked === -1
              ? `Time expired. Correct answer: ${String.fromCharCode(65 + current.correctIndex)}. ${current.options[current.correctIndex]}.`
              : picked !== null
              ? picked === current.correctIndex
                ? `Correct! ${current.explanation}`
                : `Incorrect. Correct answer: ${String.fromCharCode(65 + current.correctIndex)}. ${current.options[current.correctIndex]}.`
              : ''}
          </div>
          <div className="text-[10px] font-mono-tech text-[#8d9bad] flex items-center justify-between pt-0.5">
            <span>Keys: 1–4 or A–D to answer · R reframe · Enter next · Esc close</span>
          </div>
        </div>
      )}
    </div>
  );
};
