// Tank görünümleri (skin): 1 ücretsiz + 10 ödüllü reklamla açılan tank. Tamamen görsel;
// oyun değerleri (hız, çarpışma, namlu ucu) her tankta aynıdır.
//
// buildTankModel(): oyunda ve garaj önizlemesinde kullanılan ortak model üreticisi.
// Takım kimliği (yerdeki nişangah, taret bandı, flama) her tankta takım rengindedir.
import * as THREE from 'three';
import {
  mat, camoTex, trackTex, winterCamoTex, snakeTex, digitalCamoTex, flameTex, tigerTex,
  sharkMouthTex, neonTex, magmaTex, dragonScaleTex, skullTex,
} from './art.js';

export const RARITY = {
  standard: { color: '#c9b98a' },
  rare: { color: '#3fa9ff' },
  epic: { color: '#b45cff' },
  legendary: { color: '#ffb020' },
};

// cost: kilidi açmak için gereken ödüllü reklam sayısı
export const SKINS = [
  { id: 'standard', name: 'Sentinel', cost: 0, rarity: 'standard', accent: '#c9b98a' },
  { id: 'arctic', name: 'Arctic Wolf', cost: 1, rarity: 'rare', accent: '#9fdcff' },
  { id: 'viper', name: 'Jungle Viper', cost: 1, rarity: 'rare', accent: '#7ed957' },
  { id: 'ghost', name: 'Urban Ghost', cost: 1, rarity: 'rare', accent: '#b6c0ca' },
  { id: 'crimson', name: 'Crimson Fury', cost: 1, rarity: 'rare', accent: '#ff3b3b' },
  { id: 'shark', name: 'Tiger Shark', cost: 2, rarity: 'epic', accent: '#ff8a1f' },
  { id: 'eagle', name: 'Golden Eagle', cost: 2, rarity: 'epic', accent: '#ffd23f' },
  { id: 'neon', name: 'Neon Phantom', cost: 2, rarity: 'epic', accent: '#2ff3ff' },
  { id: 'magma', name: 'Magma Titan', cost: 3, rarity: 'legendary', accent: '#ff5a1a' },
  { id: 'dragon', name: 'Royal Dragon', cost: 3, rarity: 'legendary', accent: '#c06bff' },
  { id: 'reaper', name: 'Chrome Reaper', cost: 3, rarity: 'legendary', accent: '#e8eef5' },
];

export const SKIN_MAP = Object.fromEntries(SKINS.map((s) => [s.id, s]));

const STD_CAMO = [
  ['#dba26a', '#b57a46', '#f0cd98', '#80583a'], // Oyuncu 1: çöl kızılı
  ['#95a35a', '#6f7d42', '#b8c07c', '#525c33'], // Oyuncu 2: zeytin yeşili
];
const stdCamo = [];

// Gövde yan profilleri (x ileri, y yukarı)
const HULLS = {
  std: { pts: [[-0.22, 0.08], [-0.22, 0.185], [0.09, 0.19], [0.235, 0.125], [0.235, 0.08]], depth: 0.29, top: 0.19 },
  low: { pts: [[-0.23, 0.07], [-0.21, 0.16], [0.12, 0.165], [0.25, 0.11], [0.24, 0.07]], depth: 0.28, top: 0.165 },
  stealth: { pts: [[-0.23, 0.08], [-0.2, 0.172], [0.0, 0.192], [0.25, 0.1], [0.23, 0.08]], depth: 0.29, top: 0.19 },
  heavy: { pts: [[-0.235, 0.08], [-0.235, 0.2], [0.08, 0.205], [0.24, 0.13], [0.24, 0.08]], depth: 0.31, top: 0.205 },
};

// Tank başına: gövde, taret, namlu tipi, boya ve süs/animasyon/efekt tanımları
const DESIGNS = {
  standard: { hull: 'std', turret: 'hex', barrel: 'std' },
  arctic: { hull: 'std', turret: 'hex', barrel: 'std' },
  viper: { hull: 'low', turret: 'wedge', barrel: 'twin', noCupola: true },
  ghost: { hull: 'stealth', turret: 'wedge', barrel: 'long', noCupola: true },
  crimson: { hull: 'std', turret: 'dome', barrel: 'std' },
  shark: { hull: 'std', turret: 'round', barrel: 'std' },
  eagle: { hull: 'std', turret: 'dome', barrel: 'long' },
  neon: { hull: 'stealth', turret: 'wedge', barrel: 'twin', noCupola: true },
  magma: { hull: 'heavy', turret: 'heavy', barrel: 'heavy' },
  dragon: { hull: 'std', turret: 'round', barrel: 'dragon' },
  reaper: { hull: 'heavy', turret: 'heavy', barrel: 'heavy' },
};

