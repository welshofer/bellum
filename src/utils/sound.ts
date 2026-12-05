import { readStorage, writeStorage } from './storage';

const SOUND_KEY = 'sound_enabled';

let audioCtx: AudioContext | null = null;
let enabledCache: boolean | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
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
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  } catch {
    // Gracefully ignore browser audio policy blocks
  }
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
