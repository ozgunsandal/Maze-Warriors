// Oyun genelindeki sabitler ve zorluk ayarları.
// Dünya birimi: 1 maze hücresi = 1 birim. Maze XZ düzleminde [0, cols] x [0, rows] aralığındadır.

export const WALL_T = 0.14; // duvar kalınlığı
export const WALL_H = 0.42; // duvar yüksekliği

export const TANK = {
  radius: 0.22,
  speed: 1.9, // hücre / sn
  reverseSpeed: 1.35,
  turnSpeed: 3.6, // rad / sn
  barrelLength: 0.36, // merkezden namlu ucuna
  fireCooldown: 0.16,
  maxBullets: 5,
};

export const BULLET = {
  radius: 0.05,
  speed: 3.7,
  life: 7.0,
  height: 0.27,
};

export const PELLET = {
  count: 7,
  spread: 0.5, // toplam yayılım (rad)
  radius: 0.035,
  speed: 4.6,
  life: 1.5,
};

// Lazer ateş edene zarar vermez; nişan kılavuzu tam yolu gösterir.
export const LASER = {
  maxBounces: 5,
  maxLength: 16,
  duration: 0.45,
};

export const POWERUP = {
  firstSpawn: [4, 7],
  interval: [6, 10],
  maxOnMap: 2,
  life: 16,
  pickupRadius: 0.36,
  shieldTime: 6,
  rapidTime: 6,
  rapidCooldown: 0.07,
  rapidMaxBullets: 12,
};

export const MATCH = {
  winScore: 5,
  roundEndDelay: 2.2, // ilk ölümden sonra beraberlik için bekleme
  bannerTime: 1.9,
  countdown: 2.4,
};

export const COLORS = {
  p1: 0xe8672c, // takım turuncusu (çöl kızılı kamuflaj)
  p2: 0x9fbf3b, // takım zeytini (zeytin yeşili kamuflaj)
  p1Bullet: [7.5, 2.8, 0.7], // turuncu iz mermisi
  p2Bullet: [3.4, 7.0, 1.0], // yeşil iz mermisi
};

// Oyun zorluğu: maze boyutu + CPU zekâsı.
// cols/rows [min, max] aralığında rastgele seçilir. Dikey ekranda eksenler yer değiştirir.
export const DIFFICULTIES = {
  easy: {
    label: 'Easy',
    cols: [6, 7],
    rows: [4, 5],
    loopRatio: 0.1,
    ai: {
      think: 0.22,
      reaction: 0.45,
      aimSamples: 16,
      maxBounces: 1,
      aimError: 0.12,
      dodgeHorizon: 0.45,
      dodgeChance: 0.45,
      selfCheck: false,
      lead: false,
      shotTime: 2.0,
      maxOwn: 2,
    },
  },
  medium: {
    label: 'Medium',
    cols: [9, 10],
    rows: [6, 7],
    loopRatio: 0.12,
    ai: {
      think: 0.12,
      reaction: 0.22,
      aimSamples: 32,
      maxBounces: 2,
      aimError: 0.04,
      dodgeHorizon: 0.8,
      dodgeChance: 0.8,
      selfCheck: true,
      lead: false,
      shotTime: 3.0,
      maxOwn: 3,
    },
  },
  hard: {
    label: 'Hard',
    cols: [12, 14],
    rows: [8, 9],
    loopRatio: 0.14,
    ai: {
      think: 0.06,
      reaction: 0.1,
      aimSamples: 56,
      maxBounces: 4,
      aimError: 0.0,
      dodgeHorizon: 1.1,
      dodgeChance: 1.0,
      selfCheck: true,
      lead: true,
      shotTime: 4.0,
      maxOwn: 3,
    },
  },
};

export const IS_TOUCH =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window) &&
  !window.matchMedia?.('(pointer: fine)').matches;