function paintFor(id, teamIndex, envMap) {
  switch (id) {
    case 'arctic':
      return { paint: mat(0xffffff, { map: winterCamoTex(), rough: 0.6, metal: 0.05 }), trim: mat(0xdfe8ef, { rough: 0.4 }) };
    case 'viper':
      return { paint: mat(0xffffff, { map: snakeTex(), rough: 0.45, metal: 0.1 }), trim: mat(0x1a2616, { rough: 0.7 }) };
    case 'ghost':
      return { paint: mat(0xffffff, { map: digitalCamoTex(), rough: 0.75, metal: 0.1 }), trim: mat(0x2b2f33, { rough: 0.6, metal: 0.3 }) };
    case 'crimson': {
      const paint = new THREE.MeshPhysicalMaterial({ map: flameTex(), roughness: 0.28, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 });
      const trim = mat(0xf3c24a, { rough: 0.25, metal: 1 });
      trim.envMap = envMap;
      return { paint, trim };
    }
    case 'shark':
      return { paint: mat(0xffffff, { map: tigerTex(), rough: 0.5, metal: 0.05 }), trim: mat(0x16110c, { rough: 0.6 }) };
    case 'eagle': {
      const paint = mat(0xffc23a, { rough: 0.24, metal: 0.82 });
      paint.envMap = envMap;
      paint.envMapIntensity = 2.1;
      const trim = mat(0x141414, { rough: 0.35, metal: 0.6 });
      trim.envMap = envMap;
      return { paint, trim };
    }
    case 'neon': {
      const { map, emissiveMap } = neonTex();
      const paint = mat(0xffffff, { map, rough: 0.35, metal: 0.5 });
      paint.emissiveMap = emissiveMap;
      paint.emissive = new THREE.Color(0.2, 2.6, 3.0);
      paint.envMap = envMap;
      paint.envMapIntensity = 0.5;
      return { paint, trim: mat(0x0b0d12, { rough: 0.3, metal: 0.6 }), pulse: paint };
    }
    case 'magma': {
      const { map, emissiveMap } = magmaTex();
      const paint = mat(0xffffff, { map, rough: 0.95, metal: 0 });
      paint.emissiveMap = emissiveMap;
      paint.emissive = new THREE.Color(3.2, 1.1, 0.2);
      return { paint, trim: mat(0x1c1715, { rough: 1 }), pulse: paint };
    }
    case 'dragon': {
      const paint = mat(0xffffff, { map: dragonScaleTex(), rough: 0.35, metal: 0.35 });
      paint.envMap = envMap;
      paint.envMapIntensity = 0.6;
      const trim = mat(0xe9b949, { rough: 0.25, metal: 1 });
      trim.envMap = envMap;
      return { paint, trim };
    }
    case 'reaper': {
      const paint = mat(0xcfd6de, { rough: 0.1, metal: 1 });
      paint.envMap = envMap;
      paint.envMapIntensity = 2.0;
      const trim = mat(0x1a1a1d, { rough: 0.3, metal: 0.8 });
      trim.envMap = envMap;
      return { paint, trim };
    }
    default: {
      const k = teamIndex % 2;
      stdCamo[k] ||= camoTex(STD_CAMO[k]);
      return { paint: mat(0xffffff, { map: stdCamo[k], rough: 0.7, metal: 0.08 }), trim: null };
    }
  }
}

// yerel (tank) koordinatını dünyaya çevirir
function toWorld(tank, lx, lz) {
  const c = Math.cos(tank.angle);
  const s = Math.sin(tank.angle);
  return [tank.x + lx * c - lz * s, tank.z + lx * s + lz * c];
}

const rnd = (a, b) => a + Math.random() * (b - a);

