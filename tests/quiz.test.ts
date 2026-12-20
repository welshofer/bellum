import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QUIZ_QUESTIONS, matchesQuizTheater } from '../src/data/quizQuestions';
import {
  resolveQuizKeyAction,
  selectQuizDeck,
  shouldResetQuizForFilterChange,
} from '../src/components/QuizModal';
import { resolveFocusTrapWrapTarget } from '../src/hooks/useFocusTrap';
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
        counts[i] >= 6 && counts[i] <= 10,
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

  it('provides 36 curriculum questions with exact [9,9,9,9] A/B/C/D answer balance covering core WWII milestones (ATTR-13)', () => {
    assert.equal(QUIZ_QUESTIONS.length, 36);
    const counts = [0, 0, 0, 0];
    for (const q of QUIZ_QUESTIONS) counts[q.correctIndex] += 1;
    assert.deepEqual(counts, [9, 9, 9, 9], `Expected exact [9,9,9,9] balance, got ${JSON.stringify(counts)}`);

    for (const id of [
      'q-29-dunkirk',
      'q-30-sino-japanese',
      'q-31-dday-overlord',
      'q-32-bagration',
      'q-33-leyte-gulf',
      'q-34-holocaust-auschwitz',
      'q-35-battle-of-berlin',
      'q-36-atomic-bombings',
    ]) {
      assert.ok(QUIZ_QUESTIONS.some((q) => q.id === id), `Missing curriculum question ${id}`);
    }
  });
});
