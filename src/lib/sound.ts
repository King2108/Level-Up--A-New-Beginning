// Web Audio API synthesizer for audible alarms, rest timers, and gentle UI feedback.

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playAlarmTone(profile: 'pulse' | 'bell' | 'rise' = 'bell') {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const scheduleBeep = (freq: number, start: number, dur: number, gainPeak = 0.18, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.04);
  };

  if (profile === 'pulse') {
    for (let i = 0; i < 3; i++) {
      scheduleBeep(784, now + i * 0.28, 0.18, 0.16, 'triangle');
      scheduleBeep(1046, now + i * 0.28 + 0.12, 0.12, 0.12, 'sine');
    }
  } else if (profile === 'rise') {
    scheduleBeep(392, now, 0.35, 0.14, 'sine');
    scheduleBeep(493.88, now + 0.25, 0.35, 0.14, 'sine');
    scheduleBeep(587.33, now + 0.5, 0.5, 0.16, 'sine');
    scheduleBeep(783.99, now + 0.8, 0.7, 0.14, 'sine');
  } else {
    // Resonant bell
    scheduleBeep(523.25, now, 0.9, 0.18, 'sine');
    scheduleBeep(1046.5, now, 0.65, 0.07, 'sine');
    scheduleBeep(659.25, now + 0.45, 0.9, 0.16, 'sine');
    scheduleBeep(1318.5, now + 0.45, 0.6, 0.06, 'sine');
  }
}

export function playRestCompleteBeep() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(660, now);
  osc.frequency.setValueAtTime(880, now + 0.12);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.35);
}

export function vibratePattern(pattern: number | number[] = [200, 100, 200]) {
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore when blocked by device policy
  }
}

export function speakCue(text: string) {
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      utter.pitch = 1.0;
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // Silent fallback
  }
}
