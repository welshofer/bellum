import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldDismissOnEscape,
  shouldDismissOnPointerDown,
} from '../src/hooks/useDismissablePopover';
import { resolveAtlasHotkeyAction } from '../src/hooks/useAtlasHotkeys';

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
