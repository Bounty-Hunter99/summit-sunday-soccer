// Synthesised sound: whistle, kick thumps, post clang and a crowd bed
// that swells after a goal. No audio files — everything is WebAudio.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Crowd bed: looped filtered noise at a low level.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.015;
    source.connect(filter).connect(crowdGain).connect(ctx.destination);
    source.start();
    return ctx;
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (muted || !ensure()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.015;
      return muted;
    },
    whistle(long = false) {
      tone(2200, long ? 0.7 : 0.18, 'square', 0.05, 2100);
      if (long) setTimeout(() => tone(2200, 0.5, 'square', 0.05, 2100), 240);
    },
    kick(power = 0.5) {
      tone(120 + power * 60, 0.09, 'sine', 0.16, 55);
    },
    post() {
      tone(1150, 0.35, 'triangle', 0.12, 900);
    },
    tackle() {
      tone(180, 0.07, 'sawtooth', 0.07, 90);
    },
    cheer() {
      if (muted || !ensure()) return;
      crowdGain.gain.cancelScheduledValues(ctx.currentTime);
      crowdGain.gain.setValueAtTime(0.16, ctx.currentTime);
      crowdGain.gain.exponentialRampToValueAtTime(0.015, ctx.currentTime + 2.6);
      tone(523, 0.16, 'triangle', 0.05);
      setTimeout(() => tone(659, 0.16, 'triangle', 0.05), 130);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.06), 260);
    },
    groan() {
      tone(300, 0.3, 'sine', 0.06, 190);
    },
  };
}
