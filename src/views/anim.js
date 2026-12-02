// Animacja 3D: miniatura maszyny w ruchu, którą możesz wziąć do ręki (grip) i obejrzeć z każdej strony.
import * as THREE from 'three';
import { View } from './base.js';
import { Panel, card, text, theme } from '../core/panel.js';
import { buildMachine } from '../models/machines.js';
import { tween, ease, animateTo } from '../core/tween.js';

const HOME = new THREE.Vector3(0, 1.12, -0.75);

export class AnimView extends View {
  constructor(app) {
    super(app);
    this.desktopFocus = { pos: new THREE.Vector3(0, 1.5, 0.45), target: new THREE.Vector3(0, 1.15, -0.75) };
  }

  build(p) {
    this.playing = true;
    this.speed = 1;
    this.time = 0;

    // platforma
    const base = new THREE.Group();
    base.position.set(0, 0, -0.75);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.0, 24), new THREE.MeshStandardMaterial({ color: 0x1b2233, metalness: 0.6, roughness: 0.4 }));
    col.position.y = 0.5;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 48), new THREE.MeshStandardMaterial({ color: 0x232c40, metalness: 0.5, roughness: 0.35 }));
    plate.position.y = 1.0;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.005, 8, 64), new THREE.MeshBasicMaterial({ color: p.color }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.011;
    base.add(col, plate, ring);
    this.root.add(base);

    this.holder = new THREE.Group();
    this.holder.position.copy(HOME);
    this.machine = buildMachine(p.model, p.color);
    this.machine.root.scale.setScalar(0.34);
    this.machine.root.position.y = -0.11;
    this.holder.add(this.machine.root);
    this.root.add(this.holder);

    this.interactive(this.holder, {
      onGrab: (e) => {
        this.grabbedBy = e.pointer;
        e.pointer.grip.attach(this.holder);
        this.drawHint();
      },
      onRelease: () => {
        this.grabbedBy = null;
        this.root.attach(this.holder);
        this.drawHint();
      },
      onDragStart: (e) => (this.rot = { dir: e.ray.direction.clone(), q: this.holder.quaternion.clone() }),
      onDrag: (e) => {
        if (!this.rot) return;
        const yaw = Math.atan2(e.ray.direction.x, -e.ray.direction.z) - Math.atan2(this.rot.dir.x, -this.rot.dir.z);
        this.holder.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw * 5)).multiply(this.rot.q);
      },
      onDragEnd: () => (this.rot = null),
      onZoom: (d) => this.holder.scale.setScalar(THREE.MathUtils.clamp(this.holder.scale.x * (1 + d), 0.3, 4)),
    });

    // panel sterowania
    const ctrl = new THREE.Group();
    ctrl.position.set(0, 0.86, -0.55);
    ctrl.rotation.x = -0.75;
    this.root.add(ctrl);
    this.playBtn = this.button({ label: 'Pauza', iconName: 'pause', w: 0.17, h: 0.065, onClick: () => this.togglePlay() });
    this.speedBtn = this.button({ label: '1×', iconName: 'speed', w: 0.13, h: 0.065, onClick: () => this.cycleSpeed() });
    const explBtn = this.button({ label: 'Rozstrzel', iconName: 'explode', w: 0.18, h: 0.065, onClick: () => this.toggleExplode() });
    const resetBtn = this.button({ label: 'Na miejsce', iconName: 'reset', w: 0.18, h: 0.065, onClick: () => this.resetPose() });
    [this.playBtn, this.speedBtn, explBtn, resetBtn].forEach((b, i, arr) => {
      const widths = arr.map((x) => x.widthM);
      const total = widths.reduce((a, c) => a + c, 0) + 0.015 * (arr.length - 1);
      let x = -total / 2;
      for (let j = 0; j < i; j++) x += widths[j] + 0.015;
      b.position.x = x + widths[i] / 2;
      ctrl.add(b);
    });

    this.hint = new Panel(0.9, 0.12, { ppm: 1100 });
    this.hint.position.set(0, 1.55, -1.05);
    this.root.add(this.hint);
    this.drawHint();
  }

  drawHint() {
    this.hint.draw((ctx, W, H) => {
      card(ctx, 3, 3, W - 6, H - 6, { r: H * 0.3 });
      const msg = this.grabbedBy ? 'Trzymasz maszynę – puść GRIP, zostanie w powietrzu' : 'GRIP (lub zaciśnięta dłoń) = weź maszynę do ręki';
      text(ctx, msg, W / 2, H / 2 + 2, { size: H * 0.28, align: 'center', color: this.grabbedBy ? theme.green : theme.muted, maxWidth: W - 40 });
    });
  }

  togglePlay() {
    this.playing = !this.playing;
    this.playBtn.userData.state.label = this.playing ? 'Pauza' : 'Start';
    this.playBtn.setIcon(this.playing ? 'pause' : 'play');
  }

  cycleSpeed() {
    const s = [0.5, 1, 2];
    this.speed = s[(s.indexOf(this.speed) + 1) % s.length];
    this.speedBtn.setLabel(`${this.speed}×`.replace('0.5', '½'));
  }

  toggleExplode() {
    const m = this.machine;
    const from = m.explode;
    tween({ from, to: from > 0.5 ? 0 : 1, duration: 0.9, easing: ease.inOutCubic, onUpdate: (v) => m.setExplode(v) });
  }

  resetPose() {
    if (this.grabbedBy) return;
    animateTo(this.holder, { position: HOME, quaternion: new THREE.Quaternion(), scale: 1, duration: 0.7 });
  }

  update(dt) {
    if (!this.machine) return;
    if (this.playing) this.time += dt * this.speed;
    this.machine.update(this.time);
    if (!this.grabbedBy && !this.rot && this.holder.position.distanceTo(HOME) < 0.01) this.holder.rotation.y += dt * 0.25;
  }

  onClose() {
    if (this.grabbedBy) {
      this.root.attach(this.holder);
      this.grabbedBy = null;
    }
  }
}
