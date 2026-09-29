// CPU rakibi: mermi tahmini ile kaçınma, sekmeli atış arama, BFS ile avlanma ve power-up toplama.
import { TANK, BULLET, LASER, PELLET } from './config.js';
import { advance, raycast, resolveCircle, segmentCircle, tracePath } from './physics.js';
import { wrapAngle } from './tank.js';

const SIM_DT = 0.04;

// Kaçış planları: [süre, ileri, dönüş] parçaları
const EVADE_PLANS = [];
for (const f of [1, 0.5, 0, -1]) for (const t of [-1, 0, 1]) EVADE_PLANS.push([[99, f, t]]);
for (const t of [-1, 1]) for (const f of [1, -1]) {
  EVADE_PLANS.push([[0.2, 0, t], [99, f, 0]]);
  EVADE_PLANS.push([[0.4, 0, t], [99, f, 0]]);
  EVADE_PLANS.push([[0.2, f, t], [99, f, -t]]);
}

function simulateMove(s, forward, turn, dt, boxes) {
  s.angle += turn * TANK.turnSpeed * dt;
  const sp = forward >= 0 ? TANK.speed * forward : TANK.reverseSpeed * forward;
  s.x += Math.cos(s.angle) * sp * dt;
  s.z += Math.sin(s.angle) * sp * dt;
  resolveCircle(s, TANK.radius, boxes);
}

// Bir hedef noktaya/rakibe dönük sürüş komutu (hem gerçek sürüşte hem kaçınma simülasyonunda kullanılır)
function steerControls(x, z, angle, target, face, out) {
  const tx = target[0];
  const tz = target[1];
  const signed = wrapAngle(Math.atan2(tz - z, tx - x) - angle);
  out.turn = Math.max(-1, Math.min(1, signed * 4));
  if (face) {
    out.forward = 0;
    return out;
  }
  const dist = Math.hypot(tx - x, tz - z);
  if (dist < 0.05) {
    out.forward = 0;
    out.turn = 0;
    return out;
  }
  const diff = Math.abs(signed);
  // Dönüş doyumdayken ilerlemek hedefin etrafında yörüngeye sokar: yakındayken önce hizalan.
  const tol = dist < 0.7 ? 0.22 : 0.45;
  if (diff < tol) out.forward = Math.max(0.35, Math.min(1, dist / 0.35));
  else if (diff < 1.1 && dist > 0.9) out.forward = 0.3;
  else out.forward = 0;
  return out;
}

export class CpuBrain {
  constructor(tank, cfg) {
    this.tank = tank;
    this.cfg = cfg;
    this.thinkT = Math.random() * cfg.think;
    this.controls = { mode: 'tank', forward: 0, turn: 0, fire: false, fireHeld: false };
    this.aimAngle = null;
    this.shotValid = false;
    this.lockT = 0;
    this.path = [];
    this.evadeT = 0;
    this.evade = { forward: 0, turn: 0 };
    this.stuckT = 0;
    this.intent = { forward: 0, turn: 0 };
    this.startDelay = 0.3 + Math.random() * 0.3;
    this.aimBase = null; // hatasız nişan açısı (geçerli kaldıkça korunur)
    this.holding = false; // bilerek yerinde bekliyor
    this.progress = []; // ilerleme bekçisi örnekleri
    this.progressT = 0;
    this.recenterT = 0; // >0: önce hücre merkezine dön
    this.forced = null; // takılmadan kurtulmak için zorunlu hedef hücre
  }

  clearAim() {
    this.aimAngle = null;
    this.aimBase = null;
    this.shotValid = false;
    this.lockT = 0;
  }

  reset() {
    this.clearAim();
    this.path = [];
    this.evadeT = 0;
    this.stuckT = 0;
    this.startDelay = 0.3 + Math.random() * 0.3;
    this.progress.length = 0;
    this.recenterT = 0;
    this.forced = null;
  }

