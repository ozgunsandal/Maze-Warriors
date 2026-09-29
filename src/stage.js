// Three.js sahnesi: renderer, post-processing, kameralar (2D üstten / 3D açılı), bahçe ortamı ve çit duvarlar.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WALL_H, WALL_T, IS_TOUCH } from './config.js';
import { Effects } from './effects.js';

let gradientMap = null;
export function toonGradient() {
  if (gradientMap) return gradientMap;
  const data = new Uint8Array([150, 205, 255]);
  gradientMap = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

export function toon(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...extra });
}

const rand = (a, b) => a + Math.random() * (b - a);
const easeOutBack = (t) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export class Stage {
  constructor(container) {
    this.container = container;
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const bg = new THREE.Color(0xbfe6d2);
    scene.background = bg;
    scene.fog = new THREE.Fog(bg, 22, 60);
    this.scene = scene;

    this.ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    this.persp = new THREE.PerspectiveCamera(38, 1, 0.1, 150);
    this.viewMode = '3d';
    this.camBase = new THREE.Vector3();

    // ışıklar
    const hemi = new THREE.HemisphereLight(0xfff4e0, 0x9cc79a, 1.6);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    this.sun = sun;

    // post-processing
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: IS_TOUCH ? 2 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, this.persp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.5, 1.9);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.effects = new Effects(scene);

    // sabit zemin
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), toon(0xa9da8e));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.14;
    ground.receiveShadow = true;
    scene.add(ground);

    this.mazeGroup = new THREE.Group();
    this.envGroup = new THREE.Group();
    scene.add(this.mazeGroup, this.envGroup);

    this.hedgeGeo = new RoundedBoxGeometry(1 + WALL_T, WALL_H, WALL_T, 2, 0.05);
    this.hedgeGeo.translate(0, WALL_H / 2, 0);
    this.hedgeMat = toon(0x5fae66);
    this.hedgeMat.userData.shared = true;
    this.flowerGeo = new THREE.SphereGeometry(0.035, 8, 6);
    this.flowerMat = toon(0xffffff);
    this.flowerMat.userData.shared = true;
    this.buildT = 1;
    this.outT = -1;
    this.cols = 8;
    this.rows = 6;

    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.onResize();
  }

  // ---------- Maze görselleri ----------

  setMaze(maze) {
    this.clearMaze();
    this.cols = maze.cols;
    this.rows = maze.rows;
    const { cols, rows } = maze;
    const cx = cols / 2;
    const cz = rows / 2;

    // yükseltilmiş bahçe yatağı
    const bed = new THREE.Mesh(new THREE.BoxGeometry(cols + 0.5, 0.14, rows + 0.5), toon(0xc9976a));
    bed.position.set(cx, -0.07, cz);
    bed.receiveShadow = true;
    this.mazeGroup.add(bed);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(cols + 0.36, rows + 0.36), toon(0xffffff, { map: this.floorTexture(cols, rows) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.001, cz);
    floor.receiveShadow = true;
    this.mazeGroup.add(floor);

    // çitler (instanced)
    const edges = maze.edges();
    const hedges = new THREE.InstancedMesh(this.hedgeGeo, this.hedgeMat, edges.length);
    hedges.castShadow = true;
    hedges.receiveShadow = true;
    const maxD = Math.hypot(cx, cz);
    this.hedgeData = edges.map((e) => ({
      x: e.x,
      z: e.z,
      rot: e.horizontal ? 0 : Math.PI / 2,
      delay: (Math.hypot(e.x - cx, e.z - cz) / maxD) * 0.55 + rand(0, 0.12),
      tint: rand(0.9, 1.08),
    }));
    const col = new THREE.Color();
    this.hedgeData.forEach((d, i) => {
      col.setRGB(d.tint, d.tint, d.tint);
      hedges.setColorAt(i, col);
    });
    this.hedges = hedges;
    this.mazeGroup.add(hedges);

    // çit üstü çiçekler
    const flowers = [];
    const palette = [0xffb3c7, 0xfff0a0, 0xffffff, 0xd8b8ff, 0xffc49a];
    for (const d of this.hedgeData) {
      if (Math.random() < 0.35) {
        const n = 1 + ((Math.random() * 2) | 0);
        for (let k = 0; k < n; k++) {
          const off = rand(-0.4, 0.4);
          flowers.push({
            parent: d,
            ox: d.rot === 0 ? off : rand(-0.03, 0.03),
            oz: d.rot === 0 ? rand(-0.03, 0.03) : off,
            color: palette[(Math.random() * palette.length) | 0],
          });
        }
      }
    }
    const fm = new THREE.InstancedMesh(this.flowerGeo, this.flowerMat, Math.max(1, flowers.length));
    fm.count = flowers.length;
    flowers.forEach((f, i) => fm.setColorAt(i, col.set(f.color)));
    this.flowers = fm;
    this.flowerData = flowers;
    this.mazeGroup.add(fm);

    this.buildT = 0;
    this.outT = -1;
    this.updateMazeAnim(0);

    this.buildEnvironment(cols, rows);

    // güneş ve gölge kamerası
    const ext = Math.max(cols, rows) / 2 + 5;
    this.sun.position.set(cx - 4, 10, cz - 5);
    this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    sc.left = -ext;
    sc.right = ext;
    sc.top = ext;
    sc.bottom = -ext;
    sc.near = 1;
    sc.far = 30;
    sc.updateProjectionMatrix();

    this.effects.clearRound();
    this.fitCameras();
  }

  floorTexture(cols, rows) {
    const s = 48;
    const c = document.createElement('canvas');
    c.width = cols * s + 18;
    c.height = rows * s + 18;
    const g = c.getContext('2d');
    g.fillStyle = '#e9d3a9';
    g.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r < rows; r++)
      for (let q = 0; q < cols; q++) {
        g.fillStyle = (q + r) % 2 ? '#f6e6c6' : '#f1dcb5';
        g.fillRect(9 + q * s, 9 + r * s, s, s);
      }
    // küçük taşlar ve lekeler
    for (let i = 0; i < cols * rows * 6; i++) {
      g.fillStyle = `rgba(${150 + Math.random() * 60},${120 + Math.random() * 40},${80 + Math.random() * 30},${0.12 + Math.random() * 0.15})`;
      g.beginPath();
      g.arc(Math.random() * c.width, Math.random() * c.height, 1 + Math.random() * 2.5, 0, Math.PI * 2);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  clearMaze() {
    for (const g of [this.mazeGroup, this.envGroup]) {
      for (const ch of [...g.children]) {
        g.remove(ch);
        ch.traverse?.((o) => {
          if (!o.isMesh) return;
          if (o.isInstancedMesh) o.dispose();
          else if (!o.geometry.userData.shared) o.geometry.dispose();
          if (!o.material.userData.shared) {
            o.material.map?.dispose();
            o.material.dispose();
          }
        });
      }
    }
  }

  buildEnvironment(cols, rows) {
    const shared = this.envShared || (this.envShared = this.makeEnvShared());
    const cx = cols / 2;
    const cz = rows / 2;
    const placed = [];
    const outside = (x, z, pad) => x < -pad || x > cols + pad || z < -pad || z > rows + pad;
    const free = (x, z, r) => placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > p[2] + r);
    const R = Math.max(cols, rows) / 2 + 7;
    let attempts = 0;
    const items = [];
    while (items.length < 90 && attempts++ < 2000) {
      const x = cx + rand(-R - 2, R + 2);
      const z = cz + rand(-R, R);
      if (!outside(x, z, 0.55)) continue;
      const kind = Math.random();
      const r = kind < 0.35 ? 0.55 : kind < 0.65 ? 0.35 : 0.15;
      if (!free(x, z, r)) continue;
      placed.push([x, z, r]);
      items.push([x, z, kind]);
    }
    for (const [x, z, kind] of items) {
      if (kind < 0.35) this.envGroup.add(this.makeTree(shared, x, z));
      else if (kind < 0.65) this.envGroup.add(this.makeBush(shared, x, z));
      else if (kind < 0.8) this.envGroup.add(this.makeRock(shared, x, z));
      else this.envGroup.add(this.makeFlowerPatch(shared, x, z));
    }
  }

  makeEnvShared() {
    const mark = (g) => { g.userData.shared = true; return g; };
    const shared = {
      trunk: mark(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 7)),
      blob: mark(new THREE.IcosahedronGeometry(0.35, 1)),
      rock: mark(new THREE.DodecahedronGeometry(0.16, 0)),
      petal: mark(new THREE.SphereGeometry(0.045, 6, 5)),
      trunkMat: toon(0x9b6b4a),
      leafMats: [0x76c07a, 0x8fd08a, 0x68b377, 0xf6b8cb, 0xffd08a].map((c) => toon(c)),
      rockMat: toon(0xc6c1bb),
      petalMats: [0xffffff, 0xffb3c7, 0xfff0a0, 0xd8b8ff].map((c) => toon(c)),
    };
    for (const m of [shared.trunkMat, shared.rockMat, ...shared.leafMats, ...shared.petalMats]) m.userData.shared = true;
    return shared;
  }

  makeTree(s, x, z) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(s.trunk, s.trunkMat);
    trunk.position.y = 0.25;
    trunk.castShadow = true;
    g.add(trunk);
    const blossom = Math.random() < 0.25;
    const mat = blossom ? s.leafMats[3 + ((Math.random() * 2) | 0)] : s.leafMats[(Math.random() * 3) | 0];
    const n = 2 + ((Math.random() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(s.blob, mat);
      b.position.set(rand(-0.15, 0.15), 0.62 + i * 0.22, rand(-0.15, 0.15));
      b.scale.setScalar(rand(0.8, 1.15) * (1 - i * 0.2));
      b.rotation.set(rand(0, 3), rand(0, 3), 0);
      b.castShadow = true;
      g.add(b);
    }
    g.position.set(x, -0.14, z);
    g.scale.setScalar(rand(0.85, 1.35));
    g.userData.sway = rand(0, Math.PI * 2);
    return g;
  }

  makeBush(s, x, z) {
    const g = new THREE.Group();
    const mat = s.leafMats[(Math.random() * 3) | 0];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(s.blob, mat);
      b.position.set(rand(-0.18, 0.18), 0.12, rand(-0.18, 0.18));
      b.scale.set(rand(0.5, 0.75), rand(0.4, 0.6), rand(0.5, 0.75));
      b.castShadow = true;
      g.add(b);
    }
    g.position.set(x, -0.14, z);
    return g;
  }

  makeRock(s, x, z) {
    const m = new THREE.Mesh(s.rock, s.rockMat);
    m.position.set(x, -0.08, z);
    m.scale.set(rand(0.8, 1.6), rand(0.6, 1), rand(0.8, 1.6));
    m.rotation.y = rand(0, 3);
    m.castShadow = true;
    return m;
  }

  makeFlowerPatch(s, x, z) {
    const g = new THREE.Group();
    const mat = s.petalMats[(Math.random() * s.petalMats.length) | 0];
    const n = 3 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const f = new THREE.Mesh(s.petal, mat);
      f.position.set(rand(-0.2, 0.2), -0.1, rand(-0.2, 0.2));
      g.add(f);
    }
    g.position.set(x, 0, z);
    return g;
  }

  updateMazeAnim(dt) {
    if (!this.hedges) return;
    const animating = this.buildT < 1.4 || this.outT >= 0;
    if (!animating) return;
    if (this.outT >= 0) this.outT += dt;
    else this.buildT += dt;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const heights = [];
    this.hedgeData.forEach((d, i) => {
      let k;
      if (this.outT >= 0) k = 1 - Math.min(1, Math.max(0, (this.outT - d.delay * 0.4) / 0.25));
      else k = Math.min(1, Math.max(0, (this.buildT - d.delay) / 0.45));
      const e = this.outT >= 0 ? k * k : easeOutBack(k);
      const h = Math.max(0.0001, e);
      heights.push(h);
      q.setFromAxisAngle(up, d.rot);
      p.set(d.x, 0, d.z);
      s.set(Math.max(0.0001, 0.6 + 0.4 * Math.min(1, k * 1.5)), h, 1);
      m.compose(p, q, s);
      this.hedges.setMatrixAt(i, m);
    });
    this.hedges.instanceMatrix.needsUpdate = true;
    const hedgeIndex = new Map(this.hedgeData.map((d, i) => [d, i]));
    this.flowerData.forEach((f, i) => {
      const h = heights[hedgeIndex.get(f.parent)];
      p.set(f.parent.x + f.ox, WALL_H * h + 0.01, f.parent.z + f.oz);
      s.setScalar(Math.max(0.0001, Math.min(1, h)));
      m.compose(p, q.identity(), s);
      this.flowers.setMatrixAt(i, m);
    });
    this.flowers.instanceMatrix.needsUpdate = true;
  }

  startMazeOut() {
    this.outT = 0;
  }

  // ---------- Kameralar ----------

  setView(mode) {
    this.viewMode = mode;
    this.fitCameras();
  }

  get camera() {
    return this.viewMode === '2d' ? this.ortho : this.persp;
  }

  onResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.bloom.resolution.set((w * this.pixelRatio) / 2, (h * this.pixelRatio) / 2);
    this.fitCameras();
  }

  fitCameras() {
    const aspect = this.width / this.height;
    const cx = this.cols / 2;
    const cz = this.rows / 2;
    const touch = IS_TOUCH;
    // HUD için pay
    const margin = 0.7;
    const topPad = touch ? 0.9 : 1.1;

    // 2D: üstten ortografik
    let halfW = this.cols / 2 + margin;
    let halfH = this.rows / 2 + margin + topPad / 2;
    if (halfW / halfH > aspect) halfH = halfW / aspect;
    else halfW = halfH * aspect;
    const o = this.ortho;
    o.left = -halfW;
    o.right = halfW;
    o.top = halfH;
    o.bottom = -halfH;
    o.position.set(cx, 20, cz - topPad / 2 + 0.2);
    o.up.set(0, 0, -1);
    o.lookAt(cx, 0, cz - topPad / 2 + 0.2);
    o.updateProjectionMatrix();

    // 3D: açılı perspektif — köşeleri ekrana sığacak uzaklığı bul
    const p = this.persp;
    p.aspect = aspect;
    p.fov = aspect < 1 ? 50 : 38;
    p.updateProjectionMatrix();
    const elev = THREE.MathUtils.degToRad(aspect < 1 ? 66 : 58);
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const target = new THREE.Vector3(cx, 0, cz);
    const corners = [];
    for (const x of [-0.3, this.cols + 0.3])
      for (const z of [-0.3, this.rows + 0.3])
        for (const y of [0, WALL_H]) corners.push(new THREE.Vector3(x, y, z));
    const v = new THREE.Vector3();
    const limX = 0.94;
    const limYTop = touch ? 0.8 : 0.78;
    const limYBot = 0.92;
    let dist = 10;
    for (let iter = 0; iter < 4; iter++) {
      let lo = 1;
      let hi = 120;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        p.position.copy(target).addScaledVector(dir, mid);
        p.lookAt(target);
        p.updateMatrixWorld();
        let ok = true;
        for (const c of corners) {
          v.copy(c).project(p);
          if (Math.abs(v.x) > limX || v.y > limYTop || v.y < -limYBot) { ok = false; break; }
        }
        if (ok) hi = mid;
        else lo = mid;
      }
      dist = hi;
      p.position.copy(target).addScaledVector(dir, dist);
      p.lookAt(target);
      p.updateMatrixWorld();
      let ymin = Infinity;
      let ymax = -Infinity;
      for (const c of corners) {
        v.copy(c).project(p);
        ymin = Math.min(ymin, v.y);
        ymax = Math.max(ymax, v.y);
      }
      const want = (limYTop - limYBot) / 2;
      const mid = (ymin + ymax) / 2;
      target.z += (mid - want) * this.rows * 0.35;
    }
    this.perspTarget = target.clone();
    this.camBase.copy(p.position);
    this.orthoBase = o.position.clone();

    this.renderPass.camera = this.camera;
    this.effects.setCamera(this.camera, this.height * this.pixelRatio);
  }

  // ---------- Kare ----------

  render(dt, time) {
    this.updateMazeAnim(dt);

    // ağaç sallanması
    for (const g of this.envGroup.children) {
      if (g.userData.sway !== undefined) g.rotation.z = Math.sin(time * 0.8 + g.userData.sway) * 0.025;
    }

    const shake = this.effects.shake;
    const sx = (Math.random() - 0.5) * shake * shake * 0.9;
    const sz = (Math.random() - 0.5) * shake * shake * 0.9;
    if (this.viewMode === '2d') {
      this.ortho.position.set(this.orthoBase.x + sx, this.orthoBase.y, this.orthoBase.z + sz);
    } else {
      this.persp.position.set(this.camBase.x + sx, this.camBase.y + sz * 0.5, this.camBase.z + sz);
      this.persp.lookAt(this.perspTarget.x + sx * 0.5, 0, this.perspTarget.z + sz * 0.5);
    }
    this.composer.render(dt);
  }
}
