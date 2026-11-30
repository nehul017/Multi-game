export type BlockExitCue = 'move' | 'invalid' | 'hint' | 'win' | 'click';

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  return ctx;
}

function tone(freq: number, durationMs: number, gain = 0.08): void {
  const audio = getCtx();
  if (!audio) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.connect(g);
  g.connect(audio.destination);
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.start();
  osc.stop(audio.currentTime + durationMs / 1000);
}

export function playBlockExitCue(cue: BlockExitCue, enabled: boolean): void {
  if (!enabled) return;
  switch (cue) {
    case 'move':
      tone(520, 40, 0.06);
      break;
    case 'invalid':
      tone(180, 90, 0.07);
      break;
    case 'hint':
      tone(780, 70, 0.05);
      break;
    case 'win':
      tone(660, 120, 0.08);
      window.setTimeout(() => tone(880, 140, 0.07), 80);
      break;
    case 'click':
      tone(440, 30, 0.04);
      break;
    default:
      break;
  }
}