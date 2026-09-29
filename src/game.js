// Oyun döngüsü: raund akışı, mermiler, lazer, power-up'lar, ölüm ve skor.
import * as THREE from 'three';
import { BULLET, COLORS, DIFFICULTIES, IS_TOUCH, LASER, MATCH, PELLET, POWERUP, TANK } from './config.js';
import { Maze } from './maze.js';
import { advance, resolveCircle, segmentCircle, tracePath } from './physics.js';
import { Tank } from './tank.js';
import { CpuBrain } from './ai.js';
import { PowerUp, POWER_TYPES } from './powerups.js';
import { audio } from './audio.js';
import { t } from './i18n.js';
import { SKINS } from './skins.js';

const STEP = 1 / 120;
const vibrate = (p) => {
  if (navigator.userActivation?.hasBeenActive === false) return;
  navigator.vibrate?.(p);
};
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = ([a, b]) => a + ((Math.random() * (b - a + 1)) | 0);

export class Game {
  constructor(stage, ui, input) {
    this.stage = stage;
    this.ui = ui;
    this.input = input;
    this.scene = stage.scene;
    this.effects = stage.effects;
    this.state = 'idle';
    this.paused = false;
    this.timeScale = 1;
    this.slowT = 0;
    this.acc = 0;
    this.time = 0;
    this.pollenT = 0;

    this.tanks = [
      new Tank(0, COLORS.p1, 'Player 1', this.scene, stage.envMap),
      new Tank(1, COLORS.p2, 'Player 2', this.scene, stage.envMap),
    ];
    for (const t of this.tanks) t.root.visible = false;

    this.bullets = [];
    this.powerups = [];
    this.beams = [];
    this.bulletPool = [];
    this.bulletGeo = new THREE.SphereGeometry(1, 12, 8);
    this.bulletMats = [COLORS.p1Bullet, COLORS.p2Bullet].map(
      (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0], c[1], c[2]) }),
    );
    this.beamGeo = new THREE.BoxGeometry(1, 1, 1);

    // lazer nişan kılavuzu (her tank için)
    this.guides = this.tanks.map(() => {
      const m = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.022, 6, 4),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.25, 0.3), transparent: true, opacity: 0.8, depthWrite: false }),
        260,
      );
      m.count = 0;
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    });

    this.world = {
      maze: null,
      boxes: [],
      tanks: this.tanks,
      bullets: this.bullets,
      powerups: this.powerups,
      bulletCount: (t) => this.bullets.reduce((n, b) => n + (b.owner === t && b.kind === 'bullet' ? 1 : 0), 0),
    };
    this.brains = [null, null];
    this.lastBounceSound = 0;
  }

  // ---------- akış ----------

  // skins: [Oyuncu 1 tankı, Oyuncu 2 tankı] (yalnızca görünüm)
  start({ mode, difficulty, skins = [] }) {
    this.mode = mode; // 'cpu' | 'pvp' | 'demo'
    this.difficulty = difficulty;
    this.cfg = DIFFICULTIES[difficulty];
    this.round = 0;
    this.paused = false;
    this.muted = mode === 'demo';
    for (const t of this.tanks) t.score = 0;
    if (mode === 'demo') {
      this.brains = [new CpuBrain(this.tanks[0], DIFFICULTIES.medium.ai), new CpuBrain(this.tanks[1], DIFFICULTIES.medium.ai)];
    } else if (mode === 'cpu') {
      this.brains = [null, new CpuBrain(this.tanks[1], this.cfg.ai)];
    } else {
      this.brains = [null, null];
    }
    // Menü demosu ve CPU rakip rastgele tankla gelir: kilitli tanklar da sahnede sergilenir
    const randomSkin = () => SKINS[(Math.random() * SKINS.length) | 0].id;
    if (mode === 'demo') {
      this.tanks[0].setSkin(randomSkin());
      this.tanks[1].setSkin(randomSkin());
    } else {
      this.tanks[0].setSkin(skins[0] || 'standard');
      this.tanks[1].setSkin(mode === 'cpu' ? randomSkin() : skins[1] || 'standard');
    }
    this.relabel();
    if (mode !== 'demo') this.ui.showHUD(this);
    this.nextRound(true);
  }

  // Tank isimlerini geçerli dile göre ayarlar (dil değişince de çağrılır)
  relabel() {
    const [a, b] = this.tanks;
    if (this.mode === 'cpu') {
      a.name = t('name.you');
      b.name = t('name.cpu');
    } else if (this.mode === 'demo') {
      a.name = `${t('name.cpu')} A`;
      b.name = `${t('name.cpu')} B`;
    } else {
      a.name = t('name.p1');
      b.name = t('name.p2');
    }
  }

  // CPU modunda insan oyuncu ("Sen/You"): ikinci şahıs cümleleri için
  isYou(tank) {
    return this.mode === 'cpu' && tank.index === 0;
  }

  sfx(name) {
    if (!this.muted) audio.play(name);
  }

  nextRound(immediate = false) {
    this.clearDynamic();
    if (immediate || !this.world.maze) {
      this.buildRound();
      return;
    }
    this.state = 'transition';
    this.transitionT = 0.5;
    this.stage.startMazeOut();
  }

  buildRound() {
    this.round++;
    const portrait = this.stage.width < this.stage.height;
    let cols = randInt(this.cfg.cols);
    let rows = randInt(this.cfg.rows);
    if (portrait) [cols, rows] = [rows, cols];
    const maze = Maze.generate(cols, rows, this.cfg.loopRatio);
    this.world.maze = maze;
    this.world.boxes = maze.boxes();
    this.effects.boxes = this.world.boxes;
    this.stage.setMaze(maze);

    const spawns = maze.pickSpawns();
    const order = Math.random() < 0.5 ? [0, 1] : [1, 0];
    this.tanks.forEach((t, i) => {
      const [c, r] = spawns[order[i]];
      t.spawn(c + 0.5, r + 0.5, maze.openAngle(c, r));
      t.spawnT = -0.45 - i * 0.12;
    });
    for (const b of this.brains) b?.reset();

    this.powerT = rand(...POWERUP.firstSpawn);
    this.roundEndT = -1;
    this.state = 'countdown';
    this.countT = MATCH.countdown;
    this.lastCount = null;
    if (this.mode !== 'demo') {
      this.ui.setRound(this.round);
      this.ui.updateScores(this.tanks);
    }
  }

  clearDynamic() {
    for (const b of this.bullets) this.releaseBullet(b);
    this.bullets.length = 0;
    for (const p of this.powerups) p.dispose();
    this.powerups.length = 0;
    for (const bm of this.beams) this.disposeBeam(bm);
    this.beams.length = 0;
    for (const g of this.guides) g.count = 0;
  }

  stop() {
    this.clearDynamic();
    this.state = 'idle';
    this.effects.clearAll();
    for (const t of this.tanks) t.root.visible = false;
  }

  // ---------- kare güncelleme ----------

  update(realDt) {
    const dt = Math.min(realDt, 0.05);
    this.time += dt;

    if (this.paused) {
      this.stage.render(0, this.time);
      this.input.endFrame();
      return;
    }

    // ağır çekim
    if (this.slowT > 0) {
      this.slowT -= dt;
      this.timeScale = this.slowT > 0.35 ? 0.22 : THREE.MathUtils.lerp(1, 0.22, Math.max(0, this.slowT) / 0.35);
    } else this.timeScale = 1;
    const sdt = dt * this.timeScale;

    switch (this.state) {
      case 'transition':
        this.transitionT -= dt;
        if (this.transitionT <= 0) this.buildRound();
        break;
      case 'countdown':
        this.updateCountdown(dt);
        break;
      case 'playing':
        this.updatePlaying(sdt);
        break;
      case 'roundOver':
        this.updatePlaying(sdt, true);
        this.bannerT -= dt;
        if (this.bannerT <= 0) this.afterBanner();
        break;
      case 'matchOver':
        this.updatePlaying(sdt, true);
        break;
    }

    for (const t of this.tanks) {
      t.updateVisual(sdt, this.time);
      t.emitFx(this.effects, sdt);
    }
    for (const p of this.powerups) p.update(sdt, this.time);
    this.updateBeams(sdt);
    this.updateGuides();
    this.updateBulletVisuals(sdt);

    // ambiyans
    this.pollenT -= dt;
    if (this.pollenT <= 0 && this.world.maze) {
      this.pollenT = 0.12;
      const m = this.world.maze;
      this.effects.ash(m.cols / 2, m.rows / 2, m.cols / 2 + 2, m.rows / 2 + 2);
    }
    this.effects.update(sdt, this.time);
    this.stage.render(dt, this.time);
    if (this.mode !== 'demo') this.ui.updateStatus(this.tanks);
    this.input.endFrame();
  }

  updateCountdown(dt) {
    this.countT -= dt;
    const n = Math.ceil((this.countT / MATCH.countdown) * 3);
    if (this.mode !== 'demo' && n !== this.lastCount && n > 0) {
      this.lastCount = n;
      this.ui.bigText(String(n));
      this.sfx('tick');
    }
    if (this.countT <= 0) {
      this.state = 'playing';
      if (this.mode !== 'demo') {
        this.ui.bigText(t('go'), 'go');
        this.sfx('go');
      }
    }
  }

  gatherControls(dt) {
    const out = [];
    for (let i = 0; i < 2; i++) {
      const brain = this.brains[i];
      if (brain) {
        out.push(brain.update(dt, this.world));
        continue;
      }
      const base =
        this.mode === 'cpu'
          ? IS_TOUCH ? this.input.touchControls() : this.input.keyboard('solo')
          : this.input.keyboard(i === 0 ? 'p1' : 'p2');
      out.push(this.input.withGamepad(base, i, this.mode));
    }
    return out;
  }

  updatePlaying(dt, ending = false) {
    const controls = this.gatherControls(dt);
    // ateş isteği kare başına bir kez
    this.tanks.forEach((t, i) => {
      if (!t.alive) return;
      const c = controls[i];
      const wantFire = c.fire || (c.fireHeld && t.rapid > 0);
      if (wantFire && t.cooldown <= 0) this.tryFire(t, c.fire);
    });

    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 10) {
      this.acc -= STEP;
      steps++;
      this.tanks.forEach((t, i) => {
        if (!t.alive) return;
        t.move(STEP, controls[i], this.world.boxes);
        t.cooldown -= STEP;
        if (t.shield > 0) t.shield -= STEP;
        if (t.rapid > 0) t.rapid -= STEP;
      });
      this.separateTanks();
      this.stepBullets(STEP);
    }
    if (steps === 10) this.acc = 0;

    // toz
    for (const t of this.tanks) {
      if (!t.alive || t.speedNow < 0.4) continue;
      t.dustT -= dt;
      if (t.dustT <= 0) {
        t.dustT = 0.07;
        const bx = t.x - Math.cos(t.angle) * 0.2;
        const bz = t.z - Math.sin(t.angle) * 0.2;
        this.effects.dust(bx, bz);
      }
    }

    this.updatePowerups(dt);

    // raund sonu kontrolü
    if (!ending) {
      const alive = this.tanks.filter((t) => t.alive);
      if (alive.length <= 1 && this.roundEndT < 0) this.roundEndT = MATCH.roundEndDelay;
      if (this.roundEndT >= 0) {
        this.roundEndT -= dt;
        if (this.roundEndT <= 0) this.finishRound();
      }
    }
  }

  separateTanks() {
    const [a, b] = this.tanks;
    if (!a.alive || !b.alive) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    const min = TANK.radius * 2;
    if (d >= min || d < 1e-6) return;
    const push = (min - d) / 2;
    const nx = dx / d;
    const nz = dz / d;
    for (const [t, s] of [[a, -1], [b, 1]]) {
      const p = { x: t.x + nx * push * s, z: t.z + nz * push * s };
      resolveCircle(p, TANK.radius, this.world.boxes);
      t.x = p.x;
      t.z = p.z;
    }
  }

  finishRound() {
    const alive = this.tanks.filter((t) => t.alive);
    const winner = alive.length === 1 ? alive[0] : null;
    if (winner) winner.score++;
    this.state = 'roundOver';
    this.bannerT = MATCH.bannerTime;
    if (this.mode !== 'demo') {
      this.ui.updateScores(this.tanks);
      const winText = !winner ? t('banner.draw') : this.isYou(winner) ? t('banner.winYou') : t('banner.win', { name: winner.name });
      this.ui.banner(winText, winner ? winner.color : null);
      this.sfx('round');
    }
  }

  afterBanner() {
    const champ = this.tanks.find((t) => t.score >= MATCH.winScore);
    if (champ && this.mode !== 'demo') {
      this.state = 'matchOver';
      this.sfx('win');
      this.ui.showMatchEnd(champ, this.tanks, this.mode);
      return;
    }
    if (champ) for (const t of this.tanks) t.score = 0;
    this.nextRound();
  }

  // ---------- ateş ----------

  tryFire(tank, pressed) {
    if (tank.weapon === 'laser') {
      this.fireLaser(tank);
      tank.weapon = null;
    } else if (tank.weapon === 'shotgun') {
      this.fireShotgun(tank);
      tank.weapon = null;
    } else {
      if (this.world.bulletCount(tank) >= tank.maxBullets) {
        if (pressed) this.sfx('empty');
        return;
      }
      this.spawnBullet(tank, tank.angle, BULLET.speed, BULLET.radius, BULLET.life, 'bullet');
      this.sfx('shoot');
    }
    tank.cooldown = tank.fireDelay;
    tank.kick();
    const m = tank.muzzle(0.02);
    const c = tank.index === 0 ? COLORS.p1Bullet : COLORS.p2Bullet;
    this.effects.muzzle(m.x, BULLET.height, m.z, tank.angle, c);
    if (!this.brains[tank.index]) {
      vibrate(8);
      this.input.rumble(tank.index, this.mode, 0.1, 0.35, 70);
    }
  }

  spawnBullet(tank, angle, speed, r, life, kind) {
    const st = { x: tank.x, z: tank.z, dx: Math.cos(angle), dz: Math.sin(angle) };
    advance(st, TANK.barrelLength, r, this.world.boxes);
    const mesh = this.bulletPool.pop() || new THREE.Mesh(this.bulletGeo, this.bulletMats[0]);
    mesh.material = this.bulletMats[tank.index];
    mesh.visible = true;
    mesh.userData.r = r;
    mesh.position.set(st.x, BULLET.height, st.z);
    this.scene.add(mesh);
    const b = {
      x: st.x, z: st.z, dx: st.dx, dz: st.dz, speed, r, life, age: 0, owner: tank,
      armed: Math.hypot(st.x - tank.x, st.z - tank.z) > TANK.radius + r, kind, mesh, px: st.x, pz: st.z,
    };
    this.bullets.push(b);
    return b;
  }

  fireShotgun(tank) {
    for (let i = 0; i < PELLET.count; i++) {
      const a = tank.angle + (i / (PELLET.count - 1) - 0.5) * PELLET.spread + rand(-0.04, 0.04);
      this.spawnBullet(tank, a, PELLET.speed * rand(0.9, 1.1), PELLET.radius, PELLET.life * rand(0.85, 1.1), 'pellet');
    }
    this.effects.addShake(0.18);
    this.sfx('pellet');
  }

  fireLaser(tank) {
    const { pts, lens } = tracePath(tank.x, tank.z, tank.angle, LASER.maxLength, 0.02, this.world.boxes, LASER.maxBounces);
    let stopIdx = lens.length;
    let stopT = 1;
    let victim = null;
    let dist = 0;
    for (let i = 0; i < lens.length && !victim; i++) {
      const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3];
      let best = Infinity;
      for (const t of this.tanks) {
        if (!t.alive) continue;
        const R = TANK.radius + 0.02;
        const tt = segmentCircle(ax, az, bx, bz, t.x, t.z, R);
        if (tt < 0) continue;
        if (t === tank) continue;
        if (tt < best) {
          best = tt;
          victim = t;
        }
      }
      if (victim) {
        stopIdx = i + 1;
        stopT = best;
      }
      dist += lens[i];
    }
    // görsel
    const segs = [];
    for (let i = 0; i < stopIdx; i++) {
      const ax = pts[i * 2], az = pts[i * 2 + 1];
      let bx = pts[i * 2 + 2], bz = pts[i * 2 + 3];
      if (i === stopIdx - 1 && victim) {
        bx = ax + (bx - ax) * stopT;
        bz = az + (bz - az) * stopT;
      }
      segs.push([ax, az, bx, bz]);
      if (i > 0) this.effects.sparks(ax, BULLET.height, az, 0, 0, [3, 0.6, 1], 6);
    }
    this.addBeam(segs);
    this.sfx('laser');
    this.effects.addShake(0.15);
    if (victim) {
      if (victim.shield > 0) {
        const last = segs[segs.length - 1];
        this.effects.sparks(last[2], BULLET.height, last[3], 0, 0, [0.6, 1.9, 3], 16);
        this.sfx('shieldHit');
        victim.shield = Math.min(victim.shield, 0.4);
      } else this.killTank(victim, tank);
    }
  }

  addBeam(segs) {
    const group = new THREE.Group();
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 5.5, 6.2), transparent: true, depthWrite: false });
    const outer = new THREE.MeshBasicMaterial({
      color: new THREE.Color(5.5, 0.6, 1.5), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    for (const [ax, az, bx, bz] of segs) {
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-4) continue;
      const ang = Math.atan2(bz - az, bx - ax);
      for (const [mat, th] of [[core, 0.035], [outer, 0.1]]) {
        const m = new THREE.Mesh(this.beamGeo, mat);
        m.position.set((ax + bx) / 2, BULLET.height, (az + bz) / 2);
        m.rotation.y = -ang;
        m.scale.set(len + th, th, th);
        m.userData.th = th;
        m.userData.len = len + th;
        group.add(m);
      }
    }
    this.scene.add(group);
    this.beams.push({ group, t: 0, core, outer });
  }

  updateBeams(dt) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t += dt;
      const k = b.t / LASER.duration;
      if (k >= 1) {
        this.disposeBeam(b);
        this.beams.splice(i, 1);
        continue;
      }
      const w = k < 0.1 ? 1 + (1 - k / 0.1) * 0.8 : 1 - (k - 0.1) / 0.9;
      for (const m of b.group.children) m.scale.set(m.userData.len, m.userData.th * w, m.userData.th * w);
      b.outer.opacity = 0.8 * (1 - k);
    }
  }

  disposeBeam(b) {
    this.scene.remove(b.group);
    b.core.dispose();
    b.outer.dispose();
  }

  updateGuides() {
    const m4 = new THREE.Matrix4();
    this.tanks.forEach((t, i) => {
      const g = this.guides[i];
      if (!t.alive || t.weapon !== 'laser' || !this.world.maze) {
        g.count = 0;
        return;
      }
      const { pts, lens } = tracePath(t.x, t.z, t.angle, LASER.maxLength, 0.02, this.world.boxes, LASER.maxBounces);
      const spacing = 0.16;
      let offset = (this.time * 0.8) % spacing;
      let n = 0;
      for (let s = 0; s < lens.length && n < 260; s++) {
        const ax = pts[s * 2], az = pts[s * 2 + 1];
        const dx = (pts[s * 2 + 2] - ax) / (lens[s] || 1);
        const dz = (pts[s * 2 + 3] - az) / (lens[s] || 1);
        let d = offset;
        while (d < lens[s] && n < 260) {
          if (s > 0 || d > TANK.barrelLength) {
            m4.makeTranslation(ax + dx * d, BULLET.height, az + dz * d);
            g.setMatrixAt(n++, m4);
          }
          d += spacing;
        }
        offset = d - lens[s];
      }
      g.count = n;
      g.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- mermiler ----------

  stepBullets(dt) {
    const boxes = this.world.boxes;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.age += dt;
      b.life -= dt;
      if (b.life <= 0) {
        this.effects.sparks(b.x, BULLET.height, b.z, 0, 0, this.bulletColor(b), 4);
        this.removeBullet(i);
        continue;
      }
      b.px = b.x;
      b.pz = b.z;
      const segs = advance(b, b.speed * dt, b.r, boxes, (x, z, nx, nz) => {
        this.effects.sparks(x, BULLET.height, z, nx, nz, this.bulletColor(b), b.kind === 'pellet' ? 3 : 6);
        if (this.time - this.lastBounceSound > 0.03) {
          this.lastBounceSound = this.time;
          this.sfx('bounce');
        }
      });
      let dead = false;
      for (let s = 0; s < segs.length && !dead; s += 5) {
        const ax = segs[s], az = segs[s + 1], bx = segs[s + 2], bz = segs[s + 3];
        for (const t of this.tanks) {
          if (!t.alive) continue;
          const R = TANK.radius + b.r;
          if (t === b.owner && !b.armed) {
            if (Math.hypot(bx - t.x, bz - t.z) > R) b.armed = true;
            continue;
          }
          const shieldR = t.shield > 0 ? 0.37 + b.r : R;
          if (segmentCircle(ax, az, bx, bz, t.x, t.z, shieldR) >= 0) {
            if (t.shield > 0) {
              this.effects.sparks(b.x, BULLET.height, b.z, b.x - t.x, b.z - t.z, [0.6, 1.9, 3], 10);
              this.sfx('shieldHit');
            } else {
              this.killTank(t, b.owner);
            }
            dead = true;
            break;
          }
        }
      }
      if (dead) this.removeBullet(i);
    }
  }

  bulletColor(b) {
    const c = b.owner.index === 0 ? COLORS.p1Bullet : COLORS.p2Bullet;
    return [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5];
  }

  removeBullet(i) {
    this.releaseBullet(this.bullets[i]);
    this.bullets.splice(i, 1);
  }

  releaseBullet(b) {
    this.scene.remove(b.mesh);
    b.mesh.visible = false;
    this.bulletPool.push(b.mesh);
  }

  updateBulletVisuals(dt) {
    for (const b of this.bullets) {
      const m = b.mesh;
      m.position.set(b.x, BULLET.height, b.z);
      m.rotation.y = -Math.atan2(b.dz, b.dx);
      const pulse = 1 + Math.sin(this.time * 30 + b.age * 10) * 0.08;
      m.scale.set(b.r * 1.6 * pulse, b.r * pulse, b.r * pulse);
      // iz
      if (dt > 0) {
        const c = b.owner.index === 0 ? COLORS.p1Bullet : COLORS.p2Bullet;
        const size = b.kind === 'pellet' ? 0.06 : 0.1;
        this.effects.trail(b.x, BULLET.height, b.z, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], size);
        this.effects.trail((b.x + b.px) / 2, BULLET.height, (b.z + b.pz) / 2, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], size * 0.9);
      }
      // ömrünün sonunda yanıp söner
      m.visible = b.life > 1 || Math.sin(this.time * 40) > 0;
    }
  }

  killTank(tank, killer) {
    if (!tank.alive) return;
    tank.alive = false;
    this.effects.explosion(tank.x, tank.z, tank.color);
    this.effects.spawnDebris(tank.debrisMeshes(), tank.x, tank.z);
    tank.hide();
    this.sfx('explode');
    this.slowT = 0.9;
    if (!this.muted) {
      vibrate([30, 40, 60]);
      if (!this.brains[tank.index]) this.input.rumble(tank.index, this.mode, 1, 0.8, 450);
      if (killer !== tank && !this.brains[killer.index]) this.input.rumble(killer.index, this.mode, 0.35, 0.6, 180);
    }
    if (this.mode !== 'demo') {
      const self = killer === tank;
      let msg;
      if (self) msg = this.isYou(tank) ? t('toast.selfYou') : t('toast.self', { name: tank.name });
      else msg = this.isYou(tank) ? t('toast.killedYou', { killer: killer.name }) : t('toast.kill', { killer: killer.name, victim: tank.name });
      this.ui.toast(msg, self ? 'warn' : 'kill');
    }
  }

  // ---------- power-up ----------

  updatePowerups(dt) {
    const maze = this.world.maze;
    this.powerT -= dt;
    if (this.powerT <= 0 && this.state === 'playing') {
      this.powerT = rand(...POWERUP.interval);
      if (this.powerups.length < POWERUP.maxOnMap) {
        for (let tries = 0; tries < 30; tries++) {
          const c = (Math.random() * maze.cols) | 0;
          const r = (Math.random() * maze.rows) | 0;
          const x = c + 0.5;
          const z = r + 0.5;
          if (this.tanks.some((t) => Math.hypot(t.x - x, t.z - z) < 1.8)) continue;
          if (this.powerups.some((p) => Math.hypot(p.x - x, p.z - z) < 1)) continue;
          this.powerups.push(new PowerUp(PowerUp.randomType(), x, z, this.scene));
          break;
        }
      }
    }
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      if (p.justLanded) {
        p.justLanded = false;
        this.effects.impactDust(p.x, p.z, 0);
        this.effects.impactDust(p.x, p.z, 1);
        this.effects.addShake(0.08);
        this.sfx('drop');
      }
      if (!p.landed) continue;
      if (p.life <= 0) {
        this.effects.sparkle(p.x, 0.3, p.z, [0.8, 0.8, 0.8], 8);
        p.dispose();
        this.powerups.splice(i, 1);
        continue;
      }
      const taker = this.tanks.find((t) => t.alive && Math.hypot(t.x - p.x, t.z - p.z) < POWERUP.pickupRadius);
      if (!taker) continue;
      this.applyPowerup(taker, p.type);
      const g = POWER_TYPES[p.type].glow;
      this.effects.sparkle(p.x, 0.3, p.z, [g[0] * 0.5, g[1] * 0.5, g[2] * 0.5], 20);
      this.sfx('pickup');
      p.dispose();
      this.powerups.splice(i, 1);
    }
  }

  applyPowerup(tank, type) {
    if (type === 'laser' || type === 'shotgun') tank.weapon = type;
    else if (type === 'shield') tank.shield = POWERUP.shieldTime;
    else if (type === 'rapid') tank.rapid = POWERUP.rapidTime;
    if (this.mode !== 'demo') {
      const d = POWER_TYPES[type];
      this.ui.toast(t('toast.supply', { name: tank.name, item: t(`pw.${type}`) }), 'supply', d.color);
    }
  }
}
