// Zırhlı savaş tankı: kamuflajlı gövde, palet, yedigen taret, namlu freni, takım flaması.
// Hareket + görsel animasyon (geri tepme, yaylanma, anten).
import * as THREE from 'three';
import { TANK, POWERUP } from './config.js';
import { resolveCircle } from './physics.js';
import { mat, camoTex, trackTex } from './art.js';

const CAMO = [
  ['#b9773f', '#8c4f28', '#d9a466', '#4a2e1c'], // Oyuncu 1: çöl kızılı
  ['#5f6b33', '#3e4623', '#838a4c', '#2a2f1a'], // Oyuncu 2: zeytin yeşili
];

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
        this.antenna = { a: 0, v: 0 };
    this.tilt = { a: 0, v: 0 };
    this.lastSpeed = 0;
    this.spawnT = 1;
    this.buildModel();
  }

  buildModel() {
    const team = new THREE.Color(this.color);
    const camo = mat(0xffffff, { map: camoTex(CAMO[this.index % 2]), rough: 0.72, metal: 0.35 });
    const steel = mat(0x2f302c, { rough: 0.45, metal: 0.75 });
    const dark = mat(0x1d1d1a, { rough: 0.8, metal: 0.4 });
    const trackMat = mat(0xffffff, { map: trackTex(), rough: 0.9, metal: 0.3 });
    const teamMat = mat(team, { rough: 0.5, metal: 0.2, emissive: team.clone().multiplyScalar(0.6) });
    this.barrelMat = mat(0x34352f, { rough: 0.4, metal: 0.8, emissive: 0x000000 });

    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);

    // yerde takım nişangahı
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
    this.ring = ring;

    // paletler + tekerlekler + yan etekler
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
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.012), camo);
      skirt.position.set(0.01, 0.065, side * 0.055);
      tr.add(skirt);
      tracks.push(tr);
    }

    // gövde: eğimli ön zırh (yan profil ekstrüzyonu)
    const shape = new THREE.Shape();
    shape.moveTo(-0.22, 0.08);
    shape.lineTo(-0.22, 0.185);
    shape.lineTo(0.09, 0.19);
    shape.lineTo(0.235, 0.125);
    shape.lineTo(0.235, 0.08);
    shape.closePath();
    const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.29, bevelEnabled: false });
    hullGeo.translate(0, 0, -0.145);
    const hull = new THREE.Mesh(hullGeo, camo);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.2), dark);
    grille.position.set(-0.15, 0.19, 0);
    hull.add(grille);
    const exGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8).rotateZ(Math.PI / 2);
    for (const z of [-0.08, 0.08]) {
      const ex = new THREE.Mesh(exGeo, steel);
      ex.position.set(-0.235, 0.15, z);
      hull.add(ex);
    }
    this.exhaust = { x: -0.26, y: 0.15 };

    // taret
    const turret = new THREE.Group();
    turret.position.set(-0.02, 0.19, 0);
    const tbody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.128, 0.085, 7), camo);
    tbody.rotation.y = Math.PI / 14;
    tbody.scale.set(1.15, 1, 1);
    tbody.position.y = 0.0425;
    turret.add(tbody);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.131, 0.131, 0.018, 7, 1, true), teamMat);
    band.rotation.y = Math.PI / 14;
    band.scale.set(1.15, 1, 1);
    band.position.y = 0.012;
    turret.add(band);
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.066, 0.1), steel);
    mantlet.position.set(0.125, 0.045, 0);
    turret.add(mantlet);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.24, 12).rotateZ(-Math.PI / 2), this.barrelMat);
    barrel.position.set(0.25, 0.048, 0);
    turret.add(barrel);
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.042, 0.058), steel);
    brake.position.set(0.385, 0.048, 0);
    turret.add(brake);
    this.barrel = barrel;
    this.barrelTip = brake;
    this.barrelBase = { barrel: 0.25, tip: 0.385 };
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.035, 10), camo);
    cupola.position.set(-0.035, 0.1, 0.045);
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.01, 10), steel);
    hatch.position.set(-0.035, 0.122, 0.045);
    hatch.rotation.x = 0.25;
    turret.add(cupola, hatch);
    // sis bombası atıcıları
    const smokeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.035, 6).rotateZ(Math.PI / 2 - 0.3);
    for (const side of [-1, 1])
      for (const k of [0, 1]) {
        const d = new THREE.Mesh(smokeGeo, dark);
        d.position.set(0.07 - k * 0.025, 0.07, side * (0.11 + k * 0.012));
        turret.add(d);
      }

    // anten + takım flaması
    const antenna = new THREE.Group();
    antenna.position.set(-0.1, 0.085, -0.06);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.32, 5), dark);
    whip.position.y = 0.16;
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.1, -0.02, 0, 0, -0.05, 0], 3));
    flagGeo.computeVertexNormals();
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshBasicMaterial({ color: team, side: THREE.DoubleSide }));
    flag.position.y = 0.31;
    antenna.add(whip, flag);
    turret.add(antenna);
    this.antennaObj = antenna;
    this.flag = flag;

    pivot.add(tracks[0], tracks[1], hull, turret);

    // tutulan silah göstergesi
    this.indicator = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.indicator.position.y = 0.66;
    this.indicator.visible = false;
    root.add(this.indicator);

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
    root.add(shield);
    this.shieldObj = shield;
    this.shieldWire = wire;

    pivot.traverse((o) => {
      if (o.isMesh && o !== flag) o.castShadow = o.receiveShadow = true;
    });

    this.root = root;
    this.pivot = pivot;
    this.turret = turret;
    this.parts = { body: hull, turret, treadL: tracks[0], treadR: tracks[1] };
    turret.userData.debrisUp = 6;
    hull.userData.debrisUp = 2.4;
    tracks[0].userData.debrisUp = 2;
    tracks[1].userData.debrisUp = 2;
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
    this.recoil = Math.max(0, this.recoil - dt * 6);
    const r = this.recoil * this.recoil;
    this.barrel.position.x = this.barrelBase.barrel - r * 0.08;
    this.barrelTip.position.x = this.barrelBase.tip - r * 0.08;
    this.turret.position.x = -0.02 - r * 0.015;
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
      this.barrelMat.emissive.setRGB(0, 0, 0);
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
