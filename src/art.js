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
