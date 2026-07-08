/** Lightweight Web Audio blips — optional, starts after first user gesture. */

let ctx: AudioContext | null = null;
let muted = false;
let unlocked = false;

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  return ctx;
}

export function unlockAudio(): void {
  if (unlocked) return;
  unlocked = true;
  const c = getCtx();
  if (c && c.state === "suspended") void c.resume();
}

export function toggleMute(): boolean {
  muted = !muted;
  return muted;
}

export function isMuted(): boolean {
  return muted;
}

function blip(
  freq: number,
  dur: number,
  type: OscillatorType = "square",
  vol = 0.08,
): void {
  const c = getCtx();
  if (!c || !unlocked) return;
  if (c.state === "suspended") void c.resume();
  const t0 = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function sfxPaddle(): void {
  blip(440, 0.06, "square", 0.07);
}

export function sfxWall(): void {
  blip(220, 0.05, "triangle", 0.05);
}

export function sfxScore(): void {
  blip(330, 0.1, "sine", 0.09);
  setTimeout(() => blip(495, 0.12, "sine", 0.07), 80);
}

export function sfxSelect(): void {
  blip(660, 0.04, "square", 0.05);
}

export function sfxConfirm(): void {
  blip(880, 0.08, "square", 0.06);
}
