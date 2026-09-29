// Rastgele maze üretimi (recursive backtracker + ekstra döngüler), BFS ve duvar segmentleri.
import { WALL_T } from './config.js';

// Yönler: 0 = Doğu (+x), 1 = Güney (+z), 2 = Batı (-x), 3 = Kuzey (-z)
const DC = [1, 0, -1, 0];
const DR = [0, 1, 0, -1];

export class Maze {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    // hWalls[r][c]: (c, r) hücresinin üst kenarındaki duvar (z = r). r ∈ [0, rows]
    this.hWalls = Array.from({ length: rows + 1 }, () => new Array(cols).fill(true));
    // vWalls[r][c]: (c, r) hücresinin sol kenarındaki duvar (x = c). c ∈ [0, cols]
    this.vWalls = Array.from({ length: rows }, () => new Array(cols + 1).fill(true));
  }

  static generate(cols, rows, loopRatio = 0.1) {
    const m = new Maze(cols, rows);
    m.carve();
    m.addLoops(loopRatio);
    return m;
  }

  inside(c, r) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }

  hasWall(c, r, dir) {
    switch (dir) {
      case 0: return this.vWalls[r][c + 1];
      case 1: return this.hWalls[r + 1][c];
      case 2: return this.vWalls[r][c];
      default: return this.hWalls[r][c];
    }
  }

  setWall(c, r, dir, v) {
    switch (dir) {
      case 0: this.vWalls[r][c + 1] = v; break;
      case 1: this.hWalls[r + 1][c] = v; break;
      case 2: this.vWalls[r][c] = v; break;
      default: this.hWalls[r][c] = v;
    }
  }

  carve() {
    const visited = new Uint8Array(this.cols * this.rows);
    const stack = [];
    const sc = (Math.random() * this.cols) | 0;
    const sr = (Math.random() * this.rows) | 0;
    visited[sr * this.cols + sc] = 1;
    stack.push([sc, sr]);
    while (stack.length) {
      const [c, r] = stack[stack.length - 1];
      const options = [];
      for (let d = 0; d < 4; d++) {
        const nc = c + DC[d];
        const nr = r + DR[d];
        if (this.inside(nc, nr) && !visited[nr * this.cols + nc]) options.push(d);
      }
      if (!options.length) {
        stack.pop();
        continue;
      }
      const d = options[(Math.random() * options.length) | 0];
      const nc = c + DC[d];
      const nr = r + DR[d];
      this.setWall(c, r, d, false);
      visited[nr * this.cols + nc] = 1;
      stack.push([nc, nr]);
    }
  }

  // Bir köşe noktasına (x=c, z=r) bağlı duvar sayısı
  vertexDegree(c, r) {
    let n = 0;
    if (c > 0 && this.hWalls[r]?.[c - 1]) n++;
    if (c < this.cols && this.hWalls[r]?.[c]) n++;
    if (r > 0 && this.vWalls[r - 1]?.[c]) n++;
    if (r < this.rows && this.vWalls[r]?.[c]) n++;
    return n;
  }

  // Kaçış yolları için iç duvarların bir kısmını kaldırır; boşlukta asılı köşe bırakmaz.
  addLoops(ratio) {
    const interior = [];
    for (let r = 1; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) if (this.hWalls[r][c]) interior.push(['h', r, c]);
    for (let r = 0; r < this.rows; r++)
      for (let c = 1; c < this.cols; c++) if (this.vWalls[r][c]) interior.push(['v', r, c]);
    shuffle(interior);
    let toRemove = Math.round(interior.length * ratio);
    for (const [t, r, c] of interior) {
      if (toRemove <= 0) break;
      // uç noktalar
      const a = t === 'h' ? [c, r] : [c, r];
      const b = t === 'h' ? [c + 1, r] : [c, r + 1];
      if (this.vertexDegree(a[0], a[1]) <= 1 || this.vertexDegree(b[0], b[1]) <= 1) continue;
      if (t === 'h') this.hWalls[r][c] = false;
      else this.vWalls[r][c] = false;
      toRemove--;
    }
  }

  openNeighbors(c, r) {
    const out = [];
    for (let d = 0; d < 4; d++) if (!this.hasWall(c, r, d)) out.push([c + DC[d], r + DR[d], d]);
    return out;
  }

  // BFS mesafeleri (hücre adımı). Ulaşılamayan = -1
  bfs(c, r) {
    const dist = new Int32Array(this.cols * this.rows).fill(-1);
    const q = [[c, r]];
    dist[r * this.cols + c] = 0;
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      const d = dist[y * this.cols + x];
      for (const [nx, ny] of this.openNeighbors(x, y)) {
        const k = ny * this.cols + nx;
        if (dist[k] < 0) {
          dist[k] = d + 1;
          q.push([nx, ny]);
        }
      }
    }
    return dist;
  }

  // (c0,r0)'dan (c1,r1)'e hücre yolu (başlangıç hariç, hedef dahil)
  path(c0, r0, c1, r1) {
    const prev = new Int32Array(this.cols * this.rows).fill(-1);
    const start = r0 * this.cols + c0;
    const goal = r1 * this.cols + c1;
    prev[start] = start;
    const q = [start];
    for (let i = 0; i < q.length; i++) {
      const k = q[i];
      if (k === goal) break;
      const x = k % this.cols;
      const y = (k / this.cols) | 0;
      for (const [nx, ny] of this.openNeighbors(x, y)) {
        const nk = ny * this.cols + nx;
        if (prev[nk] < 0) {
          prev[nk] = k;
          q.push(nk);
        }
      }
    }
    if (prev[goal] < 0) return [];
    const out = [];
    for (let k = goal; k !== start; k = prev[k]) out.push([k % this.cols, (k / this.cols) | 0]);
    return out.reverse();
  }

  // Oyuncuları birbirine yol mesafesi olarak en uzak iki hücreye yerleştirir (biraz rastgelelikle).
  pickSpawns() {
    const rc = (Math.random() * this.cols) | 0;
    const rr = (Math.random() * this.rows) | 0;
    const d0 = this.bfs(rc, rr);
    const a = this.pickFar(d0, 0.85);
    const dA = this.bfs(a[0], a[1]);
    const b = this.pickFar(dA, 0.85);
    return [a, b];
  }

  pickFar(dist, frac) {
    let max = 0;
    for (const d of dist) if (d > max) max = d;
    const candidates = [];
    for (let k = 0; k < dist.length; k++)
      if (dist[k] >= max * frac) candidates.push([k % this.cols, (k / this.cols) | 0]);
    return candidates[(Math.random() * candidates.length) | 0];
  }

  // Bir hücreden açık bir yöne bakan açı
  openAngle(c, r) {
    const opts = this.openNeighbors(c, r);
    const d = opts.length ? opts[(Math.random() * opts.length) | 0][2] : 0;
    return [0, Math.PI / 2, Math.PI, -Math.PI / 2][d];
  }

  cellOf(x, z) {
    return [
      Math.min(this.cols - 1, Math.max(0, Math.floor(x))),
      Math.min(this.rows - 1, Math.max(0, Math.floor(z))),
    ];
  }

  // Tek tek duvar kenarları (görsel için)
  edges() {
    const out = [];
    for (let r = 0; r <= this.rows; r++)
      for (let c = 0; c < this.cols; c++)
        if (this.hWalls[r][c]) out.push({ x: c + 0.5, z: r, horizontal: true });
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c <= this.cols; c++)
        if (this.vWalls[r][c]) out.push({ x: c, z: r + 0.5, horizontal: false });
    return out;
  }

  // Çarpışma için birleştirilmiş AABB kutuları
  boxes() {
    const h = WALL_T / 2;
    const out = [];
    for (let r = 0; r <= this.rows; r++) {
      let c = 0;
      while (c < this.cols) {
        if (!this.hWalls[r][c]) { c++; continue; }
        const c0 = c;
        while (c < this.cols && this.hWalls[r][c]) c++;
        out.push({ minX: c0 - h, maxX: c + h, minZ: r - h, maxZ: r + h });
      }
    }
    for (let c = 0; c <= this.cols; c++) {
      let r = 0;
      while (r < this.rows) {
        if (!this.vWalls[r][c]) { r++; continue; }
        const r0 = r;
        while (r < this.rows && this.vWalls[r][c]) r++;
        out.push({ minX: c - h, maxX: c + h, minZ: r0 - h, maxZ: r + h });
      }
    }
    return out;
  }
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
