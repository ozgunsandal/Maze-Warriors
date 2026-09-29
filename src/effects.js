// Parçacıklar, şok dalgaları, ışık parlamaları, enkaz ve yanık izleri.
import * as THREE from 'three';
import { resolveCircle } from './physics.js';

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uScale;
  uniform float uPersp;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float s = aSize * uScale;
    if (uPersp > 0.5) s /= max(0.001, -mv.z);
    gl_PointSize = s;
    vAlpha = aAlpha;
    vColor = aColor;
  }
`;

const FRAG = /* glsl */ `
  uniform float uSoft;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = mix(1.0 - step(0.85, d), 1.0 - d * d, uSoft) * vAlpha;
    gl_FragColor = vec4(vColor, a);
  }
`;

class ParticleSystem {
  constructor(max, additive, soft = 1) {
    this.max = max;
    this.cursor = 0;
    const n = max;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col0 = new Float32Array(n * 3);
    this.col1 = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.size1 = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.floor = new Uint8Array(n);
    this.active = 0;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 300 }, uPersp: { value: 1 }, uSoft: { value: soft } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 20 : 10;
    this.geometry = g;
  }

  emit(o) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = o.x;
    this.pos[i3 + 1] = o.y;
    this.pos[i3 + 2] = o.z;
    this.vel[i3] = o.vx || 0;
    this.vel[i3 + 1] = o.vy || 0;
    this.vel[i3 + 2] = o.vz || 0;
    const c0 = o.color;
    const c1 = o.color1 || c0;
    this.col0[i3] = c0[0];
    this.col0[i3 + 1] = c0[1];
    this.col0[i3 + 2] = c0[2];
    this.col1[i3] = c1[0];
    this.col1[i3 + 1] = c1[1];
    this.col1[i3 + 2] = c1[2];
    this.size0[i] = o.size;
    this.size1[i] = o.size1 ?? o.size * 0.2;
    this.life[i] = this.maxLife[i] = o.life;
    this.grav[i] = o.gravity || 0;
    this.drag[i] = o.drag ?? 1.5;
    this.floor[i] = o.floor ? 1 : 0;
  }

  update(dt) {
    const { pos, vel, life, maxLife } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) {
        if (this.alpha[i] !== 0) {
          this.alpha[i] = 0;
          this.size[i] = 0;
        }
        continue;
      }
      life[i] -= dt;
      const i3 = i * 3;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      vel[i3] *= k;
      vel[i3 + 1] = vel[i3 + 1] * k - this.grav[i] * dt;
      vel[i3 + 2] *= k;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      if (this.floor[i] && pos[i3 + 1] < 0.02) {
        pos[i3 + 1] = 0.02;
        vel[i3 + 1] *= -0.4;
        vel[i3] *= 0.7;
        vel[i3 + 2] *= 0.7;
      }
      const t = 1 - Math.max(0, life[i]) / maxLife[i];
      this.size[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * t;
      this.col[i3] = this.col0[i3] + (this.col1[i3] - this.col0[i3]) * t;
      this.col[i3 + 1] = this.col0[i3 + 1] + (this.col1[i3 + 1] - this.col0[i3 + 1]) * t;
      this.col[i3 + 2] = this.col0[i3 + 2] + (this.col1[i3 + 2] - this.col0[i3 + 2]) * t;
      // hızlı giriş, yumuşak çıkış
      this.alpha[i] = Math.min(1, t * 12) * (1 - t * t);
    }
    const g = this.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
  }
}

const rand = (a, b) => a + Math.random() * (b - a);

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.glow = new ParticleSystem(2600, true, 1);
    this.smoke = new ParticleSystem(1400, false, 1);
    this.confetti = new ParticleSystem(600, false, 0);
    scene.add(this.glow.points, this.smoke.points, this.confetti.points);

    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.8, 1, 48);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffaa66, 0, 4, 1.6);
      l.position.set(0, -10, 0);
      scene.add(l);
      this.lights.push({ light: l, t: 0, dur: 1, peak: 0 });
    }

    this.debris = [];
    this.decals = [];
    this.decalGeo = new THREE.CircleGeometry(0.42, 24);
    this.decalGeo.rotateX(-Math.PI / 2);
    this.decalMat = new THREE.MeshBasicMaterial({ color: 0x3b2f2a, transparent: true, opacity: 0.35, depthWrite: false });

    this.shake = 0;
    this.boxes = [];
  }

  setCamera(camera, viewportHeight) {
    let scale, persp;
    if (camera.isPerspectiveCamera) {
      scale = viewportHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      persp = 1;
    } else {
      scale = viewportHeight / ((camera.top - camera.bottom) / camera.zoom);
      persp = 0;
    }
    for (const s of [this.glow, this.smoke, this.confetti]) {
      s.material.uniforms.uScale.value = scale;
      s.material.uniforms.uPersp.value = persp;
    }
  }

  // --- yayıcılar ---

  trail(x, y, z, color, size = 0.09) {
    this.glow.emit({
      x, y, z,
      vx: rand(-0.05, 0.05), vy: rand(0, 0.08), vz: rand(-0.05, 0.05),
      color, color1: [color[0] * 0.3, color[1] * 0.3, color[2] * 0.3],
      size, size1: 0.01, life: 0.28, drag: 2,
    });
  }

  sparks(x, y, z, nx, nz, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(nz, nx) + rand(-1.2, 1.2);
      const sp = rand(0.8, 2.6);
      this.glow.emit({
        x, y, z,
        vx: Math.cos(a) * sp, vy: rand(0.2, 1.6), vz: Math.sin(a) * sp,
        color: [4.5, 3.8, 2.4], color1: color,
        size: rand(0.04, 0.07), size1: 0.005, life: rand(0.18, 0.38), gravity: 5, drag: 3, floor: true,
      });
    }
    this.glow.emit({ x, y, z, color, size: 0.3, size1: 0.02, life: 0.12, drag: 0 });
  }

  muzzle(x, y, z, angle, color) {
    const cx = Math.cos(angle);
    const cz = Math.sin(angle);
    this.glow.emit({ x, y, z, color: [4.2, 3.4, 2.2], color1: color, size: 0.3, size1: 0.05, life: 0.1, drag: 0 });
    for (let i = 0; i < 6; i++) {
      const a = angle + rand(-0.5, 0.5);
      const sp = rand(1, 3);
      this.glow.emit({
        x, y, z, vx: Math.cos(a) * sp, vy: rand(-0.2, 0.6), vz: Math.sin(a) * sp,
        color: [4.5, 3.2, 1.6], color1: color, size: rand(0.05, 0.09), size1: 0.01, life: rand(0.1, 0.22), drag: 6,
      });
    }
    for (let i = 0; i < 3; i++) {
      this.smoke.emit({
        x: x + cx * 0.05, y, z: z + cz * 0.05,
        vx: cx * rand(0.3, 0.8) + rand(-0.2, 0.2), vy: rand(0.2, 0.5), vz: cz * rand(0.3, 0.8) + rand(-0.2, 0.2),
        color: [0.9, 0.88, 0.85], color1: [0.75, 0.73, 0.72], size: rand(0.08, 0.14), size1: 0.22, life: rand(0.35, 0.6), drag: 2.5,
      });
    }
  }

  dust(x, z) {
    this.smoke.emit({
      x: x + rand(-0.08, 0.08), y: 0.04, z: z + rand(-0.08, 0.08),
      vx: rand(-0.15, 0.15), vy: rand(0.15, 0.35), vz: rand(-0.15, 0.15),
      color: [0.93, 0.85, 0.7], color1: [0.9, 0.84, 0.74], size: rand(0.08, 0.13), size1: 0.22, life: rand(0.45, 0.7), drag: 2,
    });
  }

  pollen(cx, cz, w, h) {
    this.glow.emit({
      x: cx + rand(-w, w), y: rand(0.2, 1.2), z: cz + rand(-h, h),
      vx: rand(-0.08, 0.08), vy: rand(0.02, 0.1), vz: rand(-0.08, 0.08),
      color: [2.4, 2.2, 1.1], color1: [0.5, 0.6, 0.25], size: rand(0.03, 0.05), size1: 0.02, life: rand(3, 5), drag: 0,
    });
  }

  sparkle(x, y, z, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(0.4, 1.4);
      this.glow.emit({
        x, y, z, vx: Math.cos(a) * sp, vy: rand(0.5, 2), vz: Math.sin(a) * sp,
        color: [color[0] * 3, color[1] * 3, color[2] * 3], color1: color, size: rand(0.05, 0.1), size1: 0.01,
        life: rand(0.4, 0.8), gravity: 2, drag: 2,
      });
    }
    this.ring(x, z, color, 0.7, 0.35);
  }

  explosion(x, z, tankColor) {
    const tc = new THREE.Color(tankColor);
    const tcol = [tc.r, tc.g, tc.b];
    // ateş topu
    for (let i = 0; i < 30; i++) {
      const a = rand(0, Math.PI * 2);
      const e = rand(0.1, 1.3);
      const sp = rand(0.5, 2.6);
      this.glow.emit({
        x, y: 0.25, z,
        vx: Math.cos(a) * sp * Math.cos(e), vy: Math.sin(e) * sp + 0.4, vz: Math.sin(a) * sp * Math.cos(e),
        color: [3.2, 1.8, 0.6], color1: [0.6, 0.12, 0.03], size: rand(0.12, 0.24), size1: 0.03,
        life: rand(0.3, 0.6), drag: 3.5, gravity: -0.3,
      });
    }
    // kıvılcımlar
    for (let i = 0; i < 40; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(2, 6);
      this.glow.emit({
        x, y: 0.3, z, vx: Math.cos(a) * sp, vy: rand(1, 4.5), vz: Math.sin(a) * sp,
        color: [4, 2.8, 1.2], color1: [1.2, 0.4, 0.1], size: rand(0.035, 0.06), size1: 0.01,
        life: rand(0.5, 1.1), gravity: 9, drag: 1.2, floor: true,
      });
    }
    // duman
    for (let i = 0; i < 18; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(0.2, 0.9);
      const g = rand(0.28, 0.42);
      this.smoke.emit({
        x: x + Math.cos(a) * 0.1, y: rand(0.15, 0.4), z: z + Math.sin(a) * 0.1,
        vx: Math.cos(a) * sp, vy: rand(0.3, 0.8), vz: Math.sin(a) * sp,
        color: [g + 0.06, g + 0.03, g], color1: [0.62, 0.6, 0.6], size: rand(0.22, 0.38), size1: rand(0.5, 0.75),
        life: rand(1.0, 1.8), drag: 1.8,
      });
    }
    // cozy konfeti (tank renginde + pastel)
    const pal = [tcol, [1, 0.85, 0.4], [1, 1, 1], [0.6, 0.9, 0.7]];
    for (let i = 0; i < 60; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(1, 3.5);
      const c = pal[(Math.random() * pal.length) | 0];
      this.confetti.emit({
        x, y: 0.4, z, vx: Math.cos(a) * sp, vy: rand(2, 5), vz: Math.sin(a) * sp,
        color: c, size: rand(0.04, 0.07), size1: 0.04, life: rand(1.2, 2.2), gravity: 6, drag: 1.8, floor: true,
      });
    }
    this.ring(x, z, [1.6, 1.1, 0.6], 1.8, 0.5);
    this.ring(x, z, [tcol[0] * 1.2, tcol[1] * 1.2, tcol[2] * 1.2], 1.1, 0.7);
    this.flash(x, 0.6, z, 0xffb070, 6, 0.5);
    this.addShake(0.35);

    const decal = new THREE.Mesh(this.decalGeo, this.decalMat.clone());
    decal.position.set(x, 0.006, z);
    decal.scale.setScalar(rand(0.9, 1.2));
    decal.renderOrder = 1;
    this.scene.add(decal);
    this.decals.push(decal);
  }

  ring(x, z, color, radius, dur) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color[0], color[1], color[2]),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.set(x, 0.05, z);
    m.scale.setScalar(0.01);
    m.renderOrder = 15;
    this.scene.add(m);
    this.rings.push({ mesh: m, t: 0, dur, radius });
  }

  flash(x, y, z, color, intensity, dur) {
    const slot = this.lights.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    slot.light.position.set(x, y, z);
    slot.light.color.set(color);
    slot.t = 0;
    slot.dur = dur;
    slot.peak = intensity;
    slot.light.intensity = intensity;
  }

  addShake(v) {
    this.shake = Math.min(0.6, this.shake + v);
  }

  // Tank parçalarını fizikli enkaza dönüştürür
  spawnDebris(meshes, x, z) {
    for (const src of meshes) {
      const m = src.clone();
      const wp = new THREE.Vector3();
      const wq = new THREE.Quaternion();
      src.getWorldPosition(wp);
      src.getWorldQuaternion(wq);
      m.position.copy(wp);
      m.quaternion.copy(wq);
      m.castShadow = true;
      this.scene.add(m);
      const dx = wp.x - x;
      const dz = wp.z - z;
      const len = Math.hypot(dx, dz) || 1;
      const up = src.userData.debrisUp ?? 3;
      this.debris.push({
        mesh: m,
        vx: (dx / len) * rand(0.8, 2.2) + rand(-0.5, 0.5),
        vy: up + rand(0, 1.5),
        vz: (dz / len) * rand(0.8, 2.2) + rand(-0.5, 0.5),
        ax: rand(-10, 10), ay: rand(-10, 10), az: rand(-10, 10),
        r: 0.08,
        settled: false,
        smokeT: 0,
      });
    }
  }

  update(dt, time) {
    this.glow.update(dt);
    this.smoke.update(dt);
    this.confetti.update(dt);

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(0.05 + e * r.radius);
      r.mesh.material.opacity = 1 - k;
    }

    for (const s of this.lights) {
      if (s.t >= s.dur) {
        s.light.intensity = 0;
        continue;
      }
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.light.intensity = s.peak * (1 - k) * (1 - k);
    }

    const p = { x: 0, z: 0 };
    for (const d of this.debris) {
      if (d.settled) continue;
      d.vy -= 9.8 * dt;
      const m = d.mesh;
      m.position.x += d.vx * dt;
      m.position.y += d.vy * dt;
      m.position.z += d.vz * dt;
      p.x = m.position.x;
      p.z = m.position.z;
      if (m.position.y < 0.35 && resolveCircle(p, d.r, this.boxes)) {
        d.vx *= -0.4;
        d.vz *= -0.4;
        m.position.x = p.x;
        m.position.z = p.z;
      }
      m.rotation.x += d.ax * dt;
      m.rotation.y += d.ay * dt;
      m.rotation.z += d.az * dt;
      if (m.position.y < 0.05) {
        m.position.y = 0.05;
        if (Math.abs(d.vy) < 0.8) {
          d.vy = 0;
          d.vx *= 0.8;
          d.vz *= 0.8;
          d.ax *= 0.8;
          d.ay *= 0.8;
          d.az *= 0.8;
          if (Math.hypot(d.vx, d.vz) < 0.05) d.settled = true;
        } else {
          d.vy *= -0.45;
          d.vx *= 0.7;
          d.vz *= 0.7;
          d.ax *= 0.6;
          d.az *= 0.6;
        }
      }
      d.smokeT -= dt;
      if (d.smokeT <= 0) {
        d.smokeT = 0.06;
        this.smoke.emit({
          x: m.position.x, y: m.position.y, z: m.position.z, vy: 0.3,
          color: [0.4, 0.38, 0.36], color1: [0.75, 0.73, 0.7], size: 0.1, size1: 0.3, life: 0.8, drag: 1,
        });
      }
    }

    this.shake = Math.max(0, this.shake - dt * 1.2);
  }

  clearRound() {
    for (const d of this.debris) this.scene.remove(d.mesh);
    for (const d of this.decals) {
      this.scene.remove(d);
      d.material.dispose();
    }
    this.debris.length = 0;
    this.decals.length = 0;
  }

  clearAll() {
    this.clearRound();
    this.glow.clear();
    this.smoke.clear();
    this.confetti.clear();
  }
}
