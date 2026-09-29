// Klavye (2 oyuncu), mobil sanal joystick + ateş butonu ve gamepad.
import { Gamepads } from './gamepad.js';

const P1_KEYS = { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire: ['Space', 'KeyQ'] };
const P2_KEYS = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
  fire: ['Enter', 'NumpadEnter', 'Slash', 'Numpad0', 'KeyM'],
};
const SOLO_KEYS = {
  up: [...P1_KEYS.up, ...P2_KEYS.up], down: [...P1_KEYS.down, ...P2_KEYS.down],
  left: [...P1_KEYS.left, ...P2_KEYS.left], right: [...P1_KEYS.right, ...P2_KEYS.right],
  fire: [...P1_KEYS.fire, ...P2_KEYS.fire],
};
const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Enter']);

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set(); // bu karede basılanlar
    this.onKey = null;
    window.addEventListener('keydown', (e) => {
      if (BLOCK.has(e.code) && (this.capture || !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement))) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      this.onKey?.(e);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    this.touch = null;
    this.gamepads = new Gamepads();
  }

  // Temel kontrolleri (klavye/dokunmatik) oyuncunun gamepad'iyle birleştirir.
  // Hareket için aktif olan gamepad girişi önceliklidir; ateş her iki kaynaktan da gelir.
  withGamepad(base, player, mode) {
    const pad = this.gamepads.controls(player, mode);
    if (!pad) return base;
    const moved =
      base.mode === 'dir' ? base.mag > 0.12 : (base.forward || 0) !== 0 || (base.turn || 0) !== 0;
    const out = pad.move && !moved ? { ...pad.move } : { ...base };
    out.fire = base.fire || pad.fire;
    out.fireHeld = base.fireHeld || pad.fireHeld;
    return out;
  }

  rumble(player, mode, strong, weak, ms) {
    this.gamepads.rumble(player, mode, strong, weak, ms);
  }

  any(codes) {
    return codes.some((c) => this.down.has(c));
  }

  anyPressed(codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  keyboard(scheme) {
    const k = scheme === 'p1' ? P1_KEYS : scheme === 'p2' ? P2_KEYS : SOLO_KEYS;
    const forward = (this.any(k.up) ? 1 : 0) - (this.any(k.down) ? 1 : 0);
    const turn = (this.any(k.right) ? 1 : 0) - (this.any(k.left) ? 1 : 0);
    return {
      mode: 'tank',
      forward,
      turn,
      fire: this.anyPressed(k.fire),
      fireHeld: this.any(k.fire),
    };
  }

  touchControls() {
    const t = this.touch;
    if (!t) return { mode: 'dir', dx: 0, dz: 0, mag: 0, fire: false, fireHeld: false };
    const out = { mode: 'dir', dx: t.jx, dz: t.jy, mag: t.mag, fire: t.firePressed, fireHeld: t.fireHeld };
    return out;
  }

  endFrame() {
    this.pressed.clear();
    if (this.touch) this.touch.firePressed = false;
  }

  enableTouch(layer) {
    if (this.touch) return;
    const t = { jx: 0, jy: 0, mag: 0, firePressed: false, fireHeld: false, id: null, fireId: null };
    this.touch = t;
    const base = layer.querySelector('.joy-base');
    const knob = layer.querySelector('.joy-knob');
    const fireBtn = layer.querySelector('.fire-btn');
    const zone = layer.querySelector('.joy-zone');
    const R = 60;
    let cx = 0;
    let cy = 0;

    const place = (x, y) => {
      cx = x;
      cy = y;
      base.style.transform = `translate(${x - 70}px, ${y - 70}px)`;
      knob.style.transform = `translate(${x - 30}px, ${y - 30}px)`;
    };
    const resetJoy = () => {
      t.id = null;
      t.jx = t.jy = t.mag = 0;
      layer.classList.remove('joy-active');
      const r = zone.getBoundingClientRect();
      place(r.left + 110, r.bottom - 110);
    };

    zone.addEventListener('pointerdown', (e) => {
      if (t.id !== null) return;
      e.preventDefault();
      t.id = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ }
      layer.classList.add('joy-active');
      place(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== t.id) return;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        // taban parmağı takip eder
        cx += (dx / d) * (d - R);
        cy += (dy / d) * (d - R);
        base.style.transform = `translate(${cx - 70}px, ${cy - 70}px)`;
        dx = e.clientX - cx;
        dy = e.clientY - cy;
      }
      const dd = Math.min(R, Math.hypot(dx, dy));
      t.mag = dd / R;
      t.jx = dd > 0 ? dx / Math.hypot(dx, dy) : 0;
      t.jy = dd > 0 ? dy / Math.hypot(dx, dy) : 0;
      knob.style.transform = `translate(${cx + t.jx * dd - 30}px, ${cy + t.jy * dd - 30}px)`;
    });
    const end = (e) => {
      if (e.pointerId === t.id) resetJoy();
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      t.fireId = e.pointerId;
      try { fireBtn.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ }
      t.firePressed = true;
      t.fireHeld = true;
      fireBtn.classList.add('down');
      navigator.vibrate?.(12);
    });
    const fireEnd = (e) => {
      if (e.pointerId !== t.fireId) return;
      t.fireHeld = false;
      t.fireId = null;
      fireBtn.classList.remove('down');
    };
    fireBtn.addEventListener('pointerup', fireEnd);
    fireBtn.addEventListener('pointercancel', fireEnd);

    window.addEventListener('resize', resetJoy);
    requestAnimationFrame(resetJoy);
    this.resetJoy = resetJoy;
  }
}
