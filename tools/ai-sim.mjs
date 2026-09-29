// CPU'ya karşı CPU headless simülasyonu — AI ayarı için.
// Kullanım: npm run sim -- <easy|medium|hard> <raund sayısı>   (DBG=1 / DBG2=1 ile ayrıntılı log)
import * as THREE from 'three';
const root = new URL('../src/', import.meta.url).href;
const { Game } = await import(root + 'game.js');
const { DIFFICULTIES } = await import(root + 'config.js');
const { CpuBrain } = await import(root + 'ai.js');
const noop = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}) , set:(t,k,v)=>{t[k]=v; return true;} });
const effects = new Proxy({ shake: 0, boxes: [], glow: { emit() {} }, smoke: { emit() {} } }, { get: (t, k) => (k in t ? t[k] : () => {}), set:(t,k,v)=>{t[k]=v;return true;} });
const stage = { scene: new THREE.Scene(), effects, setMaze() {}, startMazeOut() {}, width: 1200, height: 700, render() {} };
const input = { endFrame() {}, keyboard: () => ({ mode: 'tank', forward: 0, turn: 0 }), touchControls: () => ({}) };

const diff = process.argv[2] || 'medium';
const rounds = +process.argv[3] || 30;
const g = new Game(stage, noop, input);
g.start({ mode: 'demo', difficulty: diff });
g.brains = [new CpuBrain(g.tanks[0], DIFFICULTIES[diff].ai), new CpuBrain(g.tanks[1], DIFFICULTIES[diff].ai)];
const stats = { kill: 0, self: 0, draw: 0, timeout: 0, escapes: 0, tankEscapes: 0, shots: 0 };
const origKill = g.killTank.bind(g);
let roundKills = [];
g.killTank = (t, k) => { roundKills.push(t === k ? 'self' : 'kill');
  if (process.env.DBG2 && t===k) { const br=g.brains[t.index]; const b=g.bullets.filter(b=>b.owner===t).map(b=>`age=${b.age.toFixed(2)} kind=${b.kind} d=${Math.hypot(b.x-t.x,b.z-t.z).toFixed(2)}`);
    console.log('SELF', 'mode', br.evadeT>0?'EVADE':br.aimAngle!==null?'AIM':'NAV', 'ctl', br.controls.forward, br.controls.turn, 'bul', b.join(' ; '), 'weapon', t.weapon, 'v', t.speedNow.toFixed(2)); }
  origKill(t, k); };
const origFire = g.tryFire.bind(g);
g.tryFire = (...a) => { stats.shots++; origFire(...a); };
let roundTimes = [];
let done = 0, tRound = 0, lastRound = g.round;
const t0 = Date.now();
let simT = 0;
while (done < rounds) {
  g.update(1 / 60);
  simT += 1/60;
  tRound += 1 / 60;
  if (process.env.DBG && g.state==='playing' && tRound > 54 && tRound < 60 && Math.round(tRound*60) % 20 === 0) {
    const line = g.tanks.map((t,i)=>{const br=g.brains[i]; const mode = br.evadeT>0?'EVADE':br.aimAngle!==null?'AIM':'NAV'; return `${t.alive?'':'X'}(${t.x.toFixed(2)},${t.z.toFixed(2)}) a=${t.angle.toFixed(2)} v=${t.speedNow.toFixed(2)} ${mode} f=${br.controls.forward} tr=${(+br.controls.turn).toFixed(2)} w=${t.weapon}`}).join('  |  ');
    console.log(tRound.toFixed(1), line, 'bul', g.bullets.length, 'pu', g.powerups.length);
  }
  const m = g.world.maze;
  for (const b of g.bullets) if (b.x < -0.2 || b.z < -0.2 || b.x > m.cols + 0.2 || b.z > m.rows + 0.2) { stats.escapes++; b.life = 0; }
  for (const t of g.tanks) if (t.alive && (t.x < 0 || t.z < 0 || t.x > m.cols || t.z > m.rows)) stats.tankEscapes++;
  if (g.state === 'playing' && tRound > 60 && !g.__to) { g.__to=true; stats.timeout++;
    if (process.env.DBG) { const [a,b]=g.tanks; console.log('TIMEOUT', g.world.maze.cols+'x'+g.world.maze.rows, [a,b].map(t=>[t.x.toFixed(2),t.z.toFixed(2),t.angle.toFixed(2),t.speedNow.toFixed(2)].join(',')), g.brains.map(br=>JSON.stringify({aim:br.aimAngle, valid:br.shotValid, ev:br.evadeT.toFixed(2), intent:br.intent, path:br.path.length}))); }
    g.tanks.forEach(t => t.alive = false); }
  if (g.round !== lastRound) {
    done++;
    roundTimes.push(tRound);
    if (roundKills.length === 0) {} else if (roundKills.length >= 2) stats.draw++; else stats[roundKills[0]]++;
    roundKills = []; tRound = 0; lastRound = g.round; g.__to=false;
  }
}
roundTimes.sort((a,b)=>a-b);
console.log(diff, JSON.stringify(stats), 'medianRound', roundTimes[roundTimes.length>>1].toFixed(1)+'s', 'wall ms', Date.now() - t0, 'sim s', simT.toFixed(0));
