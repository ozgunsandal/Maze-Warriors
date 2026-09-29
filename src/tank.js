// Cozy tank: toon gölgelendirme, kontur, gözler, sallanan anten. Hareket + görsel animasyon.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TANK, POWERUP } from './config.js';
import { resolveCircle } from './physics.js';
import { toon } from './stage.js';

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x2e2a3a, side: THREE.BackSide });

function withOutline(mesh, s = 1.07) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(s);
  o.userData.outline = true;
  mesh.add(o);
  return mesh;
}

export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class Tank {
  constructor(index, color, name, scene) {
    this.index = index;
    this.color = color;
    this.name = name;
    this.scene = scene;
    this.x = 0;
    this.z = 0;
    this.angle = 0;
    this.vx = 0;
    this.vz = 0;
    this.alive = true;
    this.score = 0;
    this.cooldown = 0;
    this.weapon = null; // 'laser' | 'shotgun'
    this.shield = 0;
    this.rapid = 0;
    this.recoil = 0;
    this.speedNow = 0;
    this.dustT = 0;
    this.blinkT = 2 + Math.random() * 3;
    this.antenna = { a: 0, v: 0 };
    this.tilt = { a: 0, v: 0 };
    this.lastSpeed = 0;
    this.spawnT = 1;
    this.buildModel();
  }

  buildModel() {
    const c = new THREE.Color(this.color);
    const main = toon(c);
    const light = toon(c.clone().lerp(new THREE.Color(0xffffff), 0.3));
    const dark = toon(c.clone().multiplyScalar(0.72));
    this.barrelMat = toon(c.clone().multiplyScalar(0.8), { emissive: 0x000000 });
    const tread = toon(0x4d4760);

    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);

    // ayak izi halkası (oyuncuyu ayırt etmek için)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.27, 0.32, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    ring.position.y = 0.008;
    root.add(ring);
    this.ring = ring;

    const treadGeo = new RoundedBoxGeometry(0.46, 0.13, 0.12, 2, 0.05);
    const treadL = withOutline(new THREE.Mesh(treadGeo, tread));
    treadL.position.set(0, 0.07, -0.15);
    const treadR = withOutline(new THREE.Mesh(treadGeo, tread));
    treadR.position.set(0, 0.07, 0.15);
    // tekerlek süsleri
    const hubGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.125, 10).rotateX(Math.PI / 2);
    const hubMat = toon(0xd9d2e9);
    for (const t of [treadL, treadR])
      for (const x of [-0.14, 0, 0.14]) {
        const h = new THREE.Mesh(hubGeo, hubMat);
        h.position.set(x, 0, 0);
        h.scale.z = 1.02;
        t.add(h);
      }

    const body = withOutline(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.13, 0.3, 3, 0.05), main), 1.06);
    body.position.y = 0.17;

    const turret = new THREE.Group();
    turret.position.y = 0.22;
    const dome = withOutline(new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), light), 1.08);
    dome.scale.set(1, 1.05, 1);
    turret.add(dome);
    const barrel = withOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.24, 14).rotateZ(-Math.PI / 2), this.barrelMat), 1.12);
    barrel.position.set(0.18, 0.055, 0);
    turret.add(barrel);
    const tip = withOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 14).rotateZ(-Math.PI / 2), dark), 1.1);
    tip.position.set(0.3, 0.055, 0);
    turret.add(tip);
    this.barrel = barrel;
    this.barrelTip = tip;

    // gözler
    const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x2e2a3a });
    const eyeGeo = new THREE.SphereGeometry(0.03, 12, 10);
    const pupilGeo = new THREE.SphereGeometry(0.017, 10, 8);
    this.eyes = [];
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      const w = new THREE.Mesh(eyeGeo, eyeWhite);
      const p = new THREE.Mesh(pupilGeo, pupilMat);
      p.position.set(0.018, 0.002, 0);
      eye.add(w, p);
      eye.position.set(0.085, 0.085, s * 0.055);
      turret.add(eye);
      this.eyes.push(eye);
    }
    // yanak allıkları
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff9aa8, transparent: true, opacity: 0.7 });
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), blushMat);
      b.position.set(0.1, 0.055, s * 0.09);
      b.lookAt(new THREE.Vector3(1, 0.3, s * 1.2).multiplyScalar(5));
      turret.add(b);
    }

    // anten
    const antenna = new THREE.Group();
    antenna.position.set(-0.07, 0.08, -0.05);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), toon(0x4d4760));
    stick.position.y = 0.1;
    const ball = withOutline(new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), toon(0xffd66b)), 1.15);
    ball.position.y = 0.2;
    antenna.add(stick, ball);
    turret.add(antenna);
    this.antennaObj = antenna;

    pivot.add(treadL, treadR, body, turret);

    // tutulan silah göstergesi
    this.indicator = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.06, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    this.indicator.position.y = 0.62;
    this.indicator.visible = false;
    root.add(this.indicator);

    // kalkan
    const shield = new THREE.Group();
    const shellMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.35, 0.85, 1.0), transparent: true, opacity: 0.16, depthWrite: false,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), shellMat);
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.37, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 3.2, 4.2), wireframe: true, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    shield.add(shell, wire);
    shield.position.y = 0.2;
    shield.visible = false;
    root.add(shield);
    this.shieldObj = shield;
    this.shieldWire = wire;

    root.traverse((o) => {
      if (o.isMesh && !o.userData.outline && o !== ring && !shield.children.includes(o) && o !== this.indicator) {
        o.castShadow = true;
      }
    });

    this.root = root;
    this.pivot = pivot;
    this.turret = turret;
    this.parts = { body, turret, treadL, treadR };
    turret.userData.debrisUp = 5.5;
    body.userData.debrisUp = 2.6;
    treadL.userData.debrisUp = 2.2;
    treadR.userData.debrisUp = 2.2;
    this.scene.add(root);
  }

  spawn(x, z, angle) {
    this.x = x;
    this.z = z;
    this.angle = angle;
    this.vx = this.vz = 0;
    this.alive = true;
    this.cooldown = 0;
    this.weapon = null;
    this.shield = 0;
    this.rapid = 0;
    this.recoil = 0;
    this.spawnT = 0;
    this.root.visible = true;
    this.pivot.visible = true;
    this.ring.visible = true;
    this.syncTransform();
  }

  get maxBullets() {
    return this.rapid > 0 ? POWERUP.rapidMaxBullets : TANK.maxBullets;
  }

  get fireDelay() {
    return this.rapid > 0 ? POWERUP.rapidCooldown : TANK.fireCooldown;
  }

  muzzle(extra = 0) {
    const d = TANK.barrelLength + extra;
    return { x: this.x + Math.cos(this.angle) * d, z: this.z + Math.sin(this.angle) * d };
  }

  // controls: { mode:'tank', forward, turn } | { mode:'dir', dx, dz, mag }
  move(dt, controls, boxes) {
    const ox = this.x;
    const oz = this.z;
    let fwd = 0;
    if (controls.mode === 'dir') {
      if (controls.mag > 0.12) {
        const target = Math.atan2(controls.dz, controls.dx);
        const diff = wrapAngle(target - this.angle);
        const step = TANK.turnSpeed * 1.15 * dt;
        this.angle += Math.max(-step, Math.min(step, diff));
        const align = Math.cos(diff);
        fwd = align > 0.3 ? controls.mag * Math.min(1, (align - 0.3) / 0.5) : 0;
      }
    } else {
      this.angle += (controls.turn || 0) * TANK.turnSpeed * dt;
      fwd = controls.forward || 0;
    }
    this.angle = wrapAngle(this.angle);
    const sp = fwd >= 0 ? TANK.speed * fwd : TANK.reverseSpeed * fwd;
    this.x += Math.cos(this.angle) * sp * dt;
    this.z += Math.sin(this.angle) * sp * dt;
    const p = { x: this.x, z: this.z };
    resolveCircle(p, TANK.radius, boxes);
    this.x = p.x;
    this.z = p.z;
    this.vx = (this.x - ox) / dt;
    this.vz = (this.z - oz) / dt;
    this.speedNow = Math.hypot(this.vx, this.vz);
    this.fwdInput = fwd;
  }

  syncTransform() {
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = -this.angle;
  }

  kick() {
    this.recoil = 1;
    this.tilt.v -= 3.5;
    this.antenna.v -= 6;
  }

  updateVisual(dt, time) {
    this.syncTransform();
    if (!this.alive) return;

    // doğma animasyonu: yukarıdan düşüp zıplama
    if (this.spawnT < 0) {
      this.spawnT += dt;
      this.pivot.visible = false;
      this.ring.visible = false;
      return;
    }
    this.pivot.visible = true;
    this.ring.visible = true;
    if (this.spawnT < 1) {
      this.spawnT = Math.min(1, this.spawnT + dt * 1.6);
      const t = this.spawnT;
      const y = t < 0.55 ? (1 - t / 0.55) ** 2 * 2.5 : Math.abs(Math.sin((t - 0.55) * 9)) * 0.12 * (1 - t);
      this.pivot.position.y = y;
      const sq = t < 0.55 ? 1 : 1 - Math.sin((t - 0.55) * 7) * 0.15 * (1 - t);
      this.pivot.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    } else {
      this.pivot.position.y = this.speedNow > 0.1 ? Math.abs(Math.sin(time * 26)) * 0.008 : 0;
      this.pivot.scale.set(1, 1, 1);
    }

    // geri tepme
    this.recoil = Math.max(0, this.recoil - dt * 7);
    const r = this.recoil;
    this.barrel.position.x = 0.18 - r * 0.06;
    this.barrelTip.position.x = 0.3 - r * 0.07;
    this.turret.scale.set(1 - r * 0.08, 1 + r * 0.1, 1 + r * 0.05);

    // hızlanmaya göre öne/arkaya yatma (yay)
    const accel = (this.speedNow * Math.sign(this.fwdInput || 0) - this.lastSpeed) / Math.max(dt, 1e-4);
    this.lastSpeed = this.speedNow * Math.sign(this.fwdInput || 0);
    this.tilt.v += (-this.tilt.a * 140 - this.tilt.v * 12 - accel * 0.06) * dt;
    this.tilt.a += this.tilt.v * dt;
    this.tilt.a = Math.max(-0.25, Math.min(0.25, this.tilt.a));
    this.pivot.rotation.z = this.tilt.a * 0.5;

    this.antenna.v += (-this.antenna.a * 90 - this.antenna.v * 5 - accel * 0.12) * dt;
    this.antenna.a += this.antenna.v * dt;
    this.antenna.a = Math.max(-0.8, Math.min(0.8, this.antenna.a));
    this.antennaObj.rotation.z = this.antenna.a;

    // göz kırpma
    this.blinkT -= dt;
    let ey = 1;
    if (this.blinkT < 0.12) ey = 0.15;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 4;
    for (const e of this.eyes) e.scale.y = ey;

    // kalkan & hızlı ateş
    this.shieldObj.visible = this.shield > 0 && (this.shield > 1.5 || Math.sin(time * 30) > 0);
    if (this.shieldObj.visible) {
      this.shieldWire.rotation.y += dt * 1.5;
      this.shieldWire.rotation.x += dt * 0.7;
      const s = 1 + Math.sin(time * 8) * 0.03;
      this.shieldObj.scale.setScalar(s);
    }
    if (this.rapid > 0) {
      const k = 0.5 + Math.sin(time * 18) * 0.5;
      this.barrelMat.emissive.setRGB(2.2 * k, 1.4 * k, 0.1);
    } else {
      this.barrelMat.emissive.setRGB(0, 0, 0);
    }

    // silah göstergesi
    if (this.weapon) {
      this.indicator.visible = true;
      const col = this.weapon === 'laser' ? [6, 1, 1.8] : [6, 2.8, 0.6];
      this.indicator.material.color.setRGB(col[0], col[1], col[2]);
      this.indicator.position.y = 0.62 + Math.sin(time * 4) * 0.04;
      this.indicator.rotation.y = time * 3;
      this.indicator.rotation.x = 0.4;
    } else {
      this.indicator.visible = false;
    }
  }

  hide() {
    this.pivot.visible = false;
    this.ring.visible = false;
    this.shieldObj.visible = false;
    this.indicator.visible = false;
  }

  debrisMeshes() {
    return [this.parts.turret, this.parts.body, this.parts.treadL, this.parts.treadR];
  }
}
