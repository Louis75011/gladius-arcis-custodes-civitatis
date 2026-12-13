"use strict";

/* =========================================================================
   PROCEDURAL AUDIO (Web Audio API, no file at all)
   ========================================================================= */
// Volumes 0..1, set by the common pause menu (Salle.init, onVolume)
const volume = { music: 0.4, sfx: 0.7 };

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
    this.musicTimer = null;
    this.step = 0;
    this.mode = "calm";
    this.muted = false;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  get silent() { return volume.sfx <= 0.01; }

  tone(freq, dur, type, vol, slideTo, delay) {
    if (this.silent) return;
    if (!this.ensureCtx()) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || "triangle";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const v = (vol || 0.2) * volume.sfx;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0003, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, filterFreq, filterType, delay, q) {
    if (this.silent) return;
    if (!this.ensureCtx()) return;
    if (!this.noiseBuf) {
      const len = this.ctx.sampleRate * 1;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = this.ctx.currentTime + (delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType || "bandpass";
    f.frequency.setValueAtTime(filterFreq || 1200, t0);
    if (q) f.Q.value = q;
    const g = this.ctx.createGain();
    const v = (vol || 0.2) * volume.sfx;
    g.gain.setValueAtTime(Math.max(0.0002, v), t0);
    g.gain.exponentialRampToValueAtTime(0.0003, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.02);
  }

  /* ---- effects ---- */
  sfxSwing(k, lunge, enemy) {
    this.noise(lunge ? 0.26 : 0.14, enemy ? 0.14 : 0.2, lunge ? 900 : 1700 + (k || 0) * -250, "bandpass", 0, 1.2);
    this.tone(lunge ? 180 : 260, 0.1, "sawtooth", 0.05, 120);
  }
  sfxHitEnemy(sword) {
    this.noise(0.09, 0.28, 800, "lowpass");
    this.tone(sword ? 140 : 190, 0.12, "square", 0.12, 60);
    if (sword) this.tone(2400, 0.05, "square", 0.04, 1600);
  }
  sfxCritical() {
    this.tone(880, 0.12, "square", 0.12, 1760);
    this.tone(1320, 0.2, "triangle", 0.12, null, 0.05);
    this.noise(0.2, 0.2, 3500, "highpass");
  }
  sfxParry() {
    // metallic clang: two inharmonic partials plus a burst of noise
    this.noise(0.08, 0.35, 5000, "highpass");
    this.tone(1760, 0.5, "triangle", 0.18, 1700);
    this.tone(2637, 0.4, "sine", 0.12, 2500);
    this.tone(3951, 0.25, "sine", 0.07);
  }
  sfxBlock() {
    this.noise(0.07, 0.22, 3000, "highpass");
    this.tone(520, 0.14, "square", 0.1, 300);
  }
  sfxRaise() { this.tone(300, 0.06, "triangle", 0.08, 460); }
  sfxJump() { this.tone(210, 0.12, "triangle", 0.1, 420); }
  sfxLand() { this.noise(0.07, 0.1, 500, "lowpass"); }
  sfxStep() { this.noise(0.04, 0.05 + Math.random() * 0.03, 700 + Math.random() * 500, "bandpass", 0, 2); }
  sfxDodge() { this.noise(0.18, 0.12, 600, "bandpass", 0, 0.8); this.tone(260, 0.14, "sine", 0.05, 520); }
  sfxBow(heavy, enemy) {
    if (heavy) {
      this.tone(110, 0.2, "sawtooth", 0.18, 60);
      this.noise(0.12, 0.22, 400, "lowpass");
      this.tone(900, 0.06, "square", 0.05, 500);
    } else {
      this.tone(enemy ? 300 : 420, 0.09, "triangle", 0.15, 150);
      this.noise(0.1, enemy ? 0.08 : 0.12, 2200, "bandpass");
    }
  }
  sfxStick(stone) {
    this.noise(0.06, 0.18, stone ? 2600 : 900, stone ? "highpass" : "bandpass");
    this.tone(stone ? 900 : 240, 0.06, "square", 0.06, stone ? 600 : 140);
  }
  sfxHurt() { this.tone(170, 0.2, "sawtooth", 0.2, 55); this.noise(0.1, 0.15, 600, "lowpass"); }
  sfxDeath() { this.tone(260, 0.6, "sawtooth", 0.2, 40); this.noise(0.3, 0.2, 400, "lowpass"); }
  sfxRespawn() { [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.12, null, i * 0.06)); }
  sfxEnemyDie(boss) {
    this.tone(boss ? 90 : 140, boss ? 0.8 : 0.25, "sawtooth", boss ? 0.3 : 0.18, 35);
    this.noise(boss ? 0.5 : 0.18, boss ? 0.3 : 0.2, 500, "lowpass");
  }
  sfxTelegraph(big) { this.tone(big ? 200 : 330, 0.12, "square", 0.05, big ? 320 : 480); }
  sfxOrb() { this.tone(560, 0.3, "sine", 0.1, 240); this.tone(800, 0.25, "triangle", 0.05, 380, 0.03); }
  sfxCoin() { this.tone(987.77, 0.07, "sine", 0.14); this.tone(1318.51, 0.14, "sine", 0.14, null, 0.06); }
  sfxPickup() { this.tone(660, 0.08, "triangle", 0.13); this.tone(990, 0.1, "triangle", 0.13, null, 0.05); }
  sfxHeal() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, "sine", 0.14, null, i * 0.07)); }
  sfxChest() { this.noise(0.14, 0.22, 700, "bandpass"); this.sfxCoin(); }
  sfxHerse() { this.noise(0.4, 0.4, 300, "lowpass"); this.tone(70, 0.4, "square", 0.2, 40); this.tone(1100, 0.3, "triangle", 0.05, 800); }
  sfxGate() { this.noise(1.2, 0.2, 260, "lowpass"); this.tone(65, 1.2, "sawtooth", 0.14, 90); [392, 523, 659].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.12, null, 0.2 + i * 0.12)); }
  sfxCrack() { this.noise(0.2, 0.25, 700, "bandpass", 0, 1.5); this.tone(130, 0.15, "square", 0.1, 60); }
  sfxSlam() { this.noise(0.5, 0.5, 220, "lowpass"); this.tone(60, 0.5, "sawtooth", 0.3, 28); }
  sfxWave() { this.tone(196, 0.25, "square", 0.1); this.tone(293.66, 0.35, "square", 0.1, null, 0.18); }
  sfxBossRoar() { this.tone(80, 1.0, "sawtooth", 0.3, 40); this.noise(0.9, 0.3, 300, "lowpass"); }
  sfxFlame() { this.noise(0.5, 0.1, 900, "bandpass"); }
  sfxFanfareSmall() { [392, 523.25, 659.25].forEach((f, i) => this.tone(f, 0.3, "square", 0.1, null, i * 0.13)); }
  sfxFanfare() {
    const seq = [[392, 0], [392, 0.14], [392, 0.28], [523.25, 0.42], [659.25, 0.7], [523.25, 0.98], [659.25, 1.12], [784, 1.4]];
    seq.forEach(([f, d]) => { this.tone(f, 0.34, "square", 0.1, null, d); this.tone(f / 2, 0.34, "triangle", 0.1, null, d); });
  }
  sfxDefeat() { [330, 311, 294, 261].forEach((f, i) => this.tone(f, 0.5, "sawtooth", 0.1, f * 0.95, i * 0.28)); }

  /* ---- music: a discreet modal theme; drums join while enemies are around ---- */
  startMusic(boss) {
    this.stopMusic();
    this.mode = boss ? "boss" : "calm";
    this.step = 0;
    const root = boss ? 55 : 65.41; // A1 or C2
    const dorian = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15];
    const phrygian = [0, 1, 3, 5, 7, 8, 10, 12, 13, 15];
    const scale = boss ? phrygian : dorian;
    const stepMs = boss ? 215 : 280;
    this.musicTimer = setInterval(() => {
      if (volume.music <= 0.01 || !this.ensureCtx()) return;
      if (typeof game !== "undefined" && game.state !== "playing") return;
      const s = this.step++;
      const t0 = this.ctx.currentTime;
      const v = volume.music;
      const note = (f, dur, type, vol, delay) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type; o.frequency.value = f;
        const t = t0 + (delay || 0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * v), t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(t); o.stop(t + dur + 0.02);
      };
      const bar = Math.floor(s / 8) % 4;
      const chordRoot = [0, 0, 5, 3][bar];
      if (s % 8 === 0) {
        note(root * Math.pow(2, chordRoot / 12), 2.2, "triangle", 0.09);
        note(root * 2 * Math.pow(2, (chordRoot + 7) / 12), 2.0, "sine", 0.035);
      }
      const arp = [0, 4, 2, 5, 1, 6, 3, 5];
      if (s % 2 === 0 && (s % 16 < 12 || boss)) {
        const idx = (arp[(s / 2) % 8] + chordRoot) % scale.length;
        note(root * 4 * Math.pow(2, scale[idx] / 12), 0.5, boss ? "sawtooth" : "triangle", boss ? 0.018 : 0.03);
      }
      const fight = typeof game !== "undefined" && game.enemies && game.enemies.some((e) => !e.dead);
      if (fight || boss) {
        if (s % 4 === 0) { note(55, 0.22, "sine", 0.18); }
        if (s % 4 === 2 && boss) { note(98, 0.14, "square", 0.04); }
      }
    }, stepMs);
  }

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }
}

const sound = new SoundEngine();
