// audio.js — every sound is synthesized with WebAudio: an engine hum that
// follows speed, tyre scrub on grass and drifts, countdown beeps and a
// finish fanfare. No audio files, no network. Starts on first user input.

export function createSoundEngine() {
  let ctx = null;
  let master = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();

      const noiseLen = ctx.sampleRate * 1;
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = noiseBuf;
      skidSource.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 800;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      started = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  function beep(freq, when, dur, type = 'sine', vol = 0.25) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // Call every frame with speed 0..1 and slip 0..1.
    updateEngine(speed01, slip01) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const freq = 55 + speed01 * 165;
      engineOsc1.frequency.setTargetAtTime(freq, t, 0.05);
      engineOsc2.frequency.setTargetAtTime(freq * 1.494, t, 0.05);
      engineGain.gain.setTargetAtTime(0.05 + speed01 * 0.075, t, 0.08);
      skidGain.gain.setTargetAtTime(Math.min(0.16, slip01 * 0.18), t, 0.06);
    },
    countdownBeep(final) {
      ensure();
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 'sine', 0.3);
    },
    lapBeep() {
      ensure();
      beep(660, 0, 0.12, 'sine', 0.25);
      beep(990, 0.12, 0.2, 'sine', 0.25);
    },
    fanfare() {
      ensure();
      const notes = [523, 659, 784, 1047, 784, 1047];
      notes.forEach((n, i) => beep(n, i * 0.14, 0.32, 'triangle', 0.28));
    },
    click() {
      ensure();
      beep(1200, 0, 0.06, 'square', 0.12);
    },
  };
}
