// Procedural sound: engine hum tied to throttle, wind tied to airspeed, chimes for rings and
// the parcel. Starts on the first user gesture; silent until then, never required to play.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let windGain = null;

  function start() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 72;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    engine = { osc, gain };

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    noise.connect(band).connect(windGain).connect(ctx.destination);
    noise.start();
  }

  function update(throttle, knots, flying) {
    if (!ctx || !engine) return;
    const t = ctx.currentTime;
    engine.osc.frequency.setTargetAtTime(58 + throttle * 86, t, 0.1);
    engine.gain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0.0, t, 0.15);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.09, knots / 1600) : 0.0, t, 0.2);
  }

  function chime(freq, when = 0, length = 0.35) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = ctx.currentTime + when;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  return {
    start,
    update,
    ring: () => { chime(880); chime(1318, 0.09); },
    drop: () => { chime(523); chime(784, 0.12); },
    landed: () => { chime(659); chime(880, 0.14); chime(1174, 0.28, 0.6); },
    crash: () => chime(98, 0, 0.8),
  };
}
