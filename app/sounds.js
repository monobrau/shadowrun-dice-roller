/** Procedural Shadowrun-style roll audio (Web Audio API, no asset files). */

function makeDistortionCurve(amount = 3) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
}

function noiseBurst(ctx, bus, startTime, duration, { gain = 0.1, freq = 1400, q = 1.2, pan = 0 } = {}) {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
        const decay = 1 - i / sampleCount;
        data[i] = (Math.random() * 2 - 1) * decay * decay;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(gain, startTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(bus);

    source.start(startTime);
    source.stop(startTime + duration + 0.02);
}

function tone(ctx, bus, startTime, frequency, { type = 'triangle', duration = 0.12, gain = 0.06, detune = 0 } = {}) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.detune.value = detune;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(gain, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(bus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
}

export function resumeAudioContext(ctx) {
    if (ctx?.state === 'suspended') {
        ctx.resume();
    }
}

/**
 * @param {AudioContext} ctx
 * @param {{ diceCount?: number, short?: boolean, glitchType?: string|null }} [options]
 */
export function playShadowrunRollSound(ctx, options = {}) {
    const diceCount = Math.max(1, Math.min(Number(options.diceCount) || 6, 16));
    const short = Boolean(options.short);
    const glitchType = options.glitchType || null;
    const t0 = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = short ? 0.38 : 0.48;
    master.connect(ctx.destination);

    const bus = ctx.createGain();
    bus.connect(master);

    const cyber = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(2.5);
    shaper.oversample = '2x';
    cyber.connect(shaper);
    shaper.connect(bus);

    // Deck boot thump — sub impact when the pool hits the table
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(short ? 90 : 72, t0);
    thump.frequency.exponentialRampToValueAtTime(38, t0 + (short ? 0.1 : 0.14));
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(short ? 0.28 : 0.36, t0);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t0 + (short ? 0.14 : 0.2));
    thump.connect(thumpGain);
    thumpGain.connect(bus);
    thump.start(t0);
    thump.stop(t0 + 0.22);

    // Matrix trace — descending square sweep through bitcrush
    const sweep = ctx.createOscillator();
    sweep.type = 'square';
    sweep.frequency.setValueAtTime(short ? 960 : 1280, t0 + 0.03);
    sweep.frequency.exponentialRampToValueAtTime(160, t0 + (short ? 0.18 : 0.28));
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'lowpass';
    sweepFilter.frequency.setValueAtTime(4200, t0 + 0.03);
    sweepFilter.frequency.exponentialRampToValueAtTime(320, t0 + (short ? 0.2 : 0.32));
    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.0001, t0 + 0.03);
    sweepGain.gain.linearRampToValueAtTime(short ? 0.07 : 0.09, t0 + 0.05);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, t0 + (short ? 0.22 : 0.34));
    sweep.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(cyber);
    sweep.start(t0 + 0.03);
    sweep.stop(t0 + 0.36);

    // Chrome dice clatter — staggered noise hits across the stereo field
    const clatterCount = short ? Math.min(diceCount, 4) : Math.min(diceCount, 12);
    const clatterSpan = short ? 0.16 : 0.34;
    for (let i = 0; i < clatterCount; i++) {
        const hit = t0 + 0.05 + Math.random() * clatterSpan;
        noiseBurst(ctx, bus, hit, 0.025 + Math.random() * 0.035, {
            gain: 0.08 + Math.random() * 0.07,
            freq: 700 + Math.random() * 2400,
            q: 0.9 + Math.random() * 1.4,
            pan: (Math.random() * 2 - 1) * 0.85
        });
    }

    // Data lock — minor cyber chord when results settle
    const resolve = t0 + (short ? 0.22 : 0.36);
    const chord = short
        ? [554.37, 659.25, 783.99] // C#5, E5, G5
        : [440, 554.37, 659.25, 783.99]; // A4, C#5, E5, G5
    chord.forEach((freq, i) => {
        tone(ctx, cyber, resolve + i * 0.018, freq, {
            type: 'triangle',
            duration: short ? 0.08 : 0.12,
            gain: short ? 0.045 : 0.055,
            detune: (Math.random() - 0.5) * 8
        });
    });

    // Neon tail — short cyan ping
    tone(ctx, bus, resolve + 0.08, short ? 1174.66 : 987.77, {
        type: 'sine',
        duration: short ? 0.06 : 0.1,
        gain: 0.035
    });

    if (glitchType === 'glitch' || glitchType === 'critical-glitch') {
        const glitchStart = resolve + 0.04;
        noiseBurst(ctx, cyber, glitchStart, glitchType === 'critical-glitch' ? 0.18 : 0.08, {
            gain: glitchType === 'critical-glitch' ? 0.14 : 0.08,
            freq: glitchType === 'critical-glitch' ? 280 : 520,
            q: 0.5,
            pan: 0
        });
        tone(ctx, cyber, glitchStart + 0.02, glitchType === 'critical-glitch' ? 73.42 : 110, {
            type: 'sawtooth',
            duration: glitchType === 'critical-glitch' ? 0.2 : 0.1,
            gain: glitchType === 'critical-glitch' ? 0.05 : 0.03
        });
    }
}
