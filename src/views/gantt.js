// Harmonogram Gantta jako stół – widok z góry. Belki to bryły 3D, które łapiesz promieniem i przesuwasz.
//  * przeciągnięcie belki = zmiana terminu (skok co 1 dzień + wibracja kontrolera),
//  * przeciągnięcie jasnej końcówki = zmiana czasu trwania,
//  * zależności koniec→początek pilnowane automatycznie (następniki są popychane),
//  * na czerwono obrys = ścieżka krytyczna.
import * as THREE from 'three';
import { View } from './base.js';
import { Panel, card, text, theme, STATUS, roundRect } from '../core/panel.js';
import { moveTask, resizeTask, compact, criticalSet, slackMap, projectEnd, endOf, dayToDate, dateToDay, fmtDate, fmtDateLong, isoWeek, byId } from '../core/schedule.js';
import { PEOPLE } from '../data/demo.js';

const TW = 1.7; // szerokość stołu (m)
const TD = 0.96; // głębokość stołu (m)
const X0 = -TW / 2;
const Z0 = -TD / 2;
const LABEL_W = 0.4;
const TL0 = X0 + LABEL_W + 0.01;
const TL1 = TW / 2 - 0.02;
const HEADER_D = 0.1;
const FOOTER_D = 0.075;

export class GanttView extends View {
  constructor(app) {
    super(app);
    this.desktopFocus = { pos: new THREE.Vector3(0, 1.9, 0.15), target: new THREE.Vector3(0, 0.82, -0.8) };
    this.snapshots = new Map();
  }

  build(p) {
    if (!this.snapshots.has(p.id)) this.snapshots.set(p.id, p.tasks.map((t) => ({ ...t, deps: [...t.deps] })));
    this.tasks = p.tasks;
    this.hoverId = null;
    this.message = '';
    this.drag = null;

    this.table = new THREE.Group();
    this.table.position.set(0, 0.82, -0.8);
    this.root.add(this.table);

    const wood = new THREE.MeshStandardMaterial({ color: 0x232a38, metalness: 0.3, roughness: 0.6 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(TW + 0.06, 0.035, TD + 0.06), wood);
    top.position.y = -0.0185;
    this.table.add(top);
    for (const x of [-TW / 2 + 0.03, TW / 2 - 0.03]) for (const z of [-TD / 2 + 0.03, TD / 2 - 0.03]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.8, 0.04), wood);
      leg.position.set(x, -0.42, z);
      this.table.add(leg);
    }

    this.board = new Panel(TW, TD, { ppm: 1200 });
    this.board.rotation.x = -Math.PI / 2;
    this.board.position.y = 0.0015;
    this.board.material.alphaTest = 0;
    this.board.material.transparent = false;
    this.table.add(this.board);
    this.kx = this.board.W / TW;
    this.kz = this.board.H / TD;

    const n = this.tasks.length;
    this.rowH = Math.min(0.075, (TD - HEADER_D - FOOTER_D - 0.01) / n);
    this.days = Math.max(35, Math.ceil((projectEnd(this.tasks) + 12) / 7) * 7);
    this.dayW = (TL1 - TL0) / this.days;

