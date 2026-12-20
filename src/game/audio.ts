import { SurfaceType, VehicleId } from './types';

interface EngineProfile {
  idleHz: number;
  maxHz: number;
  harmonicRatio: number; // 2nd oscillator ratio (1.5 for V6/V8 growl, 2.0 for inline-4/6)
  subRatio: number;
  lfoBaseHz: number; // cylinder firing rumble rate
  lfoDepth: number;
  filterBase: number;
  filterSpan: number;
  driveAmount: number; // soft waveshaper grit
  turboGain: number; // turbo whine intensity
  bovEnabled: boolean; // blow-off valve hiss on shift/lift
  popChance: number; // exhaust crackle on lift/shift
  volume: number;
}

const ENGINE_PROFILES: Record<VehicleId, EngineProfile> = {
  scout: {
    idleHz: 46,
    maxHz: 148,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    lfoBaseHz: 11,
    lfoDepth: 0.28,
    filterBase: 260,
    filterSpan: 920,
    driveAmount: 18,
    turboGain: 0.0,
    bovEnabled: false,
    popChance: 0.25,
    volume: 0.088,
  },
  rally_x: {
    idleHz: 56,
    maxHz: 205,
    harmonicRatio: 1.99,
    subRatio: 0.5,
    lfoBaseHz: 16,
    lfoDepth: 0.22,
    filterBase: 360,
    filterSpan: 1550,
    driveAmount: 30,
    turboGain: 0.016,
    bovEnabled: true,
    popChance: 0.85,
    volume: 0.095,
  },
  hummer_h2: {
    idleHz: 34,
    maxHz: 118,
    harmonicRatio: 1.495,
    subRatio: 0.5,
    lfoBaseHz: 8.5,
    lfoDepth: 0.38,
    filterBase: 190,
    filterSpan: 760,
    driveAmount: 28,
    turboGain: 0.0,
    bovEnabled: false,
    popChance: 0.35,
    volume: 0.105,
  },
  desert_raptor: {
    idleHz: 40,
    maxHz: 158,
    harmonicRatio: 1.502,
    subRatio: 0.5,
    lfoBaseHz: 10.5,
    lfoDepth: 0.34,
    filterBase: 280,
    filterSpan: 1280,
    driveAmount: 34,
    turboGain: 0.02, // high-pitched supercharger whine
    bovEnabled: true,
    popChance: 0.72,
    volume: 0.108,
  },
  tundra_6x6: {
    idleHz: 30,
    maxHz: 96,
    harmonicRatio: 1.25,
    subRatio: 0.5,
    lfoBaseHz: 7.2,
    lfoDepth: 0.42,
    filterBase: 165,
    filterSpan: 640,
    driveAmount: 24,
    turboGain: 0.022,
    bovEnabled: true,
    popChance: 0.12,
    volume: 0.11,
  },
  g_wagon: {
    idleHz: 36,
    maxHz: 146,
    harmonicRatio: 1.498,
    subRatio: 0.5,
    lfoBaseHz: 9.2,
    lfoDepth: 0.4,
    filterBase: 230,
    filterSpan: 1180,
    driveAmount: 38,
    turboGain: 0.015,
    bovEnabled: true,
    popChance: 0.9, // crisp twin-turbo AMG side-pipe burble & pops
    volume: 0.112,
  },
  apex_buggy: {
    idleHz: 42,
    maxHz: 192,
    harmonicRatio: 1.505,
    subRatio: 0.5,
    lfoBaseHz: 12.5,
    lfoDepth: 0.32,
    filterBase: 340,
    filterSpan: 1750,
    driveAmount: 42,
    turboGain: 0.014,
    bovEnabled: true,
    popChance: 0.92,
    volume: 0.102,
  },
  // 5 Motorcycles — crisp high-RPM singles, boxer twin, inline-4 screamer, Dakar single, supercharged H2R
  moto_dirt: {
    idleHz: 62,
    maxHz: 245,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    lfoBaseHz: 17,
    lfoDepth: 0.42,
    filterBase: 420,
    filterSpan: 1750,
    driveAmount: 32,
    turboGain: 0.0,
    bovEnabled: false,
    popChance: 0.78,
    volume: 0.092,
  },
  moto_adventure: {
    idleHz: 52,
    maxHz: 210,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    lfoBaseHz: 13.5,
    lfoDepth: 0.36,
    filterBase: 360,
    filterSpan: 1480,
    driveAmount: 26,
    turboGain: 0.0,
    bovEnabled: false,
    popChance: 0.65,
    volume: 0.095,
  },
  moto_street: {
    idleHz: 78,
    maxHz: 335,
    harmonicRatio: 2.01,
    subRatio: 0.5,
    lfoBaseHz: 24,
    lfoDepth: 0.18,
    filterBase: 520,
    filterSpan: 2450,
    driveAmount: 36,
    turboGain: 0.008,
    bovEnabled: false,
    popChance: 0.85,
    volume: 0.09,
  },
  moto_desert: {
    idleHz: 64,
    maxHz: 255,
    harmonicRatio: 1.98,
    subRatio: 0.5,
    lfoBaseHz: 18,
    lfoDepth: 0.4,
    filterBase: 440,
    filterSpan: 1850,
    driveAmount: 34,
    turboGain: 0.005,
    bovEnabled: false,
    popChance: 0.82,
    volume: 0.094,
  },
  moto_hyper: {
    idleHz: 84,
    maxHz: 365,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    lfoBaseHz: 26,
    lfoDepth: 0.2,
    filterBase: 560,
    filterSpan: 2700,
    driveAmount: 42,
    turboGain: 0.028, // supercharger chirp
    bovEnabled: true,
    popChance: 0.94,
    volume: 0.096,
  },
  // 5 Speed Rally Cars — WRC turbo, Group-B raw bark, EVO crisp pops, V10 shriek, hyper-rally turbine
  rally_gt: {
    idleHz: 54,
    maxHz: 215,
    harmonicRatio: 1.99,
    subRatio: 0.5,
    lfoBaseHz: 15.5,
    lfoDepth: 0.28,
    filterBase: 360,
    filterSpan: 1620,
    driveAmount: 34,
    turboGain: 0.02,
    bovEnabled: true,
    popChance: 0.9,
    volume: 0.098,
  },
  rally_coupe: {
    idleHz: 50,
    maxHz: 222,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    lfoBaseHz: 14,
    lfoDepth: 0.34,
    filterBase: 380,
    filterSpan: 1740,
    driveAmount: 40,
    turboGain: 0.024,
    bovEnabled: true,
    popChance: 0.94,
    volume: 0.104,
  },
  rally_sedan: {
    idleHz: 58,
    maxHz: 238,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    lfoBaseHz: 17,
    lfoDepth: 0.25,
    filterBase: 410,
    filterSpan: 1850,
    driveAmount: 38,
    turboGain: 0.022,
    bovEnabled: true,
    popChance: 0.95,
    volume: 0.102,
  },
  rally_v10: {
    idleHz: 62,
    maxHz: 288,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    lfoBaseHz: 21,
    lfoDepth: 0.22,
    filterBase: 480,
    filterSpan: 2250,
    driveAmount: 44,
    turboGain: 0.012,
    bovEnabled: false,
    popChance: 0.88,
    volume: 0.108,
  },
  rally_hyper: {
    idleHz: 66,
    maxHz: 310,
    harmonicRatio: 1.75,
    subRatio: 0.5,
    lfoBaseHz: 22,
    lfoDepth: 0.24,
    filterBase: 510,
    filterSpan: 2550,
    driveAmount: 45,
    turboGain: 0.026,
    bovEnabled: true,
    popChance: 0.96,
    volume: 0.11,
  },
};

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(1, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + k) * x * 14 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  // Engine combustion synth graph
  private oscMain: OscillatorNode | null = null;
  private oscHarm: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscExhaustPulse: OscillatorNode | null = null;
  private firingLfo: OscillatorNode | null = null;
  private firingDepth: GainNode | null = null;
  private engineShaper: WaveShaperNode | null = null;
  private engineLowpass: BiquadFilterNode | null = null;
  private engineResonance: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Turbocharger whine layer
  private turboOsc: OscillatorNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;

  // Environment / surface / nitro noise layers
  private noiseBuf: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private skidGain: GainNode | null = null;
  private gravelFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;

  // Dynamic state tracking
  private activeProfileId: VehicleId = 'scout';
  private lastGear = 1;
  private lastThrottle = false;
  private lastPopTime = 0;
  private lastLandingTime = 0;
  private muted = false;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Gentle master limiter/compressor so layered engine + turbo + impacts stay punchy & clean
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 5;
      comp.attack.value = 0.006;
      comp.release.value = 0.14;
      const master = ctx.createGain();
      master.gain.value = 0.92;
      comp.connect(master);
      master.connect(ctx.destination);
      this.masterComp = comp;
      this.masterGain = master;

      const prof = ENGINE_PROFILES[this.activeProfileId];

      // --- Engine harmonic oscillators (fundamental + harmonic growl + sub + pulse rasp) ---
      this.oscMain = ctx.createOscillator();
      this.oscMain.type = 'sawtooth';
      this.oscMain.frequency.value = prof.idleHz;

      this.oscHarm = ctx.createOscillator();
      this.oscHarm.type = 'sawtooth';
      this.oscHarm.frequency.value = prof.idleHz * prof.harmonicRatio;
      this.oscHarm.detune.value = 9;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.42;

      this.oscSub = ctx.createOscillator();
      this.oscSub.type = 'triangle';
      this.oscSub.frequency.value = prof.idleHz * prof.subRatio;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.85;

      this.oscExhaustPulse = ctx.createOscillator();
      this.oscExhaustPulse.type = 'square';
      this.oscExhaustPulse.frequency.value = prof.idleHz * 0.5;
      const pulseGain = ctx.createGain();
      pulseGain.gain.value = 0.22;

      // Firing-order amplitude modulation for authentic combustion throb
      this.firingLfo = ctx.createOscillator();
      this.firingLfo.type = 'sine';
      this.firingLfo.frequency.value = prof.lfoBaseHz;
      this.firingDepth = ctx.createGain();
      this.firingDepth.gain.value = prof.lfoDepth;

      const preMix = ctx.createGain();
      preMix.gain.value = 0.6;

      this.engineShaper = ctx.createWaveShaper();
      this.engineShaper.curve = makeDistortionCurve(prof.driveAmount);
      this.engineShaper.oversample = '2x';

      // Dual exhaust tone shaping: resonant mid-body peak + throttle-linked lowpass
      this.engineResonance = ctx.createBiquadFilter();
      this.engineResonance.type = 'peaking';
      this.engineResonance.frequency.value = 185;
      this.engineResonance.Q.value = 2.4;
      this.engineResonance.gain.value = 6;

      this.engineLowpass = ctx.createBiquadFilter();
      this.engineLowpass.type = 'lowpass';
      this.engineLowpass.frequency.value = prof.filterBase;
      this.engineLowpass.Q.value = 1.6;

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;

      this.oscMain.connect(preMix);
      this.oscHarm.connect(harmGain).connect(preMix);
      this.oscSub.connect(subGain).connect(preMix);
      this.oscExhaustPulse.connect(pulseGain).connect(preMix);

      this.firingLfo.connect(this.firingDepth).connect(preMix.gain);

      preMix
        .connect(this.engineShaper)
        .connect(this.engineResonance)
        .connect(this.engineLowpass)
        .connect(this.engineGain)
        .connect(comp);

      this.oscMain.start();
      this.oscHarm.start();
      this.oscSub.start();
      this.oscExhaustPulse.start();
      this.firingLfo.start();

      // --- Turbocharger spool whistle ---
      this.turboOsc = ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1400;
      this.turboFilter = ctx.createBiquadFilter();
      this.turboFilter.type = 'bandpass';
      this.turboFilter.frequency.value = 2400;
      this.turboFilter.Q.value = 3.2;
      this.turboGain = ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboFilter).connect(this.turboGain).connect(comp);
      this.turboOsc.start();

      // --- Shared noise buffer (wind, tire slide, gravel/snow crunch, nitro jet, BOV hiss) ---
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Blend slightly pink/warm noise for richer exhaust/tire rumble
        lastOut = (lastOut + 0.09 * white) / 1.09;
        data[i] = white * 0.65 + lastOut * 1.4;
      }
      this.noiseBuf = noiseBuf;

      // Ambient high-speed wind rush
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 440;
      windFilter.Q.value = 0.65;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(windFilter).connect(this.windGain).connect(comp);
      windSrc.start();

      // Ice / tire drift scrape layer
      const skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noiseBuf;
      skidSrc.loop = true;
      this.skidFilter = ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1450;
      this.skidFilter.Q.value = 1.9;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0;
      skidSrc.connect(this.skidFilter).connect(this.skidGain).connect(comp);
      skidSrc.start();

      // Low rumble crunch for snow / sand / gravel tires rolling
      const gravelSrc = ctx.createBufferSource();
      gravelSrc.buffer = noiseBuf;
      gravelSrc.loop = true;
      this.gravelFilter = ctx.createBiquadFilter();
      this.gravelFilter.type = 'bandpass';
      this.gravelFilter.frequency.value = 260;
      this.gravelFilter.Q.value = 1.1;
      this.gravelGain = ctx.createGain();
      this.gravelGain.gain.value = 0;
      gravelSrc.connect(this.gravelFilter).connect(this.gravelGain).connect(comp);
      gravelSrc.start();

      // Nitro whoosh jet layer
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 920;
      nitroFilter.Q.value = 0.9;
      this.nitroGain = ctx.createGain();
      this.nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter).connect(this.nitroGain).connect(comp);
      nitroSrc.start();

      this.initialized = true;
    } catch {
      // ignore if audio unavailable
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) {
      this.silenceLoops();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public silenceLoops(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, t, 0.08);
    this.turboGain?.gain.setTargetAtTime(0, t, 0.06);
    this.windGain?.gain.setTargetAtTime(0, t, 0.08);
    this.skidGain?.gain.setTargetAtTime(0, t, 0.05);
    this.gravelGain?.gain.setTargetAtTime(0, t, 0.06);
    this.nitroGain?.gain.setTargetAtTime(0, t, 0.05);
  }

  private playBlowOffValve(strength = 1): void {
    if (!this.ctx || !this.noiseBuf || !this.masterComp || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(3400, now);
    flt.frequency.exponentialRampToValueAtTime(1150, now + 0.24);
    flt.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.036 * strength, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(flt).connect(g).connect(this.masterComp);
    src.start(now);
    src.stop(now + 0.28);
  }

  private playExhaustPop(): void {
    if (!this.ctx || !this.noiseBuf || !this.masterComp || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPopTime < 0.09) return;
    this.lastPopTime = now;

    // Punchy low exhaust bark pop
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.045, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(og).connect(this.masterComp);
    osc.start(now);
    osc.stop(now + 0.09);

    // Crisp noise crackle tail
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(1100, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.04, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(flt).connect(ng).connect(this.masterComp);
    src.start(now);
    src.stop(now + 0.07);
  }

  public playLandingThud(intensity: number): void {
    if (!this.ctx || !this.masterComp || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastLandingTime < 0.28) return;
    this.lastLandingTime = now;

    const power = Math.min(1, Math.max(0.2, intensity));
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14 * power, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g).connect(this.masterComp);
    osc.start(now);
    osc.stop(now + 0.26);

    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 340;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.08 * power, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(flt).connect(ng).connect(this.masterComp);
      src.start(now);
      src.stop(now + 0.18);
    }
  }

  public updateDriving(
    active: boolean,
    rpm: number,
    speedNorm: number,
    driftAmount: number,
    surface: SurfaceType | boolean,
    vehicleId: VehicleId = 'scout',
    gear = 1,
    throttle = true,
    nitroActive = false,
    landingImpact = 0,
  ): void {
    if (!this.initialized || !this.ctx || this.muted || !active) {
      this.silenceLoops();
      return;
    }

    const t = this.ctx.currentTime;
    const prof = ENGINE_PROFILES[vehicleId] ?? ENGINE_PROFILES.scout;
    const surf: SurfaceType =
      typeof surface === 'boolean' ? (surface ? 'ice' : 'snow') : surface;

    // Update distortion curve when player switches vehicle in garage
    if (this.activeProfileId !== vehicleId) {
      this.activeProfileId = vehicleId;
      if (this.engineShaper) {
        this.engineShaper.curve = makeDistortionCurve(prof.driveAmount);
      }
      this.lastGear = gear;
    }

    // Trigger shift BOV / exhaust pop on upshift or high-RPM throttle lift
    if (gear > this.lastGear && speedNorm > 0.12) {
      if (prof.bovEnabled) this.playBlowOffValve(0.75 + rpm * 0.4);
      if (Math.random() < prof.popChance) this.playExhaustPop();
    } else if (this.lastThrottle && !throttle && rpm > 0.62) {
      if (prof.bovEnabled) this.playBlowOffValve(0.95);
      if (Math.random() < prof.popChance) this.playExhaustPop();
    }
    this.lastGear = gear;
    this.lastThrottle = throttle;

    if (landingImpact > 0.3) {
      this.playLandingThud(landingImpact);
    }

    // Slightly lower RPM resonance off-throttle for natural engine braking sound
    const load = throttle ? 1.0 : 0.62;
    const rpmCurve = Math.pow(Math.max(0, Math.min(1.15, rpm)), 0.92);
    const fundamental = prof.idleHz + rpmCurve * (prof.maxHz - prof.idleHz);

    this.oscMain?.frequency.setTargetAtTime(fundamental, t, 0.032);
    this.oscHarm?.frequency.setTargetAtTime(fundamental * prof.harmonicRatio, t, 0.032);
    this.oscSub?.frequency.setTargetAtTime(fundamental * prof.subRatio, t, 0.035);
    this.oscExhaustPulse?.frequency.setTargetAtTime(fundamental * 0.502, t, 0.035);

    const lfoHz = prof.lfoBaseHz + rpmCurve * prof.lfoBaseHz * 2.1;
    this.firingLfo?.frequency.setTargetAtTime(lfoHz, t, 0.045);
    this.firingDepth?.gain.setTargetAtTime(prof.lfoDepth * (1.15 - rpmCurve * 0.55), t, 0.05);

    const filterTarget =
      prof.filterBase +
      rpmCurve * prof.filterSpan * load +
      (nitroActive ? 520 : 0);
    this.engineLowpass?.frequency.setTargetAtTime(filterTarget, t, 0.045);
    this.engineResonance?.frequency.setTargetAtTime(140 + rpmCurve * 260, t, 0.06);

    const engVol =
      prof.volume * (0.48 + rpmCurve * 0.58) * (throttle ? 1.0 : 0.68) * (nitroActive ? 1.2 : 1.0);
    this.engineGain?.gain.setTargetAtTime(engVol, t, 0.045);

    // Turbo spool whine rises crisply at high RPM under throttle
    if (prof.turboGain > 0 && throttle) {
      const spool = Math.max(0, (rpmCurve - 0.35) / 0.65);
      const tFreq = 1650 + spool * 2400;
      this.turboOsc?.frequency.setTargetAtTime(tFreq, t, 0.06);
      this.turboFilter?.frequency.setTargetAtTime(tFreq, t, 0.06);
      this.turboGain?.gain.setTargetAtTime(prof.turboGain * spool * (nitroActive ? 1.35 : 1.0), t, 0.07);
    } else {
      this.turboGain?.gain.setTargetAtTime(0, t, 0.08);
    }

    // Wind rush scales smoothly with speed
    this.windGain?.gain.setTargetAtTime(0.008 + speedNorm * 0.045, t, 0.12);

    // Surface-specific tire slide & rolling crunch
    if (surf === 'ice') {
      this.skidFilter?.frequency.setTargetAtTime(1850, t, 0.08);
      this.skidGain?.gain.setTargetAtTime(
        driftAmount * 0.062 * Math.min(1, speedNorm * 2.2),
        t,
        0.05,
      );
      this.gravelGain?.gain.setTargetAtTime(0.005 * speedNorm, t, 0.08);
    } else if (surf === 'sand') {
      this.skidFilter?.frequency.setTargetAtTime(860, t, 0.08);
      this.skidGain?.gain.setTargetAtTime(
        driftAmount * 0.048 * Math.min(1, speedNorm * 2),
        t,
        0.06,
      );
      this.gravelFilter?.frequency.setTargetAtTime(340, t, 0.08);
      this.gravelGain?.gain.setTargetAtTime(0.036 * speedNorm, t, 0.08);
    } else if (surf === 'mud' || surf === 'stream') {
      this.skidFilter?.frequency.setTargetAtTime(520, t, 0.08);
      this.skidGain?.gain.setTargetAtTime(
        driftAmount * 0.035 * Math.min(1, speedNorm * 1.8),
        t,
        0.06,
      );
      this.gravelFilter?.frequency.setTargetAtTime(190, t, 0.08);
      this.gravelGain?.gain.setTargetAtTime(0.042 * speedNorm, t, 0.08);
    } else if (surf === 'asphalt') {
      this.skidFilter?.frequency.setTargetAtTime(1680, t, 0.06);
      this.skidGain?.gain.setTargetAtTime(
        driftAmount * 0.072 * Math.min(1, speedNorm * 2.4),
        t,
        0.04,
      );
      this.gravelFilter?.frequency.setTargetAtTime(220, t, 0.08);
      this.gravelGain?.gain.setTargetAtTime(0.014 * speedNorm, t, 0.08);
    } else {
      // snow / rock
      this.skidFilter?.frequency.setTargetAtTime(1250, t, 0.08);
      this.skidGain?.gain.setTargetAtTime(
        driftAmount * 0.042 * Math.min(1, speedNorm * 2),
        t,
        0.05,
      );
      this.gravelFilter?.frequency.setTargetAtTime(280, t, 0.08);
      this.gravelGain?.gain.setTargetAtTime(0.028 * speedNorm, t, 0.08);
    }

    // Nitro jet roar
    this.nitroGain?.gain.setTargetAtTime(nitroActive ? 0.062 : 0, t, 0.05);
  }

  public playChime(type: 'checkpoint' | 'cash' | 'beep' | 'go' | 'finish' | 'click'): void {
    if (this.muted || !this.initialized || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    const out = this.masterGain ?? this.ctx.destination;

    const note = (
      freq: number,
      start: number,
      dur: number,
      gain = 0.08,
      wave: OscillatorType = 'triangle',
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + start);
      g.gain.setValueAtTime(0.001, now + start);
      g.gain.exponentialRampToValueAtTime(gain, now + start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    if (type === 'checkpoint') {
      note(660, 0, 0.14, 0.075);
      note(880, 0.08, 0.22, 0.075);
    } else if (type === 'cash') {
      note(587.33, 0, 0.12, 0.075);
      note(783.99, 0.07, 0.14, 0.075);
      note(1046.5, 0.15, 0.28, 0.08);
    } else if (type === 'beep') {
      note(520, 0, 0.16, 0.065, 'sine');
    } else if (type === 'go') {
      note(784, 0, 0.28, 0.095, 'triangle');
      note(1046.5, 0.04, 0.34, 0.07, 'sine');
    } else if (type === 'finish') {
      note(523.25, 0, 0.16, 0.08);
      note(659.25, 0.12, 0.16, 0.08);
      note(783.99, 0.24, 0.18, 0.085);
      note(1046.5, 0.38, 0.42, 0.1);
    } else if (type === 'click') {
      note(480, 0, 0.045, 0.035, 'sine');
    }
  }

  public dispose(): void {
    this.silenceLoops();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
