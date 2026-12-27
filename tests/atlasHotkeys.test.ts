import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HotkeyContext,
  HotkeyEventLike,
  computeSteppedDay,
  resolveAtlasHotkeyAction,
} from '../src/hooks/useAtlasHotkeys';

const BASE_CTX: HotkeyContext = {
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

function makeKey(partial: Partial<HotkeyEventLike>): HotkeyEventLike {
  return {
    key: '',
    code: '',
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    target: { tagName: 'BODY' },
    ...partial,
  };
}

test('browser/OS modifier combos never hijack single-key atlas toggles', () => {
  for (const letter of ['f', 'a', 's', 'l', 't', 'g', 'b', 'q', 'm', 'r']) {
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: letter, metaKey: true }), BASE_CTX),
      { type: 'none' },
      `Cmd+${letter} must not be hijacked`
    );
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: letter, ctrlKey: true }), BASE_CTX),
      { type: 'none' },
      `Ctrl+${letter} must not be hijacked`
    );
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: letter, altKey: true }), BASE_CTX),
      { type: 'none' },
      `Alt+${letter} must not be hijacked`
    );
  }
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'k', metaKey: true }), BASE_CTX),
    { type: 'toggle_search', preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'K', ctrlKey: true }), BASE_CTX),
    { type: 'toggle_search', preventDefault: true }
  );
});

test('Space preserves native activation on focused buttons, links, and ARIA interactive roles', () => {
  assert.deepEqual(
    resolveAtlasHotkeyAction(
      makeKey({ key: ' ', code: 'Space', target: { tagName: 'BUTTON' } }),
      BASE_CTX
    ),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(
      makeKey({
        key: ' ',
        code: 'Space',
        target: { tagName: 'DIV', getAttribute: (n) => (n === 'role' ? 'tab' : null) },
      }),
      BASE_CTX
    ),
    { type: 'none' }
  );
  // Space on map canvas/body toggles playback
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: ' ', code: 'Space', target: { tagName: 'CANVAS' } }), BASE_CTX),
    { type: 'toggle_play', preventDefault: true }
  );
});

test('editable controls (input, textarea, select, contentEditable) suppress bare shortcuts while allowing Escape & Cmd+K', () => {
  for (const target of [
    { tagName: 'INPUT' },
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
  ]) {
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: 'f', target }), BASE_CTX),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: 'k', metaKey: true, target }), BASE_CTX),
      { type: 'toggle_search', preventDefault: true }
    );
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: 'Escape', target }), { ...BASE_CTX, searchOpen: true }),
      { type: 'escape', target: 'search' }
    );
  }
});

test('blocking modals suppress background atlas shortcuts while allowing Escape and Cmd+K', () => {
  for (const modalFlag of ['searchOpen', 'bookmarksOpen', 'helpOpen', 'quizOpen'] as const) {
    const ctx = { ...BASE_CTX, [modalFlag]: true };
    assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: 'f' }), ctx), { type: 'none' });
    assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: 'a' }), ctx), { type: 'none' });
    assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: 'ArrowRight' }), ctx), { type: 'none' });
    assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: '1' }), ctx), { type: 'none' });
    assert.equal(resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), ctx).type, 'escape');
  }
});

test('defaultPrevented events are respected and unmodified canvas shortcuts remain intact', () => {
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape', defaultPrevented: true }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: 'f' }), BASE_CTX), {
    type: 'toggle_presentation',
  });
  assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: 'ArrowRight', shiftKey: true }), BASE_CTX), {
    type: 'step_days',
    delta: 1,
    preventDefault: true,
  });
  assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: 'D', shiftKey: true }), BASE_CTX), {
    type: 'toggle_perf_hud',
  });
  assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: '0' }), BASE_CTX), {
    type: 'select_camera_index',
    index: 9,
  });
  assert.deepEqual(resolveAtlasHotkeyAction(makeKey({ key: ']' }), BASE_CTX), {
    type: 'step_chapter',
    delta: 1,
  });
});

