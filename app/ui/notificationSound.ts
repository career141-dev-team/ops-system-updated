"use client";

/**
 * Lightweight Web Audio notification chime (31 Dec 2026).
 *
 * Synthesizes a clean two-note chime (C6 -> E6) with zero external audio assets
 * so it works offline and never 404s. Unlocks AudioContext on the first user
 * interaction to satisfy browser autoplay rules.
 */

const MUTE_KEY = "ops_sound_muted";

let audioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function isNotificationSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Call once on mount so the first click/keypress unlocks Web Audio for later live chimes. */
export function primeNotificationAudio(): () => void {
  if (typeof window === "undefined" || unlockBound) return () => {};
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
  return () => {
    unlockBound = false;
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
}

/** Plays a soft two-tone chime (C6 -> E6). Safe to call even if audio is blocked or unsupported. */
export function playNotificationChime(): void {
  if (isNotificationSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 1046.5, start: 0, duration: 0.14, peak: 0.14 }, // C6
        { freq: 1318.5, start: 0.11, duration: 0.22, peak: 0.16 }, // E6
      ];
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(note.freq, now + note.start);

        gain.gain.setValueAtTime(0.0001, now + note.start);
        gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + note.start);
        osc.stop(now + note.start + note.duration + 0.02);
      }
    } catch {
      // Ignore audio errors when the browser blocks playback before a gesture.
    }
  };

  if (ctx.state === "suspended") {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}
