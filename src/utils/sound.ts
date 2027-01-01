import { readStorage, writeStorage } from './storage';

const SOUND_KEY = 'sound_enabled';
export const STALE_SUSPENDED_CUE_MS = 250;

let audioCtx: AudioContext | null = null;
let enabledCache: boolean | null = null;
let resumePromise: Promise<void> | null = null;
/** 0 = non-gesture cue, 1 = tentative pointerdown, 2 = authoritative click/touchend/keydown */
let resumeProvenance: 0 | 1 | 2 = 0;
let resumeStartedAt = 0;

/** Resets cached AudioContext handle (primarily for deterministic tests). */
export function resetAudioContextForTest(): void {
  audioCtx = null;
  resumePromise = null;
  resumeProvenance = 0;
  resumeStartedAt = 0;
}

/** Returns true only when an active AudioContext exists and is in the 'running' state. */
export function isAudioContextRunning(): boolean {
  return Boolean(audioCtx && audioCtx.state === 'running');
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    resumePromise = null;
    resumeProvenance = 0;
    resumeStartedAt = 0;
    try {
      audioCtx = new Ctor();
    } catch {
      audioCtx = null;
      return null;
    }
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  if (enabledCache === null) {
    enabledCache = readStorage<boolean>(
      SOUND_KEY,
      false, // Classroom-safe default: muted until teacher/user enables audio
      (v): v is boolean => typeof v === 'boolean'
    );
  }
  return enabledCache;
}

export function setSoundEnabled(next: boolean): void {
  enabledCache = next;
  writeStorage(SOUND_KEY, next);
  if (!next && audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
    void audioCtx.suspend().catch(() => {});
  }
}

/**
 * Refreshes cached mute preference from localStorage after a cross-tab storage
 * update without writing back, suspending active audio if muted in another tab.
 */
export function syncSoundFromStorage(): boolean {
  const next = readStorage<boolean>(
    SOUND_KEY,
    false,
    (v): v is boolean => typeof v === 'boolean'
  );
  enabledCache = next;
  if (!next && audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
    void audioCtx.suspend().catch(() => {});
  }
  return next;
}

function emitTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType,
  endFreq?: number
): void {
  try {
    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already-disconnected audio nodes
      }
    };
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  } catch {
    // Gracefully ignore browser audio policy blocks
  }
}

function ensureResumed(ctx: AudioContext, provenance: 0 | 1 | 2 = 0): Promise<void> | null {
  const now = Date.now();
  const isStaleGesture = provenance > 0 && resumePromise !== null && now - resumeStartedAt > STALE_SUSPENDED_CUE_MS;
  if (!resumePromise || provenance > resumeProvenance || isStaleGesture) {
    let pending: Promise<void>;
    try {
      pending = Promise.resolve(ctx.resume());
    } catch {
      return null;
    }
    resumePromise = pending;
    resumeProvenance = provenance;
    resumeStartedAt = now;
    void pending.then(
      () => {
        if (resumePromise === pending) {
          resumePromise = null;
          resumeProvenance = 0;
          resumeStartedAt = 0;
        }
        if (!isSoundEnabled() && ctx.state === 'running' && typeof ctx.suspend === 'function') {
          void ctx.suspend().catch(() => {});
        }
      },
      () => {
        if (resumePromise === pending) {
          resumePromise = null;
          resumeProvenance = 0;
          resumeStartedAt = 0;
        }
      }
    );
  }
  return resumePromise;
}

/**
 * Idempotently unlocks a suspended or interrupted Web Audio context during a user
 * gesture (e.g. pointerdown/keydown/click/touchend after reload when sound_enabled=true).
 * Uses 3-tier provenance (0=non-gesture, 1=tentative pointerdown, 2=authoritative click/touchend/keydown)
 * plus stale-promise recovery so a stuck non-gesture or pointerdown resume cannot wedge later
 * qualifying gestures while coalescing duplicate authoritative gestures. Stays zero-allocation while muted.
 */
export function unlockAudioOnGesture(tentative = false): boolean {
  if (!isSoundEnabled()) return false;
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userActivation?: { isActive?: boolean } })
      : undefined;
  if (nav?.userActivation && nav.userActivation.isActive === false) {
    return false;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;
  const state = ctx.state as string;
  if (state === 'running') return true;
  if (state === 'suspended' || state === 'interrupted') {
    return ensureResumed(ctx, tentative ? 1 : 2) !== null;
  }
  return false;
}

function scheduleTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  endFreq?: number
): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const state = ctx.state as string;
  if (state === 'suspended' || state === 'interrupted') {
    const requestedAt = Date.now();
    const pending = ensureResumed(ctx);
    if (!pending) return;
    void pending
      .then(() => {
        if (!isSoundEnabled()) return;
        if (ctx.state !== 'running') return;
        if (Date.now() - requestedAt > STALE_SUSPENDED_CUE_MS) return;
        emitTone(ctx, freq, startOffsetSec, durationSec, gainPeak, type, endFreq);
      })
      .catch(() => {});
    return;
  }

  if (ctx.state !== 'running') return;
  emitTone(ctx, freq, startOffsetSec, durationSec, gainPeak, type, endFreq);
}

/** Subtle brass mechanical detent click */
export function playClick(): void {
  scheduleTone(520, 0, 0.032, 0.035, 'triangle', 260);
}

/** Vintage war-room telegraph pip-pip when a Tier-3 turning point breaks during playback */
export function playDispatch(): void {
  scheduleTone(760, 0, 0.055, 0.045, 'sine');
  scheduleTone(760, 0.09, 0.13, 0.045, 'sine');
}

/** Warm muted brass fifth interval on chapter transition */
export function playChapterChime(): void {
  scheduleTone(330, 0, 0.16, 0.04, 'triangle');
  scheduleTone(495, 0.08, 0.22, 0.035, 'sine');
}

/** Crisp ascending triad for correct quiz answer */
export function playQuizCorrect(): void {
  scheduleTone(523.25, 0, 0.1, 0.045, 'triangle');
  scheduleTone(659.25, 0.075, 0.12, 0.045, 'triangle');
  scheduleTone(783.99, 0.15, 0.2, 0.05, 'sine');
}

/** Soft low muted pulse for incorrect quiz answer */
export function playQuizWrong(): void {
  scheduleTone(235, 0, 0.12, 0.04, 'sawtooth', 195);
  scheduleTone(185, 0.11, 0.16, 0.035, 'triangle', 155);
}
