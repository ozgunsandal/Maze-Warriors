// 2D (XZ) çarpışma yardımcıları: daire-AABB itme, genişletilmiş AABB'ye karşı ışın, sekme izi.

// Daireyi duvar kutularının dışına iter. Çarpışma olduysa true döner.
export function resolveCircle(p, r, boxes) {
  let hit = false;
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (const b of boxes) {
      if (p.x + r <= b.minX || p.x - r >= b.maxX || p.z + r <= b.minZ || p.z - r >= b.maxZ) continue;
      const cx = p.x < b.minX ? b.minX : p.x > b.maxX ? b.maxX : p.x;
      const cz = p.z < b.minZ ? b.minZ : p.z > b.maxZ ? b.maxZ : p.z;
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        const push = r - d;
        p.x += (dx / d) * push;
        p.z += (dz / d) * push;
      } else {
        // merkez kutunun içinde: en kısa eksenden çıkar
        const left = p.x - b.minX + r;
        const right = b.maxX - p.x + r;
        const top = p.z - b.minZ + r;
        const bottom = b.maxZ - p.z + r;
        const m = Math.min(left, right, top, bottom);
        if (m === left) p.x -= left;
        else if (m === right) p.x += right;
        else if (m === top) p.z -= top;
        else p.z += bottom;
      }
      moved = hit = true;
    }
    if (!moved) break;
  }
  return hit;
}

// r kadar genişletilmiş kutulara karşı ışın. { t, nx, nz } veya null.
export function raycast(ox, oz, dx, dz, maxT, r, boxes) {
  let best = maxT;
  let nx = 0;
  let nz = 0;
  let found = false;
  for (const b of boxes) {
    const minX = b.minX - r;
    const maxX = b.maxX + r;
    const minZ = b.minZ - r;
    const maxZ = b.maxZ + r;
    let txmin, txmax, tzmin, tzmax;
    if (Math.abs(dx) < 1e-12) {
      if (ox <= minX || ox >= maxX) continue;
      txmin = -Infinity;
      txmax = Infinity;
    } else {
      const inv = 1 / dx;
      const t1 = (minX - ox) * inv;
      const t2 = (maxX - ox) * inv;
      txmin = t1 < t2 ? t1 : t2;
      txmax = t1 < t2 ? t2 : t1;
    }
    if (Math.abs(dz) < 1e-12) {
      if (oz <= minZ || oz >= maxZ) continue;
      tzmin = -Infinity;
      tzmax = Infinity;
    } else {
      const inv = 1 / dz;
      const t1 = (minZ - oz) * inv;
      const t2 = (maxZ - oz) * inv;
      tzmin = t1 < t2 ? t1 : t2;
      tzmax = t1 < t2 ? t2 : t1;
    }
    const tEnter = txmin > tzmin ? txmin : tzmin;
    const tExit = txmax < tzmax ? txmax : tzmax;
    if (tExit <= 0 || tEnter > tExit || tEnter >= best || tEnter < -1e-5) continue;
    best = tEnter < 0 ? 0 : tEnter;
    found = true;
    if (txmin > tzmin) {
      nx = dx > 0 ? -1 : 1;
      nz = 0;
    } else {
      nx = 0;
      nz = dz > 0 ? -1 : 1;
    }
  }
  return found ? { t: best, nx, nz } : null;
}

// Doğru parçası (a→b) ile daire (c, R) ilk temas parametresi [0,1], yoksa -1
export function segmentCircle(ax, az, bx, bz, cx, cz, R) {
  const dx = bx - ax;
  const dz = bz - az;
  const fx = ax - cx;
  const fz = az - cz;
  const c = fx * fx + fz * fz - R * R;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return -1;
  const b = 2 * (fx * dx + fz * dz);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : -1;
}

// Bir mermiyi 'dist' kadar ilerletir (sekmelerle). Segment listesi döner.
// state: { x, z, dx, dz } (mutasyona uğrar). onBounce(x, z, nx, nz) isteğe bağlı.
export function advance(state, dist, r, boxes, onBounce, maxIter = 8) {
  const segs = [];
  let remaining = dist;
  for (let i = 0; i < maxIter && remaining > 1e-7; i++) {
    const hit = raycast(state.x, state.z, state.dx, state.dz, remaining, r, boxes);
    const ax = state.x;
    const az = state.z;
    if (hit) {
      state.x += state.dx * hit.t + hit.nx * 1e-4;
      state.z += state.dz * hit.t + hit.nz * 1e-4;
      segs.push(ax, az, state.x, state.z, hit.t);
      if (hit.nx !== 0) state.dx = -state.dx;
      if (hit.nz !== 0) state.dz = -state.dz;
      remaining -= hit.t;
      if (onBounce) onBounce(state.x, state.z, hit.nx, hit.nz);
    } else {
      state.x += state.dx * remaining;
      state.z += state.dz * remaining;
      segs.push(ax, az, state.x, state.z, remaining);
      remaining = 0;
    }
  }
  return segs;
}

// Bir atışın yolunu önceden hesaplar (AI ve lazer için). Noktalar ve zamanlar döner.
// points: [x0,z0, x1,z1, ...], lens: segment uzunlukları
export function tracePath(ox, oz, angle, length, r, boxes, maxBounces) {
  const st = { x: ox, z: oz, dx: Math.cos(angle), dz: Math.sin(angle) };
  const pts = [ox, oz];
  const lens = [];
  let remaining = length;
  let bounces = 0;
  while (remaining > 1e-6) {
    const hit = raycast(st.x, st.z, st.dx, st.dz, remaining, r, boxes);
    if (!hit) {
      st.x += st.dx * remaining;
      st.z += st.dz * remaining;
      pts.push(st.x, st.z);
      lens.push(remaining);
      break;
    }
    st.x += st.dx * hit.t + hit.nx * 1e-4;
    st.z += st.dz * hit.t + hit.nz * 1e-4;
    pts.push(st.x, st.z);
    lens.push(hit.t);
    remaining -= hit.t;
    if (hit.nx !== 0) st.dx = -st.dx;
    if (hit.nz !== 0) st.dz = -st.dz;
    bounces++;
    if (bounces > maxBounces) break;
    if (hit.t < 1e-5 && lens.length > 64) break;
  }
  return { pts, lens };
}
