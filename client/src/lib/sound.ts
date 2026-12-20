// Tiny arcade-style sound effects made with the Web Audio API (no audio files).

export type SoundName =
  | "click" | "matchFound" | "tick" | "go" | "submit" | "run"
  | "rival" | "pass" | "fail" | "win" | "lose";

interface Note {
  f: number;              // frequency in Hz
  t: number;              // start time in seconds
  d: number;              // duration in seconds
  type?: OscillatorType;
  v?: number;             // volume 0..1
  slide?: number;         // slide to this frequency
}

const SOUNDS: Record<SoundName, Note[]> = {
  click: [{ f: 660, t: 0, d: 0.05, type: "square", v: 0.08 }],
  matchFound: [{ f: 523, t: 0, d: 0.12 }, { f: 659, t: 0.12, d: 0.12 }, { f: 784, t: 0.24, d: 0.12 }, { f: 1047, t: 0.36, d: 0.25 }],
  tick: [{ f: 880, t: 0, d: 0.08, type: "square", v: 0.1 }],
  go: [{ f: 1047, t: 0, d: 0.08, type: "square" }, { f: 1568, t: 0.08, d: 0.3, type: "square" }],
  submit: [{ f: 300, t: 0, d: 0.15, type: "sawtooth", v: 0.08, slide: 900 }],
  run: [{ f: 520, t: 0, d: 0.06 }, { f: 780, t: 0.07, d: 0.08 }],
  rival: [{ f: 220, t: 0, d: 0.12, type: "triangle" }, { f: 196, t: 0.12, d: 0.16, type: "triangle" }],
  pass: [{ f: 660, t: 0, d: 0.1 }, { f: 880, t: 0.1, d: 0.18 }],
  fail: [{ f: 300, t: 0, d: 0.18, type: "square", v: 0.08 }, { f: 200, t: 0.18, d: 0.3, type: "square", v: 0.08 }],
  win: [
    { f: 523, t: 0, d: 0.14 }, { f: 659, t: 0.14, d: 0.14 }, { f: 784, t: 0.28, d: 0.14 },
    { f: 1047, t: 0.42, d: 0.18 }, { f: 784, t: 0.6, d: 0.12 }, { f: 1047, t: 0.72, d: 0.45 },
  ],
  lose: [
    { f: 392, t: 0, d: 0.25, type: "triangle" }, { f: 370, t: 0.25, d: 0.25, type: "triangle" },
    { f: 349, t: 0.5, d: 0.25, type: "triangle" }, { f: 330, t: 0.75, d: 0.6, type: "triangle", slide: 280 },
  ],
};

const MUTE_KEY = "codebattle_muted";
let ctx: AudioContext | null = null;
let muted = false;
let loaded = false;
const listeners = new Set<() => void>();

function loadMuted() {
  if (loaded) return;
  loaded = true;
  try {
    muted = localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    // no storage available
  }
}

export function isMuted(): boolean {
  loadMuted();
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
  if (!value) sfx("click");
}

export function subscribeMuted(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  // Browsers start audio "suspended" until the user has clicked something
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function sfx(name: SoundName) {
  if (isMuted()) return;
  const ac = getContext();
  if (!ac) return;
  const now = ac.currentTime;
  for (const n of SOUNDS[name]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const start = now + n.t;
    const volume = n.v ?? 0.15;
    osc.type = n.type ?? "sine";
    osc.frequency.setValueAtTime(n.f, start);
    if (n.slide) osc.frequency.exponentialRampToValueAtTime(n.slide, start + n.d);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + n.d + 0.02);
  }
}
