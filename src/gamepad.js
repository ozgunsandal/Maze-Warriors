// Gamepad desteği (standart eşleme): hareket, ateş, menü gezinme ve titreşim.
//   Sol çubuk  → yön tabanlı sürüş (mobil joystick gibi)
//   D-pad      → tank kontrolü (ileri/geri, sağa/sola dönüş)
//   A / X / RB / RT → ateş    Start → duraklat    Y / Back → kamera    B → geri
// Atama: CPU modunda tüm gamepad'ler Oyuncu 1'i yönetir.
//        2 oyunculu modda tek gamepad Oyuncu 2'ye (Oyuncu 1 klavyede), iki gamepad sırayla P1/P2'ye.

const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DEADZONE = 0.22;
const NAV_THRESHOLD = 0.6;
const NAV_DELAY = 0.38;
const NAV_REPEAT = 0.14;

const isDown = (pad, i) => {
  const b = pad.buttons[i];
  return !!b && (b.pressed || b.value > 0.45);
};

export class Gamepads {
  constructor() {
    this.pads = []; // { index, id, raw, prev: boolean[], now: boolean[] }
    this.onAction = null; // (action, padIndex) => void
    this.onChange = null; // (pads) => void
    this.nav = new Map(); // padIndex -> { dir, t }
    this.supported = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
    if (!this.supported) return;
    window.addEventListener('gamepadconnected', () => this.poll(0, true));
    window.addEventListener('gamepaddisconnected', () => this.poll(0, true));
  }

  poll(dt, forceNotify = false) {
    if (!this.supported) return;
    let list;
    try {
      list = [...navigator.getGamepads()].filter((p) => p && p.connected);
    } catch {
      return;
    }
    const before = this.pads.map((p) => p.index).join(',');
    const prevByIndex = new Map(this.pads.map((p) => [p.index, p.now]));
    this.pads = list.map((raw) => {
      const now = raw.buttons.map((_, i) => isDown(raw, i));
      return { index: raw.index, id: raw.id, raw, prev: prevByIndex.get(raw.index) || now.map(() => false), now };
    });
    if (forceNotify || before !== this.pads.map((p) => p.index).join(',')) this.onChange?.(this.pads);

    for (const p of this.pads) {
      const edge = (i) => p.now[i] && !p.prev[i];
      if (edge(B.START)) this.onAction?.('start', p.index);
      if (edge(B.Y) || edge(B.BACK)) this.onAction?.('camera', p.index);
      if (edge(B.A)) this.onAction?.('confirm', p.index);
      if (edge(B.B)) this.onAction?.('back', p.index);
      this.pollNav(p, dt);
    }
  }

  // Menüler için D-pad / sol çubuk yön olayları (basılı tutunca tekrarlar)
  pollNav(p, dt) {
    const ax = p.raw.axes[0] || 0;
    const ay = p.raw.axes[1] || 0;
    let dir = null;
    if (p.now[B.UP] || ay < -NAV_THRESHOLD) dir = 'up';
    else if (p.now[B.DOWN] || ay > NAV_THRESHOLD) dir = 'down';
    else if (p.now[B.LEFT] || ax < -NAV_THRESHOLD) dir = 'left';
    else if (p.now[B.RIGHT] || ax > NAV_THRESHOLD) dir = 'right';
    const st = this.nav.get(p.index) || { dir: null, t: 0 };
    if (dir && dir !== st.dir) {
      st.dir = dir;
      st.t = NAV_DELAY;
      this.onAction?.(`nav-${dir}`, p.index);
    } else if (dir) {
      st.t -= dt;
      if (st.t <= 0) {
        st.t = NAV_REPEAT;
        this.onAction?.(`nav-${dir}`, p.index);
      }
    } else st.dir = null;
    this.nav.set(p.index, st);
  }

  // Bu karedeki tuş basışlarını yutar (menünün kullandığı A, oyunda ateş olarak algılanmasın)
  swallow() {
    for (const p of this.pads) p.prev = p.now.slice();
  }

  // Bir oyuncuya atanan gamepad'ler
  padsFor(player, mode) {
    if (!this.pads.length) return [];
    if (mode === 'cpu') return player === 0 ? this.pads : [];
    if (mode === 'pvp') {
      if (this.pads.length === 1) return player === 1 ? this.pads : [];
      return this.pads[player] ? [this.pads[player]] : [];
    }
    return [];
  }

  controls(player, mode) {
    const pads = this.padsFor(player, mode);
    if (!pads.length) return null;
    let best = null;
    let fire = false;
    let fireHeld = false;
    for (const p of pads) {
      const fireBtns = [B.A, B.X, B.RB, B.RT];
      if (fireBtns.some((i) => p.now[i] && !p.prev[i])) fire = true;
      if (fireBtns.some((i) => p.now[i])) fireHeld = true;
      const ax = p.raw.axes[0] || 0;
      const ay = p.raw.axes[1] || 0;
      const len = Math.hypot(ax, ay);
      if (len > DEADZONE) {
        const mag = Math.min(1, (len - DEADZONE) / (1 - DEADZONE));
        if (!best || best.mode !== 'dir' || mag > best.mag) best = { mode: 'dir', dx: ax / len, dz: ay / len, mag };
        continue;
      }
      const forward = (p.now[B.UP] ? 1 : 0) - (p.now[B.DOWN] ? 1 : 0);
      const turn = (p.now[B.RIGHT] ? 1 : 0) - (p.now[B.LEFT] ? 1 : 0);
      if ((forward || turn) && !best) best = { mode: 'tank', forward, turn };
    }
    return { move: best, fire, fireHeld };
  }

  rumble(player, mode, strong, weak, ms) {
    for (const p of this.padsFor(player, mode)) {
      try {
        p.raw.vibrationActuator?.playEffect?.('dual-rumble', {
          duration: ms, strongMagnitude: strong, weakMagnitude: weak,
        })?.catch?.(() => {});
      } catch { /* desteklenmiyor */ }
    }
  }
}
