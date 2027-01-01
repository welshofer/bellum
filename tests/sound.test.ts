import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STALE_SUSPENDED_CUE_MS,
  isAudioContextRunning,
  isSoundEnabled,
  playChapterChime,
  playClick,
  playDispatch,
  playQuizCorrect,
  playQuizWrong,
  resetAudioContextForTest,
  setSoundEnabled,
  unlockAudioOnGesture,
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

  it('coalesces concurrent resume() calls, recovers iOS Safari interrupted contexts, and suspends running audio on mute (REL-4)', async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDateNow = Date.now;

    let fakeNow = 50_000;
    let initialState = 'suspended';
    let resumeCalls = 0;
    let suspendCalls = 0;
    let resolveResume: (() => void) | null = null;
    const instances: FakeIOSAudioContext[] = [];

    class FakeIOSAudioContext {
      state: string = initialState;
      currentTime = 2.0;
      destination = {};
      oscs: number[] = [];
      constructor() {
        instances.push(this);
      }
      resume(): Promise<void> {
        resumeCalls += 1;
        return new Promise<void>((res) => {
          resolveResume = () => {
            this.state = 'running';
            res();
          };
        });
      }
      suspend(): Promise<void> {
        suspendCalls += 1;
        this.state = 'suspended';
        return Promise.resolve();
      }
      createOscillator() {
        this.oscs.push(1);
        return {
          type: 'sine',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          disconnect: () => {},
          start: () => {},
          stop: () => {},
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: () => {},
            linearRampToValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          disconnect: () => {},
        };
      }
    }

    try {
      Date.now = () => fakeNow;
      (globalThis as Record<string, unknown>).window = {
        AudioContext: FakeIOSAudioContext,
      };
      resetAudioContextForTest();
      setSoundEnabled(true);

      // 1. Multi-note playDispatch() on suspended context coalesces into a single resume() call
      initialState = 'suspended';
      playDispatch();
      assert.equal(resumeCalls, 1, 'Expected two-tone playDispatch to coalesce concurrent resume() calls');
      fakeNow += 15;
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(instances[0].oscs.length, 2, 'Both dispatch tones should play after coalesced resume');

      // 2. Muting a running context invokes suspend()
      setSoundEnabled(false);
      assert.equal(suspendCalls, 1, 'Muting a running AudioContext should call suspend()');

      // 3. iOS Safari 'interrupted' state recovers via resume()
      resetAudioContextForTest();
      setSoundEnabled(true);
      initialState = 'interrupted';
      playClick();
      assert.equal(resumeCalls, 2, 'Interrupted iOS Safari context should attempt resume()');
      fakeNow += 10;
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(instances[1].oscs.length, 1, 'Fresh cue on recovered interrupted context should play');
    } finally {
      Date.now = origDateNow;
      (globalThis as Record<string, unknown>).window = origWindow;
      resetAudioContextForTest();
      setSoundEnabled(false);
    }
  });

  it('guards sync resume() throws, suspends if muted mid-resume, and resets resumePromise on closed context recreation (REL-7)', async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDateNow = Date.now;

    let fakeNow = 90_000;
    let throwOnResume = false;
    let initialState = 'suspended';
    let resolveResume: (() => void) | null = null;
    const instances: FakeHardenedAudioContext[] = [];

    class FakeHardenedAudioContext {
      state: string = initialState;
      currentTime = 1.0;
      destination = {};
      oscs: number[] = [];
      suspendCalls = 0;
      resumeCalls = 0;
      constructor() {
        instances.push(this);
      }
      resume(): Promise<void> {
        this.resumeCalls += 1;
        if (throwOnResume) {
          throw new Error('InvalidStateError: sync resume blocked');
        }
        return new Promise<void>((res) => {
          resolveResume = () => {
            this.state = 'running';
            res();
          };
        });
      }
      suspend(): Promise<void> {
        this.suspendCalls += 1;
        this.state = 'suspended';
        return Promise.resolve();
      }
      createOscillator() {
        this.oscs.push(1);
        return {
          type: 'sine',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          disconnect: () => {},
          start: () => {},
          stop: () => {},
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: () => {},
            linearRampToValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          disconnect: () => {},
        };
      }
    }

    try {
      Date.now = () => fakeNow;
      (globalThis as Record<string, unknown>).window = {
        AudioContext: FakeHardenedAudioContext,
      };
      resetAudioContextForTest();
      setSoundEnabled(true);

      // 1. Synchronous throw inside ctx.resume() is swallowed cleanly
      throwOnResume = true;
      assert.doesNotThrow(() => playClick());
      assert.equal(instances.length, 1);
      assert.equal(instances[0].resumeCalls, 1);
      assert.equal(instances[0].oscs.length, 0);

      // 2. Muting while resume() is in-flight suspends the context upon resolution without playing
      throwOnResume = false;
      playClick();
      assert.equal(instances[0].resumeCalls, 2);
      setSoundEnabled(false);
      assert.equal(instances[0].suspendCalls, 0, 'Suspended context is not yet running when muted');
      fakeNow += 10;
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(instances[0].oscs.length, 0, 'Muted cue must not emit after resume resolves');
      assert.equal(instances[0].suspendCalls, 1, 'Resumed context must suspend immediately when muted mid-resume');

      // 3. Closing a context while resumePromise is still pending resets resumePromise on recreation
      setSoundEnabled(true);
      playClick(); // starts a pending resume on instances[0] that never resolves
      instances[0].state = 'closed';
      initialState = 'suspended';
      playClick(); // recreates instances[1] and must call resume() on it rather than reusing stale promise
      assert.equal(instances.length, 2);
      assert.equal(instances[1].resumeCalls, 1, 'Recreated context must start its own resume()');
      fakeNow += 10;
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(instances[1].oscs.length, 1, 'Negative control: fresh cue plays normally when sound stays enabled');
      assert.equal(instances[1].suspendCalls, 0);
    } finally {
      Date.now = origDateNow;
      (globalThis as Record<string, unknown>).window = origWindow;
      resetAudioContextForTest();
      setSoundEnabled(false);
    }
  });

  it('idempotently unlocks suspended/interrupted AudioContext on first gesture when enabled without constructing while muted (Loop 187)', async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    let constructed = 0;
    let resumeCalls = 0;
    let resolveResume: (() => void) | null = null;
    let throwOnResume = false;

    class FakeGestureAudioContext {
      state: string = 'suspended';
      constructor() {
        constructed += 1;
      }
      resume(): Promise<void> {
        resumeCalls += 1;
        if (throwOnResume) throw new Error('blocked');
        return new Promise<void>((res) => {
          resolveResume = () => {
            this.state = 'running';
            res();
          };
        });
      }
      suspend(): Promise<void> {
        this.state = 'suspended';
        return Promise.resolve();
      }
    }

    try {
      // Non-browser environment returns false safely
      delete (globalThis as Record<string, unknown>).window;
      resetAudioContextForTest();
      setSoundEnabled(true);
      assert.equal(unlockAudioOnGesture(), false);

      // Browser environment while muted never constructs AudioContext
      (globalThis as Record<string, unknown>).window = { AudioContext: FakeGestureAudioContext };
      resetAudioContextForTest();
      setSoundEnabled(false);
      assert.equal(unlockAudioOnGesture(), false);
      assert.equal(constructed, 0, 'Muted unlock must not instantiate AudioContext');

      // Enabled + suspended resumes once and coalesces duplicate gesture calls
      setSoundEnabled(true);
      assert.equal(unlockAudioOnGesture(), true);
      assert.equal(unlockAudioOnGesture(), true);
      assert.equal(constructed, 1);
      assert.equal(resumeCalls, 1, 'Duplicate gesture calls should coalesce into one resume()');

      // Once running, unlockAudioOnGesture stays idempotent without extra resume()
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(unlockAudioOnGesture(), true);
      assert.equal(resumeCalls, 1);

      // Sync throw inside resume returns false gracefully
      resetAudioContextForTest();
      throwOnResume = true;
      assert.equal(unlockAudioOnGesture(), false);
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      resetAudioContextForTest();
      setSoundEnabled(false);
    }

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /window\.addEventListener\('pointerdown', onGesture/);
    assert.match(appSrc, /window\.addEventListener\('keydown', onGesture/);
    assert.match(appSrc, /unlockAudioOnGesture\(\)/);
  });

  it('supersedes permanently pending non-gesture resume() on user gesture and keeps listeners until AudioContext is running (Loop 281)', async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    let resumeCalls = 0;
    const resolvers: (() => void)[] = [];

    class FakeStuckResumeAudioContext {
      state: string = 'suspended';
      currentTime = 0;
      destination = {};
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          disconnect() {},
          start() {},
          stop() {},
          onended: null,
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          disconnect() {},
        };
      }
      resume(): Promise<void> {
        resumeCalls += 1;
        return new Promise<void>((res) => {
          resolvers.push(() => {
            this.state = 'running';
            res();
          });
        });
      }
      suspend(): Promise<void> {
        this.state = 'suspended';
        return Promise.resolve();
      }
    }

    try {
      (globalThis as Record<string, unknown>).window = { AudioContext: FakeStuckResumeAudioContext };
      resetAudioContextForTest();
      setSoundEnabled(true);
      assert.equal(isAudioContextRunning(), false);

      // 1. Non-gesture playback cue (tier 0) queues a permanently pending resume()
      playChapterChime();
      assert.equal(resumeCalls, 1);
      assert.equal(isAudioContextRunning(), false);

      // 2. Tentative mouse pointerdown (tier 1) supersedes non-gesture pending promise
      assert.equal(unlockAudioOnGesture(true), true);
      assert.equal(resumeCalls, 2, 'Tentative pointerdown must supersede non-gesture pending resume');

      // 3. Authoritative touchend (tier 2) supersedes a stuck tentative pointerdown promise
      assert.equal(unlockAudioOnGesture(), true);
      assert.equal(resumeCalls, 3, 'Authoritative touchend/click must supersede stuck tentative pointerdown resume');
      assert.equal(isAudioContextRunning(), false, 'Context is not running yet until gesture resume resolves');

      // 4. Negative control: duplicate authoritative gesture (click right after touchend) coalesces
      assert.equal(unlockAudioOnGesture(), true);
      assert.equal(resumeCalls, 3, 'Back-to-back authoritative gesture calls must coalesce');

      // 5. Stale gesture recovery: if a gesture resume stalls past STALE_SUSPENDED_CUE_MS, next gesture retries
      const origNow = Date.now;
      const baseNow = origNow();
      try {
        Date.now = () => baseNow + STALE_SUSPENDED_CUE_MS + 50;
        assert.equal(unlockAudioOnGesture(), true);
        assert.equal(resumeCalls, 4, 'Stalled gesture resume must recover after STALE_SUSPENDED_CUE_MS');
      } finally {
        Date.now = origNow;
      }

      // 6. Inactive navigator.userActivation returns false without calling ctx.resume()
      const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
      try {
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: { userActivation: { isActive: false } },
        });
        assert.equal(unlockAudioOnGesture(), false);
        assert.equal(resumeCalls, 4, 'Inactive userActivation must skip blocked ctx.resume()');
      } finally {
        if (origNavDesc) {
          Object.defineProperty(globalThis, 'navigator', origNavDesc);
        } else {
          delete (globalThis as Record<string, unknown>).navigator;
        }
      }

      // 7. Once the latest gesture resume settles, isAudioContextRunning() flips to true
      resolvers[resolvers.length - 1]();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(isAudioContextRunning(), true);
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      resetAudioContextForTest();
      setSoundEnabled(false);
    }

    // 8. App.tsx skips non-mouse pointerdown, tiers mouse pointerdown as tentative, attaches click/touchend, and detaches only once running
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /window\.addEventListener\('click', onGesture/);
    assert.match(appSrc, /window\.addEventListener\('touchend', onGesture/);
    assert.match(appSrc, /pointerType !== 'mouse'/);
    assert.match(appSrc, /unlockAudioOnGesture\(true\)/);
    assert.match(appSrc, /if \(isAudioContextRunning\(\)\)\s*\{\s*detach\(\);/);
  });
});
