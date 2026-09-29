// Giriş noktası: sahne, arayüz ve oyun döngüsünü bağlar.
import './quiet.js';
import './style.css';
import { IS_TOUCH } from './config.js';
import { Stage } from './stage.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { audio } from './audio.js';
import { initLang, setLang, onLangChange, t } from './i18n.js';

// yükleme ekranı: modüller ve CSS yüklendi
const boot = window.__boot || { set() {}, finish() {} };
boot.set(0.55);

if (IS_TOUCH) document.body.classList.add('touch');
initLang();

const stage = new Stage(document.getElementById('app'));
const ui = new UI();
const input = new Input();
const game = new Game(stage, ui, input);
boot.set(0.7);

// yazı tipleri (en fazla 3 sn beklenir) + ilk kare çizilince yükleme ekranı kapanır
let fontsReady = false;
Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 3000))]).then(() => {
  fontsReady = true;
  boot.set(0.9);
});
let booted = false;

const settings = { mode: 'cpu', difficulty: 'medium', view: '3d' };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('mw.settings') || '{}'));
} catch { /* yok say */ }
if (IS_TOUCH) settings.mode = 'cpu';

// ---------- menü ----------
document.querySelectorAll('.seg').forEach((seg) => {
  const key = seg.dataset.key;
  const buttons = seg.querySelectorAll('button');
  const sync = () => buttons.forEach((b) => b.classList.toggle('active', b.dataset.value === settings[key]));
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      if (b.disabled) return;
      settings[key] = b.dataset.value;
      sync();
      audio.unlock();
      audio.play('click');
      if (key === 'view') stage.setView(settings.view);
      save();
    }),
  );
  sync();
});

if (IS_TOUCH) {
  document.getElementById('pvp-btn').disabled = true;
  document.getElementById('pvp-note').hidden = false;
  input.enableTouch(document.getElementById('touch'));
}

function save() {
  try { localStorage.setItem('mw.settings', JSON.stringify(settings)); } catch { /* */ }
}

function startMatch() {
  document.activeElement?.blur?.();
  audio.unlock();
  audio.play('click');
  ui.fade(() => {
    stage.setView(settings.view);
    ui.setCamLabel(settings.view);
    game.start({ mode: settings.mode, difficulty: settings.difficulty });
  });
}

function toMenu() {
  game.paused = false;
  ui.showMenu();
  ui.fade(() => startDemo());
}

function startDemo() {
  stage.setView(settings.view);
  game.start({ mode: 'demo', difficulty: 'medium' });
}

function setPaused(on) {
  if (game.mode === 'demo' || game.state === 'matchOver') return;
  game.paused = on;
  ui.showPause(on);
  if (!on) document.activeElement?.blur?.();
}

function toggleView() {
  settings.view = settings.view === '2d' ? '3d' : '2d';
  save();
  ui.fade(() => {
    stage.setView(settings.view);
    ui.setCamLabel(settings.view);
  });
  document.querySelectorAll('.seg[data-key="view"] button').forEach((b) =>
    b.classList.toggle('active', b.dataset.value === settings.view));
}

document.getElementById('start-btn').addEventListener('click', startMatch);

// ---------- More Games ----------
document.querySelectorAll('a.more-games, #more-games-hud').forEach((a) =>
  a.addEventListener('click', () => {
    audio.play('click');
    a.blur();
  }),
);

// ---------- dil ----------
ui.buildLangMenu((code) => {
  setLang(code);
  audio.play('click');
  ui.toggleLangMenu(false);
});
onLangChange(() => {
  ui.syncLang();
  game.relabel();
  ui.setNames(game.tanks);
});
document.getElementById('lang-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  audio.play('click');
  ui.toggleLangMenu();
});
document.addEventListener('click', (e) => {
  if (ui.langMenuOpen && !e.target.closest('.lang-wrap')) ui.toggleLangMenu(false);
});
document.getElementById('pause-btn').addEventListener('click', () => setPaused(!game.paused));
document.getElementById('cam-btn').addEventListener('click', (e) => {
  toggleView();
  e.currentTarget.blur();
});

document.querySelectorAll('[data-action]').forEach((b) =>
  b.addEventListener('click', () => {
    audio.play('click');
    const a = b.dataset.action;
    if (a === 'resume') setPaused(false);
    else if (a === 'restart') {
      game.paused = false;
      ui.showPause(false);
      startMatch();
    } else if (a === 'menu') toMenu();
  }),
);

const sfxBtn = document.getElementById('sfx-toggle');
const musicBtn = document.getElementById('music-toggle');
const syncToggles = () => {
  sfxBtn.classList.toggle('on', audio.sfxOn);
  musicBtn.classList.toggle('on', audio.musicOn);
};
sfxBtn.addEventListener('click', () => { audio.setSfx(!audio.sfxOn); syncToggles(); });
musicBtn.addEventListener('click', () => { audio.unlock(); audio.setMusic(!audio.musicOn); syncToggles(); });
syncToggles();

input.onKey = (e) => {
  audio.unlock();
  if (e.repeat) return;
  const inMenu = game.mode === 'demo';
  if (e.code === 'Escape' && ui.langMenuOpen) {
    ui.toggleLangMenu(false);
  } else if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!inMenu) setPaused(!game.paused);
  } else if (e.code === 'KeyC') {
    toggleView();
  } else if (e.code === 'Enter' && inMenu && document.activeElement?.tagName !== 'BUTTON') {
    startMatch();
  }
};

// ---------- gamepad ----------
let padCount = 0;
input.gamepads.onChange = (pads) => {
  ui.setPadStatus(pads);
  if (pads.length > padCount) ui.toast(t('toast.padOn'), 'supply');
  else if (pads.length < padCount) {
    ui.toast(t('toast.padOff'), 'warn');
    if (game.mode !== 'demo' && game.state !== 'matchOver') setPaused(true);
  }
  padCount = pads.length;
};
input.gamepads.onAction = (action) => {
  audio.unlock();
  const menuOpen = !!ui.activeScreen();
  if (action.startsWith('nav-')) {
    if (menuOpen && ui.padNavigate(action.slice(4))) audio.play('click');
    return;
  }
  switch (action) {
    case 'confirm':
      if (menuOpen) {
        ui.padConfirm();
        input.gamepads.swallow();
      }
      break;
    case 'back':
      if (ui.langMenuOpen) {
        ui.toggleLangMenu(false);
        input.gamepads.swallow();
      } else if (game.paused) {
        setPaused(false);
        input.gamepads.swallow();
      }
      break;
    case 'start':
      if (game.mode === 'demo' || game.state === 'matchOver') ui.padConfirm(true);
      else setPaused(!game.paused);
      input.gamepads.swallow();
      break;
    case 'camera':
      if (!menuOpen || game.mode === 'demo') toggleView();
      break;
  }
};

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode !== 'demo' && game.state !== 'matchOver') setPaused(true);
});

// ---------- döngü ----------
startDemo();
let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  // maç sırasında Space/Enter/oklar butonları tetiklemesin
  input.capture = game.mode !== 'demo' && !game.paused && game.state !== 'matchOver';
  input.gamepads.poll(Math.min(dt, 0.1));
  game.update(dt);
  if (!booted && fontsReady) {
    booted = true;
    boot.finish();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// hata ayıklama için (yalnızca geliştirme modunda)
if (import.meta.env.DEV) window.__mw = { game, stage };
