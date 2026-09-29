// Haritada beliren güçlendirmeler: lazer, saçma, kalkan, hızlı ateş.
import * as THREE from 'three';
import { toon } from './stage.js';
import { POWERUP } from './config.js';

export const POWER_TYPES = {
  laser: { label: 'Lazer', icon: '⚡', color: 0xff5a7a, glow: [3.2, 0.5, 0.9] },
  shotgun: { label: 'Saçma', icon: '💥', color: 0xffa04d, glow: [3.2, 1.5, 0.3] },
  shield: { label: 'Kalkan', icon: '🛡️', color: 0x4dd0ff, glow: [0.6, 1.9, 3] },
  rapid: { label: 'Hızlı Ateş', icon: '🔥', color: 0xffd84d, glow: [3, 2.4, 0.4] },
};

const TYPES = Object.keys(POWER_TYPES);
let shared = null;

function getShared() {
  if (shared) return shared;
  shared = {
    bubble: new THREE.SphereGeometry(0.2, 24, 16),
    ring: new THREE.RingGeometry(0.2, 0.26, 32).rotateX(-Math.PI / 2),
    crystal: new THREE.OctahedronGeometry(0.08, 0).scale(0.8, 1.5, 0.8),
    pellet: new THREE.SphereGeometry(0.045, 12, 8),
    torus: new THREE.TorusGeometry(0.075, 0.025, 10, 24),
    cone: new THREE.ConeGeometry(0.06, 0.08, 16),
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
    const s = getShared();
    const def = POWER_TYPES[type];
    const g = new THREE.Group();
    const glow = new THREE.Color(def.glow[0], def.glow[1], def.glow[2]).multiplyScalar(1.8);

    const ring = new THREE.Mesh(
      s.ring,
      new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.position.y = 0.01;
    g.add(ring);

    const float = new THREE.Group();
    float.position.y = 0.28;
    const bubble = new THREE.Mesh(
      s.bubble,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color), transparent: true, opacity: 0.22, depthWrite: false }),
    );
    float.add(bubble);

    const icon = new THREE.Group();
    const mat = toon(def.color, { emissive: new THREE.Color(def.color).multiplyScalar(0.5) });
    if (type === 'laser') {
      icon.add(new THREE.Mesh(s.crystal, mat));
    } else if (type === 'shotgun') {
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(s.pellet, mat);
        const a = (i / 3) * Math.PI * 2;
        m.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0);
        icon.add(m);
      }
    } else if (type === 'shield') {
      icon.add(new THREE.Mesh(s.torus, mat));
      const c = new THREE.Mesh(s.pellet, mat);
      c.scale.setScalar(0.7);
      icon.add(c);
    } else {
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(s.cone, mat);
        m.position.y = -0.03 + i * 0.07;
        icon.add(m);
      }
    }
    icon.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    float.add(icon);
    g.add(float);
    g.position.set(x, 0, z);
    g.scale.setScalar(0.01);
    scene.add(g);
    this.group = g;
    this.float = float;
    this.icon = icon;
    this.ringMesh = ring;
  }

  update(dt, time) {
    this.age += dt;
    this.life -= dt;
    const appear = Math.min(1, this.age / 0.4);
    const pop = appear < 1 ? 1 + Math.sin(appear * Math.PI) * 0.3 : 1;
    this.group.scale.setScalar(Math.max(0.01, appear * pop * 1.3));
    this.float.position.y = 0.28 + Math.sin(time * 3 + this.x) * 0.05;
    this.icon.rotation.y += dt * 2.2;
    this.icon.rotation.z = Math.sin(time * 2) * 0.2;
    const s = 1 + Math.sin(time * 5) * 0.1;
    this.ringMesh.scale.setScalar(s);
    // kaybolmadan önce yanıp söner
    this.group.visible = this.life > 3 || Math.sin(time * 20) > -0.3;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isMesh) o.material.dispose();
    });
  }

  static randomType() {
    return TYPES[(Math.random() * TYPES.length) | 0];
  }
}
