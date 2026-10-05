// Garaj (Hangar): tank seçimi, ödüllü reklamla kilit açma ve 3D döndürülebilir önizleme.
//
// Kilit ilerlemesi bu cihazda tutulur (store.js: localStorage; Playgama'da Bridge storage):
// izlenen her ödüllü reklam hemen kaydedilir; yarım kalan ilerleme kaybolmaz. Ödüllü reklam
// olmayan build'de / platformda (kendi sitemiz) tüm tanklar ücretsiz açıktır.
import * as THREE from 'three';
import { studioEnvironment } from './art.js';
import { SKINS, SKIN_MAP, RARITY, buildTankModel, disposeModel } from './skins.js';
import { COLORS } from './config.js';
import { ads } from './ads.js';
import { t } from './i18n.js';
import { audio } from './audio.js';
import { store } from './store.js';

const KEY = 'mw.garage';
const TEAM = [COLORS.p1, COLORS.p2];

// ---------------------------------------------------------------------------
// Kayıt
// ---------------------------------------------------------------------------

function load() {
  try {
    const d = JSON.parse(store.get(KEY) || '{}');
    return {
      progress: typeof d.progress === 'object' && d.progress ? d.progress : {},
      equipped: Array.isArray(d.equipped) ? d.equipped : ['standard', 'standard'],
    };
  } catch {
    return { progress: {}, equipped: ['standard', 'standard'] };
  }
}

export const inventory = {
  data: load(),
  freeAll: !ads.enabled, // ödüllü reklam yoksa her şey açık

  // store.init() ve ads.init() sonrasında kayıtlı ilerlemeyi yeniden okur
  reload() {
    this.data = load();
    this.freeAll = !ads.enabled || !ads.rewardedSupported;
  },

  save() {
    store.set(KEY, JSON.stringify(this.data));
  },
  cost(id) {
    return SKIN_MAP[id]?.cost ?? 0;
  },
  watched(id) {
    return Math.min(this.cost(id), this.data.progress[id] || 0);
  },
  isUnlocked(id) {
    return this.freeAll || this.watched(id) >= this.cost(id);
  },
  // bir ödüllü reklam izlendi: true → tank tamamen açıldı
  addProgress(id) {
    this.data.progress[id] = this.watched(id) + 1;
    this.save();
    return this.isUnlocked(id);
  },
  equipped(player) {
    const id = this.data.equipped[player];
    return SKIN_MAP[id] && this.isUnlocked(id) ? id : 'standard';
  },
  equip(player, id) {
    if (!this.isUnlocked(id)) return;
    this.data.equipped[player] = id;
    this.save();
  },
};

// ---------------------------------------------------------------------------
// 3D önizleme (ayrı renderer; yalnızca garaj açıkken çizer)
// ---------------------------------------------------------------------------

