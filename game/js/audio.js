// WebAudio synth: thrust hum, scan ping, discovery chime, damage thud, UI clicks.
// No assets; every sound is generated from oscillators and noise. Starts on first user gesture.

const NOTES = {
  chime: [523.25, 659.25, 783.99, 1046.5],
  ping: 880,
  ok: 660,
};

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let thrustGain = null;
  let thrustOsc = null;
  let thrustOsc2 = null;
  let noiseSource = null;
  let started = false;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    started = true;
    return true;
  }

  function resumeIfNeeded() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function startThrust() {
    if (!ensure()) return;
    if (thrustOsc) return;
    const now = ctx.currentTime;
    thrustGain = ctx.createGain();
    thrustGain.gain.value = 0;
    thrustGain.connect(master);

    thrustOsc = ctx.createOscillator();
    thrustOsc.type = 'sawtooth';
    thrustOsc.frequency.value = 58;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    thrustOsc.connect(lp);
    lp.connect(thrustGain);
    thrustOsc.start(now);

    thrustOsc2 = ctx.createOscillator();
    thrustOsc2.type = 'triangle';
    thrustOsc2.frequency.value = 87;
    thrustOsc2.connect(thrustGain);
    thrustOsc2.start(now);

    // filtered noise for the rumble
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 180;
    nf.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.value = 0.35;
    noiseSource.connect(nf);
    nf.connect(ng);
    ng.connect(thrustGain);
    noiseSource.start(now);
    thrustGain.gain.linearRampToValueAtTime(0.24, now + 0.2);
  }

  function setThrust(active, intensity) {
    if (!ensure()) return;
    resumeIfNeeded();
    if (active) {
      startThrust();
      if (thrustGain) thrustGain.gain.setTargetAtTime(0.2 + intensity * 0.14, ctx.currentTime, 0.08);
    } else if (thrustGain) {
      thrustGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.14);
    }
  }

  function blip(freq, dur, type, gain, attack) {
    if (!ensure()) return;
    resumeIfNeeded();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    g.gain.value = 0;
    osc.connect(g);
    g.connect(master);
    const a = attack || 0.01;
    g.gain.linearRampToValueAtTime(gain || 0.3, now + a);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function scanPing() {
    blip(NOTES.ping, 0.35, 'sine', 0.16, 0.005);
    blip(NOTES.ping * 1.5, 0.28, 'sine', 0.08, 0.005);
  }

  function discoveryChime() {
    if (!ensure()) return;
    resumeIfNeeded();
    const now = ctx.currentTime;
    NOTES.chime.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.value = 0;
      osc.connect(g);
      g.connect(master);
      const t = now + i * 0.09;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.start(t);
      osc.stop(t + 0.64);
    });
  }

  function damageThud() {
    if (!ensure()) return;
    resumeIfNeeded();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.25);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  function uiClick() {
    blip(NOTES.ok, 0.08, 'sine', 0.12, 0.003);
  }

  function warp() {
    if (!ensure()) return;
    resumeIfNeeded();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(1400, now + 0.5);
    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  function setMuted(m) {
    muted = m;
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.05);
  }

  function unlock() {
    if (!ensure()) return;
    resumeIfNeeded();
  }

  return {
    setThrust,
    scanPing,
    discoveryChime,
    damageThud,
    uiClick,
    warp,
    setMuted,
    unlock,
    get muted() { return muted; },
    get started() { return started; },
  };
}
