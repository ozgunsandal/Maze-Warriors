// DOM tabanlı arayüz: menü, HUD, geri sayım, banner, bildirimler, duraklatma ve maç sonu.
import { MATCH } from './config.js';
import { POWER_TYPES } from './powerups.js';

const $ = (s) => document.querySelector(s);

export class UI {
  constructor() {
    this.menu = $('#menu');
    this.hud = $('#hud');
    this.touch = $('#touch');
    this.pause = $('#pause');
    this.matchEnd = $('#matchend');
    this.bigTextEl = $('#big-text');
    this.bannerEl = $('#banner');
    this.toasts = $('#toasts');
    this.fadeEl = $('#fade');
    this.statusCache = ['', ''];
  }

  show(el, on) {
    el.classList.toggle('visible', on);
  }

  showMenu() {
    this.show(this.menu, true);
    this.show(this.pause, false);
    this.show(this.matchEnd, false);
    this.hud.classList.add('hidden');
    this.touch.classList.add('hidden');
    this.bannerEl.classList.remove('show');
  }

  showHUD(game) {
    this.show(this.menu, false);
    this.show(this.matchEnd, false);
    this.show(this.pause, false);
    this.hud.classList.remove('hidden');
    this.touch.classList.toggle('hidden', !document.body.classList.contains('touch'));
    game.tanks.forEach((t, i) => {
      $(`#card-${i} .name`).textContent = t.name;
      const pips = $(`#card-${i} .pips`);
      pips.innerHTML = '';
      for (let k = 0; k < MATCH.winScore; k++) pips.appendChild(Object.assign(document.createElement('i'), { className: 'pip' }));
    });
    this.statusCache = ['', ''];
    this.updateScores(game.tanks);
  }

  setRound(n) {
    $('#round-num').textContent = n;
  }

  updateScores(tanks) {
    tanks.forEach((t, i) => {
      const pips = document.querySelectorAll(`#card-${i} .pip`);
      pips.forEach((p, k) => p.classList.toggle('won', k < t.score));
    });
  }

  updateStatus(tanks) {
    tanks.forEach((t, i) => {
      const parts = [];
      const hex = (type) => `#${POWER_TYPES[type].color.toString(16).padStart(6, '0')}`;
      if (t.weapon) parts.push([POWER_TYPES[t.weapon].label, hex(t.weapon)]);
      if (t.shield > 0) parts.push([`Kalkan ${Math.ceil(t.shield)}`, hex('shield')]);
      if (t.rapid > 0) parts.push([`Seri ${Math.ceil(t.rapid)}`, hex('rapid')]);
      const html = parts.map(([p, c]) => `<span style="--c:${c}">${p}</span>`).join('');
      if (html !== this.statusCache[i]) {
        this.statusCache[i] = html;
        $(`#card-${i} .status`).innerHTML = html;
      }
    });
  }

  bigText(text, cls = '') {
    const el = this.bigTextEl;
    el.textContent = text;
    el.className = '';
    void el.offsetWidth;
    el.className = `pop ${cls}`;
  }

  banner(text, color) {
    const el = this.bannerEl;
    el.textContent = text;
    el.style.setProperty('--banner', color != null ? `#${color.toString(16).padStart(6, '0')}` : '#c9b98a');
    el.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => el.classList.remove('show'), MATCH.bannerTime * 1000 - 250);
  }

  toast(text, kind = '', color = null) {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    if (color != null) el.style.setProperty('--c', `#${color.toString(16).padStart(6, '0')}`);
    el.textContent = text;
    this.toasts.appendChild(el);
    setTimeout(() => el.remove(), 2600);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
  }

  showPause(on) {
    this.show(this.pause, on);
  }

  showMatchEnd(champ, tanks, mode) {
    const you = mode === 'cpu';
    const defeat = you && champ.index !== 0;
    let text = `${champ.name} zaferi aldı`;
    if (you) text = defeat ? 'YENİLGİ' : 'ZAFER';
    $('#winner-text').textContent = text;
    this.matchEnd.classList.toggle('defeat', defeat);
    $('#final-score').innerHTML = `<span class="s0">${tanks[0].score}</span> – <span class="s1">${tanks[1].score}</span>`;
    this.show(this.matchEnd, true);
    this.touch.classList.add('hidden');
  }

  // ---------- gamepad ile menü gezinme ----------

  activeScreen() {
    return [this.matchEnd, this.pause, this.menu].find((el) => el.classList.contains('visible')) || null;
  }

  navigables(screen) {
    return [...screen.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent !== null);
  }

  setPadFocus(el) {
    this.padFocus?.classList.remove('pad-focus');
    this.padFocus = el;
    if (el) {
      el.classList.add('pad-focus');
      el.scrollIntoView({ block: 'nearest' });
    }
  }

  // Yöne göre en yakın butona geçer. true: menü açıktı ve olay tüketildi
  padNavigate(dir) {
    const screen = this.activeScreen();
    if (!screen) return false;
    const els = this.navigables(screen);
    const cur = els.includes(this.padFocus) ? this.padFocus : null;
    if (!cur) {
      this.setPadFocus(screen.querySelector('.big-btn') || els[0]);
      return true;
    }
    const r0 = cur.getBoundingClientRect();
    const cx = r0.left + r0.width / 2;
    const cy = r0.top + r0.height / 2;
    let best = null;
    let bestScore = Infinity;
    for (const el of els) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx;
      const dy = r.top + r.height / 2 - cy;
      const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (main <= 4) continue;
      const score = main + side * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) this.setPadFocus(best);
    return true;
  }

  // A tuşu: odaktaki butona tıklar, odak yoksa (veya primary ise) ekranın ana butonuna
  padConfirm(primary = false) {
    const screen = this.activeScreen();
    if (!screen) return false;
    const els = this.navigables(screen);
    const target = !primary && els.includes(this.padFocus) ? this.padFocus : screen.querySelector('.big-btn');
    target?.click();
    return true;
  }

  setPadStatus(pads) {
    const el = document.getElementById('pad-status');
    document.body.classList.toggle('has-pad', pads.length > 0);
    if (!el) return;
    if (!pads.length) {
      el.textContent = 'Gamepad desteklenir — bağlayıp bir tuşa basın';
      el.classList.remove('on');
    } else {
      const names = pads.map((p) => p.id.replace(/\s*\(.*$/, '').slice(0, 40) || 'Gamepad');
      el.textContent = `● ${pads.length} gamepad bağlı: ${names.join(', ')}`;
      el.classList.add('on');
    }
  }

  setCamLabel(mode) {
    $('#cam-btn').textContent = mode === '2d' ? '2D' : '3D';
  }

  fade(fn) {
    this.fadeEl.classList.add('on');
    setTimeout(() => {
      fn();
      requestAnimationFrame(() => this.fadeEl.classList.remove('on'));
    }, 190);
  }
}