class Preview {
  constructor(host) {
    this.host = host;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.2;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(r.domElement);
    this.renderer = r;

    const scene = new THREE.Scene();
    this.scene = scene;
    this.envMap = studioEnvironment(r);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    this.camera.position.set(0, 0.46, 1.12);
    this.camera.lookAt(0, 0.15, 0);

    scene.add(new THREE.HemisphereLight(0xfff0e0, 0x2a2622, 1.3));
    const key = new THREE.DirectionalLight(0xffe2c0, 2.6);
    key.position.set(1.2, 2, 1.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -0.8;
    key.shadow.camera.right = key.shadow.camera.top = 0.8;
    key.shadow.bias = -0.0005;
    scene.add(key);
    this.rim = new THREE.DirectionalLight(0xffffff, 2.2);
    this.rim.position.set(-1.4, 0.9, -1.2);
    scene.add(this.rim);

    // kaide: koyu metal disk + nadirlik renginde parlayan halka
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.5, 0.06, 48),
      new THREE.MeshStandardMaterial({ color: 0x1d1c19, roughness: 0.5, metalness: 0.6, envMap: this.envMap, envMapIntensity: 0.4 }),
    );
    ped.position.y = -0.03;
    ped.receiveShadow = true;
    scene.add(ped);
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.008, 8, 64).rotateX(Math.PI / 2), this.glowMat);
    glow.position.y = 0.002;
    scene.add(glow);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.9, 48, 1, true), this.beamMat);
    beam.position.y = 0.45;
    scene.add(beam);

    this.holder = new THREE.Group();
    scene.add(this.holder);
    this.model = null;

    // döndürme: sürükle (fare/dokunmatik), bırakınca atalet, boşta kendi kendine döner
    this.yaw = -0.65; // tankın önü kameraya dönük (ön-yan görünüm)
    this.pitch = 0;
    this.vel = 0;
    this.idleT = 0;
    this.drag = null;
    const el = r.domElement;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      try { el.setPointerCapture(e.pointerId); } catch { /* */ }
      host.classList.add('grabbing');
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.yaw += dx * 0.012;
      this.pitch = Math.max(-0.35, Math.min(0.45, this.pitch + dy * 0.006));
      this.vel = dx * 0.012 * 60;
      this.idleT = 0;
    });
    const up = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.drag = null;
      host.classList.remove('grabbing');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    this.running = false;
    this.last = 0;
    this.time = 0;
    this.loop = this.loop.bind(this);
    this.thumbs = {};
  }

  resize() {
    const w = this.host.clientWidth || 300;
    const h = this.host.clientHeight || 220;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = 30;
    // dar ekranda tank sığsın diye kamera geri çekilir
    const k = Math.max(1, 1.45 / aspect);
    this.camera.position.set(0, 0.46 * k, 1.12 * k);
    this.camera.lookAt(0, 0.15, 0);
    this.camera.updateProjectionMatrix();
  }

  show(id, player) {
    if (this.model) {
      this.holder.remove(this.model.root);
      disposeModel(this.model);
    }
    this.model = buildTankModel(id, player, TEAM[player], { envMap: this.envMap });
    this.model.ring.visible = false;
    this.holder.add(this.model.root);
    const accent = new THREE.Color(SKIN_MAP[id].accent);
    this.glowMat.color.copy(accent).multiplyScalar(1.4);
    this.beamMat.color.copy(accent);
    this.rim.color.copy(accent).lerp(new THREE.Color(0xffffff), 0.35);
    this.pop = 0;
  }

  // Kart görselleri: her tanktan tek kare çekilir (bir kez)
  thumbnail(id, player) {
    const key = `${id}:${player}`;
    if (this.thumbs[key]) return this.thumbs[key];
    const prev = { model: this.model, yaw: this.yaw, pitch: this.pitch };
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.renderer.setSize(220, 150, false);
    this.camera.aspect = 220 / 150;
    this.camera.fov = 30;
    this.camera.position.set(0, 0.46, 1.12);
    this.camera.lookAt(0, 0.15, 0);
    this.camera.updateProjectionMatrix();
    this.model = null;
    this.show(id, player);
    this.holder.rotation.set(0.04, -0.65, 0);
    this.holder.scale.setScalar(1);
    this.model.update(0, 1);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.holder.remove(this.model.root);
    disposeModel(this.model);
    this.model = prev.model;
    if (this.model) this.holder.add(this.model.root);
    this.renderer.setSize(size.x, size.y, false);
    this.resize();
    this.thumbs[key] = url;
    return url;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    if (!this.drag) {
      this.idleT += dt;
      this.yaw += this.vel * dt;
      this.vel *= Math.pow(0.04, dt);
      if (this.idleT > 1.5) this.yaw += dt * 0.5 * Math.min(1, (this.idleT - 1.5) / 1.5);
      this.pitch *= Math.pow(0.3, dt);
    }
    // seçimde küçük bir "pop" animasyonu
    this.pop = Math.min(1, (this.pop ?? 1) + dt * 3);
    const s = 1 + Math.sin(this.pop * Math.PI) * 0.08;
    this.holder.scale.setScalar(s);
    this.holder.rotation.set(this.pitch, this.yaw, 0);
    this.holder.position.y = Math.sin(this.time * 1.6) * 0.008;
    this.model?.update(dt, this.time);
    this.beamMat.opacity = 0.09 + Math.sin(this.time * 2.4) * 0.04;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.loop);
  }
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const $ = (s, r = document) => r.querySelector(s);

export class Garage {
  constructor({ onClose, getMode }) {
    this.el = $('#garage');
    this.onClose = onClose;
    this.getMode = getMode;
    this.player = 0;
    this.selected = inventory.equipped(0);
    this.preview = null;
    this.busy = false;

    $('#garage-back').addEventListener('click', () => this.close());
    this.el.querySelectorAll('.garage-tab').forEach((b) =>
      b.addEventListener('click', () => {
        this.player = +b.dataset.player;
        this.selected = inventory.equipped(this.player);
        audio.play('click');
        this.render(true);
      }),
    );
    $('#garage-action').addEventListener('click', () => this.action());
    window.addEventListener('resize', () => this.isOpen && this.preview?.resize());
  }

  get isOpen() {
    return this.el.classList.contains('visible');
  }

  ensurePreview() {
    if (!this.preview) this.preview = new Preview($('#garage-view'));
    return this.preview;
  }

  open() {
    this.ensurePreview();
    this.player = 0;
    this.selected = inventory.equipped(0);
    this.el.classList.add('visible');
    this.el.classList.toggle('pvp', this.getMode() === 'pvp');
    this.render(true);
    this.preview.start();
  }

