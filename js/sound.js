// =========================================================
// Web Audio Single Soft Click Synthesizer (Folders Only)
// Zero external audio files — single crisp tactile sound
// =========================================================

(function () {
  const CLICK = {
    duration: 0.07,
    seed: 16,
    loudness: -19,
    gainOffsetDb: 5,
    lowpass: 3200,
    reverb: { mix: 0.05, decay: 0.16, predelay: 0.008, damp: 2800 },
    layers: [
      {
        type: "tone",
        wave: "triangle",
        freq: { from: 290, to: 220, time: 0.03, curve: 3 },
        at: 0,
        gain: 0,
        env: { attack: 0.004, decay: 0.055, curve: 6 },
        filter: { type: "lowpass", freq: 1100, q: 0.6 }
      },
      {
        type: "noise",
        color: "pink",
        at: 0,
        gain: -15,
        punch: true,
        filter: [
          { type: "bandpass", freq: 600, q: 0.6 },
          { type: "lowpass", freq: 1560, q: 0.5 }
        ],
        env: { attack: 0.003, decay: 0.02, curve: 6 }
      }
    ]
  };

  let audioCtx = null;
  const reverbCache = new Map();
  const noiseCache = new Map();
  let lastPlayedAt = 0;

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) audioCtx = new AudioCtx();
    return audioCtx;
  }

  function unlockSound() {
    try {
      const ctx = ensureContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
    } catch (_) {}
  }

  function dbToGain(db) {
    return Math.pow(10, db / 20);
  }

  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getPinkNoiseBuffer(ctx, duration, seed) {
    const key = `${Math.round(duration * 1000)}-${seed}`;
    if (noiseCache.has(key)) return noiseCache.get(key);

    const length = Math.max(1, Math.ceil(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const rand = createRng(seed);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = rand() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }

    noiseCache.set(key, buffer);
    return buffer;
  }

  function getReverbBuffer(ctx, reverb, seed) {
    const key = `${reverb.decay}-${reverb.predelay}-${seed}`;
    if (reverbCache.has(key)) return reverbCache.get(key);

    const len = Math.max(1, Math.ceil(ctx.sampleRate * (reverb.predelay + reverb.decay)));
    const ir = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = ir.getChannelData(0);
    const rand = createRng(seed + 99);
    const preSamples = Math.floor(reverb.predelay * ctx.sampleRate);

    for (let i = preSamples; i < len; i++) {
      const t = (i - preSamples) / (len - preSamples);
      data[i] = (rand() * 2 - 1) * Math.pow(1 - t, 3.2);
    }

    reverbCache.set(key, ir);
    return ir;
  }

  function applyCurve(param, from, to, start, dur, curve) {
    const steps = 24;
    const values = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const p = i / (steps - 1);
      const shaped = 1 - Math.pow(1 - p, curve || 3);
      values[i] = from + (to - from) * shaped;
    }
    param.setValueAtTime(from, start);
    param.setValueCurveAtTime(values, start, Math.max(0.002, dur));
  }

  function buildFilterChain(ctx, filterSpec, inputNode) {
    if (!filterSpec) return inputNode;
    const list = Array.isArray(filterSpec) ? filterSpec : [filterSpec];
    let current = inputNode;
    list.forEach((f) => {
      const node = ctx.createBiquadFilter();
      node.type = f.type || "lowpass";
      node.frequency.value = f.freq || 1500;
      if (typeof f.q === "number") node.Q.value = f.q;
      current.connect(node);
      current = node;
    });
    return current;
  }

  function scheduleClick(ctx) {
    const now = ctx.currentTime + 0.002;
    const masterGain = ctx.createGain();
    masterGain.gain.value = dbToGain(CLICK.loudness + CLICK.gainOffsetDb);

    const masterLp = ctx.createBiquadFilter();
    masterLp.type = "lowpass";
    masterLp.frequency.value = CLICK.lowpass;
    masterLp.connect(masterGain);

    const dry = ctx.createGain();
    dry.gain.value = 1 - CLICK.reverb.mix;
    masterGain.connect(dry);
    dry.connect(ctx.destination);

    const wet = ctx.createGain();
    wet.gain.value = CLICK.reverb.mix;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = CLICK.reverb.damp;
    const convolver = ctx.createConvolver();
    convolver.buffer = getReverbBuffer(ctx, CLICK.reverb, CLICK.seed);

    masterGain.connect(convolver);
    convolver.connect(damp);
    damp.connect(wet);
    wet.connect(ctx.destination);

    const cleanupNodes = [masterLp, masterGain, dry, wet, damp, convolver];
    let maxStop = now + 0.1;

    CLICK.layers.forEach((layer, idx) => {
      const start = now + layer.at;
      const attack = layer.env.attack;
      const decay = layer.env.decay;
      const curve = layer.env.curve;
      const layerPeak = dbToGain(layer.gain);

      const envGain = ctx.createGain();
      envGain.gain.setValueAtTime(0.0001, start);
      envGain.gain.linearRampToValueAtTime(layerPeak, start + attack);

      const decayValues = new Float32Array(24);
      for (let i = 0; i < 24; i++) {
        const p = i / 23;
        decayValues[i] = Math.max(0.0001, layerPeak * Math.pow(1 - p, curve));
      }
      envGain.gain.setValueCurveAtTime(decayValues, start + attack, Math.max(0.004, decay));

      let source;
      const stopAt = start + attack + decay + 0.015;
      if (stopAt > maxStop) maxStop = stopAt;

      if (layer.type === "tone") {
        source = ctx.createOscillator();
        source.type = layer.wave;
        applyCurve(
          source.frequency,
          layer.freq.from,
          layer.freq.to,
          start,
          layer.freq.time,
          layer.freq.curve
        );
      } else {
        source = ctx.createBufferSource();
        source.buffer = getPinkNoiseBuffer(ctx, Math.max(0.04, attack + decay + 0.02), CLICK.seed + idx * 17);
      }

      const filtered = buildFilterChain(ctx, layer.filter, source);
      filtered.connect(envGain);
      envGain.connect(masterLp);

      source.onended = () => {
        try {
          source.disconnect();
          envGain.disconnect();
        } catch (_) {}
      };

      source.start(start);
      source.stop(stopAt);
    });

    const tailMs = Math.ceil((maxStop - ctx.currentTime + CLICK.reverb.decay + 0.1) * 1000);
    setTimeout(() => {
      cleanupNodes.forEach((n) => {
        try {
          n.disconnect();
        } catch (_) {}
      });
    }, tailMs);
  }

  window.unlockSound = unlockSound;
  window.playFolderSound = () => {
    try {
      const nowMs = performance.now();
      if (nowMs - lastPlayedAt < 180) return;
      lastPlayedAt = nowMs;

      const ctx = ensureContext();
      if (!ctx) return;

      if (ctx.state === "running") {
        scheduleClick(ctx);
      } else {
        ctx.resume().then(() => {
          if (ctx.state === "running") scheduleClick(ctx);
        }).catch(() => {});
      }
    } catch (_) {}
  };
})();
