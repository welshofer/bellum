import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QUIZ_QUESTIONS, matchesQuizTheater, resolveQuizTheaterBucket } from '../src/data/quizQuestions';
import {
  getQuizDeckKey,
  loadQuizBestScores,
  recordQuizBestScore,
  resolveQuizKeyAction,
  selectQuizDeck,
  shouldResetQuizForFilterChange,
  shuffleQuizDeck,
} from '../src/components/QuizModal';
import { isElementFocusableInTree, resolveFocusTrapWrapTarget } from '../src/hooks/useFocusTrap';
import { MAX_DAY, MIN_DAY, parseDateToDay } from '../src/utils/time';

describe('classroom WWII strategy quiz dataset', () => {
  it('validates all 28+ quiz questions have unique IDs, valid dates, coordinates, and 4 unique options', () => {
    const ids = new Set<string>();
    assert.ok(QUIZ_QUESTIONS.length >= 28, `Expected >=28 questions, got ${QUIZ_QUESTIONS.length}`);
    for (const q of QUIZ_QUESTIONS) {
      assert.ok(!ids.has(q.id), `Duplicate quiz id: ${q.id}`);
      ids.add(q.id);
      const day = parseDateToDay(q.date);
      assert.ok(day >= MIN_DAY && day <= MAX_DAY, `Quiz date out of range: ${q.date}`);
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4, `Duplicate options in ${q.id}`);
      assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
      assert.ok(q.explanation.trim().length > 20);
      assert.ok(q.camera.center[0] >= -180 && q.camera.center[0] <= 360);
      assert.ok(q.camera.center[1] >= -62 && q.camera.center[1] <= 78);
    }
  });

  it('partitions quiz questions across Europe, Pacific/Asia, and Global theater buckets', () => {
    const eur = QUIZ_QUESTIONS.filter((q) => matchesQuizTheater(q, 'europe'));
    const pac = QUIZ_QUESTIONS.filter((q) => matchesQuizTheater(q, 'pacific'));
    const glob = QUIZ_QUESTIONS.filter((q) => matchesQuizTheater(q, 'global'));
    assert.ok(eur.length >= 8, `Expected >=8 Europe questions, got ${eur.length}`);
    assert.ok(pac.length >= 6, `Expected >=6 Pacific/Asia questions, got ${pac.length}`);
    assert.ok(glob.length >= 5, `Expected >=5 Global questions, got ${glob.length}`);
  });

  it('flags empty filter fallbacks explicitly in selectQuizDeck (FUNC-5)', () => {
    const matched = selectQuizDeck(QUIZ_QUESTIONS, 'standard', 'europe');
    assert.equal(matched.fellBackToAll, false);
    assert.ok(matched.questions.length > 0);

    const onlyStandardEurope = QUIZ_QUESTIONS.filter(
      (q) => q.difficulty === 'standard' && matchesQuizTheater(q, 'europe')
    );
    const emptyFallback = selectQuizDeck(onlyStandardEurope, 'ap_history', 'pacific');
    assert.equal(emptyFallback.fellBackToAll, true);
    assert.equal(emptyFallback.questions.length, onlyStandardEurope.length);
  });

  it('maps 1-4, A-D, and Enter cleanly in resolveQuizKeyAction while respecting modifiers and focus (FUNC-5)', () => {
    assert.deepEqual(
      resolveQuizKeyAction('1', { picked: null, finished: false, optionCount: 4 }),
      { type: 'pick', index: 0 }
    );
    assert.deepEqual(
      resolveQuizKeyAction('d', { picked: null, finished: false, optionCount: 4 }),
      { type: 'pick', index: 3 }
    );
    assert.deepEqual(
      resolveQuizKeyAction('B', { picked: null, finished: false, optionCount: 4 }),
      { type: 'pick', index: 1 }
    );
    assert.deepEqual(
      resolveQuizKeyAction('1', { picked: null, finished: false, optionCount: 4, hasModifier: true }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('2', { picked: 1, finished: false, optionCount: 4 }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('Enter', { picked: 1, finished: false, optionCount: 4 }),
      { type: 'next' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('Enter', { picked: 1, finished: false, optionCount: 4, isButtonTarget: true }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('Enter', { picked: 1, finished: true, optionCount: 4 }),
      { type: 'restart' }
    );
  });

  it('keeps Timed Blitz setSecondsLeft updater free of React side effects (FUNC-5)', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/QuizModal.tsx'),
      'utf8'
    );
    const updaterMatch = src.match(/setSecondsLeft\(\(prev\)\s*=>[\s\S]*?\);/);
    assert.ok(updaterMatch, 'expected pure setSecondsLeft updater');
    assert.doesNotMatch(updaterMatch[0], /setPicked|setStreak|playQuizWrong/);
  });

  it('renders the keyboard hint once in the footer and bounds QuizModal height with scrolling (ATTR-1)', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/QuizModal.tsx'),
      'utf8'
    );
    const hintMatches = src.match(/Keys: 1–4 or A–D to answer/g) || [];
    assert.equal(hintMatches.length, 1, `Expected exactly 1 keyboard hint, found ${hintMatches.length}`);
    assert.match(src, /max-h-\[calc\(100vh-88px\)\]\s+flex\s+flex-col/);
    const scrollContainers = src.match(/overflow-y-auto/g) || [];
    assert.ok(scrollContainers.length >= 2, 'Expected overflow-y-auto on both finished and question bodies');
  });

  it('wraps modal focus cleanly via resolveFocusTrapWrapTarget, wires focus traps + Quiz suspension, and uses ease-linear (USE-7)', () => {
    // Wrap boundaries
    assert.equal(resolveFocusTrapWrapTarget(3, 4, false), 0, 'Tab on last element wraps to first');
    assert.equal(resolveFocusTrapWrapTarget(0, 4, true), 3, 'Shift+Tab on first element wraps to last');
    // Outside-container recovery
    assert.equal(resolveFocusTrapWrapTarget(-1, 4, false), 0);
    assert.equal(resolveFocusTrapWrapTarget(-1, 4, true), 3);
    // Negative control: interior elements delegate to native Tab order (null)
    assert.equal(resolveFocusTrapWrapTarget(1, 4, false), null);
    assert.equal(resolveFocusTrapWrapTarget(2, 4, true), null);
    assert.equal(resolveFocusTrapWrapTarget(0, 0, false), null);

    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    assert.match(quizSrc, /duration-1000 ease-linear/);
    assert.doesNotMatch(quizSrc, /duration-1000 linear\b/);
    assert.match(quizSrc, /useFocusTrap\(isOpen && !suspended, dialogRef, dialogRef\)/);
    assert.match(quizSrc, /if \(!isOpen \|\| suspended \|\| !current\) return;/);

    const searchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SearchModal.tsx'), 'utf8');
    assert.match(searchSrc, /useFocusTrap\(isOpen, dialogPanelRef, inputRef\)/);

    const bmSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'), 'utf8');
    assert.match(bmSrc, /useFocusTrap\(isOpen, dialogPanelRef\)/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /useFocusTrap\(helpOpen, helpDialogRef\)/);
    assert.match(appSrc, /suspended=\{searchOpen \|\| bookmarksOpen \|\| helpOpen\}/);
  });

  it('balances correct answers evenly across A/B/C/D and guards QuizModal focus/filter resets (FUNC-16)', () => {
    const counts = [0, 0, 0, 0];
    for (const q of QUIZ_QUESTIONS) {
      counts[q.correctIndex] += 1;
    }
    for (let i = 0; i < 4; i++) {
      assert.ok(
        counts[i] >= 6 && counts[i] <= 12,
        `Answer slot ${String.fromCharCode(65 + i)} count (${counts[i]}) is unbalanced: ${JSON.stringify(counts)}`
      );
    }
    // Spot-check factual answers moved to C/D still match their exact historical option text
    const q3 = QUIZ_QUESTIONS.find((q) => q.id === 'q-03-maginot-bypass')!;
    assert.match(q3.options[q3.correctIndex], /Ardennes Forest/);
    const q4 = QUIZ_QUESTIONS.find((q) => q.id === 'q-04-battle-britain')!;
    assert.match(q4.options[q4.correctIndex], /Chain Home/);
    const q24 = QUIZ_QUESTIONS.find((q) => q.id === 'q-24-enigma-bletchley')!;
    assert.match(q24.options[q24.correctIndex], /Enigma/);

    // Clicking the active difficulty/theater pill must NOT reset progress
    assert.equal(shouldResetQuizForFilterChange('all', 'all'), false);
    assert.equal(shouldResetQuizForFilterChange('europe', 'europe'), false);
    // Negative control: switching to a different filter DOES reset cleanly
    assert.equal(shouldResetQuizForFilterChange('all', 'ap_history'), true);
    assert.equal(shouldResetQuizForFilterChange('europe', 'pacific'), true);

    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    assert.match(quizSrc, /nextBtnRef\.current\?\.focus\(\)/);
    assert.match(quizSrc, /playAgainBtnRef\.current\?\.focus\(\)/);
    assert.match(quizSrc, /aria-live="polite"/);
    assert.match(quizSrc, /shouldResetQuizForFilterChange\(difficulty, d\)/);
    assert.match(quizSrc, /shouldResetQuizForFilterChange\(theaterFilter, t\.id\)/);
  });

  it('matches q-16 Korea partition date to August 1945 and reflects June–August 1944 Marianas capture in q-12 (FUNC-28)', () => {
    const q12 = QUIZ_QUESTIONS.find((q) => q.id === 'q-12-saipan-b29')!;
    const q16 = QUIZ_QUESTIONS.find((q) => q.id === 'q-16-postwar-korea')!;
    assert.match(q12.prompt, /June–August 1944/);
    assert.equal(q16.date, '1945-08-15');
  });

  it('provides 44 curriculum questions with exact [11,11,11,11] A/B/C/D answer balance covering core WWII milestones (ATTR-13 / Loop 243)', () => {
    assert.equal(QUIZ_QUESTIONS.length, 44);
    const counts = [0, 0, 0, 0];
    for (const q of QUIZ_QUESTIONS) counts[q.correctIndex] += 1;
    assert.deepEqual(counts, [11, 11, 11, 11], `Expected exact [11,11,11,11] balance, got ${JSON.stringify(counts)}`);

    for (const id of [
      'q-29-dunkirk',
      'q-30-sino-japanese',
      'q-31-dday-overlord',
      'q-32-bagration',
      'q-33-leyte-gulf',
      'q-34-holocaust-auschwitz',
      'q-35-battle-of-berlin',
      'q-36-atomic-bombings',
      'q-37-atlantic-charter',
      'q-38-persian-corridor',
      'q-39-homefront-rosie',
      'q-40-yalta-conference',
      'q-41-un-san-francisco',
      'q-42-guadalcanal',
      'q-43-okinawa-iwo',
      'q-44-monte-cassino-italy',
    ]) {
      assert.ok(QUIZ_QUESTIONS.some((q) => q.id === id), `Missing curriculum question ${id}`);
    }
  });

  it('partitions all 44 quiz questions into strictly mutually exclusive theater buckets with >=11 per bucket (Loop 243)', () => {
    const bucketCounts = { europe: 0, pacific: 0, global: 0 };
    for (const q of QUIZ_QUESTIONS) {
      const matched = (['europe', 'pacific', 'global'] as const).filter((b) => matchesQuizTheater(q, b));
      assert.equal(matched.length, 1, `Question ${q.id} (${q.theater}) matched ${matched.length} buckets: ${matched.join(', ')}`);
      assert.equal(matched[0], resolveQuizTheaterBucket(q));
      bucketCounts[matched[0]] += 1;
    }
    assert.equal(bucketCounts.europe + bucketCounts.pacific + bucketCounts.global, QUIZ_QUESTIONS.length);
    assert.ok(bucketCounts.europe >= 11, `Expected >=11 Europe questions, got ${bucketCounts.europe}`);
    assert.ok(bucketCounts.pacific >= 11, `Expected >=11 Pacific/Asia questions, got ${bucketCounts.pacific}`);
    assert.ok(bucketCounts.global >= 11, `Expected >=11 Global questions, got ${bucketCounts.global}`);

    // Negative control: hybrid 'Western Front / Logistics' lands strictly in europe, NOT double-counted in global
    const redBall = QUIZ_QUESTIONS.find((q) => q.id === 'q-25-red-ball-express')!;
    assert.equal(resolveQuizTheaterBucket(redBall), 'europe');
    assert.equal(matchesQuizTheater(redBall, 'global'), false);
  });

  it('walks ancestor visibility, hidden, inert, and aria-hidden attributes in isElementFocusableInTree (USE-14)', () => {
    const mkNode = (opts: {
      parent?: ReturnType<typeof mkNode> | null;
      attrs?: Record<string, string>;
      hidden?: boolean;
      inert?: boolean;
      display?: string;
      visibility?: string;
    } = {}) => {
      const attrs = opts.attrs ?? {};
      return {
        parentElement: opts.parent ?? null,
        hidden: opts.hidden,
        inert: opts.inert,
        style: { display: opts.display ?? 'block', visibility: opts.visibility ?? 'visible' },
        getAttribute: (name: string) => (name in attrs ? attrs[name] : null),
        hasAttribute: (name: string) => name in attrs,
      };
    };

    const modal = mkNode();
    const visibleSection = mkNode({ parent: modal });
    const visibleBtn = mkNode({ parent: visibleSection });
    // Negative control: visible button inside visible parents is focusable
    assert.equal(isElementFocusableInTree(visibleBtn, modal), true);

    // Disabled button itself is rejected
    const disabledBtn = mkNode({ parent: visibleSection, attrs: { disabled: '' } });
    assert.equal(isElementFocusableInTree(disabledBtn, modal), false);

    // Ancestor display:none, visibility:hidden, hidden, inert, aria-hidden="true" all reject descendants
    const displayNoneAncestor = mkNode({ parent: modal, display: 'none' });
    assert.equal(isElementFocusableInTree(mkNode({ parent: displayNoneAncestor }), modal), false);

    const visHiddenAncestor = mkNode({ parent: modal, visibility: 'hidden' });
    assert.equal(isElementFocusableInTree(mkNode({ parent: visHiddenAncestor }), modal), false);

    const hiddenPropAncestor = mkNode({ parent: modal, hidden: true });
    assert.equal(isElementFocusableInTree(mkNode({ parent: hiddenPropAncestor }), modal), false);

    const inertAttrAncestor = mkNode({ parent: modal, attrs: { inert: '' } });
    assert.equal(isElementFocusableInTree(mkNode({ parent: inertAttrAncestor }), modal), false);

    const ariaHiddenAncestor = mkNode({ parent: modal, attrs: { 'aria-hidden': 'true' } });
    assert.equal(isElementFocusableInTree(mkNode({ parent: ariaHiddenAncestor }), modal), false);

    // Stops walking at container boundary (hidden outside container does not leak into container check)
    const hiddenOuter = mkNode({ display: 'none' });
    const innerModal = mkNode({ parent: hiddenOuter });
    const innerBtn = mkNode({ parent: innerModal });
    assert.equal(isElementFocusableInTree(innerBtn, innerModal), true);
  });

  it('keeps QuizModal mounted and suspended behind Search/Bookmarks/Help overlays and pauses playback on modal open (Loop 184)', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const modalHandlers = [
      'handleOpenSearch',
      'handleToggleSearch',
      'handleOpenBookmarks',
      'handleToggleBookmarks',
      'handleOpenHelp',
      'handleToggleHelp',
    ];
    for (const fnName of modalHandlers) {
      const m = appSrc.match(new RegExp(`const ${fnName} = useCallback\\([\\s\\S]*?\\n  \\);`));
      assert.ok(m, `Expected ${fnName} in App.tsx`);
      assert.doesNotMatch(
        m[0],
        /setQuizOpen\(false\)/,
        `${fnName} must not unmount QuizModal; QuizModal suspends cleanly via suspended prop`
      );
      assert.match(m[0], /setIsPlaying\(false\)/, `${fnName} must pause timeline playback when opening modal`);
    }

    // Negative control: handleToggleQuiz still closes blocking overlays cleanly
    const quizToggle = appSrc.match(/const handleToggleQuiz = useCallback\([\s\S]*?\n  \);/);
    assert.ok(quizToggle);
    assert.match(quizToggle[0], /setSearchOpen\(false\)/);
    assert.match(quizToggle[0], /setBookmarksOpen\(false\)/);
    assert.match(quizToggle[0], /setHelpOpen\(false\)/);

    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    assert.match(quizSrc, /aria-hidden=\{suspended \|\| undefined\}/);
    assert.match(quizSrc, /suspended \? ' invisible pointer-events-none' : ''/);
  });

  it('scopes quiz best scores per difficulty:theater deck with legacy migration and restores core layers on quiz focus (Loop 188)', () => {
    assert.equal(getQuizDeckKey('ap_history', 'pacific'), 'ap_history:pacific');
    assert.equal(getQuizDeckKey('all', 'all'), 'all:all');

    // Per-deck isolation: Pacific 100% does not overwrite AP History All-Theaters
    const r1 = recordQuizBestScore({}, 'standard', 'pacific', 100);
    assert.equal(r1.improved, true);
    assert.equal(r1.next['standard:pacific'], 100);
    assert.equal(r1.next['ap_history:all'], undefined);

    // Negative control: equal or lower score does not mutate or report improved
    const r2 = recordQuizBestScore(r1.next, 'standard', 'pacific', 90);
    assert.equal(r2.improved, false);
    assert.equal(r2.next, r1.next);

    // Legacy numeric quiz_best_pct migrates into all:all while corrupt keys/values are rejected
    const prevWindow = (globalThis as Record<string, unknown>).window;
    try {
      const store = new Map<string, string>([
        ['bellum.v1.quiz_best_pct', '83'],
        ['bellum.v1.quiz_best_scores', JSON.stringify({ 'standard:europe': 95, 'bad:key': 100, 'ap_history:global': 999 })],
      ]);
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      };
      const loaded = loadQuizBestScores();
      assert.equal(loaded['all:all'], 83, 'Legacy scalar best score should migrate to all:all');
      assert.equal(loaded['standard:europe'], 95);
      assert.equal(loaded['bad:key'], undefined);
      assert.equal(loaded['ap_history:global'], undefined);
    } finally {
      if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = prevWindow;
    }

    // App.tsx restores core map layers in handleFocusQuizQuestion
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const focusBlock = appSrc.match(/const handleFocusQuizQuestion = useCallback\([\s\S]*?\n  \);/);
    assert.ok(focusBlock);
    assert.match(focusBlock[0], /frontlines:\s*true/);
    assert.match(focusBlock[0], /battles:\s*true/);
    assert.match(focusBlock[0], /occupationShading:\s*true/);
  });

  it('aligns QuizModal aria-modal/aria-labelledby with useFocusTrap and supports keyboard Reframe (R) (Loop 197)', () => {
    // 'r' and 'R' reframe the live map clue both before and after answering
    assert.deepEqual(
      resolveQuizKeyAction('r', { picked: null, finished: false, optionCount: 4 }),
      { type: 'reframe' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('R', { picked: 1, finished: false, optionCount: 4 }),
      { type: 'reframe' }
    );
    // Negative controls: finished quiz, modifier combo, or editable input must not trigger reframe
    assert.deepEqual(
      resolveQuizKeyAction('r', { picked: 1, finished: true, optionCount: 4 }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('r', { picked: null, finished: false, optionCount: 4, hasModifier: true }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveQuizKeyAction('r', { picked: null, finished: false, optionCount: 4, isEditableTarget: true }),
      { type: 'none' }
    );

    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    assert.match(quizSrc, /aria-modal=\{!suspended \? true : undefined\}/);
    assert.match(quizSrc, /aria-labelledby="quiz-modal-title"/);
    assert.match(quizSrc, /id="quiz-modal-title"/);
    assert.match(quizSrc, /aria-label="Reframe map on this question's location"/);
  });

  it('provides deterministic shuffleQuizDeck, missed-question review with map cue, and completion-screen filters (Loop 244)', () => {
    const originalIds = QUIZ_QUESTIONS.map((q) => q.id);
    const s1 = shuffleQuizDeck(QUIZ_QUESTIONS, 42);
    const s2 = shuffleQuizDeck(QUIZ_QUESTIONS, 42);
    const s3 = shuffleQuizDeck(QUIZ_QUESTIONS, 99);

    // Deterministic for equal seeds, distinct across seeds, lossless & non-mutating
    assert.deepEqual(s1.map((q) => q.id), s2.map((q) => q.id));
    assert.notDeepEqual(s1.map((q) => q.id), s3.map((q) => q.id));
    assert.deepEqual(QUIZ_QUESTIONS.map((q) => q.id), originalIds, 'shuffleQuizDeck must not mutate input');
    assert.equal(new Set(s1.map((q) => q.id)).size, QUIZ_QUESTIONS.length);
    assert.deepEqual(shuffleQuizDeck([], 1), []);
    assert.deepEqual(shuffleQuizDeck([QUIZ_QUESTIONS[0]], 1).map((q) => q.id), [QUIZ_QUESTIONS[0].id]);
    assert.equal(shuffleQuizDeck(QUIZ_QUESTIONS, Number.NaN).length, QUIZ_QUESTIONS.length);

    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    assert.match(quizSrc, /Review Missed Questions/);
    assert.match(quizSrc, /Flawless Campaign — zero missed questions!/);
    assert.match(quizSrc, /Show on Map/);
    assert.match(quizSrc, /aria-pressed=\{shuffled\}/);
    assert.doesNotMatch(quizSrc, /\{!finished && \(\s*<div className="shrink-0 flex flex-wrap items-center justify-between/);
  });

  it('wraps QuizModal header cleanly on narrow mobile screens so AP filter and Close button never clip (Loop 290)', () => {
    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    const hdrStart = quizSrc.indexOf('{/* Header */}');
    const hdrEnd = quizSrc.indexOf('{/* Theater Filter', hdrStart);
    assert.ok(hdrStart > 0 && hdrEnd > hdrStart, 'Expected QuizModal Header section');
    const hdrBlock = quizSrc.slice(hdrStart, hdrEnd);

    assert.match(hdrBlock, /flex flex-wrap items-center justify-between gap-x-2 gap-y-1\.5/);
    assert.match(hdrBlock, /min-w-0/);
    assert.match(hdrBlock, /id="quiz-modal-title"[^>]*truncate/);
    assert.match(hdrBlock, /flex items-center gap-1\.5 shrink-0 ml-auto/);
    assert.match(hdrBlock, /aria-label="Close Quiz Mode"[\s\S]*?shrink-0/);
  });

  it('uses historically exact two-to-three-month Yalta Soviet entry phrasing while keeping [11,11,11,11] balance (Loop 309)', () => {
    const q40 = QUIZ_QUESTIONS.find((q) => q.id === 'q-40-yalta-conference')!;
    assert.ok(q40);
    assert.equal(q40.correctIndex, 3);
    assert.match(q40.options[q40.correctIndex], /within two to three months/);
    assert.doesNotMatch(q40.options[q40.correctIndex], /90 days/);
    assert.equal(new Set(q40.options).size, 4);

    // Negative control: exact [11, 11, 11, 11] A/B/C/D answer balance remains untouched
    const counts = [0, 0, 0, 0];
    for (const q of QUIZ_QUESTIONS) counts[q.correctIndex] += 1;
    assert.deepEqual(counts, [11, 11, 11, 11]);
  });
});
