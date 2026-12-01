// Lista zadań jako tablica Kanban: Do zrobienia / W trakcie / Zrobione.
// Karty przeciągasz promieniem między kolumnami. Status synchronizuje się z Ganttem (kolory belek).
import * as THREE from 'three';
import { View } from './base.js';
import { Panel, card, text, theme, STATUS, roundRect } from '../core/panel.js';
import { PEOPLE } from '../data/demo.js';
import { dayToDate, endOf, fmtDate, criticalSet } from '../core/schedule.js';

const BW = 1.56;
const BH = 1.0;
const COLS = ['todo', 'doing', 'done'];
const CARD_W = 0.46;
const CARD_H = 0.078;
const CARD_GAP = 0.012;

export class TasksView extends View {
  build(p) {
    this.boardGroup = new THREE.Group();
    this.boardGroup.position.set(0, 1.32, -1.3);
    this.root.add(this.boardGroup);

    this.bg = new Panel(BW, BH, { ppm: 1000 });
    this.boardGroup.add(this.bg);
    this.colW = BW / 3;
    this.critical = criticalSet(p.tasks);

    this.cards = p.tasks.map((t) => {
      const c = new Panel(CARD_W, CARD_H, { ppm: 1400 });
      c.userData.task = t;
      c.userData.hover = false;
      c.position.z = 0.01;
      this.boardGroup.add(c);
      this.drawCard(c);
      this.interactive(c, {
        onHover: (h) => {
          c.userData.hover = h;
          this.drawCard(c);
        },
        onDragStart: (e) => this.startDrag(c, e),
        onDrag: (e) => this.doDrag(e),
        onDragEnd: () => this.endDrag(),
      });
      return c;
    });
    this.layout(true);
  }

  colX(i) {
    return -BW / 2 + this.colW * (i + 0.5);
  }

  layout(instant = false) {
    const p = this.project;
    COLS.forEach((s, ci) => {
      const list = this.cards.filter((c) => c.userData.task.status === s);
      list.forEach((c, i) => {
        c.userData.slot = new THREE.Vector3(this.colX(ci), BH / 2 - 0.13 - i * (CARD_H + CARD_GAP) - CARD_H / 2, 0.01);
        if (instant) c.position.copy(c.userData.slot);
      });
    });
    const counts = Object.fromEntries(COLS.map((s) => [s, p.tasks.filter((t) => t.status === s).length]));
    this.bg.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 30 });
      const cw = W / 3;
      COLS.forEach((s, i) => {
        const x = i * cw;
        roundRect(ctx, x + 14, 14, cw - 28, H - 28, 22);
        ctx.fillStyle = this.dropCol === i ? 'rgba(74,163,255,0.12)' : 'rgba(255,255,255,0.025)';
        ctx.fill();
        if (this.dropCol === i) {
          ctx.strokeStyle = theme.strokeHi;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x + 44, 62, 11, 0, Math.PI * 2);
        ctx.fillStyle = STATUS[s].color;
        ctx.fill();
        text(ctx, STATUS[s].label, x + 66, 63, { size: 32, weight: 700 });
        text(ctx, String(counts[s]), x + cw - 40, 63, { size: 30, weight: 700, color: theme.muted, align: 'right' });
      });
      const done = counts.done / p.tasks.length;
      text(ctx, `Postęp: ${Math.round(done * 100)}%  ·  przeciągnij kartę do innej kolumny, aby zmienić status`, W / 2, H - 40, { size: 24, color: theme.muted, align: 'center' });
    });
  }

  drawCard(c) {
    const t = c.userData.task;
    const p = this.project;
    const hov = c.userData.hover || this.drag?.card === c;
    const due = dayToDate(p.startDate, endOf(t) - 1);
    const who = PEOPLE[t.who];
    c.draw((ctx, W, H) => {
      card(ctx, 3, 3, W - 6, H - 6, { r: 18, fill: hov ? theme.cardHover : theme.card, stroke: hov ? theme.strokeHi : 'rgba(130,170,255,0.18)', lw: hov ? 5 : 3 });
      ctx.fillStyle = STATUS[t.status].color;
      roundRect(ctx, 3, 3, 12, H - 6, 6);
      ctx.fill();
      text(ctx, t.name, 34, H * 0.36, { size: 34, weight: 650, maxWidth: W - 150, color: t.status === 'done' ? theme.muted : theme.text });
      const meta = `${fmtDate(dayToDate(p.startDate, t.start))} – ${fmtDate(due)} · ${t.duration} dni`;
      text(ctx, meta, 34, H * 0.72, { size: 24, color: theme.muted });
      if (this.critical?.has(t.id) && t.status !== 'done') text(ctx, 'krytyczne', W - 120, H * 0.72, { size: 22, weight: 700, color: theme.red, align: 'right' });
      ctx.beginPath();
      ctx.arc(W - 52, H / 2, 30, 0, Math.PI * 2);
      ctx.fillStyle = who?.color ?? theme.blue;
      ctx.fill();
      text(ctx, t.who, W - 52, H / 2 + 2, { size: 24, weight: 800, color: '#0b1220', align: 'center' });
    });
  }

  startDrag(c, e) {
    const n = new THREE.Vector3(0, 0, 1).transformDirection(this.boardGroup.matrixWorld);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, e.hit.point);
    const lp = this.boardGroup.worldToLocal(e.hit.point.clone());
    this.drag = { card: c, plane, offset: lp.sub(c.position), pointer: e.pointer };
    c.position.z = 0.05;
    c.renderOrder = 5;
    this.drawCard(c);
  }

  doDrag(e) {
    const d = this.drag;
    if (!d) return;
    const p = new THREE.Vector3();
    if (!e.ray.intersectPlane(d.plane, p)) return;
    this.boardGroup.worldToLocal(p).sub(d.offset);
    p.x = THREE.MathUtils.clamp(p.x, -BW / 2 + CARD_W / 2, BW / 2 - CARD_W / 2);
    p.y = THREE.MathUtils.clamp(p.y, -BH / 2 + CARD_H, BH / 2 - CARD_H);
    p.z = 0.05;
    d.card.position.copy(p);
    const col = THREE.MathUtils.clamp(Math.floor((p.x + BW / 2) / this.colW), 0, 2);
    if (col !== this.dropCol) {
      this.dropCol = col;
      d.pointer.pulse(0.3, 15);
      this.layout();
    }
  }

  endDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    const t = d.card.userData.task;
    const newStatus = COLS[this.dropCol ?? COLS.indexOf(t.status)];
    if (newStatus !== t.status) {
      t.status = newStatus;
      this.app.toast.show(`„${t.name}” → ${STATUS[newStatus].label}`, { color: STATUS[newStatus].color });
    }
    this.dropCol = null;
    d.card.renderOrder = 0;
    this.layout();
    this.drawCard(d.card);
  }

  update(dt) {
    if (!this.cards) return;
    for (const c of this.cards) {
      if (this.drag?.card === c || !c.userData.slot) continue;
      c.position.x = THREE.MathUtils.damp(c.position.x, c.userData.slot.x, 12, dt);
      c.position.y = THREE.MathUtils.damp(c.position.y, c.userData.slot.y, 12, dt);
      c.position.z = THREE.MathUtils.damp(c.position.z, 0.01, 12, dt);
    }
  }
}