export function buildTankModel(skinId, teamIndex, teamColor, { envMap = null } = {}) {
  const id = SKIN_MAP[skinId] ? skinId : 'standard';
  const design = DESIGNS[id];
  const team = new THREE.Color(teamColor);
  const { paint, trim, pulse } = paintFor(id, teamIndex, envMap);
  const steel = mat(0x5a5b55, { rough: 0.5, metal: 0.35 });
  const dark = mat(0x33332f, { rough: 0.8, metal: 0.2 });
  const trackMat = mat(0xffffff, { map: trackTex(), rough: 0.9, metal: 0.1 });
  const teamMat = mat(team, { rough: 0.5, metal: 0.2, emissive: team.clone().multiplyScalar(0.6) });
  const barrelMat = mat(id === 'eagle' || id === 'reaper' ? 0x2a2a2c : 0x55564f, { rough: 0.45, metal: 0.4, emissive: 0x000000 });
  if (envMap && (id === 'eagle' || id === 'reaper' || id === 'crimson' || id === 'dragon')) {
    steel.envMap = envMap;
    barrelMat.envMap = envMap;
  }
  const accentMat = trim || steel;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  const anims = [];
  const recoil = [];

  // ---- yerde takım nişangahı ----
  const markerMat = new THREE.MeshBasicMaterial({
    color: team.clone().multiplyScalar(2.2), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
  });
  const ring = new THREE.Group();
  ring.add(new THREE.Mesh(new THREE.RingGeometry(0.29, 0.31, 40).rotateX(-Math.PI / 2), markerMat));
  const tick = new THREE.PlaneGeometry(0.06, 0.018).rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(tick, markerMat);
    const a = (i * Math.PI) / 2;
    t.position.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
    t.rotation.y = -a;
    ring.add(t);
  }
  ring.position.y = 0.008;
  root.add(ring);

  // ---- paletler, tekerlekler, yan etekler ----
  const trackGeo = new THREE.BoxGeometry(0.5, 0.11, 0.1);
  const wheelGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.106, 10).rotateX(Math.PI / 2);
  const tracks = [];
  for (const side of [-1, 1]) {
    const tr = new THREE.Mesh(trackGeo, trackMat);
    tr.position.set(0, 0.055, side * 0.155);
    for (const x of [-0.18, -0.06, 0.06, 0.18]) {
      const w = new THREE.Mesh(wheelGeo, dark);
      w.position.set(x, -0.005, 0);
      tr.add(w);
    }
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.012), paint);
    skirt.position.set(0.01, 0.065, side * 0.055);
    tr.add(skirt);
    tracks.push(tr);
  }

  // ---- gövde ----
  const H = HULLS[design.hull];
  const shape = new THREE.Shape();
  H.pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: H.depth, bevelEnabled: false });
  hullGeo.translate(0, 0, -H.depth / 2);
  const hull = new THREE.Mesh(hullGeo, paint);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.2), dark);
  grille.position.set(-0.15, H.top, 0);
  hull.add(grille);
  const exGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8).rotateZ(Math.PI / 2);
  for (const z of [-0.08, 0.08]) {
    const ex = new THREE.Mesh(exGeo, id === 'crimson' ? accentMat : steel);
    ex.position.set(-0.235, 0.15, z);
    hull.add(ex);
  }

  // ---- taret ----
  const turret = new THREE.Group();
  const turretY = H.top;
  turret.position.set(-0.02, turretY, 0);
  let tbody;
  let tTop = 0.085;
  switch (design.turret) {
    case 'dome':
      tbody = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint);
      tbody.scale.set(1.2, 0.78, 1);
      tTop = 0.094;
      break;
    case 'wedge':
      tbody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, 0.07, 4), paint);
      tbody.rotation.y = Math.PI / 4;
      tbody.scale.set(1.35, 1, 1);
      tbody.position.y = 0.035;
      tTop = 0.07;
      break;
    case 'round':
      tbody = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.128, 0.088, 20), paint);
      tbody.scale.set(1.12, 1, 1);
      tbody.position.y = 0.044;
      break;
    case 'heavy':
      tbody = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.1, 8), paint);
      tbody.rotation.y = Math.PI / 8;
      tbody.scale.set(1.18, 1, 1);
      tbody.position.y = 0.05;
      tTop = 0.1;
      break;
    default:
      tbody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.128, 0.085, 7), paint);
      tbody.rotation.y = Math.PI / 14;
      tbody.scale.set(1.15, 1, 1);
      tbody.position.y = 0.0425;
  }
  turret.add(tbody);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.018, 16, 1, true), teamMat);
  band.scale.set(design.turret === 'heavy' ? 1.3 : 1.15, 1, design.turret === 'heavy' ? 1.13 : 1);
  band.position.y = 0.012;
  turret.add(band);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.066, design.barrel === 'twin' ? 0.13 : 0.1), design.barrel === 'dragon' ? accentMat : steel);
  mantlet.position.set(0.125, 0.045, 0);
  turret.add(mantlet);

  // ---- namlu(lar) ---- (uç ~0.4: mermi çıkış noktası tüm tanklarda aynı)
  const addBarrel = (z, radius, len, tipX, brakeSize) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius, len, 12).rotateZ(-Math.PI / 2), barrelMat);
    const bx = tipX - len / 2;
    b.position.set(bx, 0.048, z);
    turret.add(b);
    recoil.push({ obj: b, base: bx });
    if (brakeSize) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(brakeSize[0], brakeSize[1], brakeSize[2]), steel);
      br.position.set(tipX, 0.048, z);
      turret.add(br);
      recoil.push({ obj: br, base: tipX });
    }
  };
  switch (design.barrel) {
    case 'twin':
      addBarrel(-0.032, 0.016, 0.24, 0.37, [0.03, 0.03, 0.035]);
      addBarrel(0.032, 0.016, 0.24, 0.37, [0.03, 0.03, 0.035]);
      break;
    case 'long':
      addBarrel(0, 0.017, 0.29, 0.4, [0.035, 0.034, 0.045]);
      break;
    case 'heavy':
      addBarrel(0, 0.028, 0.23, 0.37, [0.055, 0.052, 0.07]);
      break;
    case 'dragon':
      addBarrel(0, 0.022, 0.2, 0.33, null);
      break;
    default:
      addBarrel(0, 0.024, 0.24, 0.385, [0.045, 0.042, 0.058]);
  }

  if (!design.noCupola) {
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.035, 10), paint);
    cupola.position.set(-0.035, tTop + 0.015, 0.045);
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.01, 10), steel);
    hatch.position.set(-0.035, tTop + 0.037, 0.045);
    hatch.rotation.x = 0.25;
    turret.add(cupola, hatch);
  }
  // sis bombası atıcıları
  const smokeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.035, 6).rotateZ(Math.PI / 2 - 0.3);
  for (const side of [-1, 1])
    for (const k of [0, 1]) {
      const d = new THREE.Mesh(smokeGeo, dark);
      d.position.set(0.07 - k * 0.025, 0.07, side * (0.11 + k * 0.012));
      turret.add(d);
    }

  // ---- anten + takım flaması ----
  const antenna = new THREE.Group();
  antenna.position.set(-0.1, tTop, -0.06);
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.32, 5), dark);
  whip.position.y = 0.16;
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.1, -0.02, 0, 0, -0.05, 0], 3));
  flagGeo.computeVertexNormals();
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshBasicMaterial({ color: team, side: THREE.DoubleSide }));
  flag.position.y = 0.31;
  antenna.add(whip, flag);
  turret.add(antenna);

  pivot.add(tracks[0], tracks[1], hull, turret);

  const model = {
    id, root, pivot, ring, hull, turret, tracks, antenna, flag, barrelMat, recoil,
    turretBaseX: -0.02,
    fx: null,
    anims,
    update(dt, time) {
      for (const a of anims) a(dt, time);
    },
  };

  // ---- tanka özel süsler, animasyonlar ve oyun içi efektler ----
  const ctx = { model, hull, turret, tracks, pivot, paint, accentMat, steel, dark, envMap, H, tTop, anims };
  EXTRAS[id]?.(ctx);
  if (pulse) {
    const base = pulse.emissive.clone();
    anims.push((dt, time) => {
      const k = 0.75 + 0.25 * Math.sin(time * (id === 'magma' ? 2.2 : 3.4));
      pulse.emissive.copy(base).multiplyScalar(k);
    });
  }

  pivot.traverse((o) => {
    if (o.isMesh && o !== flag && !o.userData.noShadow) o.castShadow = o.receiveShadow = true;
  });

  turret.userData.debrisUp = 6;
  hull.userData.debrisUp = 2.4;
  tracks[0].userData.debrisUp = 2;
  tracks[1].userData.debrisUp = 2;
  return model;
}