  close() {
    if (this.busy) return;
    audio.play('click');
    this.el.classList.remove('visible');
    this.preview?.stop();
    this.onClose?.();
  }

  select(id) {
    if (this.busy || id === this.selected) return;
    this.selected = id;
    audio.play('click');
    this.render(true);
  }

  // Seçili tank için ana buton: kilitliyse ödüllü reklam, açıksa kuşan
  async action() {
    const id = this.selected;
    if (this.busy) return;
    if (inventory.isUnlocked(id)) {
      if (inventory.equipped(this.player) === id) return;
      inventory.equip(this.player, id);
      audio.play('pickup');
      this.render(false);
      this.flash(t('garage.equipped'), SKIN_MAP[id].accent);
      return;
    }
    this.busy = true;
    this.el.classList.add('busy');
    audio.play('click');
    const res = await ads.showRewarded(`unlock-${id}`);
    this.busy = false;
    this.el.classList.remove('busy');
    if (res?.granted) {
      const done = inventory.addProgress(id);
      audio.play(done ? 'win' : 'pickup');
      if (done) {
        inventory.equip(this.player, id);
        this.flash(t('garage.unlocked'), SKIN_MAP[id].accent, true);
      }
      this.render(false);
    } else {
      this.message(res?.reason === 'dismissed' ? t('garage.skipped') : t('garage.noAd'));
    }
  }

  render(changedTank) {
    const id = this.selected;
    const skin = SKIN_MAP[id];
    const rarity = RARITY[skin.rarity];
    this.el.style.setProperty('--accent', skin.accent);
    this.el.style.setProperty('--rarity', rarity.color);

    // oyuncu sekmeleri
    this.el.querySelectorAll('.garage-tab').forEach((b) => {
      b.classList.toggle('active', +b.dataset.player === this.player);
      b.textContent = t('garage.player', { n: +b.dataset.player + 1 });
    });

    // bilgi alanı
    $('#garage-name').textContent = skin.name;
    $('#garage-rarity').textContent = t(`rarity.${skin.rarity}`);
    $('#garage-desc').textContent = t(`skin.${id}`);
    const unlocked = inventory.isUnlocked(id);
    const cost = inventory.cost(id);
    const watched = inventory.watched(id);
    const prog = $('#garage-progress');
    prog.hidden = unlocked || cost === 0;
    if (!prog.hidden) {
      $('#garage-progress-label').textContent = t('garage.progress', { n: watched, m: cost });
      const pips = $('#garage-pips');
      pips.innerHTML = '';
      for (let i = 0; i < cost; i++) pips.appendChild(Object.assign(document.createElement('i'), { className: i < watched ? 'on' : '' }));
    }
    const btn = $('#garage-action');
    const equipped = inventory.equipped(this.player) === id;
    btn.classList.toggle('watch', !unlocked);
    btn.classList.toggle('equipped', unlocked && equipped);
    btn.disabled = unlocked && equipped;
    btn.innerHTML = unlocked
      ? `<span>${equipped ? t('garage.equipped') : t('garage.equip')}</span>`
      : `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>${t('garage.watch')}</span><b>${watched}/${cost}</b>`;
    $('#garage-lock').hidden = unlocked;
    $('#garage-saved').hidden = inventory.freeAll;

    // kartlar
    const grid = $('#garage-grid');
    grid.innerHTML = '';
    for (const s of SKINS) {
      const card = document.createElement('button');
      card.className = `tank-card r-${s.rarity}`;
      card.style.setProperty('--accent', s.accent);
      card.style.setProperty('--rarity', RARITY[s.rarity].color);
      const open = inventory.isUnlocked(s.id);
      card.classList.toggle('selected', s.id === id);
      card.classList.toggle('locked', !open);
      const isEq = inventory.equipped(this.player) === s.id;
      let badge = '';
      if (isEq) badge = `<em class="badge eq">✓</em>`;
      else if (!open) badge = `<em class="badge lock"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>${inventory.watched(s.id)}/${s.cost}</em>`;
      else if (s.cost === 0 || inventory.freeAll) badge = '';
      card.innerHTML = `<img alt="" src="${this.preview.thumbnail(s.id, this.player)}"><span class="tc-name">${s.name}</span>${badge}`;
      card.addEventListener('click', () => this.select(s.id));
      grid.appendChild(card);
    }

    if (changedTank) this.preview.show(id, this.player);
  }

  message(text) {
    const el = $('#garage-msg');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  flash(text, color, big = false) {
    const el = $('#garage-flash');
    el.textContent = text;
    el.style.setProperty('--c', color);
    el.className = big ? 'big' : '';
    void el.offsetWidth;
    el.classList.add('show');
  }
}
