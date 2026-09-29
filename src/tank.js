// Oyuncu tankı: hareket, ateş, görsel animasyon (geri tepme, yaylanma, anten).
// Model ve görünüm (skin) skins.js'teki buildTankModel ile kurulur.
import * as THREE from 'three';
import { TANK, POWERUP } from './config.js';
import { resolveCircle } from './physics.js';
import { buildTankModel, disposeModel } from './skins.js';

export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class Tank {
  constructor(index, color, name, scene, envMap = null) {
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
    this.antenna = { a: 0, v: 0 };
    this.tilt = { a: 0, v: 0 };
    this.lastSpeed = 0;
    this.spawnT = 1;
    this.envMap = envMap;
    this.skinId = 'standard';
    this.buildModel();
  }

  // Görünümü (skin) değiştirir: modeli baştan kurar. Oyun değerleri etkilenmez.
  setSkin(skinId) {
    if (this.model && this.skinId === skinId) return;
    const wasVisible = this.root ? this.root.visible : false;
    if (this.model) {
      this.scene.remove(this.root);
      disposeModel(this.model);
    }
    this.skinId = skinId;
    this.buildModel();
    this.root.visible = wasVisible;
  }

  buildModel() {
    const m = buildTankModel(this.skinId, this.index, this.color, { envMap: this.envMap });
    this.model = m;
    this.root = m.root;
    this.pivot = m.pivot;
    this.ring = m.ring;
    this.turret = m.turret;
    this.antennaObj = m.antenna;
    this.flag = m.flag;
    this.barrelMat = m.barrelMat;
    this.barrelEmissive = m.barrelMat.emissive.clone();
    this.parts = { body: m.hull, turret: m.turret, treadL: m.tracks[0], treadR: m.tracks[1] };

    // tutulan silah göstergesi
    this.indicator = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.indicator.position.y = 0.66;
    this.indicator.visible = false;
    this.root.add(this.indicator);

    // kalkan: altıgen enerji kubbesi
    const shield = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 24, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.75, 1.0), transparent: true, opacity: 0.12, depthWrite: false }),
    );
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.38, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 3.2, 4.2), wireframe: true, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    shield.add(shell, wire);
    shield.position.y = 0.2;
    shield.visible = false;
    this.root.add(shield);
    this.shieldObj = shield;
    this.shieldWire = wire;

    this.scene.add(this.root);
  }

  // Tanka özel oyun içi parçacık efektleri (kar, alev, kor, neon izi...)
  emitFx(effects, dt) {
    if (this.alive && this.spawnT >= 1 && this.model.fx) this.model.fx(effects, this, dt);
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
    this.recoil = Math.max(0, this.recoil - dt * 6);
    const r = this.recoil * this.recoil;
    for (const p of this.model.recoil) p.obj.position.x = p.base - r * 0.08;
    this.turret.position.x = this.model.turretBaseX - r * 0.015;
    this.model.update(dt, time);
    // flama dalgalanması
    this.flag.rotation.y = Math.sin(time * 9 + this.index) * 0.35 + this.antenna.a * 0.5;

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
      this.barrelMat.emissive.copy(this.barrelEmissive);
    }

    // silah göstergesi
    if (this.weapon) {
      this.indicator.visible = true;
      const col = this.weapon === 'laser' ? [6, 0.8, 1.2] : [6, 2.8, 0.6];
      this.indicator.material.color.setRGB(col[0], col[1], col[2]);
      this.indicator.position.y = 0.66 + Math.sin(time * 4) * 0.04;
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
