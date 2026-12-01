// Ekran główny: projekty jako obiekty 3D na postumentach.
// Klik projektu -> model wjeżdża na środek, robi się "eksplozja" (widok rozstrzelony),
// a z jego środka wylatują kafelki głównych zagadnień (pliki 3D, Gantt, zadania, animacja, dokumenty, asystent).
import * as THREE from 'three';
import { Panel, card, text, icon, progressBar, theme, makeButton } from '../core/panel.js';
import { animateTo, popIn, popOut, tween, ease } from '../core/tween.js';
import { buildMachine } from '../models/machines.js';
import { projects, TOPICS } from '../data/demo.js';
import { projectEnd, dayToDate, fmtDateLong } from '../core/schedule.js';

const HUB_R = 2.0;
const CENTER = new THREE.Vector3(0, 0, -1.6);

export class Hub {
  constructor(app) {
    this.app = app;
    this.root = new THREE.Group();
    app.root.add(this.root);
    this.nodes = [];
    this.selected = null;
    this.tileTweens = [];

    // nagłówek ekranu głównego
    this.title = new Panel(1.4, 0.2, { ppm: 1000 });
    this.title.position.set(0, 2.25, -2.3);
    this.title.rotation.x = 0.12;
    this.title.draw((ctx, W, H) => {
      text(ctx, 'Twoje projekty', W / 2, H * 0.38, { size: H * 0.36, weight: 700, align: 'center' });
      text(ctx, 'Wskaż projekt i naciśnij spust (lub zrób pinch palcami)', W / 2, H * 0.78, { size: H * 0.17, color: theme.muted, align: 'center' });
    });
    this.root.add(this.title);

    projects.forEach((p, i) => this.nodes.push(this.makeNode(p, i, projects.length)));

    // ---- elementy trybu projektu ----
    this.projectGroup = new THREE.Group();
    this.root.add(this.projectGroup);
    this.projectTitle = new Panel(1.3, 0.22, { ppm: 1000 });
    this.projectTitle.position.set(0, 2.05, -1.75);
    this.projectTitle.rotation.x = 0.15;
    this.projectTitle.visible = false;
    this.projectGroup.add(this.projectTitle);

    this.tiles = TOPICS.map((tp, i) => this.makeTile(tp, i));
    this.lines = this.tiles.map(() => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.45 }));
      l.visible = false;
      l.frustumCulled = false;
      this.projectGroup.add(l);
      return l;
    });

    this.backBtn = makeButton(app.interaction, { label: 'Wszystkie projekty', iconName: 'home', w: 0.34, h: 0.075, onClick: () => app.goHub() });
    this.backBtn.position.set(0, 0.62, -1.2);
    this.backBtn.rotation.x = -0.6;
    this.backBtn.visible = false;
    this.projectGroup.add(this.backBtn);

    this.explodeBtn = makeButton(app.interaction, { label: 'Złóż / rozłóż', iconName: 'explode', w: 0.3, h: 0.075, onClick: () => this.toggleExplode() });
    this.explodeBtn.position.set(0, 0.52, -1.08);
    this.explodeBtn.rotation.x = -0.7;
    this.explodeBtn.visible = false;
    this.projectGroup.add(this.explodeBtn);
  }

  makeNode(p, i, n) {
    const a = THREE.MathUtils.degToRad((i - (n - 1) / 2) * 42);
    const node = new THREE.Group();
    node.userData.home = { pos: new THREE.Vector3(Math.sin(a) * HUB_R, 0, -Math.cos(a) * HUB_R), rotY: -a };
    node.position.copy(node.userData.home.pos);
    node.rotation.y = -a;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.36, 0.7, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b2233, metalness: 0.6, roughness: 0.4 }),
    );
    pedestal.position.y = 0.35;
    const glow = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.008, 8, 64),
      new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.6 }),
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.y = 0.705;
    const holder = new THREE.Group();
    holder.position.y = 0.72;
    const machine = buildMachine(p.model, p.color);
    machine.root.scale.setScalar(0.5);
    holder.add(machine.root);

    const label = new Panel(0.72, 0.3, { ppm: 1100 });
    label.position.set(0, 1.5, 0);
    label.rotation.x = 0.1;

    const hitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.75, 16), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    hitbox.position.y = 0.88;

    node.add(pedestal, glow, holder, label, hitbox);
    this.root.add(node);

    const n_ = { p, node, pedestal, glow, holder, machine, label, hitbox, hover: false, spin: 0 };
    this.drawLabel(n_);
    this.app.interaction.add(node, {
      onHover: (h) => {
        n_.hover = h;
        glow.material.opacity = h ? 1 : 0.6;
        this.drawLabel(n_);
      },
      onClick: () => {
        if (this.app.state === 'hub') this.app.selectProject(p);
        else if (this.app.state === 'project' && this.selected === n_) this.toggleExplode();
      },
    });
    return n_;
  }

  drawLabel(n) {
    const { p } = n;
    const done = p.tasks.filter((t) => t.status === 'done').length;
    const k = done / p.tasks.length;
    const end = dayToDate(p.startDate, projectEnd(p.tasks));
    n.label.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 36, stroke: n.hover ? theme.strokeHi : theme.stroke, lw: n.hover ? 6 : 3 });
      ctx.fillStyle = '#' + p.color.toString(16).padStart(6, '0');
      ctx.fillRect(36, 40, 10, 66);
      text(ctx, p.code, 66, 58, { size: 40, weight: 800 });
      text(ctx, p.name.replace(p.code, '').trim(), 66, 102, { size: 30, color: theme.muted, maxWidth: W - 100 });
      text(ctx, p.client, 36, 160, { size: 26, color: theme.muted, maxWidth: W - 72 });
      progressBar(ctx, 36, 206, W - 260, 22, k, theme.green);
      text(ctx, `${Math.round(k * 100)}%`, W - 210, 218, { size: 28, weight: 700 });
      text(ctx, `do ${end.getDate()}.${String(end.getMonth() + 1).padStart(2, '0')}`, W - 36, 218, { size: 26, color: theme.muted, align: 'right' });
      text(ctx, n.hover ? 'Kliknij, aby otworzyć' : `${p.tasks.length} zadań · ${p.files.length} plików`, 36, 278, { size: 26, color: n.hover ? theme.accent : theme.muted });
    });
  }

  makeTile(tp, i) {
    const tile = new Panel(0.56, 0.19, { ppm: 1100 });
    const left = i < 3;
    const row = i % 3;
    tile.userData.target = new THREE.Vector3(left ? -0.98 : 0.98, 1.62 - row * 0.3, -1.32);
    tile.userData.rotY = left ? 0.55 : -0.55;
    tile.userData.hover = false;
    tile.userData.topic = tp;
    tile.visible = false;
    this.projectGroup.add(tile);
    this.app.interaction.add(tile, {
      onHover: (h) => {
        tile.userData.hover = h;
        this.drawTile(tile);
        if (!tile.userData._tw) tile.scale.setScalar(h ? 1.06 : 1);
      },
      onClick: () => this.app.openTopic(tp.key),
    });
    return tile;
  }

  drawTile(tile) {
    const tp = tile.userData.topic;
    const p = this.app.project;
    const hov = tile.userData.hover;
    const col = '#' + (p?.color ?? 0x4aa3ff).toString(16).padStart(6, '0');
    tile.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 34, fill: hov ? theme.cardHover : theme.bg, stroke: hov ? theme.strokeHi : theme.stroke, lw: hov ? 6 : 3 });
      ctx.beginPath();
      ctx.arc(H / 2 + 6, H / 2, H * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = hov ? col : 'rgba(255,255,255,0.06)';
      ctx.fill();
      icon(ctx, tp.icon, H / 2 + 6, H / 2, H * 0.36, hov ? '#0b1220' : col);
      text(ctx, tp.title, H + 20, H * 0.38, { size: 44, weight: 700, maxWidth: W - H - 40 });
      text(ctx, p ? tp.sub(p) : '', H + 20, H * 0.7, { size: 27, color: theme.muted, maxWidth: W - H - 40 });
    });
  }

  drawProjectTitle(p) {
    const done = p.tasks.filter((t) => t.status === 'done').length;
    this.projectTitle.draw((ctx, W, H) => {
      text(ctx, p.name, W / 2, H * 0.34, { size: H * 0.3, weight: 800, align: 'center' });
      text(ctx, `${p.client}  ·  postęp ${Math.round((done / p.tasks.length) * 100)}%`, W / 2, H * 0.74, { size: H * 0.16, color: theme.muted, align: 'center' });
    });
  }

  // ---------- przejścia ----------
  showHub() {
    this.selected = null;
    popIn(this.title, { delay: 0.1 });
    this.nodes.forEach((n, i) => {
      n.node.visible = true;
      animateTo(n.node, { position: n.node.userData.home.pos, rotationY: n.node.userData.home.rotY, scale: 1, duration: 0.8, delay: i * 0.05 });
      animateTo(n.holder, { position: new THREE.Vector3(0, 0.72, 0), scale: 1, duration: 0.8 });
      this.setExplode(n, 0, 0.6);
      popIn(n.label, { delay: 0.3 + i * 0.05 });
      if (!n.pedestal.visible) {
        popIn(n.pedestal, { delay: 0.2 });
        popIn(n.glow, { delay: 0.2 });
      }
      this.drawLabel(n);
    });
    this.hideProjectUI();
  }

  showProject(p, { fromTopic = false } = {}) {
    const n = this.nodes.find((x) => x.p === p);
    this.selected = n;
    popOut(this.title);
    this.nodes.forEach((o) => {
      if (o !== n) popOut(o.node, { duration: 0.35 });
    });
    n.node.visible = true;
    popOut(n.label, { duration: 0.2 });
    popOut(n.pedestal, { duration: 0.4 });
    popOut(n.glow, { duration: 0.3 });
    animateTo(n.node, { position: CENTER, rotationY: 0, scale: 1, duration: fromTopic ? 0.5 : 0.9 });
    animateTo(n.holder, { position: new THREE.Vector3(0, 0.86, 0), scale: 1.5, duration: fromTopic ? 0.5 : 0.9 });
    this.setExplode(n, 1, 1.1, fromTopic ? 0.1 : 0.55);

    this.drawProjectTitle(p);
    popIn(this.projectTitle, { delay: 0.4 });
    const origin = new THREE.Vector3(0, 1.2, -1.6);
    this.tiles.forEach((tile, i) => {
      this.drawTile(tile);
      tile.visible = true;
      tile.position.copy(origin);
      tile.scale.setScalar(0.01);
      tile.rotation.set(0, tile.userData.rotY, 0);
      animateTo(tile, { position: tile.userData.target, scale: 1, duration: 0.7, delay: (fromTopic ? 0.1 : 0.7) + i * 0.07, easing: ease.outBack });
    });
    this.lines.forEach((l) => (l.visible = true));
    popIn(this.backBtn, { delay: 1.0 });
    popIn(this.explodeBtn, { delay: 1.1 });
  }

  hideProject() {
    // wejście w temat: chowamy model i kafelki
    if (this.selected) popOut(this.selected.node, { duration: 0.35 });
    this.hideProjectUI();
  }

  hideProjectUI() {
    this.tiles.forEach((t, i) => popOut(t, { delay: i * 0.03 }));
    this.lines.forEach((l) => (l.visible = false));
    popOut(this.projectTitle);
    popOut(this.backBtn);
    popOut(this.explodeBtn);
  }

  setExplode(n, to, duration = 1, delay = 0) {
    n.explodeTw?.cancel();
    const from = n.machine.explode;
    n.explodeTw = tween({ from, to, duration, delay, easing: ease.inOutCubic, onUpdate: (v) => n.machine.setExplode(v) });
  }

  toggleExplode() {
    const n = this.selected;
    if (!n) return;
    this.setExplode(n, n.machine.explode > 0.5 ? 0 : 1, 0.9);
  }

  update(dt, t) {
    for (const n of this.nodes) {
      if (!n.node.visible) continue;
      n.machine.update(t);
      if (this.selected !== n) {
        n.spin += dt * (n.hover ? 0.9 : 0.25);
        n.holder.rotation.y = n.spin;
      } else {
        n.holder.rotation.y = THREE.MathUtils.damp(n.holder.rotation.y, Math.sin(t * 0.3) * 0.5, 2, dt);
      }
    }
    if (this.selected && this.lines[0].visible) {
      const c = new THREE.Vector3(0, 1.1, -1.6);
      this.tiles.forEach((tile, i) => {
        const l = this.lines[i];
        const pos = l.geometry.attributes.position;
        pos.setXYZ(0, c.x, c.y, c.z);
        const e = tile.position;
        pos.setXYZ(1, e.x + (e.x < 0 ? 0.25 : -0.25), e.y, e.z);
        pos.needsUpdate = true;
        l.visible = tile.visible;
      });
    }
  }
}
