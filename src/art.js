// Battle teması: prosedürel dokular (beton, çöl toprağı, kamuflaj, sandık, uyarı şeridi),
// malzeme yardımcısı ve profil ekstrüzyonu (jersey bariyer). Harici asset yok.
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);

export function mat(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.85,
    metalness: o.metal ?? 0.05,
    map: o.map || null,
    flatShading: !!o.flat,
  });
  if (o.emissive !== undefined) m.emissive = new THREE.Color(o.emissive);
  if (o.shared) m.userData.shared = true;
  return m;
}

function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  // DOM olmayan ortamlar (headless simülasyon) için boş doku
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// Kenarlardan sarmalanan (tileable) lekeler
function blotch(g, w, h, x, y, r, style) {
  g.fillStyle = style;
  for (const dx of [-w, 0, w])
    for (const dy of [-h, 0, h]) {
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      g.fill();
    }
}

function speckle(g, w, h, n, min, max, alpha) {
  for (let i = 0; i < n; i++) {
    const v = (rand(min, max)) | 0;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * Math.random()})`;
    g.fillRect(Math.random() * w, Math.random() * h, rand(1, 2.5), rand(1, 2.5));
  }
}

const cache = {};

export function concreteTex() {
  return (cache.concrete ||= canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#b9b8b2';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) blotch(g, w, h, rand(0, w), rand(0, h), rand(6, 22), `rgba(${rand(110, 170) | 0},${rand(110, 168) | 0},${rand(108, 165) | 0},0.14)`);
    speckle(g, w, h, 2600, 40, 200, 0.35);
    // alt kısımda kir ve pas akıntısı
    const grad = g.createLinearGradient(0, h, 0, h * 0.4);
    grad.addColorStop(0, 'rgba(50,40,30,0.5)');
    grad.addColorStop(1, 'rgba(60,45,30,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = 'rgba(110,60,30,0.18)';
      g.fillRect(rand(0, w), rand(0, h * 0.5), rand(1, 3), rand(20, 60));
    }
    // üstte uyarı şeridi
    const band = h * 0.1;
    for (let x = -h; x < w + h; x += 16) {
      g.fillStyle = '#e0b12c';
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 8, 0);
      g.lineTo(x + 8 + band, band);
      g.lineTo(x + band, band);
      g.fill();
    }
    g.fillStyle = 'rgba(20,18,14,0.7)';
    g.fillRect(0, band, w, 2);
    // çatlaklar
    g.strokeStyle = 'rgba(30,28,24,0.45)';
    g.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      let x = rand(0, w);
      let y = rand(0, h);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += rand(-12, 12);
        y += rand(-10, 10);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }));
}

export function groundTex() {
  return (cache.ground ||= canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8a6f4e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) blotch(g, w, h, rand(0, w), rand(0, h), rand(10, 60), `rgba(${rand(90, 160) | 0},${rand(70, 120) | 0},${rand(45, 80) | 0},0.12)`);
    for (let i = 0; i < 25; i++) blotch(g, w, h, rand(0, w), rand(0, h), rand(20, 50), 'rgba(40,30,22,0.12)');
    speckle(g, w, h, 9000, 50, 190, 0.3);
    // kurumuş çatlaklar
    g.strokeStyle = 'rgba(45,32,20,0.35)';
    for (let i = 0; i < 40; i++) {
      let x = rand(0, w);
      let y = rand(0, h);
      g.lineWidth = rand(0.6, 1.6);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += rand(-18, 18);
        y += rand(-18, 18);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, { repeat: [24, 24] }));
}

// Arena zemini: hücre başına beton plaka, çatlaklar, yanık izleri, yağ lekeleri, mermi kovanları
export function arenaFloorTex(cols, rows) {
  const s = 64;
  const pad = 12;
  return canvasTex(cols * s + pad * 2, rows * s + pad * 2, (g, w, h) => {
    g.fillStyle = '#1c1c1b';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++)
      for (let q = 0; q < cols; q++) {
        const v = rand(62, 76) | 0;
        g.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
        g.fillRect(pad + q * s + 1, pad + r * s + 1, s - 2, s - 2);
      }
    speckle(g, w, h, cols * rows * 180, 40, 190, 0.3);
    for (let i = 0; i < cols * rows * 0.6; i++)
      blotch(g, w, h, rand(0, w), rand(0, h), rand(8, 26), `rgba(25,20,16,${rand(0.1, 0.3)})`);
    // yanık izleri
    for (let i = 0; i < cols * rows * 0.12; i++) {
      const x = rand(0, w);
      const y = rand(0, h);
      const r = rand(14, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(10,8,6,0.55)');
      gr.addColorStop(1, 'rgba(10,8,6,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // çatlaklar
    g.strokeStyle = 'rgba(20,18,15,0.55)';
    for (let i = 0; i < cols * rows * 0.5; i++) {
      let x = rand(0, w);
      let y = rand(0, h);
      g.lineWidth = rand(0.5, 1.4);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += rand(-14, 14);
        y += rand(-14, 14);
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // palet izleri
    g.strokeStyle = 'rgba(30,26,20,0.18)';
    g.lineWidth = 5;
    g.setLineDash([3, 3]);
    for (let i = 0; i < 3; i++) {
      const y = rand(pad, h - pad);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + rand(-60, 60), w * 0.6, y + rand(-60, 60), w, y + rand(-40, 40));
      g.stroke();
    }
    g.setLineDash([]);
    // mermi kovanları
    for (let i = 0; i < cols * rows * 1.2; i++) {
      g.save();
      g.translate(rand(0, w), rand(0, h));
      g.rotate(rand(0, Math.PI));
      g.fillStyle = 'rgba(200,160,70,0.8)';
      g.fillRect(-2.5, -1, 5, 2);
      g.restore();
    }
  });
}

export function camoTex(colors) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = colors[0];
    g.fillRect(0, 0, w, h);
    for (let layer = 1; layer < colors.length; layer++) {
      for (let i = 0; i < 9; i++) {
        const x = rand(0, w);
        const y = rand(0, h);
        for (let k = 0; k < 4; k++) blotch(g, w, h, x + rand(-12, 12), y + rand(-8, 8), rand(6, 13), colors[layer]);
      }
    }
    speckle(g, w, h, 900, 20, 120, 0.14);
    // kir
    g.fillStyle = 'rgba(40,30,20,0.08)';
    g.fillRect(0, h * 0.7, w, h * 0.3);
  });
}

export function trackTex() {
  return (cache.track ||= canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = '#34342f';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      g.fillStyle = '#6a6a60';
      g.fillRect(x, 2, 5, h - 4);
      g.fillStyle = '#181815';
      g.fillRect(x + 5, 0, 1, h);
    }
  }, { repeat: [3, 1] }));
}

export function crateTex() {
  return (cache.crate ||= canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#4e5530';
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, 900, 20, 110, 0.3);
    g.strokeStyle = '#2f3320';
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(10, 10);
    g.lineTo(w - 10, h - 10);
    g.stroke();
    g.fillStyle = 'rgba(230,220,180,0.75)';
    g.font = 'bold 22px monospace';
    g.textAlign = 'center';
    g.fillText('MW-07', w / 2, h / 2 + 30);
  }));
}

// Sarı-siyah uyarı şeridi (arena kenarı)
export function hazardTex(repeatX) {
  return canvasTex(64, 16, (g, w, h) => {
    g.fillStyle = '#191814';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d9a82a';
    for (let x = -h; x < w + h; x += 16) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 8, h);
      g.lineTo(x + 8 + h, 0);
      g.lineTo(x + h, 0);
      g.fill();
    }
    speckle(g, w, h, 120, 0, 90, 0.4);
  }, { repeat: [repeatX, 1] });
}

// X ekseni boyunca bir YZ profilini uzatan geometri (UV: u = uzunluk, v = profil çevresi)
export function profileExtrude(profile, length) {
  const n = profile.length;
  const pos = [];
  const uv = [];
  const idx = [];
  const per = [0];
  for (let i = 1; i < n; i++) per.push(per[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const total = per[n - 1];
  // yan yüzeyler (her kenar ayrı: keskin kenarlar için)
  for (let i = 0; i < n - 1; i++) {
    const [z0, y0] = profile[i];
    const [z1, y1] = profile[i + 1];
    const base = pos.length / 3;
    for (const x of [-length / 2, length / 2]) {
      pos.push(x, y0, z0, x, y1, z1);
      uv.push((x + length / 2) / length, 1 - per[i] / total, (x + length / 2) / length, 1 - per[i + 1] / total);
    }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  // uç kapakları (dışbükey profil → yelpaze)
  for (const [x, flip] of [[-length / 2, true], [length / 2, false]]) {
    const base = pos.length / 3;
    for (const [z, y] of profile) {
      pos.push(x, y, z);
      uv.push(z * 2 + 0.5, y * 2);
    }
    for (let i = 1; i < n - 1; i++) {
      if (flip) idx.push(base, base + i + 1, base + i);
      else idx.push(base, base + i, base + i + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Özel tank dokuları (garaj). Hepsi önbelleklidir; tanklar arasında paylaşılır.
// ---------------------------------------------------------------------------

const rep = (t, x, y = x) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  return t;
};

// Arctic Wolf: beyaz / buz mavisi kış kamuflajı
export function winterCamoTex() {
  return (cache.winter ||= camoTex(['#e8edf1', '#b7c6d3', '#8ea4b9', '#5f7488']));
}

// Jungle Viper: yeşil yılan pulu, sarı sırt çizgisi
export function snakeTex() {
  return (cache.snake ||= rep(canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1f3a1c';
    g.fillRect(0, 0, w, h);
    const s = 16;
    for (let row = -1; row < h / (s * 0.5) + 1; row++) {
      for (let col = -1; col < w / s + 1; col++) {
        const x = col * s + (row % 2 ? s / 2 : 0);
        const y = row * s * 0.5;
        const gr = g.createRadialGradient(x, y - 3, 1, x, y, s * 0.62);
        gr.addColorStop(0, '#79b04a');
        gr.addColorStop(0.7, '#3f6e2a');
        gr.addColorStop(1, '#152812');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, s * 0.58, 0, Math.PI);
        g.fill();
      }
    }
    g.fillStyle = 'rgba(230, 200, 60, 0.55)';
    g.fillRect(0, h * 0.45, w, 6);
  }), 3));
}

// Urban Ghost: gri dijital (piksel) kamuflaj
export function digitalCamoTex() {
  return (cache.digital ||= rep(canvasTex(128, 128, (g, w, h) => {
    const cols = ['#8f959b', '#6c7278', '#4b5056', '#b4b9bd'];
    const p = 8;
    for (let y = 0; y < h; y += p)
      for (let x = 0; x < w; x += p) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.fillRect(x, y, p, p);
      }
    // büyük bloklar halinde kümele
    for (let i = 0; i < 40; i++) {
      g.fillStyle = cols[(Math.random() * cols.length) | 0];
      const x = ((Math.random() * w) / p | 0) * p;
      const y = ((Math.random() * h) / p | 0) * p;
      g.fillRect(x, y, p * (2 + ((Math.random() * 3) | 0)), p * (1 + ((Math.random() * 2) | 0)));
    }
  }), 2));
}

// Crimson Fury: kırmızı cila, altın alev deseni ve ince altın şerit
export function flameTex() {
  return (cache.flame ||= rep(canvasTex(256, 128, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#d1161b');
    bg.addColorStop(1, '#7a060b');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const flame = (x0, y0, len, hgt, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x0, y0);
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        g.quadraticCurveTo(x0 + len * (t - 0.08), y0 - hgt * (i % 2 ? 1 : 0.35) * (1 - t * 0.6), x0 + len * t, y0 - hgt * 0.12 * (1 - t));
      }
      g.lineTo(x0 + len, y0 + 4);
      g.lineTo(x0, y0 + 4);
      g.fill();
    };
    for (let k = 0; k < 3; k++) {
      const y = h * (0.62 + k * 0.14);
      flame(-10 + k * 20, y, w * 0.9, 46 - k * 10, k === 0 ? '#ffb31a' : k === 1 ? '#ff6a00' : '#ffe27a');
    }
    g.fillStyle = '#f3c24a';
    g.fillRect(0, h * 0.18, w, 3);
  })));
}

// Tiger Shark: turuncu zemin, siyah kaplan çizgileri
export function tigerTex() {
  return (cache.tiger ||= rep(canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f07a1a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb45c';
    g.fillRect(0, h * 0.72, w, h * 0.28);
    g.fillStyle = '#16110c';
    for (let i = 0; i < 9; i++) {
      const x = (i / 9) * w + Math.random() * 6;
      g.beginPath();
      g.moveTo(x, -4);
      const bend = 6 + Math.random() * 10;
      g.bezierCurveTo(x + bend, h * 0.3, x - bend, h * 0.55, x + 3, h * (0.6 + Math.random() * 0.35));
      g.lineTo(x + 7, h * 0.5);
      g.bezierCurveTo(x + bend + 6, h * 0.35, x + 4, h * 0.15, x + 9, -4);
      g.fill();
    }
  }), 2, 1));
}

// Tiger Shark burun sanatı: köpekbalığı ağzı (saydam çıkartma)
export function sharkMouthTex() {
  return (cache.shark ||= canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#b3121a';
    g.beginPath();
    g.moveTo(8, h * 0.45);
    g.quadraticCurveTo(w / 2, h * 1.02, w - 8, h * 0.45);
    g.quadraticCurveTo(w / 2, h * 0.62, 8, h * 0.45);
    g.fill();
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12;
      const x = 8 + t * (w - 16);
      const top = h * 0.45 + Math.sin(t * Math.PI) * h * 0.13;
      const bot = h * 0.45 + Math.sin(t * Math.PI) * h * 0.46;
      g.beginPath();
      g.moveTo(x - 7, top);
      g.lineTo(x + 7, top);
      g.lineTo(x, top + 14);
      g.fill();
      g.beginPath();
      g.moveTo(x - 7, bot);
      g.lineTo(x + 7, bot);
      g.lineTo(x, bot - 13);
      g.fill();
    }
    // göz
    for (const x of [w * 0.12, w * 0.88]) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x, h * 0.22, 12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(x + 2, h * 0.23, 6, 0, Math.PI * 2);
      g.fill();
    }
  }));
}

// Neon Phantom: mat siyah + parlayan camgöbeği devre çizgileri (emissiveMap)
export function neonTex() {
  return (cache.neon ||= (() => {
    const draw = (lines) => (g, w, h) => {
      g.fillStyle = lines ? '#000' : '#101218';
      g.fillRect(0, 0, w, h);
      if (!lines) {
        speckle(g, w, h, 500, 20, 60, 0.3);
        return;
      }
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.lineCap = 'round';
      const r = (n) => Math.random() * n;
      for (let i = 0; i < 9; i++) {
        let x = r(w);
        let y = r(h);
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          if (k % 2) x += (r(1) < 0.5 ? -1 : 1) * (14 + r(30));
          else y += (r(1) < 0.5 ? -1 : 1) * (14 + r(30));
          g.lineTo(x, y);
        }
        g.stroke();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x, y, 4, 0, Math.PI * 2);
        g.fill();
      }
      g.fillRect(0, h * 0.5 - 1.5, w, 3);
    };
    const map = rep(canvasTex(128, 128, draw(false)), 2);
    const emissiveMap = rep(canvasTex(128, 128, draw(true)), 2);
    return { map, emissiveMap };
  })());
}

// Magma Titan: koyu volkanik kaya + parlayan lav çatlakları (emissiveMap)
export function magmaTex() {
  return (cache.magma ||= (() => {
    const cracks = [];
    for (let i = 0; i < 14; i++) {
      let x = Math.random() * 128;
      let y = Math.random() * 128;
      const pts = [[x, y]];
      for (let k = 0; k < 5; k++) {
        x += (Math.random() - 0.5) * 36;
        y += (Math.random() - 0.5) * 36;
        pts.push([x, y]);
      }
      cracks.push({ pts, wdt: 1.5 + Math.random() * 3 });
    }
    const drawCracks = (g, style, extra) => {
      g.strokeStyle = style;
      g.lineJoin = 'round';
      for (const c of cracks) {
        g.lineWidth = c.wdt + extra;
        g.beginPath();
        c.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    };
    const map = rep(canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#2a2320';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) blotch(g, w, h, Math.random() * w, Math.random() * h, 4 + Math.random() * 14, 'rgba(10,8,8,0.35)');
      speckle(g, w, h, 1500, 30, 110, 0.35);
      drawCracks(g, '#ff7a1a', 0);
    }), 2);
    const emissiveMap = rep(canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.filter = 'blur(2px)';
      drawCracks(g, '#ff5a00', 3);
      g.filter = 'none';
      drawCracks(g, '#ffd27a', 0);
    }), 2);
    return { map, emissiveMap };
  })());
}

// Royal Dragon: mor pullar, altın kenarlar
export function dragonScaleTex() {
  return (cache.dragon ||= rep(canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1b0d2e';
    g.fillRect(0, 0, w, h);
    const s = 18;
    for (let row = -1; row < h / (s * 0.55) + 1; row++) {
      for (let col = -1; col < w / s + 1; col++) {
        const x = col * s + (row % 2 ? s / 2 : 0);
        const y = row * s * 0.55;
        const gr = g.createLinearGradient(x, y - s * 0.4, x, y + s * 0.5);
        gr.addColorStop(0, '#9b4fd6');
        gr.addColorStop(1, '#3a1666');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - s * 0.5, y);
        g.quadraticCurveTo(x, y + s * 0.95, x + s * 0.5, y);
        g.closePath();
        g.fill();
        g.strokeStyle = '#e9b949';
        g.lineWidth = 1.4;
        g.stroke();
      }
    }
  }), 3));
}

// Chrome Reaper: kafatası amblemi (saydam çıkartma)
export function skullTex() {
  return (cache.skull ||= canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#e9e6de';
    g.beginPath();
    g.ellipse(w / 2, h * 0.42, w * 0.3, h * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(w * 0.32, h * 0.58, w * 0.36, h * 0.22);
    g.fillStyle = '#111';
    for (const x of [w * 0.38, w * 0.62]) {
      g.beginPath();
      g.ellipse(x, h * 0.45, w * 0.085, h * 0.1, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.moveTo(w / 2, h * 0.56);
    g.lineTo(w * 0.46, h * 0.64);
    g.lineTo(w * 0.54, h * 0.64);
    g.fill();
    for (let i = 0; i < 4; i++) g.fillRect(w * (0.36 + i * 0.08), h * 0.7, 2, h * 0.1);
  }));
}

// Karanlık fotoğraf stüdyosu yansıma ortamı: siyah zemin + parlak ışık panelleri.
// Krom ve altın gibi metaller bununla keskin, gerçekçi yansımalar alır. (renderer başına bir kez)
export function studioEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07070a);
  const geo = new THREE.PlaneGeometry(1, 1);
  const panel = (w, h, color, k, x, y, z) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.scale.set(w, h, 1);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(6, 2.2, 0xffffff, 4.5, 0, 5, 0.5); // üst softbox
  panel(1.1, 4, 0xfff0dc, 3.5, 4, 1.2, 2.5); // sıcak dikey şerit
  panel(1.1, 4, 0x9cc4ff, 2.6, -4, 1, -2.5); // soğuk dikey şerit
  panel(9, 0.35, 0xffffff, 2.2, 0, 1.4, -5); // ufuk çizgisi
  panel(2.5, 1.2, 0xffb070, 1.6, -3, 0.2, 4); // turuncu dolgu
  const floor = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1a1816, side: THREE.DoubleSide }));
  floor.scale.set(20, 20, 1);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  scene.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  scene.traverse((o) => o.material?.dispose());
  geo.dispose();
  return tex;
}