test('non-text inputs (range slider, checkbox) allow global shortcuts while preserving native control keys (USE-1)', () => {
  const rangeTarget = { tagName: 'INPUT', inputType: 'range' };
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: ' ', code: 'Space', target: rangeTarget }), BASE_CTX),
    { type: 'toggle_play', preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'f', target: rangeTarget }), BASE_CTX),
    { type: 'toggle_presentation' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: '2', target: rangeTarget }), BASE_CTX),
    { type: 'select_camera_index', index: 1 }
  );
  // Preserve native slider scrubbing keys on focused range input
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'ArrowRight', target: rangeTarget }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'ArrowLeft', target: rangeTarget }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Home', target: rangeTarget }), BASE_CTX),
    { type: 'none' }
  );

  const checkboxTarget = { tagName: 'INPUT', inputType: 'checkbox' };
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: ' ', code: 'Space', target: checkboxTarget }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'f', target: checkboxTarget }), BASE_CTX),
    { type: 'toggle_presentation' }
  );

  // Text & date inputs still suppress all bare single-key shortcuts
  for (const textLike of [
    { tagName: 'INPUT', inputType: 'text' },
    { tagName: 'INPUT', inputType: 'date' },
  ]) {
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: ' ', code: 'Space', target: textLike }), BASE_CTX),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: 'f', target: textLike }), BASE_CTX),
      { type: 'none' }
    );
  }
});

test('Escape prioritizes full-screen Help modal over Story Mode, Slide Presenter, and Quick-Start Tour (USE-1)', () => {
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      helpOpen: true,
      storyMode: true,
    }),
    { type: 'escape', target: 'help' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      helpOpen: true,
      presentingDeck: true,
    }),
    { type: 'escape', target: 'help' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      helpOpen: true,
      tourOpen: true,
    }),
    { type: 'escape', target: 'help' }
  );
});

test('computeSteppedDay floors fractional dayRef before applying arrow-key deltas (STAB-2)', () => {
  const steppedPlus1 = computeSteppedDay(4662.78, 1);
  assert.equal(steppedPlus1, 4663);
  assert.ok(Number.isInteger(steppedPlus1));

  const steppedMinus7 = computeSteppedDay(4662.78, -7);
  assert.equal(steppedMinus7, 4655);
  assert.ok(Number.isInteger(steppedMinus7));
});

test('ignores IME composition and suppresses key-repeat strobing on discrete toggles while preserving continuous repeats (USE-8)', () => {
  // IME composition events must never fire hotkeys
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: ' ', code: 'Space', isComposing: true }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Process', code: 'KeyF' }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape', keyCode: 229 }), { ...BASE_CTX, helpOpen: true }),
    { type: 'none' }
  );

  // Held discrete keys must not strobe play/pause, presentation, layers, modals, or Escape
  for (const ev of [
    makeKey({ key: ' ', code: 'Space', repeat: true }),
    makeKey({ key: 'f', repeat: true }),
    makeKey({ key: 'g', repeat: true }),
    makeKey({ key: 'b', repeat: true }),
    makeKey({ key: 'q', repeat: true }),
    makeKey({ key: 't', repeat: true }),
    makeKey({ key: 'k', metaKey: true, repeat: true }),
    makeKey({ key: 'Escape', repeat: true }),
  ]) {
    assert.deepEqual(resolveAtlasHotkeyAction(ev, BASE_CTX), { type: 'none' });
  }

  // Negative control: continuous navigation/zoom/chapter keys still repeat smoothly when held
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'ArrowRight', repeat: true }), BASE_CTX),
    { type: 'step_days', delta: 7, preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: '+', repeat: true }), BASE_CTX),
    { type: 'zoom_by', factor: 1.4, preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: ']', repeat: true }), BASE_CTX),
    { type: 'step_chapter', delta: 1 }
  );
});

