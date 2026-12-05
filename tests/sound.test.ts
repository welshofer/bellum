import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSoundEnabled,
  playChapterChime,
  playClick,
  playDispatch,
  playQuizCorrect,
  playQuizWrong,
  setSoundEnabled,
} from '../src/utils/sound';

describe('Web Audio war-room soundscape engine', () => {
  it('defaults to muted for classroom safety and toggles cleanly', () => {
    assert.equal(isSoundEnabled(), false);
    setSoundEnabled(true);
    assert.equal(isSoundEnabled(), true);
    setSoundEnabled(false);
    assert.equal(isSoundEnabled(), false);
  });

  it('executes all sound triggers as safe no-ops in non-browser environments', () => {
    setSoundEnabled(true);
    assert.doesNotThrow(() => {
      playClick();
      playDispatch();
      playChapterChime();
      playQuizCorrect();
      playQuizWrong();
    });
    setSoundEnabled(false);
  });
});