  update(dt, world) {
    const c = this.controls;
    c.fire = false;
    c.fireHeld = false;
    const me = this.tank;
    if (!me.alive) {
      c.forward = c.turn = 0;
      return c;
    }
    if (this.startDelay > 0) {
      this.startDelay -= dt;
      c.forward = c.turn = 0;
      return c;
    }

    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = this.cfg.think;
      this.think(world);
    }

    if (this.evadeT > 0) {
      this.evadeT -= dt;
      c.forward = this.evade.forward;
      c.turn = this.evade.turn;
    } else if (this.aimAngle !== null) {
      const diff = wrapAngle(this.aimAngle - me.angle);
      c.turn = Math.max(-1, Math.min(1, diff * 6));
      c.forward = 0;
      if (Math.abs(diff) < 0.035) this.lockT += dt;
    } else {
      this.applySteer();
      c.forward = this.intent.forward;
      c.turn = this.intent.turn;
    }

    // atış: hedefte kilitli ve atış hâlâ geçerli
    if (this.shotValid && this.lockT >= this.cfg.reaction && me.cooldown <= 0) {
      c.fire = true;
      c.fireHeld = true;
      this.clearAim();
      this.thinkT = Math.min(this.thinkT, 0.05);
    }

    // takılma tespiti: sürüyor ama hareket etmiyor → geri çekil, sonra hücre merkezine dön
    if (Math.abs(c.forward) > 0.5 && me.speedNow < 0.15 && this.evadeT <= 0) {
      this.stuckT += dt;
      if (this.stuckT > 0.45) {
        this.stuckT = 0;
        this.evade.forward = -1;
        this.evade.turn = Math.random() < 0.5 ? -1 : 1;
        this.evadeT = 0.3;
        this.recenterT = 1.5;
      }
    } else {
      this.stuckT = 0;
    }

