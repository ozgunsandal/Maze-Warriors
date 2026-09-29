// İkmal sandıkları: gökten düşer, yerde işaret halkası ve ışık huzmesiyle belirir.
// Türler: lazer, saçma, kalkan, seri ateş.
import * as THREE from 'three';
import { mat, crateTex } from './art.js';
import { POWERUP } from './config.js';

export const POWER_TYPES = {
  laser: { label: 'Lazer', code: 'LZR', color: 0xff3b3b, glow: [3.4, 0.35, 0.35] },
  shotgun: { label: 'Saçma', code: 'SCM', color: 0xff9a2e, glow: [3.4, 1.5, 0.25] },
  shield: { label: 'Kalkan', code: 'KLK', color: 0x3fc4ff, glow: [0.5, 1.9, 3.2] },
  rapid: { label: 'Seri Ateş', code: 'SRA', color: 0xffd23f, glow: [3.2, 2.5, 0.3] },
};

const TYPES = Object.keys(POWER_TYPES);
const DROP_TIME = 0.55;
const TRAIL_FADE = 0.35;
let shared = null;

function getShared() {
  if (shared) return shared;
  shared = {
    crate: new THREE.BoxGeometry(0.22, 0.17, 0.22),
    band: new THREE.BoxGeometry(0.226, 0.035, 0.226),
    ring: new THREE.RingGeometry(0.22, 0.25, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 4),
    beam: new THREE.CylinderGeometry(0.035, 0.09, 2.2, 10, 1, true).translate(0, 1.1, 0),
    crystal: new THREE.OctahedronGeometry(0.05, 0).scale(0.8, 1.6, 0.8),
    pellet: new THREE.SphereGeometry(0.028, 8, 6),
    torus: new THREE.TorusGeometry(0.045, 0.014, 6, 16),
    cone: new THREE.ConeGeometry(0.035, 0.05, 8),
    crateMat: mat(0xffffff, { map: crateTex(), rough: 0.85, metal: 0.1 }),
  };
  return shared;
}

export class PowerUp {
  constructor(type, x, z, scene) {
    this.type = type;
    this.x = x;
    this.z = z;
    this.life = POWERUP.life;
    this.age = 0;
    this.scene = scene;
    this.landed = false;
    this.trailFade = 0;
    const s = getShared();
    const def = POWER_TYPES[type];
    const glow = new THREE.Color(def.glow[0], def.glow[1], def.glow[2]).multiplyScalar(1.6);
    const g = new THREE.Group();

    // yerde elmas biçimli işaret + ışık huzmesi
    const ring = new THREE.Mesh(
      s.ring,
      new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.position.y = 0.012;
    const beam = new THREE.Mesh(
      s.beam,
      new THREE.MeshBasicMaterial({
        color: glow.clone().multiplyScalar(0.35), transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    g.add(ring, beam);

    // sandık + tür renginde şerit + üstünde parlayan simge
    const crate = new THREE.Group();
    const box = new THREE.Mesh(s.crate, s.crateMat);
    box.position.y = 0.085;
    const band = new THREE.Mesh(s.band, mat(def.color, { rough: 0.5, emissive: new THREE.Color(def.color).multiplyScalar(0.6) }));
    band.position.y = 0.12;
    crate.add(box, band);
    const icon = new THREE.Group();
    const iconMat = new THREE.MeshBasicMaterial({ color: glow });
    if (type === 'laser') icon.add(new THREE.Mesh(s.crystal, iconMat));
    else if (type === 'shotgun') {
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(s.pellet, iconMat);
        const a = (i / 3) * Math.PI * 2;
        m.position.set(Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0);
        icon.add(m);
      }
    } else if (type === 'shield') icon.add(new THREE.Mesh(s.torus, iconMat));
    else
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(s.cone, iconMat);
        m.position.y = -0.02 + i * 0.045;
        icon.add(m);
      }
    icon.position.y = 0.3;
    crate.add(icon);
    crate.traverse((o) => { if (o.isMesh && o.material !== iconMat) o.castShadow = true; });
    g.add(crate);

    g.position.set(x, 0, z);
    scene.add(g);
    this.group = g;
    this.crate = crate;
    this.icon = icon;
    this.ringMesh = ring;
    this.beam = beam;
  }

  update(dt, time) {
    this.age += dt;
    this.life -= dt;
    // gökten düşüş
    const k = Math.min(1, this.age / DROP_TIME);
    this.crate.position.y = (1 - k * k) * 3;
    this.crate.rotation.y = (1 - k) * 2 + 0.4;
    if (k >= 1 && !this.landed) {
      this.landed = true;
      this.justLanded = true;
    }
    this.icon.rotation.y += dt * 2.5;
    this.icon.position.y = 0.3 + Math.sin(time * 3 + this.x) * 0.03;
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    this.ringMesh.scale.setScalar(1 + pulse * 0.15);
    this.ringMesh.material.opacity = 0.5 + pulse * 0.4;
    // ışık huzmesi yalnızca düşüş izi: sandığın arkasından uzanır, yere inince hızla söner
    if (!this.landed) {
      this.beam.position.y = this.crate.position.y + 0.17;
      this.beam.scale.y = 0.55;
      this.beam.material.opacity = 0.35;
    } else if (this.beam.visible) {
      this.trailFade += dt;
      const f = Math.max(0, 1 - this.trailFade / TRAIL_FADE);
      this.beam.material.opacity = 0.35 * f;
      this.beam.scale.y = 0.55 * f;
      if (f <= 0) this.beam.visible = false;
    }
    // kaybolmadan önce yanıp söner
    this.group.visible = this.life > 3 || Math.sin(time * 20) > -0.3;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isMesh && o.material !== shared.crateMat) o.material.dispose();
    });
  }

  static randomType() {
    return TYPES[(Math.random() * TYPES.length) | 0];
  }
}
