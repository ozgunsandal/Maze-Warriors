// Portal reklam katmanı: GameDistribution (gd) ve Y8 (y8).
// Hedef portal build sırasında VITE_PORTAL ile seçilir (npm run build:gd / build:y8);
// her portal yalnızca kendi SDK'sını yükler. Portal yoksa (geliştirme, kendi sitemiz) reklam gösterilmez.
//
// Yerleşim (GD ve Y8 inceleme kuralları):
//  - Preroll: oynat butonunda (menüdeki "Deploy"), oyun başlamadan önce  → ads.show('start')
//  - Midroll: oyun dışı butonlarda (Tekrar savaş / Yeniden konuşlan)       → ads.show('next')
//             ve menüye dönüşte (Karargâha dön)                            → ads.show('browse')
//  - Reklamlar yalnızca kullanıcı tıklamasıyla, oyun oynanmıyorken çağrılır.
//  - Reklam boyunca oyun durur ve ses tamamen kapanır (onPause / onResume).
//  - Reklam çıkmazsa (engelleyici, frekans sınırı, SDK hatası) oyun beklemeden devam eder.

const PORTAL = import.meta.env.VITE_PORTAL || 'none';

const GD_GAME_ID = 'a9b2ba3469e742449ab303618528ad39';
const Y8_APP_ID = '6abc3421d76b3115c87f4d4a';
const Y8_GAME_ID = '285233';

// Reklam hiç başlamazsa bu süre sonunda oyuna dönülür (ms)
const START_TIMEOUT = 8000;

let hooks = { onPause() {}, onResume() {} };
let adPlaying = false; // reklam ekranda (oyun durdurulmuş, ses kapalı)
let pending = null; // bekleyen reklam isteğinin bitiş fonksiyonu
let y8Sdk = null;

function beginAd() {
  if (adPlaying) return;
  adPlaying = true;
  hooks.onPause();
}

function endAd() {
  if (!adPlaying) return;
  adPlaying = false;
  hooks.onResume();
}

function loadScript(src, id) {
  if (document.getElementById(id)) return;
  const s = document.createElement('script');
  s.id = id;
  s.src = src;
  s.async = true;
  document.head.appendChild(s);
}

// ---------- GameDistribution ----------

function initGD() {
  window.GD_OPTIONS = {
    gameId: GD_GAME_ID,
    onEvent(event) {
      switch (event.name) {
        case 'SDK_GAME_PAUSE': // reklam başlıyor: oyunu durdur, sesi kapat
          beginAd();
          break;
        case 'SDK_GAME_START': // reklam bitti: oyuna dön
          endAd();
          pending?.();
          break;
      }
    },
  };
  loadScript('https://html5.api.gamedistribution.com/main.min.js', 'gamedistribution-jssdk');
}

function showGD() {
  const sdk = window.gdsdk;
  if (!sdk || typeof sdk.showAd !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      clearTimeout(timer);
      endAd();
      resolve();
    };
    pending = finish;
    // reklam hiç başlamazsa (dolgu yok, engelleyici) beklemeden devam et
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      sdk.showAd().then(finish, finish);
    } catch {
      finish();
    }
  });
}

// ---------- Y8 ----------

function initY8() {
  window.addEventListener(
    'y8sdk.ready',
    () => {
      y8Sdk = window.y8.sdk();
      y8Sdk.init(
        { appId: Y8_APP_ID, autoLogin: true },
        { gameId: Y8_GAME_ID, preloadAdBreaks: 'on', sound: 'on', onReady: () => {} },
      );
      y8Sdk.onAuth(() => {});
    },
    { once: true },
  );
  loadScript('https://cdn.y8.com/minimal-sdk/2-0/y8.min.js', 'y8-minimal-sdk');
  // SDK betiği bizden önce yüklendiyse hazır olayını yeniden tetikle
  if (window.y8 && window.y8.emitReadyEvent) window.y8.emitReadyEvent();
}

function showY8(type, name) {
  if (!y8Sdk) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      clearTimeout(timer);
      endAd();
      resolve();
    };
    pending = finish;
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      const p = y8Sdk.showAd({
        type,
        name,
        beforeAd: beginAd, // oyunu durdur + sesi kapat
        afterAd: endAd, // oyuna dön + sesi aç
        // viewed / dismissed / frequencyCapped / noAdPreloaded / notReady / timeout / error ...
        adBreakDone: finish,
      });
      p?.catch?.(finish);
    } catch {
      finish();
    }
  });
}

// ---------- ortak arayüz ----------

export const ads = {
  portal: PORTAL,
  enabled: PORTAL === 'gd' || PORTAL === 'y8',

  get busy() {
    return pending !== null;
  },

  get playing() {
    return adPlaying;
  },

  init(h) {
    hooks = { ...hooks, ...h };
    if (PORTAL === 'gd') initGD();
    else if (PORTAL === 'y8') initY8();
  },

  // type: 'start' (preroll) | 'next' (midroll) | 'browse' (menüye dönüş)
  // Kullanıcı tıklamasının içinden çağrılmalı. Reklam bitince / gösterilemezse çözülür.
  show(type, name = type) {
    if (pending) return Promise.resolve(); // önceki reklam sürerken yeni istek yok
    if (PORTAL === 'gd') return showGD();
    if (PORTAL === 'y8') return showY8(type, name);
    return Promise.resolve();
  },
};