    this.watchProgress(dt, world);
    return c;
  }

  // İlerleme bekçisi: gezinirken 2.5 sn boyunca yer değiştirmediyse (yerinde dönme,
  // duvara yaslanıp ileri-geri gitme) hücre merkezine dön ve rastgele açık bir komşuya git.
  watchProgress(dt, world) {
    const me = this.tank;
    this.progressT -= dt;
    if (this.progressT > 0) return;
    this.progressT = 0.5;
    const navigating = this.aimAngle === null && !this.holding;
    if (!navigating) {
      this.progress.length = 0;
      return;
    }
    this.progress.push(me.x, me.z);
    if (this.progress.length > 12) this.progress.splice(0, 2);
    if (this.progress.length < 12) return;
    let moved = 0;
    for (let i = 2; i < 12; i += 2)
      moved = Math.max(moved, Math.hypot(this.progress[i] - this.progress[0], this.progress[i + 1] - this.progress[1]));
    if (moved > 0.3) return;
    this.progress.length = 0;
    const maze = world.maze;
    const [mc, mr] = maze.cellOf(me.x, me.z);
    const opts = maze.openNeighbors(mc, mr);
    if (opts.length) {
      const [nc, nr] = opts[(Math.random() * opts.length) | 0];
      this.forced = { c: nc, r: nr, t: 2.5 };
    }
    this.recenterT = 1.5;
  }

  think(world) {
    const me = this.tank;
    const enemy = world.tanks.find((t) => t !== me);
    const boxes = world.boxes;

    const limit = Math.min(me.maxBullets, this.cfg.maxOwn + (me.rapid > 0 ? 4 : 0));
    const canFire = world.bulletCount(me) < limit || !!me.weapon;

    // 1) hedef ve navigasyon niyeti
    this.planNavigation(world, enemy);

    // 2) nişan
    if (enemy?.alive && canFire) this.planAim(world, enemy);
    else this.clearAim();

    // 3) kaçınma
    const threats = this.predictBullets(world);
    if (threats.length) {
      // mevcut plan: kaçış manevrası, yerinde nişan ya da hedefe direksiyon
      let plan;
      if (this.evadeT > 0) plan = [[99, this.evade.forward, this.evade.turn]];
      else if (this.aimAngle !== null) plan = [[99, 0, 0]];
      else {
        const target = this.steerTargetPoint();
        plan = target ? { target, face: !!this.faceTarget } : [[99, this.intent.forward, this.intent.turn]];
      }
      const tHit = this.collisionTime(plan, threats, boxes);
      if (tHit < this.cfg.dodgeHorizon && Math.random() < this.cfg.dodgeChance) {
        let best = null;
        let bestScore = -Infinity;
        for (const plan of EVADE_PLANS) {
          const t = this.collisionTime(plan, threats, boxes);
          const score = Math.min(t, 5) + (plan[0][1] !== 0 ? 0.05 : 0) + Math.random() * 0.02;
          if (score > bestScore) {
            bestScore = score;
            best = { forward: plan[0][1], turn: plan[0][2] };
          }
        }
        if (best) {
          this.evade = best;
          this.evadeT = 0.22;
          this.clearAim();
        }
      }
    }
  }

  planNavigation(world, enemy) {
    const me = this.tank;
    const maze = world.maze;
    const [mc, mr] = maze.cellOf(me.x, me.z);
    const center = [mc + 0.5, mr + 0.5];
    const dt = this.cfg.think;
    this.holding = false;
    this.navTarget = null;
    this.faceTarget = null;
    if (this.recenterT > 0) this.recenterT -= dt;

    // takılmadan kurtulma: önce hücre merkezi, sonra zorunlu komşu hücre
    if (this.forced) {
      this.forced.t -= dt;
      if (this.forced.t <= 0 || (mc === this.forced.c && mr === this.forced.r)) this.forced = null;
    }
    if (this.recenterT > 0) {
      if (Math.hypot(center[0] - me.x, center[1] - me.z) > 0.12) {
        this.steerTo(center[0], center[1]);
        return;
      }
      this.recenterT = 0;
    }
    if (this.forced) {
      this.steerTo(this.forced.c + 0.5, this.forced.r + 0.5);
      return;
    }

    // hedef: rakip ya da daha yakın bir power-up. Yol noktaları: hücre merkezleri
    let waypoints = null;
    let enemyPath = null;
    let ec = -1;
    let er = -1;
    if (enemy?.alive) {
      [ec, er] = maze.cellOf(enemy.x, enemy.z);
      enemyPath = maze.path(mc, mr, ec, er);
      waypoints = enemyPath.map(([c, r]) => [c + 0.5, r + 0.5]);
    }
    if (!me.weapon) {
      let best = null;
      for (const p of world.powerups) {
        const [pc, pr] = maze.cellOf(p.x, p.z);
        const path = maze.path(mc, mr, pc, pr);
        if (!best || path.length < best.path.length) best = { path, p };
      }
      if (best && (!enemyPath || best.path.length <= Math.max(4, enemyPath.length * 0.9))) {
        // son nokta power-up'ın kendisi (aynı hücredeyse doğrudan ona git)
        waypoints = best.path.map(([c, r]) => [c + 0.5, r + 0.5]);
        waypoints.push([best.p.x, best.p.z]);
        enemyPath = null;
      }
    }

    // rakip bitişik hücrede: geçerli atış varsa nişan zaten önceliklidir; yoksa geri geri gitmek
    // yerine rakipten uzaklaşan komşu hücreye sür (geri vites duvara sıkıştırıyordu)
    if (enemyPath && enemyPath.length <= 1 && this.cfg.selfCheck) {
      const dist = maze.bfs(ec, er);
      let away = null;
      for (const [nc, nr] of maze.openNeighbors(mc, mr)) {
        const d = dist[nr * maze.cols + nc];
        if (!away || d > away.d) away = { c: nc, r: nr, d };
      }
      if (away && away.d > dist[mr * maze.cols + mc]) waypoints = [[away.c + 0.5, away.r + 0.5]];
    }

    if (!waypoints || waypoints.length === 0) {
      // rakiple aynı hücredeyiz
      if (enemy?.alive) this.faceEnemy(enemy);
      else {
        this.intent.forward = 0;
        this.intent.turn = 0;
      }
      return;
    }

    // görüş hattı olan en uzak yol noktasına yönel; hiçbiri görünmüyorsa önce hücre merkezine dön
    // (hücre merkezinden açık komşu hücrenin merkezine giden yol her zaman serbesttir)
    let target = null;
    for (let i = Math.min(waypoints.length - 1, 3); i >= 0; i--) {
      if (this.clearLine(me.x, me.z, waypoints[i][0], waypoints[i][1], world.boxes)) {
        target = waypoints[i];
        break;
      }
    }
    if (!target) target = Math.hypot(center[0] - me.x, center[1] - me.z) > 0.12 ? center : waypoints[0];
    this.steerTo(target[0], target[1]);
  }

  clearLine(ax, az, bx, bz, boxes) {
    const dx = bx - ax;
    const dz = bz - az;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) return true;
    return !raycast(ax, az, dx / d, dz / d, d, TANK.radius * 1.05, boxes);
  }

  // Hedef noktayı kaydeder; direksiyon her karede applySteer ile güncellenir.
  steerTo(tx, tz) {
    this.navTarget = [tx, tz];
    this.faceTarget = null;
    this.applySteer();
  }

  faceEnemy(enemy) {
    this.navTarget = null;
    this.faceTarget = enemy;
    this.holding = true;
    this.applySteer();
  }

  steerTargetPoint() {
    if (this.faceTarget) return [this.faceTarget.x, this.faceTarget.z];
    return this.navTarget;
  }

  applySteer() {
    const me = this.tank;
    const target = this.steerTargetPoint();
    if (target) steerControls(me.x, me.z, me.angle, target, !!this.faceTarget, this.intent);
  }

  // Belirli bir açıyla ateş edilirse rakibe isabet eder mi?
  evalShot(angle, world, enemy) {
    const me = this.tank;
    const laser = me.weapon === 'laser';
    const shotgun = me.weapon === 'shotgun';
    const speed = shotgun ? PELLET.speed : BULLET.speed;
    const r = shotgun ? PELLET.radius : BULLET.radius;
    const length = laser ? LASER.maxLength : TANK.barrelLength + speed * (shotgun ? PELLET.life * 0.8 : this.cfg.shotTime);
    const bounces = laser ? LASER.maxBounces : this.cfg.maxBounces;
    const { pts, lens } = tracePath(me.x, me.z, angle, length, r, world.boxes, bounces);
    const hitR = TANK.radius + r - 0.03;
    const selfR = TANK.radius + r + 0.04;
    let dist = 0;
    for (let i = 0; i < lens.length; i++) {
      const ax = pts[i * 2];
      const az = pts[i * 2 + 1];
      const bx = pts[i * 2 + 2];
      const bz = pts[i * 2 + 3];
      let ex = enemy.x;
      let ez = enemy.z;
      if (this.cfg.lead && !laser) {
        const t = (dist + lens[i] * 0.5) / speed;
        ex += enemy.vx * Math.min(t, 1.2);
        ez += enemy.vz * Math.min(t, 1.2);
      }
      const te = segmentCircle(ax, az, bx, bz, ex, ez, hitR);
      const ts = this.cfg.selfCheck && !laser ? segmentCircle(ax, az, bx, bz, me.x, me.z, selfR) : -1;
      const selfBad = ts >= 0 && dist + ts * lens[i] > selfR + 0.05;
      if (te >= 0 && (!selfBad || te < ts)) return { hit: true, time: (dist + te * lens[i]) / (laser ? 100 : speed), bounces: i };
      if (selfBad) return { hit: false, self: true };
      dist += lens[i];
    }
    return { hit: false };
  }

  planAim(world, enemy) {
    const me = this.tank;
    const cfg = this.cfg;
    // shotgun sadece yakın mesafede
    if (me.weapon === 'shotgun' && Math.hypot(enemy.x - me.x, enemy.z - me.z) > 2.6) {
      this.clearAim();
      return;
    }
    // mevcut nişan hâlâ isabet ediyorsa koru (her düşünmede açı değişip kilit sıfırlanmasın)
    if (this.aimBase !== null && this.evalShot(this.aimBase, world, enemy).hit && !this.evalShot(this.aimAngle, world, enemy).self) {
      this.shotValid = true;
      return;
    }
    const direct = Math.atan2(enemy.z - me.z, enemy.x - me.x);
    const cands = [me.angle, direct, direct + 0.05, direct - 0.05];
    for (let i = 0; i < cfg.aimSamples; i++) cands.push(-Math.PI + (i / cfg.aimSamples) * Math.PI * 2 + Math.random() * 0.05);
    let best = null;
    let bestScore = Infinity;
    for (const a of cands) {
      const res = this.evalShot(a, world, enemy);
      if (!res.hit) continue;
      const turn = Math.abs(wrapAngle(a - me.angle));
      const score = turn * 0.6 + res.time * 0.25 + res.bounces * 0.15;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best === null) {
      this.clearAim();
      return;
    }
    // kasıtlı nişan hatası; hatalı açı kendimize sekecekse hatasız açıyı kullan
    let next = wrapAngle(best + cfg.aimError * (Math.random() * 2 - 1));
    if (next !== best && cfg.selfCheck && this.evalShot(next, world, enemy).self) next = best;
    if (this.aimAngle === null || Math.abs(wrapAngle(next - this.aimAngle)) > 0.08) this.lockT = 0;
    this.aimBase = best;
    this.aimAngle = next;
    this.shotValid = true;
  }

  predictBullets(world) {
    const me = this.tank;
    const out = [];
    const steps = Math.ceil(this.cfg.dodgeHorizon / SIM_DT) + 1;
    for (const b of world.bullets) {
      // kendi silahlanmamış mermim şimdilik zararsız
      if (b.owner === me && !b.armed && b.age < 0.1) continue;
      const d = Math.hypot(b.x - me.x, b.z - me.z);
      if (d > b.speed * this.cfg.dodgeHorizon + 1) continue;
      const st = { x: b.x, z: b.z, dx: b.dx, dz: b.dz };
      const samples = [];
      for (let k = 0; k < steps && k * SIM_DT < b.life; k++) {
        samples.push(st.x, st.z);
        advance(st, b.speed * SIM_DT, b.r, world.boxes);
      }
      out.push({ samples, r: b.r });
    }
    return out;
  }

  // plan: [[süre, ileri, dönüş], ...] ya da { target, face } (direksiyon politikası)
  // — ilk çarpışma zamanı (yoksa Infinity)
  collisionTime(plan, threats, boxes) {
    const steer = !Array.isArray(plan);
    const ctl = { forward: 0, turn: 0 };
    const me = this.tank;
    const s = { x: me.x, z: me.z, angle: me.angle };
    const steps = Math.ceil(this.cfg.dodgeHorizon / SIM_DT) + 1;
    let seg = 0;
    let segT = 0;
    for (let k = 0; k < steps; k++) {
      for (const th of threats) {
        const smp = th.samples;
        if (k * 2 + 3 >= smp.length) continue;
        const R = TANK.radius + th.r + 0.06;
        if (segmentCircle(smp[k * 2], smp[k * 2 + 1], smp[k * 2 + 2], smp[k * 2 + 3], s.x, s.z, R) >= 0) return k * SIM_DT;
      }
      if (steer) {
        steerControls(s.x, s.z, s.angle, plan.target, plan.face, ctl);
        simulateMove(s, ctl.forward, ctl.turn, SIM_DT, boxes);
        continue;
      }
      const p = plan[seg];
      simulateMove(s, p[1], p[2], SIM_DT, boxes);
      segT += SIM_DT;
      if (segT >= p[0] && seg < plan.length - 1) {
        seg++;
        segT = 0;
      }
    }
    return Infinity;
  }
}