// ---------------------------------------------------------------------------
// Tanka özel parçalar
// ---------------------------------------------------------------------------

function glowMat(r, g, b) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
}

function decal(tex, w, h) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  m.userData.noShadow = true;
  return m;
}

// Ön eğimli zırh (glacis) üzerine yerleştirme: düzlemin normali eğimin dış normaline,
// yüksekliği eğim boyunca, genişliği gövde enine (z) gelir.
function onGlacis(mesh, H) {
  const [x1, y1] = H.pts[2];
  const [x2, y2] = H.pts[3];
  const nx = -(y2 - y1);
  const ny = x2 - x1;
  const len = Math.hypot(nx, ny);
  mesh.rotation.set(0, 0, 0);
  mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  mesh.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), Math.atan2(ny, nx));
  mesh.position.set((x1 + x2) / 2 + (nx / len) * 0.003, (y1 + y2) / 2 + (ny / len) * 0.003, 0);
}

function wingShape(len, hgt, depth) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(-len, 0.01);
  s.quadraticCurveTo(-len * 0.55, hgt * 0.35, -len * 0.25, hgt);
  s.lineTo(0, hgt * 0.35);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

const EXTRAS = {
  // Arctic Wolf: kar küreği, üstte kar birikintileri, soğuk buhar
  arctic({ hull, turret, steel, H, model, anims }) {
    const plowMat = mat(0xdfe6ec, { rough: 0.35, metal: 0.6 });
    const plow = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.4), plowMat);
    plow.position.set(0.272, 0.075, 0);
    plow.rotation.z = -0.35;
    hull.add(plow);
    const snowMat = mat(0xffffff, { rough: 0.9 });
    const snowGeo = new THREE.SphereGeometry(0.05, 10, 6);
    for (const [x, z, sc] of [[-0.12, 0.08, 1.2], [-0.05, -0.09, 0.9], [0.05, 0.1, 0.8]]) {
      const sn = new THREE.Mesh(snowGeo, snowMat);
      sn.scale.set(sc * 1.2, 0.3, sc);
      sn.position.set(x, H.top + 0.004, z);
      hull.add(sn);
    }
    // parlayan buz kristalleri (arka güverte + taret)
    const ice = new THREE.MeshStandardMaterial({
      color: 0xbfeaff, emissive: new THREE.Color(0.35, 1.3, 2.2), roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.88,
    });
    const shard = new THREE.ConeGeometry(0.022, 0.14, 5);
    const shards = [];
    for (const [x, z, h, rx, rz] of [[-0.17, 0.05, 1, 0.25, 0.35], [-0.19, -0.04, 1.3, -0.2, 0.45], [-0.14, -0.1, 0.8, -0.5, 0.2], [-0.2, 0.11, 0.7, 0.55, 0.3]]) {
      const c = new THREE.Mesh(shard, ice);
      c.scale.set(1, h, 1);
      c.position.set(x, H.top + 0.05 * h, z);
      c.rotation.set(rx, 0, rz);
      hull.add(c);
      shards.push(c);
    }
    const crown = new THREE.Mesh(shard, ice);
    crown.scale.set(0.8, 0.9, 0.8);
    crown.position.set(-0.07, 0.14, 0.03);
    crown.rotation.z = 0.35;
    turret.add(crown);
    anims.push((dt, time) => {
      ice.emissive.setRGB(0.35, 1.1 + Math.sin(time * 2.5) * 0.35, 1.9 + Math.sin(time * 2.5) * 0.5);
    });
    model.fx = (fx, tank, dt) => {
      if (Math.random() > dt * 14) return;
      const [x, z] = toWorld(tank, rnd(-0.2, 0.2), rnd(-0.2, 0.2));
      fx.glow.emit({
        x, y: rnd(0.2, 0.5), z, vx: rnd(-0.05, 0.05), vy: rnd(-0.15, -0.05), vz: rnd(-0.05, 0.05),
        color: [2.2, 3, 3.6], color1: [0.3, 0.5, 0.7], size: rnd(0.025, 0.04), size1: 0.005, life: rnd(0.8, 1.4), drag: 0.5,
      });
    };
  },

  viper({ hull, turret, model }) {
    const eye = glowMat(4, 3.2, 0.2);
    for (const sd of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.045), eye);
      e.position.set(0.085, 0.052, sd * 0.05);
      e.rotation.y = sd * 0.5;
      turret.add(e);
    }
    const venom = glowMat(0.8, 4, 0.6);
    for (const sd of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 6, 12).rotateY(Math.PI / 2), venom);
      r.position.set(0.39, 0.048, sd * 0.032);
      turret.add(r);
    }
    // yılan dişleri: ön alt köşelerden aşağı-ileri kıvrık
    const fangMat = mat(0xf4f1e6, { rough: 0.3 });
    for (const sd of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.085, 8), fangMat);
      fang.position.set(0.255, 0.07, sd * 0.09);
      fang.rotation.set(0, 0, -2.5);
      hull.add(fang);
      const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), venom);
      tipGlow.position.set(0.28, 0.035, sd * 0.09);
      hull.add(tipGlow);
    }
    // kobra başlığı: taretin arkasında yelpaze
    const hood = new THREE.Mesh(wingShape(0.1, 0.1, 0.01), model.hull.material);
    hood.rotation.y = Math.PI / 2;
    hood.position.set(-0.1, 0.03, 0);
    turret.add(hood);
    model.fx = (fx, tank, dt) => {
      if (tank.speedNow < 0.3 || Math.random() > dt * 20) return;
      const [x, z] = toWorld(tank, -0.24, rnd(-0.12, 0.12));
      fx.glow.emit({ x, y: 0.05, z, color: [0.8, 3.2, 0.5], color1: [0.1, 0.4, 0.05], size: 0.05, size1: 0.01, life: 0.5, drag: 1 });
    };
  },

  ghost({ hull, turret, accentMat, model, anims }) {
    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.012), accentMat);
      plate.position.set(0, 0.15, s * 0.172);
      plate.rotation.x = s * 0.4;
      hull.add(plate);
    }
    const mast = new THREE.Group();
    mast.position.set(-0.07, 0.07, 0.03);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 6), accentMat);
    pole.position.y = 0.06;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.025), accentMat);
    head.position.y = 0.125;
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), glowMat(5, 0.3, 0.2));
    lens.position.set(0.026, 0.125, 0);
    mast.add(pole, head, lens);
    turret.add(mast);
    anims.push((dt, time) => {
      mast.rotation.y = Math.sin(time * 1.6) * 1.2;
      lens.material.color.setRGB(3 + Math.sin(time * 6) * 2.5, 0.2, 0.15);
    });
  },

  // Crimson Fury: altın şeritler, krom egzoz, egzozdan alev
  crimson({ hull, turret, accentMat, H, model }) {
    for (const sd of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.008, 0.01), accentMat);
      strip.position.set(-0.06, H.top + 0.001, sd * 0.14);
      hull.add(strip);
    }
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 24).rotateX(Math.PI / 2), accentMat);
    crown.scale.set(1.2, 1, 1);
    crown.position.y = 0.03;
    turret.add(crown);
    // hot-rod krom bacalar
    const pipeGeo = new THREE.CylinderGeometry(0.017, 0.02, 0.17, 12);
    const lipGeo = new THREE.TorusGeometry(0.019, 0.005, 6, 14).rotateX(Math.PI / 2);
    for (const sd of [-1, 1]) {
      const pipe = new THREE.Mesh(pipeGeo, accentMat);
      pipe.position.set(-0.2, H.top + 0.085, sd * 0.1);
      pipe.rotation.z = 0.18;
      hull.add(pipe);
      const lip = new THREE.Mesh(lipGeo, accentMat);
      lip.position.set(-0.215, H.top + 0.17, sd * 0.1);
      hull.add(lip);
    }
    model.fx = (fx, tank, dt) => {
      if (Math.random() > dt * (tank.speedNow > 0.3 ? 40 : 10)) return;
      for (const lz of [-0.1, 0.1]) {
        const [x, z] = toWorld(tank, -0.215, lz);
        fx.glow.emit({
          x, y: 0.37, z, vx: rnd(-0.08, 0.08), vy: rnd(0.4, 0.8), vz: rnd(-0.08, 0.08),
          color: [5, 2.4, 0.5], color1: [1.2, 0.15, 0.02], size: rnd(0.05, 0.09), size1: 0.01, life: rnd(0.15, 0.3), drag: 2,
        });
      }
    };
  },

  shark({ hull, turret, accentMat, H }) {
    const mouth = decal(sharkMouthTex(), 0.27, 0.13);
    onGlacis(mouth, H);
    hull.add(mouth);
    const fin = new THREE.Mesh(wingShape(0.17, 0.15, 0.014), accentMat);
    fin.position.set(0.03, 0.08, 0);
    turret.add(fin);
    // yan yüzgeçler
    for (const sd of [-1, 1]) {
      const side = new THREE.Mesh(wingShape(0.1, 0.06, 0.01), accentMat);
      side.position.set(0.02, 0.1, sd * 0.165);
      side.rotation.x = sd * -1.25;
      hull.add(side);
    }
  },

  eagle({ hull, turret, accentMat, H, model }) {
    const gold = model.hull.material;
    // gövde yanlarından yukarı-geri açılan altın kanatlar
    const featherGeo = new THREE.BoxGeometry(0.16, 0.007, 0.028);
    for (const sd of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(0.02, H.top - 0.005, sd * 0.13);
      for (let i = 0; i < 6; i++) {
        const f = new THREE.Mesh(featherGeo, i % 2 ? gold : accentMat);
        const a = 0.15 + i * 0.16;
        f.position.set(-Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0);
        f.rotation.z = -a;
        f.scale.x = 1 - i * 0.09;
        wing.add(f);
      }
      wing.rotation.x = sd * -0.55;
      hull.add(wing);
    }
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), glowMat(4, 3, 0.8));
    emblem.position.set(0.075, 0.075, 0);
    turret.add(emblem);
    model.anims.push((dt, time) => {
      emblem.rotation.y = time * 2;
    });
    model.fx = (fx, tank, dt) => {
      if (Math.random() > dt * 10) return;
      const [x, z] = toWorld(tank, rnd(-0.2, 0.2), rnd(-0.16, 0.16));
      fx.glow.emit({ x, y: rnd(0.15, 0.35), z, vy: 0.2, color: [5, 4, 1.2], color1: [0.6, 0.4, 0.05], size: rnd(0.03, 0.06), size1: 0.005, life: rnd(0.3, 0.6), drag: 1 });
    };
  },

  neon({ pivot, tracks, turret, model, anims }) {
    const strip = glowMat(0.3, 3.6, 4.2);
    for (const tr of tracks) {
      const side = Math.sign(tr.position.z);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.008, 0.004), strip);
      s.position.set(0, 0.035, side * 0.052);
      tr.add(s);
    }
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.46).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 1.4, 1.8), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.position.y = 0.012;
    glow.userData.noShadow = true;
    pivot.add(glow);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), strip);
    orb.position.set(-0.1, 0.4, -0.06);
    turret.add(orb);
    anims.push((dt, time) => {
      glow.material.opacity = 0.35 + 0.2 * Math.sin(time * 4);
    });
    model.fx = (fx, tank, dt) => {
      if (tank.speedNow < 0.3 || Math.random() > dt * 30) return;
      const [x, z] = toWorld(tank, -0.22, rnd(-0.15, 0.15));
      fx.glow.emit({ x, y: 0.04, z, color: [0.3, 3.4, 4], color1: [0.05, 0.4, 0.6], size: 0.07, size1: 0.01, life: 0.45, drag: 1 });
    };
  },

  // Magma Titan: omuz dikenleri, yükselen korlar ve duman
  magma({ hull, accentMat, H, model }) {
    const spikeGeo = new THREE.ConeGeometry(0.018, 0.06, 6);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(spikeGeo, accentMat);
        sp.position.set(-0.16 + i * 0.09, H.top - 0.01, s * 0.15);
        sp.rotation.x = s * 0.6;
        hull.add(sp);
      }
    model.fx = (fx, tank, dt) => {
      if (Math.random() < dt * 16) {
        const [x, z] = toWorld(tank, rnd(-0.2, 0.2), rnd(-0.15, 0.15));
        fx.glow.emit({
          x, y: rnd(0.12, 0.25), z, vx: rnd(-0.1, 0.1), vy: rnd(0.3, 0.7), vz: rnd(-0.1, 0.1),
          color: [5, 1.8, 0.3], color1: [0.8, 0.1, 0.02], size: rnd(0.025, 0.05), size1: 0.005, life: rnd(0.6, 1.1), drag: 0.8,
        });
      }
      if (Math.random() < dt * 4) {
        const [x, z] = toWorld(tank, -0.24, 0);
        fx.smoke.emit({ x, y: 0.2, z, vy: 0.4, color: [0.03, 0.03, 0.03], color1: [0.1, 0.1, 0.1], size: 0.08, size1: 0.25, life: 1.2, drag: 1 });
      }
    };
  },

  // Royal Dragon: ejderha başlı namlu, boynuzlar, kanat yüzgeçleri, parlayan gözler
  dragon({ hull, turret, accentMat, paint, H, model }) {
    const head = new THREE.Group();
    head.position.set(0.37, 0.05, 0);
    head.scale.setScalar(1.35);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.055), paint);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.07, 6).rotateZ(-Math.PI / 2), accentMat);
    snout.position.set(0.05, 0.008, 0);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 6).rotateZ(-Math.PI / 2), accentMat);
    jaw.position.set(0.04, -0.02, 0);
    jaw.rotation.z = -0.25;
    head.add(skull, snout, jaw);
    const eye = glowMat(0.6, 4.5, 0.8);
    for (const sd of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), eye);
      e.position.set(0.018, 0.016, sd * 0.028);
      head.add(e);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.07, 6), accentMat);
      horn.position.set(-0.035, 0.04, sd * 0.02);
      horn.rotation.z = 1.1;
      head.add(horn);
    }
    turret.add(head);
    model.recoil.push({ obj: head, base: 0.37 });
    // taret boynuzları
    for (const sd of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.14, 8), accentMat);
      horn.position.set(-0.07, 0.12, sd * 0.07);
      horn.rotation.set(sd * -0.35, 0, 0.95);
      turret.add(horn);
    }
    // büyük ejderha kanatları: zar + altın kemik, yukarı-geri açılır
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x7a2fd0, emissive: new THREE.Color(0.25, 0.05, 0.45), roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.92,
    });
    for (const sd of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(0.0, H.top - 0.01, sd * 0.14);
      const membrane = new THREE.Mesh(wingShape(0.3, 0.2, 0.006), wingMat);
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.24, 6), accentMat);
      bone.position.set(-0.08, 0.1, 0);
      bone.rotation.z = 0.9;
      wing.add(membrane, bone);
      wing.rotation.x = sd * -0.7;
      hull.add(wing);
      model.anims.push((dt, time) => {
        wing.rotation.x = sd * (-0.7 - Math.sin(time * 2.2) * 0.08);
      });
    }
    model.fx = (fx, tank, dt) => {
      if (Math.random() > dt * 12) return;
      const [x, z] = toWorld(tank, rnd(-0.2, 0.2), rnd(-0.16, 0.16));
      fx.glow.emit({ x, y: rnd(0.15, 0.3), z, vy: 0.3, color: [3.6, 1.2, 5], color1: [0.4, 0.05, 0.6], size: rnd(0.03, 0.05), size1: 0.005, life: rnd(0.4, 0.8), drag: 1 });
    };
  },

  reaper({ tracks, turret, accentMat, paint, model }) {
    const skull = decal(skullTex(), 0.1, 0.1);
    skull.rotation.y = Math.PI / 2;
    skull.position.set(0.152, 0.052, 0);
    turret.add(skull);
    const eyeMat = glowMat(6, 0.3, 0.2);
    for (const sd of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), eyeMat);
      e.position.set(0.154, 0.057, sd * 0.012);
      turret.add(e);
    }
    const spikeGeo = new THREE.ConeGeometry(0.016, 0.05, 6);
    for (const tr of tracks) {
      const sd = Math.sign(tr.position.z);
      for (let i = 0; i < 5; i++) {
        const sp = new THREE.Mesh(spikeGeo, paint);
        sp.position.set(-0.2 + i * 0.1, 0.0, sd * 0.07);
        sp.rotation.x = sd * (Math.PI / 2);
        tr.add(sp);
      }
    }
    // taretin arkasından yükselen tırpan
    const blade = new THREE.Shape();
    blade.moveTo(0, 0);
    blade.quadraticCurveTo(0.08, 0.02, 0.16, -0.05);
    blade.quadraticCurveTo(0.09, 0.0, 0.0, -0.028);
    blade.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(blade, { depth: 0.006, bevelEnabled: false });
    bladeGeo.translate(0, 0, -0.003);
    const scythe = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 6), accentMat);
    handle.position.y = 0.13;
    const edge = new THREE.Mesh(bladeGeo, paint);
    edge.position.set(0, 0.25, 0);
    edge.rotation.y = Math.PI;
    scythe.add(handle, edge);
    scythe.position.set(-0.11, 0.08, 0.06);
    scythe.rotation.z = 0.35;
    turret.add(scythe);
    model.anims.push((dt, time) => {
      eyeMat.color.setRGB(4 + Math.sin(time * 5) * 2, 0.2, 0.15);
    });
    model.fx = (fx, tank, dt) => {
      if (Math.random() > dt * 8) return;
      const [x, z] = toWorld(tank, rnd(-0.2, 0.1), rnd(-0.15, 0.15));
      fx.smoke.emit({ x, y: 0.1, z, vy: 0.25, color: [0.02, 0.02, 0.02], color1: [0.07, 0.07, 0.07], size: 0.06, size1: 0.2, life: 1, drag: 1 });
      if (Math.random() < 0.4)
        fx.glow.emit({ x, y: 0.12, z, vy: 0.4, color: [5, 0.4, 0.2], color1: [0.6, 0.02, 0.01], size: 0.035, size1: 0.005, life: 0.6, drag: 1 });
    };
  },

};

// Model kaynaklarını serbest bırakır (önbellekli dokular hariç)
export function disposeModel(model) {
  model.root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) m?.dispose();
  });
}
