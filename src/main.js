// Giriş noktası: sahne, arayüz ve oyun döngüsünü bağlar.
import './quiet.js';
import './fonts.css';
import './style.css';
import { IS_TOUCH } from './config.js';
import { Stage } from './stage.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { audio } from './audio.js';
import { initLang, setLang, onLangChange, t } from './i18n.js';
import { ads } from './ads.js';
import { Garage, inventory } from './garage.js';
import { SKINS, SKIN_MAP } from './skins.js';
import { store } from './store.js';

// yükleme ekranı: modüller ve CSS yüklendi
const boot = window.__boot || { set() {}, finish() {} };
boot.set(0.45);

if (IS_TOUCH) document.body.classList.add('touch');
document.documentElement.classList.add(`portal-${ads.portal}`);

// Portal SDK'sı (GD / Y8 / Playgama). Reklam ya da platform duraklatması boyunca oyun durur, ses kapanır.
// Playgama'da Bridge başlatılana kadar beklenir: kayıtlar Bridge storage'dan okunur.
let lastFrame = performance.now();
let gameBuilt = false;
const bridge = await ads.init({
  onPause() {
    audio.setMuted('ad', true);
  },
  onResume() {
    audio.setMuted('ad', false);
    lastFrame = performance.now(); // reklam süresi oyuna büyük bir dt olarak yansımasın
  },
  onPlatformAudio(enabled) {
    audio.setMuted('platform', !enabled);
  },
  onPlatformPause(paused) {
    audio.setMuted('platform-pause', paused);
    if (paused && gameBuilt) setPaused(true); // maç sürüyorsa ateşkes menüsü açılsın
    if (!paused) lastFrame = performance.now();
  },
});

// Kayıtlar okunduktan sonra dil, ses tercihleri ve Hangar ilerlemesi yüklenir
await store.init(bridge);
audio.loadPrefs();
inventory.reload();
initLang(ads.platformLanguage);
boot.set(0.55);

const stage = new Stage(document.getElementById('app'));
const ui = new UI();
const input = new Input();
const game = new Game(stage, ui, input);
gameBuilt = true;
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
  Object.assign(settings, JSON.parse(store.get('mw.settings') || '{}'));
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
  store.set('mw.settings', JSON.stringify(settings));
}

function startMatch() {
  document.activeElement?.blur?.();
  audio.unlock();
  ui.fade(() => {
    stage.setView(settings.view);
    ui.setCamLabel(settings.view);
    game.start({ mode: settings.mode, difficulty: settings.difficulty, skins: [inventory.equipped(0), inventory.equipped(1)] });
  });
}

