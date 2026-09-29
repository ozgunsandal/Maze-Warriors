// CPU'nun takılı kaldığı anları tespit eden headless simülasyon.
// Kullanım: node --no-warnings tools/stuck-sim.mjs <easy|medium|hard> <raund> [still|wander]
import * as THREE from 'three';
const root = new URL('../src/', import.meta.url).href;
const { Game } = await import(root + 'game.js');
const { DIFFICULTIES } = await import(root + 'config.js');
const { CpuBrain } = await import(root + 'ai.js');

const noop = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const effects = new Proxy({ shake: 0, boxes: [], glow: { emit() {} }, smoke: { emit() {} } }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const stage = { scene: new THREE.Scene(), effects, setMaze() {}, startMazeOut() {}, width: 1200, height: 700, render() {} };
const input = { endFrame() {}, keyboard: () => ({ mode: 'tank', forward: 0, turn: 0 }), touchControls: () => ({}), withGamepad: (b) => b, rumble() {} };

const diff = process.argv[2] || 'medium';
const rounds = +process.argv[3] || 30;
const human = process.argv[4] || 'still';
const verbose = !!process.env.DBG;

// "İnsan" temsilcisi: hareketsiz ya da rastgele dolaşan, ara sıra ateş eden
class Dummy {
  constructor(tank) { this.tank = tank; this.t = 0; this.c = { mode: 'tank', forward: 0, turn: 0, fire: false }; }
  reset() {}
  update(dt) {
    this.t -= dt;
    this.c.fire = false;
    if (human === 'wander' && this.t <= 0) {
      this.t = 0.4 + Math.random() * 1.2;
      this.c.forward = Math.random() < 0.7 ? 1 : -1;
      this.c.turn = [-1, 0, 0, 1][(Math.random() * 4) | 0];
      this.c.fire = Math.random() < 0.3;
    }
    return this.c;
  }
}

const g = new Game(stage, noop, input);
g.start({ mode: 'cpu', difficulty: diff });
g.tanks[0].shield = 0;
const cpu = g.tanks[1];
const brain = () => g.brains[1];
g.brains[0] = new Dummy(g.tanks[0]);
// insanı ölümsüz yap: CPU'nun uzun süre dolaşmasını gözlemleyelim
const origKill = g.killTank.bind(g);
g.killTank = (t, k) => { if (t === g.tanks[0]) return; origKill(t, k); };

const cpuShots = [];
const origFire = g.tryFire.bind(g);
g.tryFire = (t, p) => { if (t === g.tanks[1]) cpuShots.push(g.time); origFire(t, p); };
let silentStuck = 0;
let done = 0, lastRound = g.round, tRound = 0, stuckEvents = 0, stuckRounds = 0, stuckThisRound = false;
const hist = [];
let sampleT = 0;
const modes = [];
while (done < rounds) {
  g.update(1 / 60);
  if (g.state === 'playing') {
    tRound += 1 / 60;
    sampleT += 1 / 60;
    if (sampleT >= 0.25) {
      sampleT = 0;
      const b = brain();
      hist.push([cpu.x, cpu.z]);
      modes.push(b.evadeT > 0 ? 'E' : b.aimAngle !== null ? 'A' : 'N');
      if (hist.length > 16) { hist.shift(); modes.shift(); }
      if (hist.length === 16 && cpu.alive) {
        const mx = hist.reduce((s, p) => s + p[0], 0) / 16, mz = hist.reduce((s, p) => s + p[1], 0) / 16;
        const spread = Math.max(...hist.map((p) => Math.hypot(p[0] - mx, p[1] - mz)));
        const aimFrac = modes.filter((m) => m === 'A').length / 16;
        const enemy = g.tanks[0];
        const dEnemy = Math.hypot(enemy.x - cpu.x, enemy.z - cpu.z);
        if (spread < 0.35 && aimFrac < 0.5 && dEnemy > 1.2) {
          stuckEvents++;
          const shots = cpuShots.filter((x) => x > g.time - 4).length;
          if (shots === 0) silentStuck++;
          if (!stuckThisRound && verbose) {
            const m = g.world.maze;
            const [c, r] = m.cellOf(cpu.x, cpu.z);
            const [ec, er] = m.cellOf(enemy.x, enemy.z);
            const walls = [0, 1, 2, 3].map((d) => (m.hasWall(c, r, d) ? 'ESWN'[d] : '-')).join('');
            console.log(`STUCK t=${tRound.toFixed(1)} pos=(${cpu.x.toFixed(2)},${cpu.z.toFixed(2)}) cell=${c},${r} walls=${walls} a=${cpu.angle.toFixed(2)} modes=${modes.join('')} ctl=f${b.controls.forward},t${(+b.controls.turn).toFixed(2)} intent=f${b.intent.forward},t${(+b.intent.turn).toFixed(2)} enemyCell=${ec},${er} path=${m.path(c, r, ec, er).length} bullets=${g.world.bulletCount(cpu)} weapon=${cpu.weapon} pu=${g.powerups.length} target=${JSON.stringify(b.navTarget?.map(v=>+v.toFixed(2)))} recenter=${b.recenterT.toFixed(2)} forced=${JSON.stringify(b.forced)} hold=${b.holding}`);
          }
          stuckThisRound = true;
          hist.length = 0; modes.length = 0;
        }
      }
    }
    if (tRound > 40) cpu.alive && origKill(cpu, cpu);
  }
  if (g.round !== lastRound) {
    done++;
    if (stuckThisRound) stuckRounds++;
    stuckThisRound = false; tRound = 0; lastRound = g.round; hist.length = 0; modes.length = 0;
    g.tanks[0].score = 0; g.tanks[1].score = 0;
  }
}
console.log(`${diff}/${human}: stuckRounds=${stuckRounds}/${rounds} stuckEvents=${stuckEvents} ateşsiz=${silentStuck}`);
