// Web Audio ile üretilen battle ses efektleri ve savaş davulu müziği. Ses dosyası yok.
import { store } from './store.js';

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.musicTimer = null;
    this.step = 0;
    // Sesi zorla kapatan nedenler: 'ad' (reklam), 'hidden' (sekme gizli), 'platform' (portal isteği).
    // Biri bile varsa ses bağlamı askıda kalır; kullanıcı tıklaması sesi geri açamaz.
    this.mutedBy = new Set();
  }

  // Kayıtlı ses tercihlerini okur (store.init() sonrasında çağrılır)
  loadPrefs() {
    this.sfxOn = store.get('mw.sfx') !== '0';
    this.musicOn = store.get('mw.music') !== '0';
    if (this.ctx) {
      if (this.musicOn) this.startMusic();
      else this.stopMusic();
    }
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
      this.musicBus.gain.value = 0.2;
      this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      if (this.musicOn) this.startMusic();
    }
    // reklam / gizli sekme / platform sessizliği sürerken kullanıcı tıklaması sesi geri açmasın
    if (this.mutedBy.size) {
      if (this.ctx.state === 'running') this.ctx.suspend();
      return;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // reason: 'ad' | 'hidden' | 'platform'. Ses bağlamını askıya alır / devam ettirir (müzik zamanlaması da durur)
  setMuted(reason, on) {
    if (on) this.mutedBy.add(reason);
    else this.mutedBy.delete(reason);
    if (!this.ctx) return;
    if (this.mutedBy.size) this.ctx.suspend();
    else this.ctx.resume();
  }

  setAdMute(on) {
    this.setMuted('ad', on);
  }

  setSfx(on) {
    this.sfxOn = on;
    store.set('mw.sfx', on ? '1' : '0');
  }

  setMusic(on) {
    this.musicOn = on;
    store.set('mw.music', on ? '1' : '0');
    if (on) this.startMusic();
    else this.stopMusic();
  }

  // Ana menüdeki tek ses düğmesi: efekt ve müziği birlikte açar/kapatır
  get anyOn() {
    return this.sfxOn || this.musicOn;
  }

  setAll(on) {
    this.setSfx(on);
    this.setMusic(on);
  }

  // lp: isteğe bağlı alçak geçiren filtre frekansı (testere/kare dalgayı kalınlaştırır)
  tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.15, vol = 0.3, attack = 0.005, when = 0, bus, lp }) {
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
    if (lp) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      f.Q.value = 0.9;
      o.connect(f).connect(g);
    } else o.connect(g);
    g.connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.4, f0 = 2000, f1 = 200, q = 1, type = 'lowpass', when = 0, bus }) {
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
    src.connect(f).connect(g).connect(bus || this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  play(name) {
    if (!this.ctx || !this.sfxOn) return;
    const r = 0.94 + Math.random() * 0.12;
    switch (name) {
      case 'shoot': // tank topu: çatlama + gövde gümbürtüsü
        this.noise({ dur: 0.05, vol: 0.5, f0: 6000, f1: 1500, type: 'highpass' });
        this.noise({ dur: 0.35, vol: 0.55, f0: 1400 * r, f1: 90 });
        this.tone({ type: 'sine', f0: 130 * r, f1: 38, dur: 0.28, vol: 0.55 });
        break;
      case 'pellet':
        this.noise({ dur: 0.45, vol: 0.8, f0: 2600, f1: 120 });
        this.tone({ type: 'sine', f0: 110, f1: 32, dur: 0.35, vol: 0.6 });
        break;
      case 'bounce': // metal sekme (ricochet)
        this.tone({ type: 'sine', f0: 2600 * r, f1: 1500, dur: 0.12, vol: 0.07 });
        this.tone({ type: 'sine', f0: 3900 * r, f1: 2600, dur: 0.08, vol: 0.04 });
        this.noise({ dur: 0.04, vol: 0.12, f0: 5000, f1: 3000, type: 'bandpass', q: 3 });
        break;
      case 'laserCharge':
        this.tone({ type: 'sawtooth', f0: 150, f1: 1200, dur: 0.2, vol: 0.06 });
        break;
      case 'laser':
        this.tone({ type: 'sawtooth', f0: 1800, f1: 90, dur: 0.5, vol: 0.2 });
        this.tone({ type: 'square', f0: 900, f1: 60, dur: 0.45, vol: 0.1 });
        this.noise({ dur: 0.3, vol: 0.3, f0: 8000, f1: 800, type: 'highpass' });
        break;
      case 'explode': // ağır patlama: alçak gümbürtü + çıtırtılı kuyruk
        this.noise({ dur: 1.6, vol: 1, f0: 900, f1: 35 });
        this.noise({ dur: 0.25, vol: 0.6, f0: 4000, f1: 600 });
        this.tone({ type: 'sine', f0: 90, f1: 24, dur: 1.1, vol: 0.9 });
        this.tone({ type: 'triangle', f0: 60, f1: 20, dur: 1.3, vol: 0.5, when: 0.04 });
        for (let i = 0; i < 6; i++)
          this.noise({ dur: 0.06, vol: 0.12, f0: 3000, f1: 1200, type: 'bandpass', q: 2, when: 0.25 + Math.random() * 0.9 });
        break;
      case 'pickup': // mekanik şarjör sesi
        this.noise({ dur: 0.04, vol: 0.35, f0: 2500, f1: 1800, type: 'bandpass', q: 4 });
        this.noise({ dur: 0.05, vol: 0.4, f0: 1600, f1: 1200, type: 'bandpass', q: 4, when: 0.12 });
        this.tone({ type: 'square', f0: 440, dur: 0.08, vol: 0.06, when: 0.2 });
        this.tone({ type: 'square', f0: 660, dur: 0.1, vol: 0.06, when: 0.28 });
        break;
      case 'shieldHit':
        this.tone({ type: 'sawtooth', f0: 700, f1: 1600, dur: 0.14, vol: 0.1 });
        this.noise({ dur: 0.08, vol: 0.2, f0: 6000, f1: 2000, type: 'highpass' });
        break;
      case 'tick': // telsiz bip
        this.tone({ type: 'square', f0: 1046, dur: 0.09, vol: 0.12 });
        this.noise({ dur: 0.05, vol: 0.06, f0: 3000, f1: 2000, type: 'bandpass', q: 1 });
        break;
      case 'go': // "ATEŞ!": ağır top vuruşu + kalın boru akoru
        this.tone({ type: 'sine', f0: 130, f1: 30, dur: 0.9, vol: 1.0 }); // alt bas darbesi
        this.tone({ type: 'triangle', f0: 80, f1: 38, dur: 0.7, vol: 0.6 }); // gövde
        this.noise({ dur: 1.1, vol: 0.85, f0: 1400, f1: 50 }); // gümbürtü
        this.noise({ dur: 0.07, vol: 0.45, f0: 5000, f1: 1500, type: 'highpass' }); // çatlama
        for (const f of [73.42, 110, 146.83]) // Re2–La2–Re3 akor vuruşu
          this.tone({ type: 'sawtooth', f0: f, dur: 0.55, vol: 0.16, attack: 0.012, lp: 900 });
        break;
      case 'win': // boru fanfarı
        [392, 523, 659, 523, 659, 784].forEach((f, i) =>
          this.tone({ type: 'sawtooth', f0: f, dur: i === 5 ? 0.6 : 0.2, vol: 0.12, attack: 0.02, when: i * 0.16 }));
        [0, 0.48, 0.8].forEach((w) => this.tone({ type: 'sine', f0: 80, f1: 40, dur: 0.3, vol: 0.5, when: w }));
        break;
      case 'round': // trampet rulosu + vuruş
        for (let i = 0; i < 8; i++) this.noise({ dur: 0.05, vol: 0.12 + i * 0.03, f0: 2200, f1: 1500, type: 'bandpass', q: 1.5, when: i * 0.045 });
        this.tone({ type: 'sine', f0: 90, f1: 40, dur: 0.35, vol: 0.6, when: 0.38 });
        this.noise({ dur: 0.25, vol: 0.4, f0: 3000, f1: 800, when: 0.38 });
        break;
      case 'click':
        this.noise({ dur: 0.03, vol: 0.3, f0: 2200, f1: 1800, type: 'bandpass', q: 5 });
        break;
      case 'drop': // sandık yere çarpar
        this.tone({ type: 'sine', f0: 120, f1: 45, dur: 0.2, vol: 0.4 });
        this.noise({ dur: 0.18, vol: 0.3, f0: 1200, f1: 200 });
        break;
      case 'empty':
        this.noise({ dur: 0.03, vol: 0.2, f0: 3000, f1: 2500, type: 'bandpass', q: 6 });
        break;
    }
  }

  // Savaş davulları (kick / trampet / tom) + re minör bas ostinatosu, ~112 BPM
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const step = 60 / 112 / 4; // 16'lık
    const D = 73.42; // Re2
    const bass = [0, 0, 12, 0, 3, 0, 5, 3, 0, 0, 12, 0, 7, 5, 3, 2]; // yarım ton
    const kick = new Set([0, 3, 6, 8, 11, 14]);
    const snare = new Set([4, 12]);
    let next = this.ctx.currentTime + 0.1;
    const bus = this.musicBus;
    const tick = () => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.5) {
        const s = this.step % 16;
        const bar = Math.floor(this.step / 16) % 4;
        const when = next - this.ctx.currentTime;
        if (kick.has(s)) this.tone({ type: 'sine', f0: 110, f1: 38, dur: 0.22, vol: 0.9, when, bus });
        if (snare.has(s)) {
          this.noise({ dur: 0.16, vol: 0.45, f0: 2400, f1: 1200, type: 'bandpass', q: 0.8, when, bus });
          this.tone({ type: 'triangle', f0: 200, f1: 150, dur: 0.08, vol: 0.3, when, bus });
        }
        if (s % 2 === 0) this.noise({ dur: 0.03, vol: 0.05, f0: 8000, f1: 6000, type: 'highpass', when, bus });
        // 4. ölçünün sonunda tom dolgusu
        if (bar === 3 && s >= 12) this.tone({ type: 'sine', f0: 180 - (s - 12) * 25, f1: 70, dur: 0.15, vol: 0.55, when, bus });
        if (s % 2 === 0) {
          const semi = bass[(s / 2 + bar * 8) % 16];
          this.tone({ type: 'sawtooth', f0: D * Math.pow(2, semi / 12), dur: step * 1.8, vol: 0.12, attack: 0.005, when, bus });
          this.tone({ type: 'sine', f0: (D / 2) * Math.pow(2, semi / 12), dur: step * 1.8, vol: 0.25, when, bus });
        }
        this.step++;
        next += step;
      }
    };
    this.musicTimer = setInterval(tick, 100);
    tick();
  }

  stopMusic() {
    clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}

export const audio = new AudioEngine();
