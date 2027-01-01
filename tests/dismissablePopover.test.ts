import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  shouldDismissOnEscape,
  shouldDismissOnPointerDown,
  shouldRestoreFocusOnDismiss,
} from '../src/hooks/useDismissablePopover';
import { resolveAtlasHotkeyAction } from '../src/hooks/useAtlasHotkeys';
import { parseClampedDateInput } from '../src/components/TimelineBar';
import { MAX_DAY, MIN_DAY, parseDateToDay } from '../src/utils/time';

test('shouldDismissOnPointerDown closes on outside click and ignores clicks inside popover or trigger', () => {
  const insidePopover = { id: 'date-input' };
  const triggerBtn = { id: 'date-trigger' };
  const mapCanvas = { id: 'map-canvas' };

  const popoverContainer = { contains: (t: unknown) => t === insidePopover };
  const triggerContainer = { contains: (t: unknown) => t === triggerBtn };

  assert.equal(
    shouldDismissOnPointerDown(true, [popoverContainer, triggerContainer], insidePopover),
    false
  );
  assert.equal(
    shouldDismissOnPointerDown(true, [popoverContainer, triggerContainer], triggerBtn),
    false
  );
  assert.equal(
    shouldDismissOnPointerDown(true, [popoverContainer, triggerContainer], mapCanvas),
    true
  );
  assert.equal(
    shouldDismissOnPointerDown(false, [popoverContainer, triggerContainer], mapCanvas),
    false
  );
});

test('shouldDismissOnEscape intercepts Escape and prevents background hotkey selection clear via defaultPrevented', () => {
  assert.equal(shouldDismissOnEscape(true, 'Escape'), true);
  assert.equal(shouldDismissOnEscape(true, 'Enter'), false);
  assert.equal(shouldDismissOnEscape(false, 'Escape'), false);

  const baseCtx = {
    searchOpen: false,
    bookmarksOpen: false,
    quizOpen: false,
    storyMode: false,
    presentingDeck: false,
    tourOpen: false,
    helpOpen: false,
    annotateActive: false,
    rulerActive: false,
    trackedUnitId: null,
  };

  // Once popover calls e.preventDefault(), global hotkeys do not clear map selection underneath
  assert.deepEqual(
    resolveAtlasHotkeyAction(
      {
        key: 'Escape',
        code: 'Escape',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        defaultPrevented: true,
        target: null,
      },
      baseCtx
    ),
    { type: 'none' }
  );

  // Negative control: without preventDefault, Escape clears map selection
  assert.deepEqual(
    resolveAtlasHotkeyAction(
      {
        key: 'Escape',
        code: 'Escape',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        defaultPrevented: false,
        target: null,
      },
      baseCtx
    ),
    { type: 'escape', target: 'selection' }
  );
});

test('Quick Date Picker stays open across multi-segment date edits and exposes aria-label (USE-2)', () => {
  // Multi-segment edits emit valid intermediate YYYY-MM-DD dates clamped within [MIN_DAY, MAX_DAY]
  assert.equal(parseClampedDateInput('1931-06-01'), MIN_DAY);
  assert.equal(parseClampedDateInput('1931-09-01'), MIN_DAY);
  assert.equal(parseClampedDateInput('1944-06-06'), parseDateToDay('1944-06-06'));
  assert.equal(parseClampedDateInput('1955-01-01'), MAX_DAY);
  assert.equal(parseClampedDateInput('1944-02-31'), null);
  assert.equal(parseClampedDateInput(''), null);

  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  const inputMatch = src.match(/<input\s+type="date"[\s\S]*?\/>/);
  assert.ok(inputMatch, 'Expected <input type="date"> in TimelineBar.tsx');
  const inputTag = inputMatch[0];
  assert.match(inputTag, /aria-label=/);

  const onChangeMatch = inputTag.match(/onChange=\{\(e\) => \{[\s\S]*?\}\}/);
  assert.ok(onChangeMatch, 'Expected onChange handler on date input');
  assert.doesNotMatch(
    onChangeMatch[0],
    /setDatePickerOpen\(false\)/,
    'Date input onChange must not slam popover shut across multi-segment edits'
  );
  assert.match(
    inputTag,
    /onKeyDown=[\s\S]*?'Enter'[\s\S]*?setDatePickerOpen\(false\)/,
    'Pressing Enter in date input should dismiss popover cleanly'
  );
  assert.match(
    src,
    /QUICK_DATE_CHIPS\.map[\s\S]*?setDatePickerOpen\(false\)/,
    'Quick Date chips should still close the popover on click'
  );
});