test('guards Cmd/Ctrl+Shift+K, aligns Escape z-order (tour > deck, tools > story), and exits presentationMode cleanly (USE-16)', () => {
  // Cmd/Ctrl+Shift+K must NOT be hijacked by atlas search
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'k', metaKey: true, shiftKey: true }), BASE_CTX),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'K', ctrlKey: true, shiftKey: true }), BASE_CTX),
    { type: 'none' }
  );
  // Negative control: unshifted Cmd+K and Ctrl+K still open search
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'k', metaKey: true, shiftKey: false }), BASE_CTX),
    { type: 'toggle_search', preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'K', ctrlKey: true, shiftKey: false }), BASE_CTX),
    { type: 'toggle_search', preventDefault: true }
  );

  // Escape z-order: tour (z-40) > deck (z-30), and active annotate/ruler tools > storyMode
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      tourOpen: true,
      presentingDeck: true,
    }),
    { type: 'escape', target: 'tour' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      annotateActive: true,
      storyMode: true,
    }),
    { type: 'escape', target: 'annotate' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      rulerActive: true,
      storyMode: true,
    }),
    { type: 'escape', target: 'ruler' }
  );

  // Escape in presentationMode clears active selection first, then exits presentationMode on next Escape
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      presentationMode: true,
      hasSelection: true,
    }),
    { type: 'escape', target: 'selection' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      presentationMode: true,
      hasSelection: false,
    }),
    { type: 'escape', target: 'presentation' }
  );
});

test('orders Escape innermost-first: z-50 Help over suspended z-40 Quiz, and active selection over Story/Deck/Tracking (Loop 192)', () => {
  // z-50 Help modal sitting over suspended z-40 Quiz dismisses Help first
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      helpOpen: true,
      quizOpen: true,
    }),
    { type: 'escape', target: 'help' }
  );
  // Negative control: once Help closes, next Escape closes Quiz
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      helpOpen: false,
      quizOpen: true,
    }),
    { type: 'escape', target: 'quiz' }
  );

  // Active entity selection dismisses before tearing down Story Mode, Slide Presenter, or Unit Tracking
  for (const modeCtx of [
    { storyMode: true },
    { presentingDeck: true },
    { trackedUnitId: 'us-101-airborne' },
  ]) {
    assert.deepEqual(
      resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
        ...BASE_CTX,
        ...modeCtx,
        hasSelection: true,
      }),
      { type: 'escape', target: 'selection' }
    );
  }

  // Negative controls: with hasSelection=false, Escape steps down cleanly story -> deck -> tracking -> presentation
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      storyMode: true,
      presentingDeck: true,
      hasSelection: false,
    }),
    { type: 'escape', target: 'story' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      presentingDeck: true,
      trackedUnitId: 'us-101-airborne',
      hasSelection: false,
    }),
    { type: 'escape', target: 'deck' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'Escape' }), {
      ...BASE_CTX,
      trackedUnitId: 'us-101-airborne',
      presentationMode: true,
      hasSelection: false,
    }),
    { type: 'escape', target: 'tracking' }
  );
});

test('allows ?, B, and Q toggle shortcuts to close their own active foreground modal outside editable inputs (Loop 193)', () => {
  // Foreground modal closes on its own toggle shortcut
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: '?' }), { ...BASE_CTX, helpOpen: true }),
    { type: 'toggle_help', preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'b' }), { ...BASE_CTX, bookmarksOpen: true }),
    { type: 'toggle_bookmarks' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'q' }), { ...BASE_CTX, quizOpen: true }),
    { type: 'toggle_quiz' }
  );

  // Foreground z-50 Help over suspended z-40 Quiz allows ? to close Help, while Q stays suppressed
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: '?' }), { ...BASE_CTX, helpOpen: true, quizOpen: true }),
    { type: 'toggle_help', preventDefault: true }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'q' }), { ...BASE_CTX, helpOpen: true, quizOpen: true }),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'q' }), { ...BASE_CTX, bookmarksOpen: true, quizOpen: true }),
    { type: 'none' }
  );

  // Negative controls: editable inputs inside Bookmarks/Search suppress b/q/?, and other background keys stay blocked
  assert.deepEqual(
    resolveAtlasHotkeyAction(
      makeKey({ key: 'b', target: { tagName: 'INPUT', inputType: 'text' } }),
      { ...BASE_CTX, bookmarksOpen: true }
    ),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'f' }), { ...BASE_CTX, helpOpen: true }),
    { type: 'none' }
  );
  assert.deepEqual(
    resolveAtlasHotkeyAction(makeKey({ key: 'b' }), { ...BASE_CTX, quizOpen: true }),
    { type: 'none' }
  );
});
