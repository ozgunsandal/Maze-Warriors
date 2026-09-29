// Web Audio ile üretilen ses efektleri ve hafif, cozy bir arka plan müziği. Ses dosyası yok.

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.musicTimer = null;
    this.step = 0;
    try {
      this.sfxOn = localStorage.getItem('mw.sfx') !== '0';
      this.musicOn = localStorage.getItem('mw.music') !== '0';
    } catch { /* depolama yok */ }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.comp = this.ctx.createDynamicsCompressor();
      this.master.connect(this.comp).connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.22;
      this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      if (this.musicOn) this.startMusic();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setSfx(on) {
    this.sfxOn = on;
    try { localStorage.setItem('mw.sfx', on ? '1' : '0'); } catch { /* */ }
  }

  setMusic(on) {
    this.musicOn = on;
    try { localStorage.setItem('mw.music', on ? '1' : '0'); } catch { /* */ }
    if (on) this.startMusic();
    else this.stopMusic();
  }

  tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.15, vol = 0.3, attack = 0.005, when = 0, bus }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.4, f0 = 2000, f1 = 200, q = 1, type = 'lowpass', when = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  play(name) {
    if (!this.ctx || !this.sfxOn) return;
    const r = 0.94 + Math.random() * 0.12;
    switch (name) {
      case 'shoot':
        this.tone({ type: 'square', f0: 660 * r, f1: 180, dur: 0.1, vol: 0.12 });
        this.noise({ dur: 0.08, vol: 0.15, f0: 4000, f1: 800 });
        break;
      case 'pellet':
        this.noise({ dur: 0.22, vol: 0.45, f0: 3000, f1: 300 });
        this.tone({ type: 'triangle', f0: 180, f1: 60, dur: 0.18, vol: 0.35 });
        break;
      case 'bounce':
        this.tone({ type: 'sine', f0: 1500 * r, f1: 900, dur: 0.06, vol: 0.06 });
        break;
      case 'laserCharge':
        this.tone({ type: 'sawtooth', f0: 200, f1: 900, dur: 0.18, vol: 0.06 });
        break;
      case 'laser':
        this.tone({ type: 'sawtooth', f0: 1400, f1: 120, dur: 0.45, vol: 0.18 });
        this.tone({ type: 'square', f0: 700, f1: 90, dur: 0.4, vol: 0.08 });
        break;
      case 'explode':
        this.noise({ dur: 0.9, vol: 0.9, f0: 1800, f1: 60 });
        this.tone({ type: 'sine', f0: 140, f1: 35, dur: 0.6, vol: 0.7 });
        this.tone({ type: 'triangle', f0: 90, f1: 30, dur: 0.8, vol: 0.4, when: 0.03 });
        break;
      case 'pickup':
        [523, 659, 784, 1047].forEach((f, i) =>
          this.tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.18, when: i * 0.06 }));
        break;
      case 'shieldHit':
        this.tone({ type: 'sine', f0: 900, f1: 1800, dur: 0.12, vol: 0.15 });
        break;
      case 'tick':
        this.tone({ type: 'triangle', f0: 660, dur: 0.12, vol: 0.2 });
        break;
      case 'go':
        this.tone({ type: 'triangle', f0: 988, dur: 0.25, vol: 0.25 });
        this.tone({ type: 'triangle', f0: 1319, dur: 0.3, vol: 0.18, when: 0.05 });
        break;
      case 'win':
        [523, 659, 784, 659, 784, 1047].forEach((f, i) =>
          this.tone({ type: 'triangle', f0: f, dur: 0.22, vol: 0.2, when: i * 0.11 }));
        break;
      case 'round':
        [659, 784, 988].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.2, vol: 0.18, when: i * 0.09 }));
        break;
      case 'click':
        this.tone({ type: 'sine', f0: 880, f1: 660, dur: 0.06, vol: 0.12 });
        break;
      case 'drop':
        this.tone({ type: 'sine', f0: 320, f1: 140, dur: 0.12, vol: 0.12 });
        break;
      case 'empty':
        this.tone({ type: 'square', f0: 140, dur: 0.05, vol: 0.05 });
        break;
    }
  }

  // Pentatonik, yumuşak pluck'lı basit bir döngü
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    const chords = [0, -3, 5, 3];
    const base = 261.63;
    const beat = 0.3;
    let next = this.ctx.currentTime + 0.1;
    const tick = () => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.6) {
        const bar = Math.floor(this.step / 8) % chords.length;
        const root = chords[bar];
        const s = this.step % 8;
        const when = next - this.ctx.currentTime;
        if (s === 0 || s === 4) {
          this.tone({ type: 'sine', f0: base / 2 * Math.pow(2, root / 12), dur: beat * 3.5, vol: 0.35, attack: 0.03, when, bus: this.musicBus });
        }
        if (Math.random() < 0.7) {
          const deg = scale[(Math.random() * scale.length) | 0];
          const f = base * Math.pow(2, (root + deg) / 12);
          this.tone({ type: 'triangle', f0: f, dur: beat * 1.6, vol: 0.14, attack: 0.01, when, bus: this.musicBus });
        }
        this.step++;
        next += beat;
      }
    };
    this.musicTimer = setInterval(tick, 150);
    tick();
  }

  stopMusic() {
    clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}

export const audio = new AudioEngine();
