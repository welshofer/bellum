import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSoundEnabled,
  playChapterChime,
  playClick,
  playDispatch,
  playQuizCorrect,
  playQuizWrong,
  resetAudioContextForTest,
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

  it('recreates closed AudioContext, drops stale suspended cues (>250ms), plays fresh resumed cues, and disconnects nodes onended (REL-4)', async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDateNow = Date.now;

    interface MockOsc {
      type: OscillatorType;
      frequency: { setValueAtTime: () => void; exponentialRampToValueAtTime: () => void };
      connect: () => void;
      disconnect: () => void;
      start: () => void;
      stop: () => void;
      onended: (() => void) | null;
      disconnected: boolean;
    }
    interface MockGain {
      gain: {
        setValueAtTime: () => void;
        linearRampToValueAtTime: () => void;
        exponentialRampToValueAtTime: () => void;
      };
      connect: () => void;
      disconnect: () => void;
      disconnected: boolean;
    }

    const instances: FakeAudioContext[] = [];
    let nextInitialState: AudioContextState = 'running';
    let resolveResume: (() => void) | null = null;
    let fakeNow = 10_000;

    class FakeAudioContext {
      state: AudioContextState = nextInitialState;
      currentTime = 1.5;
      destination = {};
      oscs: MockOsc[] = [];
      gains: MockGain[] = [];
      constructor() {
        instances.push(this);
      }
      resume(): Promise<void> {
        return new Promise<void>((res) => {
          resolveResume = () => {
            this.state = 'running';
            res();
          };
        });
      }
      createOscillator(): MockOsc {
        const osc: MockOsc = {
          type: 'sine',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          disconnect: () => {
            osc.disconnected = true;
          },
          start: () => {},
          stop: () => {},
          onended: null,
          disconnected: false,
        };
        this.oscs.push(osc);
        return osc;
      }
      createGain(): MockGain {
        const gain: MockGain = {
          gain: {
            setValueAtTime: () => {},
            linearRampToValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          disconnect: () => {
            gain.disconnected = true;
          },
          disconnected: false,
        };
        this.gains.push(gain);
        return gain;
      }
    }

    try {
      Date.now = () => fakeNow;
      (globalThis as Record<string, unknown>).window = {
        AudioContext: FakeAudioContext,
      };
      resetAudioContextForTest();
      setSoundEnabled(true);

      // 1. Running context plays immediately and disconnects osc + gain in onended
      nextInitialState = 'running';
      playClick();
      assert.equal(instances.length, 1);
      assert.equal(instances[0].oscs.length, 1);
      assert.equal(typeof instances[0].oscs[0].onended, 'function');
      instances[0].oscs[0].onended?.();
      assert.equal(instances[0].oscs[0].disconnected, true);
      assert.equal(instances[0].gains[0].disconnected, true);

      // 2. Closed context is automatically recreated on next cue
      instances[0].state = 'closed';
      playClick();
      assert.equal(instances.length, 2, 'Expected fresh AudioContext after previous context closed');
      assert.equal(instances[1].oscs.length, 1);

      // 3. Suspended context resuming slowly (> 250ms) drops stale cues instead of bursting at t=0
      resetAudioContextForTest();
      nextInitialState = 'suspended';
      playDispatch();
      const suspendedSlow = instances[2];
      assert.equal(suspendedSlow.oscs.length, 0, 'Suspended context must not schedule immediately');
      fakeNow += 300;
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(suspendedSlow.oscs.length, 0, 'Stale cue (>250ms) must be dropped on late resume');

      // 4. Suspended context resuming quickly (20ms < 250ms) plays cleanly and disconnects onended
      resetAudioContextForTest();
      nextInitialState = 'suspended';
      playClick();
      const suspendedFast = instances[3];
      assert.equal(suspendedFast.oscs.length, 0);
      fakeNow += 20;
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(suspendedFast.oscs.length, 1, 'Fresh cue (<250ms) should play upon resume');
      suspendedFast.oscs[0].onended?.();
      assert.equal(suspendedFast.oscs[0].disconnected, true);
      assert.equal(suspendedFast.gains[0].disconnected, true);
    } finally {
      Date.now = origDateNow;
      (globalThis as Record<string, unknown>).window = origWindow;
      resetAudioContextForTest();
      setSoundEnabled(false);
    }
  });
});
