// Original generated WebAudio tones: no files, no network, just oscillators and gain envelopes.
// The context is created on the first key or click (browsers require a gesture); the engine is one
// quiet oscillator whose gain follows the thrust input, and every event has its own little motif.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let engineGain = null;

  function unlock() {
    if (ctx !== null) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext ?? window.webkitAudioContext;
    if (AudioCtor === undefined) return;
    try {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      engine = ctx.createOscillator();
      engineGain = ctx.createGain();
      engine.type = 'triangle';
      engine.frequency.value = 56;
      engineGain.gain.value = 0;
      engine.connect(engineGain).connect(master);
      engine.start();
    } catch {
      ctx = null;
    }
  }

  function tone(frequency, duration, type = 'sine', volume = 0.24, slide = 0, delay = 0) {
    if (ctx === null) return;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), start);
    if (slide !== 0) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, frequency + slide), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  function chord(notes, duration = 0.5, volume = 0.16) {
    notes.forEach((note, index) => tone(note, duration, 'sine', volume, 0, index * 0.045));
  }

  return {
    unlock,

    /** Engine hum while the ship is under thrust. `intensity` is 0..1. */
    thrust(on, intensity = 1) {
      if (ctx === null || engineGain === null || engine === null) return;
      const level = on ? 0.028 + intensity * 0.035 : 0;
      engineGain.gain.setTargetAtTime(level, ctx.currentTime, 0.09);
      engine.frequency.setTargetAtTime(48 + intensity * 32, ctx.currentTime, 0.12);
    },

    scan() {
      // A rising scanner ping followed by a soft echo.
      tone(360, 0.34, 'triangle', 0.16, 540);
      tone(620, 0.3, 'sine', 0.08, 260, 0.05);
      tone(920, 0.18, 'sine', 0.04, -120, 0.12);
    },
    collect() {
      tone(620, 0.12, 'sine', 0.16, 120);
      tone(880, 0.16, 'sine', 0.12, 80, 0.08);
    },
    deposit() {
      tone(300, 0.12, 'triangle', 0.14, 80);
      tone(460, 0.18, 'triangle', 0.1, 120, 0.09);
    },
    dock() {
      chord([330, 440, 550], 0.32, 0.11);
    },
    sell() {
      tone(520, 0.1, 'square', 0.09, 120);
      tone(700, 0.1, 'square', 0.08, 80, 0.07);
      tone(920, 0.2, 'sine', 0.12, 60, 0.14);
    },
    buy() {
      chord([392, 523, 659, 784], 0.4, 0.1);
    },
    refuel() {
      tone(220, 0.4, 'sine', 0.1, 320);
    },
    land() {
      tone(440, 0.5, 'triangle', 0.12, -300);
      tone(220, 0.6, 'sine', 0.08, -100, 0.08);
    },
    launch() {
      tone(180, 0.6, 'sawtooth', 0.08, 360);
      tone(260, 0.8, 'triangle', 0.1, 540, 0.08);
    },
    milestone() {
      chord([523, 659, 784, 1046], 0.55, 0.13);
    },
    alert() {
      tone(180, 0.14, 'square', 0.12, -40);
      tone(140, 0.18, 'square', 0.1, -30, 0.12);
    },
    bump() {
      tone(90, 0.18, 'sawtooth', 0.12, -30);
    },
    gameover() {
      tone(392, 0.35, 'triangle', 0.14, -120);
      tone(311, 0.45, 'triangle', 0.13, -90, 0.22);
      tone(233, 0.8, 'sine', 0.14, -70, 0.46);
    },
    silence() {
      if (ctx === null || engineGain === null) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };
}