test('shouldDismissOnEscape ignores IME composition and yields to foreground aria-modal dialogs (USE-8)', () => {
  assert.equal(shouldDismissOnEscape(true, 'Escape', { isComposing: true }), false);
  assert.equal(shouldDismissOnEscape(true, 'Escape', { hasForegroundModal: true }), false);
  // Negative control: dismisses normally when no foreground modal or IME composition is active
  assert.equal(
    shouldDismissOnEscape(true, 'Escape', { isComposing: false, hasForegroundModal: false }),
    true
  );

  const hookSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useDismissablePopover.ts'),
    'utf8'
  );
  assert.match(hookSrc, /document\.querySelector\('\[aria-modal="true"\]'\)/);
  assert.match(hookSrc, /e\.isComposing \|\| e\.key === 'Process' \|\| e\.keyCode === 229/);
});

test('Quick Date Picker auto-focuses date input on open and restores focus to dateTriggerRef on close (USE-18)', () => {
  const tlSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(tlSrc, /dateInputRef\.current\?\.focus\(\)/);
  assert.match(tlSrc, /dateTriggerRef\.current\?\.focus\(\)/);
  assert.match(tlSrc, /if \(e\.pointerType === 'touch'\) return;/);
  assert.match(tlSrc, /onPointerMove=\{handleTrackHover\}/);
  assert.match(tlSrc, /onPointerLeave=\{\(\) => setHoverPreview\(null\)\}/);
  assert.match(tlSrc, /isMobileAnchorYear\(yr\) \? 'flex' : 'hidden sm:flex'/);
});

test('passes dismiss reason from useDismissablePopover so outside pointerdown never steals focus (Loop 191)', () => {
  assert.equal(shouldRestoreFocusOnDismiss('escape'), true);
  assert.equal(shouldRestoreFocusOnDismiss('pointerdown'), false);

  const hookSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useDismissablePopover.ts'),
    'utf8'
  );
  assert.match(hookSrc, /onClose\('pointerdown'\)/);
  assert.match(hookSrc, /onClose\('escape'\)/);

  const topBarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TopBar.tsx'),
    'utf8'
  );
  assert.match(topBarSrc, /closeToolsMenu\(shouldRestoreFocusOnDismiss\(reason\)\)/);

  const tlSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(tlSrc, /restoreDateFocusRef\.current = shouldRestoreFocusOnDismiss\(reason\)/);
  assert.match(tlSrc, /if \(shouldRestore\)/);
});

test('suppresses outgoing popover focus-restore when switching directly between Date Picker and Chapter Menu (Loop 289)', () => {
  const tlSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  const dateTriggerIdx = tlSrc.indexOf('ref={dateTriggerRef}');
  const chapterTriggerIdx = tlSrc.indexOf('ref={chapterTriggerRef}');
  assert.ok(dateTriggerIdx > 0 && chapterTriggerIdx > dateTriggerIdx);

  const dateTriggerBlock = tlSrc.slice(dateTriggerIdx, chapterTriggerIdx);
  assert.match(
    dateTriggerBlock,
    /if \(chapterMenuOpen\)[\s\S]*?restoreChapterFocusRef\.current = false;[\s\S]*?setChapterMenuOpen\(false\)/
  );

  const chapterTriggerEnd = tlSrc.indexOf('aria-haspopup="dialog"', chapterTriggerIdx);
  assert.ok(chapterTriggerEnd > chapterTriggerIdx);
  const chapterTriggerBlock = tlSrc.slice(chapterTriggerIdx, chapterTriggerEnd);
  assert.match(
    chapterTriggerBlock,
    /if \(datePickerOpen\)[\s\S]*?restoreDateFocusRef\.current = false;[\s\S]*?setDatePickerOpen\(false\)/
  );

  // Close-restore rAF callbacks are cleaned up on effect teardown
  assert.match(
    tlSrc,
    /const rafId = window\.requestAnimationFrame\(\(\) => chapterTriggerRef\.current\?\.focus\(\)\);\s*return \(\) => window\.cancelAnimationFrame\(rafId\);/
  );
  assert.match(
    tlSrc,
    /const rafId = window\.requestAnimationFrame\(\(\) => dateTriggerRef\.current\?\.focus\(\)\);\s*return \(\) => window\.cancelAnimationFrame\(rafId\);/
  );
});
