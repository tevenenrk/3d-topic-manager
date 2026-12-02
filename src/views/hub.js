// Ekran wyboru projektów – dwa widoki:
//  1) CHMURA: każdy projekt to świecący punkt z podpisem (kod + nazwa), pogrupowany i pokolorowany wg kategorii.
//     Spust na punkcie -> z boku karta z miniaturką 3D, opisem i przyciskiem „Wejdź”.
//  2) KARUZELA: projekty na postumentach; złap GRIP-em w powietrzu i przesuń rękę w bok, aby przewijać
//     (albo joystick w lewo/prawo, strzałki na klawiaturze / przyciski ◀ ▶).
// Po wejściu: model wjeżdża na środek, "wybucha" (widok rozstrzelony) i wylatują kafelki zagadnień.
import * as THREE from 'three';
import { Panel, card, text, icon, progressBar, theme, makeButton, avatar } from '../core/panel.js';
import { animateTo, popIn, popOut, tween, ease } from '../core/tween.js';
import { buildMachine } from '../models/machines.js';
import { projects, TOPICS, GROUPS, PEOPLE, fmtPLN, budgetSum } from '../data/demo.js';
import { projectEnd, dayToDate, fmtDate } from '../core/schedule.js';

const CAR_R = 2.0;
const CAR_STEP = THREE.MathUtils.degToRad(34);
const CENTER = new THREE.Vector3(0, 0, -1.6);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export class Hub {
  constructor(app) {
    this.app = app;
    this.root = new THREE.Group();
    app.root.add(this.root);
    this.mode = 'cloud';
    this.selected = null;
    this.scroll = 0;
    this.scrollTarget = 0;

    this.title = new Panel(1.4, 0.2, { ppm: 1000 });
    this.title.position.set(0, 2.3, -2.3);
    this.title.rotation.x = 0.12;
    this.root.add(this.title);

    // ---- karuzela ----
    this.carousel = new THREE.Group();
    this.root.add(this.carousel);
    this.nodes = projects.map((p) => this.makeNode(p));
    const arrowL = makeButton(app.interaction, { iconName: 'back', w: 0.09, h: 0.09, onClick: () => this.scrollBy(-1) });
    const arrowR = makeButton(app.interaction, { iconName: 'next', w: 0.09, h: 0.09, onClick: () => this.scrollBy(1) });
    arrowL.position.set(-0.42, 0.9, -1.15);
    arrowR.position.set(0.42, 0.9, -1.15);
    arrowL.rotation.set(-0.5, 0.3, 0, 'YXZ');
    arrowR.rotation.set(-0.5, -0.3, 0, 'YXZ');
    this.arrows = new THREE.Group();
    this.arrows.add(arrowL, arrowR);
    this.root.add(this.arrows);

    // ---- chmura ----
    this.cloud = new THREE.Group();
    this.root.add(this.cloud);
    this.buildCloud();
    this.info = this.buildInfo();

    // ---- przełącznik widoków ----
    this.modeBar = new THREE.Group();
    this.modeBar.position.set(0, 0.68, -1.0);
    this.modeBar.rotation.x = -0.65;
    this.btnCloud = makeButton(app.interaction, { label: 'Chmura', iconName: 'cloud', w: 0.2, h: 0.07, onClick: () => this.setMode('cloud') });
    this.btnCar = makeButton(app.interaction, { label: 'Karuzela', iconName: 'carousel', w: 0.22, h: 0.07, onClick: () => this.setMode('carousel') });
    this.btnCloud.position.x = -0.115;
    this.btnCar.position.x = 0.125;
    this.modeBar.add(this.btnCloud, this.btnCar);
    this.root.add(this.modeBar);

    // ---- tryb projektu ----
    this.projectGroup = new THREE.Group();
    this.root.add(this.projectGroup);
    this.projectTitle = new Panel(1.3, 0.22, { ppm: 1000 });
    this.projectTitle.position.set(0, 2.08, -1.75);
    this.projectTitle.rotation.x = 0.15;
    this.projectTitle.visible = false;
    this.projectGroup.add(this.projectTitle);
    this.tiles = TOPICS.map((tp, i) => this.makeTile(tp, i, TOPICS.length));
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
    this.explodeBtn = makeButton(app.interaction, { label: 'Złóż / rozłóż', iconName: 'explode', w: 0.3, h: 0.075, onClick: () => this.toggleExplode() });
    this.explodeBtn.position.set(0, 0.52, -1.08);
    this.explodeBtn.rotation.x = -0.7;
    this.explodeBtn.visible = false;
    this.projectGroup.add(this.backBtn, this.explodeBtn);

    // przewijanie karuzeli: chwyt w powietrzu + joystick
    app.interaction.onEmptySqueeze = (p) => this.startScrollGrab(p);
    app.interaction.onThumbstick = (p, ax) => {
      if (this.app.state !== 'hub' || this.mode !== 'carousel' || Math.abs(ax) < 0.6) return;
      const now = performance.now();
      if (now - (this._stickT ?? 0) < 350) return;
      this._stickT = now;
      this.scrollBy(Math.sign(ax));
      p.pulse(0.2, 10);
    };
  }

  // =================== KARUZELA ===================
  makeNode(p) {
    const node = new THREE.Group();
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.36, 0.7, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b2233, metalness: 0.6, roughness: 0.4 }),
    );
    pedestal.position.y = 0.35;
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.008, 8, 64), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.6 }));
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
    node.visible = false;
    this.carousel.add(node);

    const n = { p, node, pedestal, glow, holder, machine, label, hover: false, spin: Math.random() * 6 };
    this.drawLabel(n);
    this.app.interaction.add(node, {
      onHover: (h) => {
        n.hover = h;
        glow.material.opacity = h ? 1 : 0.6;
        this.drawLabel(n);
      },
      onClick: () => {
        if (this.app.state === 'hub' && this.mode === 'carousel') {
          const i = this.nodes.indexOf(n);
          if (Math.abs(i - this.scroll) > 0.5) this.scrollTarget = i; // boczny – najpierw przewiń na środek
          else this.app.selectProject(p);
        } else if (this.app.state === 'project' && this.selected === n) this.toggleExplode();
      },
    });
    return n;
  }

  drawLabel(n) {
    const { p } = n;
    const done = p.tasks.filter((t) => t.status === 'done').length;
    const k = done / Math.max(1, p.tasks.length);
    const end = dayToDate(p.startDate, projectEnd(p.tasks));
    n.label.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 36, stroke: n.hover ? theme.strokeHi : theme.stroke, lw: n.hover ? 6 : 3 });
      ctx.fillStyle = hex(p.color);
      ctx.fillRect(36, 40, 10, 66);
      text(ctx, p.num, 66, 56, { size: 26, weight: 700, color: hex(p.color) });
      text(ctx, p.name, 66, 96, { size: 34, weight: 800, maxWidth: W - 100 });
      text(ctx, `${GROUPS[p.group].name} · ${p.client}`, 36, 160, { size: 24, color: theme.muted, maxWidth: W - 72 });
      progressBar(ctx, 36, 206, W - 260, 22, k, theme.green);
      text(ctx, `${Math.round(k * 100)}%`, W - 210, 218, { size: 28, weight: 700 });
      text(ctx, `do ${fmtDate(end)}`, W - 36, 218, { size: 26, color: theme.muted, align: 'right' });
      text(ctx, n.hover ? 'Kliknij, aby otworzyć' : `${p.tasks.length} zadań · ${p.files.length} plików`, 36, 278, { size: 26, color: n.hover ? theme.accent : theme.muted });
    });
  }

  scrollBy(d) {
    this.scrollTarget = THREE.MathUtils.clamp(Math.round(this.scrollTarget) + d, 0, this.nodes.length - 1);
  }

  startScrollGrab(p) {
    if (this.app.state !== 'hub' || this.mode !== 'carousel') return null;
    const yaw = (r) => Math.atan2(r.direction.x, -r.direction.z);
    const g = { p, yaw0: yaw(p.ray), s0: this.scrollTarget, last: Math.round(this.scrollTarget) };
    this.scrollGrab = g;
    g.update = () => {
      const d = yaw(p.ray) - g.yaw0;
      this.scrollTarget = THREE.MathUtils.clamp(g.s0 - (d / CAR_STEP) * 1.6, -0.4, this.nodes.length - 0.6);
      const r = Math.round(this.scrollTarget);
      if (r !== g.last) {
        g.last = r;
        p.pulse(0.25, 12);
      }
    };
    return () => {
      this.scrollGrab = null;
      this.scrollTarget = THREE.MathUtils.clamp(Math.round(this.scrollTarget), 0, this.nodes.length - 1);
    };
  }

  // =================== CHMURA ===================
  buildCloud() {
    const groupKeys = Object.keys(GROUPS).filter((g) => projects.some((p) => p.group === g));
    const G = groupKeys.length;
    this.points = [];
    const r = rng(7);
    const dustPos = [];
    const dustCol = [];
    groupKeys.forEach((gk, gi) => {
      const grp = GROUPS[gk];
      const a = (gi - (G - 1) / 2) * 0.4;
      const c = new THREE.Vector3(Math.sin(a) * 2.1, 1.42 + (gi % 2 ? 0.22 : -0.08), -Math.cos(a) * 2.1);
      const col = new THREE.Color(grp.color);

      const gl = new Panel(0.6, 0.09, { ppm: 1000 });
      gl.position.copy(c).add(new THREE.Vector3(0, 0.46, 0));
      gl.draw((ctx, W, H) => {
        text(ctx, grp.name, W / 2, H / 2, { size: H * 0.5, weight: 800, color: hex(grp.color), align: 'center' });
      });
      gl.userData.billboard = true;
      this.cloud.add(gl);

      // mgiełka punktów wokół grupy
      for (let i = 0; i < 140; i++) {
        const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.15 + r() * 0.35);
        dustPos.push(c.x + v.x, c.y + v.y * 0.8, c.z + v.z);
        dustCol.push(col.r, col.g, col.b);
      }

      const members = projects.filter((p) => p.group === gk);
      members.forEach((p, j) => {
        const phi = Math.acos(1 - (2 * (j + 0.5)) / Math.max(2, members.length));
        const th = j * 2.4 + gi;
        const off = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi) * 0.8, Math.sin(phi) * Math.sin(th)).multiplyScalar(members.length > 1 ? 0.22 : 0);
        const pos = c.clone().add(off);
        const pt = new THREE.Group();
        pt.position.copy(pos);
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 16), new THREE.MeshStandardMaterial({ color: grp.color, emissive: grp.color, emissiveIntensity: 0.9 }));
        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), new THREE.MeshBasicMaterial({ color: grp.color, transparent: true, opacity: 0.18, depthWrite: false }));
        const label = new Panel(0.5, 0.075, { ppm: 1200 });
        label.position.set(0.29, 0, 0);
        const bb = new THREE.Group();
        bb.userData.billboard = true;
        bb.add(label);
        const hit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
        pt.add(sphere, halo, bb, hit);
        this.cloud.add(pt);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, pos]), new THREE.LineBasicMaterial({ color: grp.color, transparent: true, opacity: 0.35 }));
        this.cloud.add(line);
        const P = { p, pt, sphere, halo, label, hover: false };
        this.points.push(P);
        this.drawPointLabel(P);
        this.app.interaction.add(pt, {
          onHover: (h) => {
            P.hover = h;
            this.drawPointLabel(P);
          },
          onClick: () => this.showInfo(P),
        });
      });
    });
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
    dg.setAttribute('color', new THREE.Float32BufferAttribute(dustCol, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.012, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
    this.cloud.add(this.dust);
    this.cloud.visible = false;
  }

  drawPointLabel(P) {
    const sel = this.infoPoint === P;
    P.label.draw((ctx, W, H) => {
      card(ctx, 2, 2, W - 4, H - 4, { r: H * 0.3, fill: P.hover || sel ? 'rgba(34,49,75,0.95)' : 'rgba(14,19,30,0.75)', stroke: sel ? theme.strokeHi : P.hover ? hex(P.p.color) : null, lw: 4 });
      text(ctx, P.p.num, 18, H / 2 + 1, { size: H * 0.36, weight: 800, color: hex(P.p.color) });
      text(ctx, P.p.name, 160, H / 2 + 1, { size: H * 0.36, weight: 600, maxWidth: W - 175 });
    });
  }

  buildInfo() {
    const g = new THREE.Group();
    g.position.set(0.98, 1.22, -0.92);
    g.rotation.y = -0.75;
    g.visible = false;
    const panel = new Panel(0.6, 0.5, { ppm: 1100 });
    g.add(panel);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.008, 40), new THREE.MeshStandardMaterial({ color: 0x232c40, metalness: 0.5, roughness: 0.4 }));
    stand.position.set(0, 0.29, 0.05);
    g.add(stand);
    const holder = new THREE.Group();
    holder.position.set(0, 0.295, 0.05);
    g.add(holder);
    const enter = makeButton(this.app.interaction, { label: 'Wejdź', iconName: 'next', w: 0.2, h: 0.065, color: theme.green, onClick: () => this.infoPoint && this.app.selectProject(this.infoPoint.p) });
    enter.setActive(true);
    const close = makeButton(this.app.interaction, { label: 'Zamknij', w: 0.15, h: 0.065, onClick: () => this.hideInfo() });
    enter.position.set(0.17, -0.205, 0.005);
    close.position.set(-0.03, -0.205, 0.005);
    g.add(enter, close);
    this.root.add(g);
    return { g, panel, holder };
  }

  showInfo(P) {
    const prev = this.infoPoint;
    this.infoPoint = P;
    if (prev && prev !== P) this.drawPointLabel(prev);
    this.drawPointLabel(P);
    const { p } = P;
    const { holder, panel } = this.info;
    holder.clear();
    this.infoMachine = buildMachine(p.model, p.color);
    this.infoMachine.root.scale.setScalar(0.2);
    holder.add(this.infoMachine.root);
    const done = p.tasks.filter((t) => t.status === 'done').length;
    const end = dayToDate(p.startDate, projectEnd(p.tasks));
    panel.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 30, fill: 'rgba(13,18,29,0.96)', stroke: hex(p.color), lw: 5 });
      text(ctx, p.num, 34, 46, { size: 30, weight: 800, color: hex(p.color) });
      text(ctx, GROUPS[p.group].name, W - 34, 46, { size: 22, color: theme.muted, align: 'right' });
      text(ctx, p.name, 34, 96, { size: 38, weight: 800, maxWidth: W - 68 });
      text(ctx, p.client, 34, 136, { size: 24, color: theme.muted, maxWidth: W - 68 });
      // opis
      ctx.font = `400 23px system-ui, sans-serif`;
      const words = p.desc.split(' ');
      let line = '', y = 182;
      for (const w of words) {
        const tst = line ? line + ' ' + w : w;
        if (ctx.measureText(tst).width > W - 68 && line) {
          text(ctx, line, 34, y, { size: 23 });
          line = w;
          y += 30;
        } else line = tst;
      }
      text(ctx, line, 34, y, { size: 23 });
      const k = done / Math.max(1, p.tasks.length);
      progressBar(ctx, 34, 280, W - 220, 18, k, theme.green);
      text(ctx, `${Math.round(k * 100)}% · do ${fmtDate(end)}`, W - 34, 290, { size: 22, weight: 700, align: 'right' });
      text(ctx, `Budżet: ${fmtPLN(budgetSum(p))} / ${fmtPLN(p.budget.limit)}`, 34, 336, { size: 22, color: theme.muted });
      const team = [...new Set(p.tasks.flatMap((t) => t.people))];
      team.slice(0, 6).forEach((c, i) => avatar(ctx, c, W - 44 - i * 40, 336, 18, PEOPLE[c], { ring: true }));
    });
    if (!this.info.g.visible) popIn(this.info.g, { duration: 0.35 });
  }

  hideInfo() {
    const prev = this.infoPoint;
    this.infoPoint = null;
    if (prev) this.drawPointLabel(prev);
    popOut(this.info.g, { duration: 0.2 });
  }

  // =================== tryby ===================
  setMode(m) {
    if (this.mode === m && this.app.state === 'hub') return;
    this.mode = m;
    if (this.app.state === 'hub') this.showHub();
  }

  drawTitle() {
    this.title.draw((ctx, W, H) => {
      text(ctx, 'Twoje projekty', W / 2, H * 0.36, { size: H * 0.34, weight: 700, align: 'center' });
      const hint = this.mode === 'cloud'
        ? 'Chmura: wyceluj w punkt i naciśnij spust – z boku pojawi się karta projektu'
        : 'Karuzela: złap GRIP-em w powietrzu i przesuń rękę w bok (albo joystick ◀ ▶)';
      text(ctx, hint, W / 2, H * 0.78, { size: H * 0.16, color: theme.muted, align: 'center' });
    });
  }

  makeTile(tp, i, n) {
    const tile = new Panel(0.56, 0.19, { ppm: 1100 });
    const nl = Math.ceil(n / 2);
    const left = i < nl;
    const row = left ? i : i - nl;
    const cnt = left ? nl : n - nl;
    tile.userData.target = new THREE.Vector3(left ? -0.98 : 0.98, 1.3 + ((cnt - 1) / 2 - row) * 0.26, -1.32);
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
    const col = hex(p?.color ?? 0x4aa3ff);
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
      text(ctx, `${p.num}  ${p.name}`, W / 2, H * 0.34, { size: H * 0.28, weight: 800, align: 'center', maxWidth: W - 20 });
      text(ctx, `${p.client}  ·  ${GROUPS[p.group].name}  ·  postęp ${Math.round((done / Math.max(1, p.tasks.length)) * 100)}%`, W / 2, H * 0.74, { size: H * 0.15, color: theme.muted, align: 'center' });
    });
  }

  // =================== przejścia ===================
  showHub() {
    this.drawTitle();
    popIn(this.title, { delay: 0.1 });
    popIn(this.modeBar, { delay: 0.2 });
    this.btnCloud.setActive(this.mode === 'cloud');
    this.btnCar.setActive(this.mode === 'carousel');
    this.hideProjectUI();
    const sel = this.selected;
    this.selected = null;
    if (this.mode === 'carousel') {
      if (!this.cloud.visible || this.cloud.scale.x < 0.01) this.cloud.visible = false;
      else popOut(this.cloud);
      if (this.info.g.visible) this.hideInfo();
      popIn(this.arrows, { delay: 0.3 });
      if (sel) this.scroll = this.scrollTarget = this.nodes.indexOf(sel);
      this.nodes.forEach((n) => {
        n.node.userData._tw?.cancel();
        n.node.visible = true;
        n.label.visible = n.pedestal.visible = n.glow.visible = true;
        n.label.scale.setScalar(1);
        n.pedestal.scale.setScalar(1);
        n.glow.scale.setScalar(1);
        animateTo(n.holder, { position: new THREE.Vector3(0, 0.72, 0), scale: 1, duration: 0.8 });
        this.setExplode(n, 0, 0.6);
        if (n !== sel) n.node.scale.setScalar(0.01);
        this.drawLabel(n);
      });
    } else {
      popOut(this.arrows);
      this.nodes.forEach((n) => popOut(n.node, { duration: 0.3 }));
      this.cloud.visible = true;
      popIn(this.cloud, { delay: 0.15, duration: 0.6 });
      this.points.forEach((P) => this.drawPointLabel(P));
    }
  }

  showProject(p, { fromTopic = false } = {}) {
    const n = this.nodes.find((x) => x.p === p);
    const fromCloud = !fromTopic && this.mode === 'cloud';
    this.selected = n;
    popOut(this.title);
    popOut(this.modeBar);
    popOut(this.arrows);
    if (fromCloud) {
      const P = this.points.find((x) => x.p === p);
      n.node.position.copy(P.pt.getWorldPosition(new THREE.Vector3())).setY(P.pt.position.y - 1.0);
      n.node.scale.setScalar(0.15);
      n.node.rotation.set(0, 0, 0);
      popOut(this.cloud, { duration: 0.4 });
      if (this.info.g.visible) this.hideInfo();
    }
    this.nodes.forEach((o) => {
      if (o !== n) popOut(o.node, { duration: 0.35 });
    });
    n.node.userData._tw?.cancel();
    n.node.visible = true;
    popOut(n.label, { duration: 0.2 });
    popOut(n.pedestal, { duration: 0.4 });
    popOut(n.glow, { duration: 0.3 });
    const dur = fromTopic ? 0.5 : 0.9;
    animateTo(n.node, { position: CENTER, rotationY: 0, scale: 1, duration: dur });
    animateTo(n.holder, { position: new THREE.Vector3(0, 0.86, 0), scale: 1.5, duration: dur });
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

  // =================== pętla ===================
  update(dt, t) {
    const inHub = this.app.state === 'hub';
    // karuzela: pozycje wyliczane z przewinięcia
    if (inHub && this.mode === 'carousel') {
      this.scrollGrab?.update();
      this.scroll = THREE.MathUtils.damp(this.scroll, this.scrollTarget, this.scrollGrab ? 20 : 8, dt);
      this.nodes.forEach((n, i) => {
        const d = i - this.scroll;
        const a = d * CAR_STEP;
        const tx = Math.sin(a) * CAR_R, tz = -Math.cos(a) * CAR_R;
        const ts = THREE.MathUtils.clamp(2.9 - Math.abs(d), 0, 1) * (Math.abs(d) < 0.5 ? 1.08 : 1);
        n.node.position.x = THREE.MathUtils.damp(n.node.position.x, tx, 10, dt);
        n.node.position.z = THREE.MathUtils.damp(n.node.position.z, tz, 10, dt);
        n.node.position.y = THREE.MathUtils.damp(n.node.position.y, 0, 10, dt);
        n.node.rotation.y = THREE.MathUtils.damp(n.node.rotation.y, -a, 10, dt);
        n.node.scale.setScalar(Math.max(0.001, THREE.MathUtils.damp(n.node.scale.x, ts, 8, dt)));
        n.node.visible = n.node.scale.x > 0.02;
      });
    }
    for (const n of this.nodes) {
      if (!n.node.visible) continue;
      n.machine.update(t);
      if (this.selected !== n) {
        n.spin += dt * (n.hover ? 0.9 : 0.25);
        n.holder.rotation.y = n.spin;
      } else n.holder.rotation.y = THREE.MathUtils.damp(n.holder.rotation.y, Math.sin(t * 0.3) * 0.5, 2, dt);
    }
    // chmura: podpisy zawsze przodem do użytkownika, delikatne pulsowanie
    if (this.cloud.visible) {
      const cam = this.app.renderer.xr.isPresenting ? this.app.renderer.xr.getCamera() : this.app.camera;
      const cp = cam.getWorldPosition(new THREE.Vector3());
      this.cloud.traverse((o) => {
        if (o.userData.billboard) {
          const wp = o.getWorldPosition(new THREE.Vector3());
          o.lookAt(cp.x, wp.y, cp.z);
        }
      });
      this.points.forEach((P, i) => {
        const s = P.hover || this.infoPoint === P ? 1.6 : 1 + Math.sin(t * 2 + i) * 0.08;
        P.sphere.scale.setScalar(THREE.MathUtils.damp(P.sphere.scale.x, s, 10, dt));
        P.halo.scale.setScalar(P.sphere.scale.x * (1 + Math.sin(t * 3 + i) * 0.1));
      });
      this.dust.rotation.y = Math.sin(t * 0.05) * 0.02;
    }
    if (this.info.g.visible && this.infoMachine) {
      this.infoMachine.update(t);
      this.info.holder.rotation.y += dt * 0.6;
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
