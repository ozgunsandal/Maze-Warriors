// Three.js sahnesi (battle teması): renderer, post-processing (bloom + renk/vinyet/gren),
// kameralar (2D üstten / 3D açılı), harp alanı ortamı ve beton bariyer duvarlar.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WALL_H, WALL_T, IS_TOUCH } from './config.js';
import { Effects } from './effects.js';
import { mat, concreteTex, groundTex, arenaFloorTex, hazardTex, profileExtrude, studioEnvironment } from './art.js';

const rand = (a, b) => a + Math.random() * (b - a);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

// Jersey bariyer kesiti (z, y): geniş taban, daralan gövde
const JERSEY = [
  [-0.085, 0], [-0.085, 0.035], [-0.058, 0.12], [-0.045, WALL_H - 0.01], [-0.04, WALL_H],
  [0.04, WALL_H], [0.045, WALL_H - 0.01], [0.058, 0.12], [0.085, 0.035], [0.085, 0],
];
const POST = 0.17;
const BARRIER_LEN = 1 - POST * 0.55;

// Son işlem: sıcak/soğuk renk ayrımı, vinyet ve film greni
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.55 }, uGrain: { value: 0.045 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // gölgeler çelik mavisi, ışıklar sıcak turuncu
      vec3 shadowTint = vec3(0.9, 0.97, 1.06);
      vec3 lightTint = vec3(1.07, 0.99, 0.88);
      c.rgb *= mix(shadowTint, lightTint, smoothstep(0.05, 0.9, l));
      c.rgb = mix(vec3(l), c.rgb, 0.9);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.25, length(d * vec2(1.1, 1.0)));
      c.rgb *= mix(1.0, v, uVignette);
      float n = hash(vUv * 1000.0 + fract(uTime) * 91.7) - 0.5;
      c.rgb += n * uGrain * (0.3 + l);
      gl_FragColor = c;
    }
  `,
};

export class Stage {
  constructor(container) {
    this.container = container;
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const bg = new THREE.Color(0x4a3d33);
    scene.background = bg;
    scene.fog = new THREE.Fog(bg, 20, 48);
    this.scene = scene;

    this.ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    this.persp = new THREE.PerspectiveCamera(38, 1, 0.1, 150);
    this.viewMode = '3d';
    this.camBase = new THREE.Vector3();

    // alacakaranlık ışığı: alçak turuncu güneş + soğuk dolgu
    const hemi = new THREE.HemisphereLight(0xffe4c8, 0x2e2a24, 1.45);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffc68c, 3.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2;
    scene.add(sun, sun.target);
    this.sun = sun;
    const rim = new THREE.DirectionalLight(0x7f9cff, 0.55);
    scene.add(rim, rim.target);
    this.rim = rim;

    // post-processing
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: IS_TOUCH ? 2 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, this.persp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.9, 0.45, 1.9);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    this.effects = new Effects(scene);

    // Yansıma haritası: yalnızca metalik tank boyaları (altın, krom) kullanır; sahne ışığını değiştirmez
    this.envMap = studioEnvironment(renderer);

    // çöl zemini
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), mat(0xffffff, { map: groundTex(), rough: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.16;
    ground.receiveShadow = true;
    scene.add(ground);

    this.mazeGroup = new THREE.Group();
    this.envGroup = new THREE.Group();
    scene.add(this.mazeGroup, this.envGroup);

    // paylaşılan duvar parçaları
    const shared = (m) => { m.userData.shared = true; return m; };
    this.barrierGeo = shared(profileExtrude(JERSEY, BARRIER_LEN));
    this.barrierMat = mat(0xffffff, { map: concreteTex(), rough: 0.95, shared: true });
    this.postGeo = shared(new RoundedBoxGeometry(POST, WALL_H * 1.08, POST, 1, 0.015));
    this.postGeo.translate(0, (WALL_H * 1.08) / 2, 0);
    this.postMat = mat(0x6d6a62, { rough: 0.9, shared: true });
    const helix = new THREE.Curve();
    helix.getPoint = (t, out = new THREE.Vector3()) => {
      const a = t * Math.PI * 2 * 11;
      return out.set((t - 0.5) * BARRIER_LEN, Math.sin(a) * 0.04, Math.cos(a) * 0.04);
    };
    this.wireGeo = shared(new THREE.TubeGeometry(helix, 260, 0.0045, 4, false));
    this.wireGeo.translate(0, WALL_H + 0.042, 0);
    this.wireMat = mat(0x3a3a38, { metal: 0.8, rough: 0.45, shared: true });

    this.fires = [];
    this.fireT = 0;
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
    const maxD = Math.hypot(cx, cz);

    // beton platform + uyarı şeritli kenar
    const base = new THREE.Mesh(new THREE.BoxGeometry(cols + 0.7, 0.18, rows + 0.7), mat(0x4a463f, { rough: 1 }));
    base.position.set(cx, -0.09, cz);
    base.receiveShadow = true;
    base.castShadow = true;
    this.mazeGroup.add(base);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(cols + 0.3, rows + 0.3), mat(0xffffff, { map: arenaFloorTex(cols, rows), rough: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.001, cz);
    floor.receiveShadow = true;
    this.mazeGroup.add(floor);

    const stripe = 0.13;
    for (const [w, h, x, z] of [
      [cols + 0.7, stripe, cx, -0.15 - stripe / 2 + 0.01],
      [cols + 0.7, stripe, cx, rows + 0.15 + stripe / 2 - 0.01],
      [stripe, rows + 0.7, -0.15 - stripe / 2 + 0.01, cz],
      [stripe, rows + 0.7, cols + 0.15 + stripe / 2 - 0.01, cz],
    ]) {
      const vertical = w < h;
      const tex = hazardTex(Math.round((vertical ? h : w) / 0.25));
      if (vertical) tex.rotation = Math.PI / 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(0xffffff, { map: tex, rough: 0.8 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.0015, z);
      m.receiveShadow = true;
      this.mazeGroup.add(m);
    }

    // bariyerler (instanced)
    const edges = maze.edges();
    const barriers = new THREE.InstancedMesh(this.barrierGeo, this.barrierMat, edges.length);
    barriers.castShadow = barriers.receiveShadow = true;
    // çoğu çıplak beton; bir kısmı sarı boyalı ya da is/pas lekeli
    const tints = [
      [1, 1, 1], [0.94, 0.95, 0.96], [0.86, 0.87, 0.88], [1.1, 0.9, 0.45], [0.7, 0.66, 0.6],
    ];
    const col = new THREE.Color();
    this.wallData = edges.map((e, i) => {
      const t = Math.random() < 0.7 ? tints[(Math.random() * 3) | 0] : tints[3 + ((Math.random() * 2) | 0)];
      const tint = rand(0.9, 1.05);
      barriers.setColorAt(i, col.setRGB(t[0] * tint, t[1] * tint, t[2] * tint));
      return {
        x: e.x, z: e.z, rot: e.horizontal ? 0 : Math.PI / 2,
        delay: (Math.hypot(e.x - cx, e.z - cz) / maxD) * 0.6 + rand(0, 0.1),
        wire: Math.random() < 0.3, landed: false,
      };
    });
    this.barriers = barriers;
    this.mazeGroup.add(barriers);

    // köşe direkleri
    const posts = [];
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= cols; c++)
        if (maze.vertexDegree(c, r) > 0)
          posts.push({ x: c, z: r, rot: 0, delay: (Math.hypot(c - cx, r - cz) / maxD) * 0.6, landed: true });
    this.postData = posts;
    this.posts = new THREE.InstancedMesh(this.postGeo, this.postMat, Math.max(1, posts.length));
    this.posts.count = posts.length;
    this.posts.castShadow = this.posts.receiveShadow = true;
    this.mazeGroup.add(this.posts);

    // dikenli tel
    this.wireData = this.wallData.filter((d) => d.wire);
    this.wires = new THREE.InstancedMesh(this.wireGeo, this.wireMat, Math.max(1, this.wireData.length));
    this.wires.count = this.wireData.length;
    this.wires.castShadow = true;
    this.mazeGroup.add(this.wires);

    this.buildT = 0;
    this.outT = -1;
    this.updateMazeAnim(0);

    this.buildEnvironment(cols, rows);

    // alçak güneş: uzun gölgeler
    const ext = Math.max(cols, rows) / 2 + 6;
    this.sun.position.set(cx - 8, 7, cz - 5);
    this.sun.target.position.set(cx, 0, cz);
    this.rim.position.set(cx + 6, 5, cz + 6);
    this.rim.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    sc.left = -ext;
    sc.right = ext;
    sc.top = ext;
    sc.bottom = -ext;
    sc.near = 1;
    sc.far = 40;
    sc.updateProjectionMatrix();

    this.effects.clearRound();
    this.fitCameras();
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
    this.fires.length = 0;
  }

  // ---------- Harp alanı ortamı ----------

  buildEnvironment(cols, rows) {
    const s = this.envShared || (this.envShared = this.makeEnvShared());
    const cx = cols / 2;
    const cz = rows / 2;
    const placed = [];
    const outside = (x, z, pad) => x < -pad || x > cols + pad || z < -pad || z > rows + pad;
    const free = (x, z, r) => placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > p[2] + r);
    const R = Math.max(cols, rows) / 2 + 7;
    const kinds = [
      ['wreck', 0.07, 0.9], ['barrels', 0.14, 0.4], ['hedgehog', 0.14, 0.35], ['sandbags', 0.14, 0.7],
      ['tree', 0.14, 0.5], ['rock', 0.2, 0.3], ['crater', 0.17, 0.6],
    ];
    const pick = () => {
      let r = Math.random();
      for (const k of kinds) {
        if ((r -= k[1]) <= 0) return k;
      }
      return kinds[kinds.length - 1];
    };
    let attempts = 0;
    let n = 0;
    let wrecks = 0;
    while (n < 80 && attempts++ < 2500) {
      const x = cx + rand(-R - 2, R + 2);
      const z = cz + rand(-R, R);
      let [kind, , r] = pick();
      if (kind === 'wreck' && wrecks >= 3) [kind, , r] = kinds[3];
      if (!outside(x, z, 0.6 + r * 0.5)) continue;
      if (!free(x, z, r)) continue;
      placed.push([x, z, r]);
      n++;
      if (kind === 'wreck') wrecks++;
      const obj = this[`make_${kind}`](s, x, z);
      obj.traverse((o) => {
        if (o.isMesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true;
      });
      this.envGroup.add(obj);
    }
  }

  makeEnvShared() {
    const g = (x) => { x.userData.shared = true; return x; };
    return {
      box: g(new THREE.BoxGeometry(1, 1, 1)),
      cyl: g(new THREE.CylinderGeometry(0.5, 0.5, 1, 10)),
      barrel: g(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 12)),
      bag: g(new RoundedBoxGeometry(0.2, 0.07, 0.11, 2, 0.03)),
      rock: g(new THREE.DodecahedronGeometry(0.16, 0)),
      crater: g(new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2)),
      rim: g(new THREE.TorusGeometry(0.46, 0.06, 5, 20).rotateX(Math.PI / 2)),
      burnt: mat(0x2b2724, { rough: 0.9, metal: 0.3, shared: true }),
      rust: mat(0x6b3a22, { rough: 0.8, metal: 0.4, shared: true }),
      barrelMats: [0x7a2e1e, 0x4e5530, 0x3f4a55].map((c) => mat(c, { rough: 0.6, metal: 0.5, shared: true })),
      steel: mat(0x4a4a46, { rough: 0.5, metal: 0.8, shared: true }),
      sand: mat(0xa89468, { rough: 1, shared: true }),
      wood: mat(0x3b2f26, { rough: 1, shared: true }),
      stone: mat(0x7c7266, { rough: 1, flat: true, shared: true }),
      craterMat: (() => {
        const m = new THREE.MeshBasicMaterial({ map: this.craterTex(), transparent: true, depthWrite: false });
        m.userData.shared = true;
        return m;
      })(),
    };
  }

  craterTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(15,12,10,0.85)');
    gr.addColorStop(0.55, 'rgba(35,28,22,0.6)');
    gr.addColorStop(1, 'rgba(60,45,32,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  part(s, geo, material, sx, sy, sz, x, y, z) {
    const m = new THREE.Mesh(geo, material);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    return m;
  }

  make_wreck(s, x, z) {
    const g = new THREE.Group();
    g.add(this.part(s, s.box, s.burnt, 0.5, 0.14, 0.34, 0, 0.07, 0));
    g.add(this.part(s, s.box, s.steel, 0.54, 0.1, 0.1, 0, 0.05, 0.17));
    g.add(this.part(s, s.box, s.steel, 0.54, 0.1, 0.1, 0, 0.05, -0.17));
    const turret = new THREE.Group();
    turret.add(this.part(s, s.cyl, s.burnt, 0.26, 0.09, 0.26, 0, 0, 0));
    const barrel = this.part(s, s.cyl, s.rust, 0.035, 0.34, 0.035, 0.2, 0.02, 0);
    barrel.rotation.z = Math.PI / 2 - 0.35;
    turret.add(barrel);
    turret.position.set(0.12, 0.2, 0.05);
    turret.rotation.set(rand(-0.3, 0.3), rand(0, 6), rand(0.15, 0.4));
    g.add(turret);
    g.position.set(x, -0.16, z);
    g.rotation.y = rand(0, Math.PI * 2);
    g.rotation.z = rand(-0.08, 0.08);
    this.fires.push({ x, y: 0.12, z, scale: rand(0.8, 1.2) });
    return g;
  }

  make_barrels(s, x, z) {
    const g = new THREE.Group();
    const n = 1 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(s.barrel, s.barrelMats[(Math.random() * 3) | 0]);
      if (Math.random() < 0.3) {
        b.rotation.z = Math.PI / 2;
        b.position.set(rand(-0.15, 0.15), 0.07, rand(-0.15, 0.15));
      } else b.position.set(rand(-0.15, 0.15), 0.1, rand(-0.15, 0.15));
      b.rotation.y = rand(0, 3);
      g.add(b);
    }
    g.position.set(x, -0.16, z);
    if (Math.random() < 0.2) this.fires.push({ x, y: 0.1, z, scale: 0.45 });
    return g;
  }

  // tanksavar kirpisi (Çek kirpisi)
  make_hedgehog(s, x, z) {
    const g = new THREE.Group();
    for (const r of [[0, 0, Math.PI / 4], [0, Math.PI / 2, Math.PI / 4], [0, Math.PI / 4, -Math.PI / 4]]) {
      const b = this.part(s, s.box, s.steel, 0.38, 0.03, 0.03, 0, 0.12, 0);
      b.rotation.set(r[0], r[1], r[2]);
      g.add(b);
    }
    g.position.set(x, -0.16, z);
    g.rotation.y = rand(0, 3);
    g.scale.setScalar(rand(0.9, 1.3));
    return g;
  }

  make_sandbags(s, x, z) {
    const g = new THREE.Group();
    const n = 5 + ((Math.random() * 3) | 0);
    const arc = rand(0.6, 1.4);
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < n - row; i++) {
        const t = (i + row * 0.5) / (n - 1) - 0.5;
        const b = new THREE.Mesh(s.bag, s.sand);
        const a = t * arc;
        b.position.set(Math.sin(a) * 0.75, 0.035 + row * 0.065, 0.75 - Math.cos(a) * 0.75);
        b.rotation.y = -a + rand(-0.1, 0.1);
        g.add(b);
      }
    g.position.set(x, -0.16, z);
    g.rotation.y = rand(0, Math.PI * 2);
    return g;
  }

  make_tree(s, x, z) {
    const g = new THREE.Group();
    const h = rand(0.6, 1.0);
    g.add(this.part(s, s.cyl, s.wood, 0.05, h, 0.05, 0, h / 2, 0));
    for (let i = 0; i < 4; i++) {
      const len = rand(0.2, 0.38);
      const b = this.part(s, s.cyl, s.wood, 0.022, len, 0.022, 0, 0, 0);
      const pivot = new THREE.Group();
      pivot.position.y = h * rand(0.5, 0.95);
      pivot.rotation.set(0, rand(0, Math.PI * 2), rand(0.5, 1.1));
      b.position.y = len / 2;
      pivot.add(b);
      g.add(pivot);
    }
    g.position.set(x, -0.16, z);
    g.rotation.z = rand(-0.1, 0.1);
    return g;
  }

  make_rock(s, x, z) {
    const m = new THREE.Mesh(s.rock, s.stone);
    m.position.set(x, -0.1, z);
    m.scale.set(rand(0.8, 1.8), rand(0.5, 1), rand(0.8, 1.8));
    m.rotation.y = rand(0, 3);
    return m;
  }

  make_crater(s, x, z) {
    const g = new THREE.Group();
    const d = new THREE.Mesh(s.crater, s.craterMat);
    d.position.y = 0.005;
    d.userData.noShadow = true;
    d.renderOrder = 1;
    const rim = new THREE.Mesh(s.rim, s.stone);
    rim.scale.set(1, 1, 0.5);
    rim.position.y = 0.0;
    g.add(d, rim);
    g.position.set(x, -0.155, z);
    g.scale.setScalar(rand(0.6, 1.2));
    return g;
  }

  updateMazeAnim(dt) {
    if (!this.barriers) return;
    const animating = this.buildT < 1.6 || this.outT >= 0;
    if (!animating) return;
    if (this.outT >= 0) this.outT += dt;
    else this.buildT += dt;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const heightOf = (d) => {
      let k;
      if (this.outT >= 0) k = 1 - Math.min(1, Math.max(0, (this.outT - d.delay * 0.4) / 0.25));
      else k = Math.min(1, Math.max(0, (this.buildT - d.delay) / 0.3));
      // yere oturduğunda toz
      if (this.outT < 0 && k >= 1 && !d.landed) {
        d.landed = true;
        this.effects.impactDust(d.x, d.z, d.rot);
      }
      return Math.max(0.0001, this.outT >= 0 ? k * k : easeOutCubic(k));
    };
    this.wallData.forEach((d, i) => {
      const h = heightOf(d);
      d.h = h;
      q.setFromAxisAngle(up, d.rot);
      p.set(d.x, 0, d.z);
      s.set(1, h, 1);
      m.compose(p, q, s);
      this.barriers.setMatrixAt(i, m);
    });
    this.barriers.instanceMatrix.needsUpdate = true;
    this.postData.forEach((d, i) => {
      const h = heightOf(d);
      p.set(d.x, 0, d.z);
      s.set(1, h, 1);
      m.compose(p, q.identity(), s);
      this.posts.setMatrixAt(i, m);
    });
    this.posts.instanceMatrix.needsUpdate = true;
    this.wireData.forEach((d, i) => {
      q.setFromAxisAngle(up, d.rot);
      p.set(d.x, 0, d.z);
      s.set(1, d.h, 1);
      m.compose(p, q, s);
      this.wires.setMatrixAt(i, m);
    });
    this.wires.instanceMatrix.needsUpdate = true;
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

    // enkaz yangınları
    this.fireT -= dt;
    if (this.fireT <= 0) {
      this.fireT = 0.05;
      for (const f of this.fires) this.effects.fire(f.x, f.y, f.z, f.scale);
    }
    this.grade.uniforms.uTime.value = time;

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