    // belki
    this.bars = new Map();
    const barGeo = new THREE.BoxGeometry(1, 1, 1);
    const critMat = new THREE.MeshBasicMaterial({ color: 0xff3b4e });
    this.tasks.forEach((t, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: STATUS[t.status].hex, metalness: 0.1, roughness: 0.5, emissive: 0x000000 });
      const bar = new THREE.Mesh(barGeo, mat);
      const handle = new THREE.Mesh(barGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x335577, roughness: 0.4 }));
      const rowZ = this.rowZ(i);
      bar.position.set(this.xOf(t.start + t.duration / 2), 0.011, rowZ);
      bar.scale.set(t.duration * this.dayW, 0.018, this.rowH * 0.6);
      handle.scale.set(0.012, 0.024, this.rowH * 0.6);
      handle.position.set(this.xOf(endOf(t)) - 0.006, 0.013, rowZ);
      this.table.add(bar, handle);
      const crit = new THREE.Mesh(barGeo, critMat);
      crit.position.y = 0.55;
      crit.scale.set(1, 0.2, 0.28);
      bar.add(crit);
      const entry = { t, bar, handle, crit, rowZ, lift: 0 };
      this.bars.set(t.id, entry);

      this.interactive(bar, {
        onHover: (h) => this.setHover(t.id, h),
        onDragStart: (e) => this.startDrag(entry, 'move', e),
        onDrag: (e) => this.doDrag(e),
        onDragEnd: () => this.endDrag(),
      });
      this.interactive(handle, {
        onHover: (h) => {
          handle.material.emissive.setHex(h ? 0x88ccff : 0x335577);
          this.setHover(t.id, h);
        },
        onDragStart: (e) => this.startDrag(entry, 'resize', e),
        onDrag: (e) => this.doDrag(e),
        onDragEnd: () => this.endDrag(),
      });
    });

    // przyciski przy stole
    const bCompact = this.button({ label: 'Kompaktuj (ASAP)', iconName: 'gantt', w: 0.3, h: 0.07, onClick: () => this.doCompact() });
    const bReset = this.button({ label: 'Przywróć', iconName: 'reset', w: 0.2, h: 0.07, onClick: () => this.doReset() });
    bCompact.position.set(0.48, 0.86, -0.27);
    bReset.position.set(0.76, 0.86, -0.27);
    for (const b of [bCompact, bReset]) b.rotation.x = -1.0;
    this.root.add(bCompact, bReset);

    // podpowiedź na "ścianie" za stołem
    const hint = new Panel(1.5, 0.1, { ppm: 1100 });
    hint.position.set(0, 1.0, -1.42);
    hint.draw((ctx, W, H) => {
      card(ctx, 3, 3, W - 6, H - 6, { r: H * 0.3 });
      text(ctx, 'Złap belkę i przesuń · jasna końcówka = czas trwania · następniki przesuną się same', W / 2, H / 2 + 2, { size: H * 0.3, align: 'center', color: theme.muted, maxWidth: W - 40 });
    });
    this.root.add(hint);

    this.refresh();
  }

  // ---- geometria ----
  xOf(day) {
    return TL0 + day * this.dayW;
  }
  rowZ(i) {
    return Z0 + HEADER_D + 0.005 + (i + 0.5) * this.rowH;
  }
  px(x) {
    return (x - X0) * this.kx;
  }
  pz(z) {
    return (z - Z0) * this.kz;
  }

  // ---- przeciąganie ----
  localPoint(ray, plane) {
    const p = new THREE.Vector3();
    if (!ray.intersectPlane(plane, p)) return null;
    return this.table.worldToLocal(p);
  }

  startDrag(entry, mode, e) {
    const n = new THREE.Vector3(0, 1, 0).transformDirection(this.table.matrixWorld);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, e.hit.point);
    const lp = this.table.worldToLocal(e.hit.point.clone());
    const dayAt = (lp.x - TL0) / this.dayW;
    this.drag = { entry, mode, plane, offset: dayAt - entry.t.start, lastKey: null, pointer: e.pointer };
    entry.lift = 1;
    this.setHover(entry.t.id, true);
  }

  doDrag(e) {
    const d = this.drag;
    if (!d) return;
    const lp = this.localPoint(e.ray, d.plane);
    if (!lp) return;
    const t = d.entry.t;
    const dayAt = (lp.x - TL0) / this.dayW;
    let res;
    if (d.mode === 'move') {
      const ns = Math.min(this.days - t.duration, Math.round(dayAt - d.offset));
      if (ns === t.start && d.lastKey !== null) return;
      res = moveTask(this.tasks, t.id, ns);
      this.message = res.clamped ? `⛔ „${t.name}” nie może zacząć się przed końcem poprzednika` : res.pushed.length ? `↪ Przesunięto następniki: ${res.pushed.length}` : '';
    } else {
      const nd = Math.min(this.days - t.start, Math.round(dayAt) - t.start);
      if (nd === t.duration && d.lastKey !== null) return;
      res = resizeTask(this.tasks, t.id, nd);
      this.message = res.pushed.length ? `↪ Przesunięto następniki: ${res.pushed.length}` : '';
    }
    const key = `${t.start}/${t.duration}`;
    if (key !== d.lastKey) {
      if (d.lastKey !== null) d.pointer.pulse(res?.clamped ? 0.8 : 0.25, res?.clamped ? 40 : 12);
      d.lastKey = key;
      this.refresh();
    }
  }

  endDrag() {
    if (!this.drag) return;
    this.drag.entry.lift = 0;
    this.drag = null;
    this.refresh();
  }

  doCompact() {
    compact(this.tasks);
    this.message = 'Wszystkie zadania ustawione najwcześniej jak to możliwe';
    this.refresh();
  }

  doReset() {
    const snap = this.snapshots.get(this.project.id);
    const m = byId(snap);
    this.tasks.forEach((t) => {
      t.start = m.get(t.id).start;
      t.duration = m.get(t.id).duration;
    });
    this.message = 'Przywrócono plan początkowy';
    this.refresh();
  }

  setHover(id, h) {
    if (h) this.hoverId = id;
    else if (this.hoverId === id && !this.drag) this.hoverId = null;
    this.bars.forEach((e, k) => e.bar.material.emissive.setHex(k === this.hoverId ? 0x333333 : 0x000000));
    this.drawBoard();
  }

  refresh() {
    this.critical = criticalSet(this.tasks);
    this.slack = slackMap(this.tasks);
    this.bars?.forEach((e) => (e.crit.visible = this.critical.has(e.t.id)));
    this.drawBoard();
  }

  // ---- rysowanie planszy ----
  drawBoard() {
    const p = this.project;
    const tasks = this.tasks;
    const today = dateToDay(p.startDate, new Date());
    const rowTop = this.pz(Z0 + HEADER_D);
    const rowBot = this.pz(Z0 + HEADER_D + 0.005 + tasks.length * this.rowH + 0.005);
    this.board.draw((ctx, W, H) => {
      ctx.fillStyle = '#0e1421';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(130,170,255,0.35)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      const x0 = this.px(TL0);
      const dayPx = this.dayW * this.kx;
      // kolumny dni / weekendy / tygodnie
      for (let d = 0; d < this.days; d++) {
        const date = dayToDate(p.startDate, d);
        const x = x0 + d * dayPx;
        const wd = date.getDay();
        if (wd === 0 || wd === 6) {
          ctx.fillStyle = 'rgba(255,255,255,0.035)';
          ctx.fillRect(x, rowTop, dayPx, rowBot - rowTop);
        }
        ctx.strokeStyle = wd === 1 ? 'rgba(140,170,230,0.28)' : 'rgba(140,170,230,0.08)';
        ctx.lineWidth = wd === 1 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(x, wd === 1 ? 14 : rowTop - 34);
        ctx.lineTo(x, rowBot);
        ctx.stroke();
        if (wd === 1) text(ctx, `${fmtDate(date)} · T${isoWeek(date)}`, x + 8, 34, { size: 20, weight: 600, color: theme.muted, maxWidth: dayPx * 7 - 12 });
        text(ctx, String(date.getDate()), x + dayPx / 2, rowTop - 18, { size: Math.min(16, dayPx * 0.6), color: wd === 0 || wd === 6 ? '#5c6886' : theme.muted, align: 'center' });
      }

      // nagłówek kolumny etykiet
      const end = dayToDate(p.startDate, projectEnd(tasks));
      text(ctx, 'Zadanie', 24, 34, { size: 26, weight: 700 });
      text(ctx, `Koniec: ${fmtDateLong(end)}`, 24, rowTop - 22, { size: 22, color: theme.amber, weight: 600 });

      // wiersze
      tasks.forEach((t, i) => {
        const cy = this.pz(this.rowZ(i));
        const rh = this.rowH * this.kz;
        if (t.id === this.hoverId) {
          ctx.fillStyle = 'rgba(74,163,255,0.10)';
          ctx.fillRect(4, cy - rh / 2, W - 8, rh);
        }
        ctx.strokeStyle = 'rgba(140,170,230,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, cy + rh / 2);
        ctx.lineTo(W, cy + rh / 2);
        ctx.stroke();
        if (this.critical.has(t.id)) {
          ctx.fillStyle = theme.red;
          ctx.fillRect(6, cy - rh * 0.32, 6, rh * 0.64);
        }
        ctx.beginPath();
        ctx.arc(32, cy, 9, 0, Math.PI * 2);
        ctx.fillStyle = STATUS[t.status].color;
        ctx.fill();
        text(ctx, t.name, 52, cy + 1, { size: Math.min(28, rh * 0.42), weight: 600, maxWidth: this.px(TL0) - 130 });
        const who = PEOPLE[t.who];
        text(ctx, t.who, this.px(TL0) - 20, cy + 1, { size: 20, weight: 700, color: who?.color ?? theme.muted, align: 'right' });

      });

      // zależności
      const map = byId(tasks);
      tasks.forEach((t, i) => {
        t.deps.forEach((dId) => {
          const d = map.get(dId);
          const j = tasks.indexOf(d);
          const xa = x0 + endOf(d) * dayPx;
          const ya = this.pz(this.rowZ(j));
          const xb = x0 + t.start * dayPx;
          const yb = this.pz(this.rowZ(i));
          const crit = this.critical.has(t.id) && this.critical.has(d.id) && endOf(d) === t.start;
          ctx.strokeStyle = crit ? 'rgba(255,93,108,0.8)' : 'rgba(170,190,230,0.45)';
          ctx.lineWidth = 3;
          const xm = Math.min(xa + 12, xb - 10 > xa ? xb - 10 : xa + 12);
          ctx.beginPath();
          ctx.moveTo(xa, ya);
          ctx.lineTo(xm, ya);
          ctx.lineTo(xm, yb);
          ctx.lineTo(xb - 4, yb);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(xb, yb);
          ctx.lineTo(xb - 12, yb - 7);
          ctx.lineTo(xb - 12, yb + 7);
          ctx.closePath();
          ctx.fillStyle = ctx.strokeStyle;
          ctx.fill();
        });
      });

      // linia "dziś"
      if (today >= 0 && today <= this.days) {
        const x = x0 + today * dayPx;
        ctx.strokeStyle = theme.red;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(x, rowTop - 6);
        ctx.lineTo(x, rowBot);
        ctx.stroke();
        ctx.setLineDash([]);
        text(ctx, 'dziś', x + 6, rowBot + 16, { size: 20, weight: 700, color: theme.red });
      }

      // stopka: legenda + info
      const fy = H - (FOOTER_D * this.kz) / 2;
      let lx = 24;
      const leg = [[STATUS.done.color, 'Zrobione'], [STATUS.doing.color, 'W trakcie'], [STATUS.todo.color, 'Do zrobienia'], [null, 'Ścieżka krytyczna']];
      leg.forEach(([c, l]) => {
        if (c) {
          roundRect(ctx, lx, fy - 10, 34, 20, 5);
          ctx.fillStyle = c;
          ctx.fill();
        } else {
          roundRect(ctx, lx, fy - 10, 34, 20, 5);
          ctx.fillStyle = '#8da2cf';
          ctx.fill();
          ctx.fillStyle = theme.red;
          ctx.fillRect(lx, fy - 3, 34, 6);
        }
        text(ctx, l, lx + 44, fy + 1, { size: 22, color: theme.muted });
        lx += 60 + ctx.measureText(l).width + 20;
      });
      const ht = tasks.find((x) => x.id === this.hoverId);
      let info = this.message;
      if (ht) {
        const s = this.slack.get(ht.id);
        info = `${ht.name}: ${fmtDate(dayToDate(p.startDate, ht.start))} → ${fmtDate(dayToDate(p.startDate, endOf(ht) - 1))} · ${ht.duration} dni · zapas ${Math.max(0, s)} dni` + (this.message && this.drag ? `   ${this.message}` : '');
      }
      if (info) text(ctx, info, W - 24, fy + 1, { size: 24, weight: 600, align: 'right', color: info.startsWith('⛔') || info.includes('⛔') ? theme.red : theme.text, maxWidth: W - lx - 40 });
    });
  }

  update(dt) {
    if (!this.bars) return;
    for (const [, e] of this.bars) {
      const { t, bar, handle } = e;
      bar.material.color.setHex(STATUS[t.status].hex);
      const tx = this.xOf(t.start + t.duration / 2);
      const tw = t.duration * this.dayW;
      bar.position.x = THREE.MathUtils.damp(bar.position.x, tx, 18, dt);
      bar.scale.x = THREE.MathUtils.damp(bar.scale.x, tw, 18, dt);
      const ty = 0.011 + e.lift * 0.025;
      bar.position.y = THREE.MathUtils.damp(bar.position.y, ty, 14, dt);
      handle.position.x = bar.position.x + bar.scale.x / 2 - 0.006;
      handle.position.y = bar.position.y + 0.003;
    }
  }
}