// Preroll: menüdeki oynat butonu. Reklam biter (ya da gösterilemezse) maç başlar.
function playFromMenu() {
  if (ads.busy) return;
  audio.unlock();
  audio.play('click');
  ads.show('start', 'deploy').then(startMatch);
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

document.getElementById('start-btn').addEventListener('click', playFromMenu);

// ---------- Hangar (tank seçimi) ----------
const garage = new Garage({
  getMode: () => settings.mode,
  onClose: refreshGarageBtn,
});
function refreshGarageBtn() {
  const id = inventory.equipped(0);
  document.getElementById('garage-btn-name').textContent = SKIN_MAP[id].name;
  const locked = SKINS.filter((s) => !inventory.isUnlocked(s.id)).length;
  const badge = document.getElementById('garage-btn-new');
  badge.hidden = locked === 0;
  badge.textContent = `+${locked}`;
  if (garage.preview) document.getElementById('garage-btn-img').src = garage.preview.thumbnail(id, 0);
}
document.getElementById('garage-btn').addEventListener('click', () => {
  if (ads.busy) return;
  audio.unlock();
  audio.play('click');
  garage.open();
});
refreshGarageBtn();

// ---------- More Games ----------
// Yalnızca kendi site build'inde. Portal build'lerinde bu dal derleme sırasında silinir,
// modül (işaretleme, metin, stil, adres) bundle'a hiç girmez: GD/Y8 dış bağlantıya izin vermez.
if (import.meta.env.VITE_PORTAL === 'none') import('./moregames.js').then((m) => m.initMoreGames());

// ---------- dil ----------
ui.buildLangMenu((code) => {
  setLang(code);
  audio.play('click');
  ui.toggleLangMenu(false);
});
onLangChange(() => {
  ui.syncLang();
  if (garage.isOpen) garage.render(false);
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

// Midroll: maç sonu ve duraklatma menüsündeki oyun dışı butonlar (Tekrar savaş / Yeniden konuşlan / Karargâh)
document.querySelectorAll('[data-action]').forEach((b) =>
  b.addEventListener('click', () => {
    if (ads.busy) return;
    audio.play('click');
    const a = b.dataset.action;
    if (a === 'resume') setPaused(false);
    else if (a === 'restart') {
      ads.show('next', 'redeploy').then(() => {
        game.paused = false;
        ui.showPause(false);
        startMatch();
      });
    } else if (a === 'menu') ads.show('browse', 'return-to-hq').then(toMenu);
  }),
);

const sfxBtn = document.getElementById('sfx-toggle');
const musicBtn = document.getElementById('music-toggle');
const soundBtn = document.getElementById('sound-btn');
const syncToggles = () => {
  sfxBtn.classList.toggle('on', audio.sfxOn);
  musicBtn.classList.toggle('on', audio.musicOn);
  soundBtn.classList.toggle('off', !audio.anyOn);
  soundBtn.setAttribute('aria-pressed', String(audio.anyOn));
};
sfxBtn.addEventListener('click', () => { audio.setSfx(!audio.sfxOn); syncToggles(); });
musicBtn.addEventListener('click', () => { audio.unlock(); audio.setMusic(!audio.musicOn); syncToggles(); });
// Ana menüdeki ses düğmesi: efekt + müzik birlikte açılır/kapanır
soundBtn.addEventListener('click', () => {
  audio.unlock();
  const on = !audio.anyOn;
  audio.setAll(on);
  if (on) audio.play('click');
  syncToggles();
});
syncToggles();

input.onKey = (e) => {
  if (ads.busy) return; // reklam sırasında klavye yok sayılır
  audio.unlock();
  if (e.repeat) return;
  const inMenu = game.mode === 'demo';
  if (garage.isOpen) {
    if (e.code === 'Escape') garage.close();
    return;
  }
  if (e.code === 'Escape' && ui.langMenuOpen) {
    ui.toggleLangMenu(false);
  } else if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!inMenu) setPaused(!game.paused);
  } else if (e.code === 'KeyC') {
    toggleView();
  } else if (e.code === 'Enter' && inMenu && !ui.langMenuOpen && !['BUTTON', 'A'].includes(document.activeElement?.tagName)) {
    playFromMenu();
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
  if (ads.busy) return; // reklam sırasında gamepad yok sayılır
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
      if (garage.isOpen) {
        garage.close();
        input.gamepads.swallow();
      } else if (ui.langMenuOpen) {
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
  // gizli sekmede ses çalmaz (menüde de); maç sürüyorsa ateşkes menüsü açılır
  audio.setMuted('hidden', document.hidden);
  if (document.hidden && game.mode !== 'demo' && game.state !== 'matchOver') setPaused(true);
});
audio.setMuted('hidden', document.hidden); // arka plan sekmesinde açılırsa

// ---------- döngü ----------
startDemo();
function frame(now) {
  // reklam ekrandayken oyun tamamen durur (güncelleme ve çizim yok)
  // Hangar açıkken arka plandaki oyun da çizilmez (garajın kendi önizlemesi çalışır)
  if (ads.playing || (garage.isOpen && booted)) {
    lastFrame = now;
    input.gamepads.poll(0.016);
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.max(0, now - lastFrame) / 1000;
  lastFrame = now;
  // maç sırasında Space/Enter/oklar butonları tetiklemesin
  input.capture = game.mode !== 'demo' && !game.paused && game.state !== 'matchOver';
  input.gamepads.poll(Math.min(dt, 0.1));
  game.update(dt);
  if (!booted && fontsReady) {
    booted = true;
    boot.finish();
    ads.gameReady(); // Playgama: ilk oynanabilir kare hazır
    // menüdeki Hangar butonunun tank görseli için önizlemeyi boşta hazırla
    setTimeout(() => {
      garage.ensurePreview();
      refreshGarageBtn();
    }, 600);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// hata ayıklama için (yalnızca geliştirme modunda)
if (import.meta.env.DEV) window.__mw = { game, stage, ads, audio, garage, inventory };
