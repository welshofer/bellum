import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HotkeyContext,
  HotkeyEventLike,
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
