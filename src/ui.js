// DOM tabanlı arayüz: menü, HUD, geri sayım, banner, bildirimler, duraklatma ve maç sonu.
import { MATCH } from './config.js';
import { POWER_TYPES } from './powerups.js';
import { LANGS, getLang, t } from './i18n.js';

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
    game.tanks.forEach((tank, i) => {
      $(`#card-${i} .name`).textContent = tank.name;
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
    tanks.forEach((tank, i) => {
      const pips = document.querySelectorAll(`#card-${i} .pip`);
      pips.forEach((p, k) => p.classList.toggle('won', k < tank.score));
    });
  }

  updateStatus(tanks) {
    tanks.forEach((tank, i) => {
      const parts = [];
      const hex = (type) => `#${POWER_TYPES[type].color.toString(16).padStart(6, '0')}`;
      if (tank.weapon) parts.push([t(`pw.${tank.weapon}`), hex(tank.weapon)]);
      if (tank.shield > 0) parts.push([t('status.shield', { n: Math.ceil(tank.shield) }), hex('shield')]);
      if (tank.rapid > 0) parts.push([t('status.rapid', { n: Math.ceil(tank.rapid) }), hex('rapid')]);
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
    let text = t('end.winner', { name: champ.name });
    if (you) text = defeat ? t('end.defeat') : t('end.victory');
    $('#winner-text').textContent = text;
    this.matchEnd.classList.toggle('defeat', defeat);
    $('#final-score').innerHTML = `<span class="s0">${tanks[0].score}</span> – <span class="s1">${tanks[1].score}</span>`;
    this.show(this.matchEnd, true);
    this.touch.classList.add('hidden');
  }

  // ---------- gamepad ile menü gezinme ----------

  activeScreen() {
    return [document.getElementById('garage'), this.matchEnd, this.pause, this.menu].find((el) => el?.classList.contains('visible')) || null;
  }

  navigables(screen) {
    return [...screen.querySelectorAll('button, a[href]')].filter((b) => !b.disabled && b.offsetParent !== null);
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
    this.lastPads = pads;
    const el = document.getElementById('pad-status');
    document.body.classList.toggle('has-pad', pads.length > 0);
    if (!el) return;
    if (!pads.length) {
      el.textContent = t('pad.none');
      el.classList.remove('on');
    } else {
      const names = pads.map((p) => p.id.replace(/\s*\(.*$/, '').slice(0, 40) || 'Gamepad');
      el.textContent = t('pad.connected', { n: pads.length, names: names.join(', ') });
      el.classList.add('on');
    }
  }

  // HUD'daki oyuncu isimlerini tazeler (dil değişince)
  setNames(tanks) {
    tanks.forEach((tank, i) => {
      $(`#card-${i} .name`).textContent = tank.name;
    });
  }

  // ---------- dil seçici ----------

  buildLangMenu(onPick) {
    const menu = $('#lang-menu');
    menu.innerHTML = '';
    for (const [code, info] of Object.entries(LANGS)) {
      const b = document.createElement('button');
      b.className = 'lang-opt';
      b.dataset.lang = code;
      b.lang = code;
      b.dir = info.dir;
      b.innerHTML = `<b>${code.toUpperCase()}</b><span>${info.name}</span>`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onPick(code);
      });
      menu.appendChild(b);
    }
    this.syncLang();
  }

  syncLang() {
    const cur = getLang();
    $('#lang-current').textContent = cur.toUpperCase();
    document.querySelectorAll('.lang-opt').forEach((b) => b.classList.toggle('active', b.dataset.lang === cur));
    if (this.lastPads) this.setPadStatus(this.lastPads);
    else $('#pad-status').textContent = t('pad.none');
  }

  get langMenuOpen() {
    return !$('#lang-menu').hidden;
  }

  toggleLangMenu(open = !this.langMenuOpen) {
    const menu = $('#lang-menu');
    menu.hidden = !open;
    $('#lang-btn').setAttribute('aria-expanded', String(open));
    if (open) this.setPadFocus(menu.querySelector('.lang-opt.active') || menu.querySelector('.lang-opt'));
    else if (this.padFocus?.classList.contains('lang-opt')) this.setPadFocus($('#lang-btn'));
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
