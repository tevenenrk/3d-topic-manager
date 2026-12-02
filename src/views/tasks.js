// Lista zadań jako tablica Kanban: Do zrobienia / W trakcie / Zrobione.
//  * karty przeciągasz promieniem między kolumnami (status synchronizuje się z Ganttem),
//  * po lewej paleta zespołu: kliknij osobę = "kopiuj", kliknij kartę = "wklej" (przypisz);
//    albo przeciągnij ikonkę osoby prosto na kartę,
//  * kliknięcie karty (bez osoby w schowku) otwiera okno ustawień zadania.
import * as THREE from 'three';
import { View } from './base.js';
import { Panel, card, text, theme, STATUS, roundRect, avatar } from '../core/panel.js';
import { PEOPLE } from '../data/demo.js';
import { dayToDate, endOf, fmtDate, criticalSet } from '../core/schedule.js';

const BW = 1.56;
const BH = 1.0;
const COLS = ['todo', 'doing', 'done'];
const CARD_W = 0.46;
const CARD_H = 0.078;
const CARD_GAP = 0.012;
const TOKEN = 0.075;

export class TasksView extends View {
  build(p) {
    this.boardGroup = new THREE.Group();
    this.boardGroup.position.set(0.08, 1.32, -1.3);
    this.root.add(this.boardGroup);
    this.clip = null;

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
        onClick: () => this.clickCard(c),
      });
      return c;
    });

    // paleta zespołu
    const codes = Object.keys(PEOPLE);
    this.palette = new Panel(0.2, 0.16 + codes.length * (TOKEN + 0.018), { ppm: 1000 });
    this.palette.position.set(-BW / 2 - 0.13, BH / 2 - this.palette.heightM / 2, 0);
    this.boardGroup.add(this.palette);
    this.tokens = codes.map((code, i) => {
      const tok = new Panel(0.18, TOKEN, { ppm: 1400 });
      tok.userData.code = code;
      tok.position.set(this.palette.position.x, this.palette.position.y + this.palette.heightM / 2 - 0.12 - i * (TOKEN + 0.018), 0.01);
      tok.userData.home = tok.position.clone();
      this.boardGroup.add(tok);
      this.drawToken(tok);
      this.interactive(tok, {
        onHover: (h) => {
          tok.userData.hover = h;
          this.drawToken(tok);
        },
        onClick: () => this.copyPerson(code),
        onDragStart: (e) => this.startTokenDrag(tok, e),
        onDrag: (e) => this.doTokenDrag(e),
        onDragEnd: () => this.endTokenDrag(),
      });
      return tok;
    });
    this.drawPalette();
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
      const done = counts.done / Math.max(1, p.tasks.length);
      text(ctx, `Postęp: ${Math.round(done * 100)}%  ·  przeciągnij kartę = zmiana statusu  ·  kliknij kartę = ustawienia`, W / 2, H - 40, { size: 24, color: theme.muted, align: 'center' });
    });
  }

  drawCard(c) {
    const t = c.userData.task;
    const p = this.project;
    const hov = c.userData.hover || this.drag?.card === c || this.tokenTarget === c;
    const due = dayToDate(p.startDate, endOf(t) - 1);
    c.draw((ctx, W, H) => {
      const paste = this.clip && c.userData.hover;
      card(ctx, 3, 3, W - 6, H - 6, { r: 18, fill: hov ? theme.cardHover : theme.card, stroke: paste ? theme.green : hov ? theme.strokeHi : 'rgba(130,170,255,0.18)', lw: hov ? 5 : 3 });
      ctx.fillStyle = STATUS[t.status].color;
      roundRect(ctx, 3, 3, 12, H - 6, 6);
      ctx.fill();
      const n = Math.min(4, t.people.length);
      const avW = n ? 44 + (n - 1) * 34 : 0;
      text(ctx, t.name, 34, H * 0.36, { size: 34, weight: 650, maxWidth: W - 60 - avW, color: t.status === 'done' ? theme.muted : theme.text });
      const meta = `${fmtDate(dayToDate(p.startDate, t.start))} – ${fmtDate(due)} · ${t.duration} dni`;
      text(ctx, meta, 34, H * 0.72, { size: 24, color: theme.muted });
      if (t.priority === 'urgent' || t.priority === 'high') text(ctx, t.priority === 'urgent' ? 'pilne' : 'wysoki', 300, H * 0.72, { size: 22, weight: 700, color: t.priority === 'urgent' ? theme.red : theme.amber });
      else if (this.critical?.has(t.id) && t.status !== 'done') text(ctx, 'krytyczne', 300, H * 0.72, { size: 22, weight: 700, color: theme.red });
      for (let i = n - 1; i >= 0; i--) {
        const code = t.people[i];
        avatar(ctx, code, W - 40 - (n - 1 - i) * 34, H / 2, 26, PEOPLE[code], { ring: true });
      }
      if (paste) text(ctx, `+ ${this.clip}`, W - 40 - avW, H * 0.36, { size: 24, weight: 800, color: theme.green, align: 'right' });
    });
  }

  drawPalette() {
    this.palette.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 24 });
      text(ctx, 'Zespół', W / 2, 44, { size: 30, weight: 700, align: 'center' });
      text(ctx, this.clip ? 'w schowku' : 'kopiuj → wklej', W / 2, 80, { size: 18, color: this.clip ? theme.green : theme.muted, align: 'center' });
    });
  }

  drawToken(tok) {
    const code = tok.userData.code;
    const person = PEOPLE[code];
    const sel = this.clip === code;
    tok.draw((ctx, W, H) => {
      card(ctx, 3, 3, W - 6, H - 6, { r: H / 2, fill: sel ? 'rgba(62,207,142,0.25)' : tok.userData.hover ? theme.cardHover : theme.card, stroke: sel ? theme.green : tok.userData.hover ? theme.strokeHi : theme.stroke, lw: 4 });
      avatar(ctx, code, H / 2, H / 2, H * 0.36, person, { ring: sel });
      text(ctx, person.name, H + 4, H * 0.4, { size: 24, weight: 700, maxWidth: W - H - 10 });
      text(ctx, person.role, H + 4, H * 0.72, { size: 17, color: theme.muted, maxWidth: W - H - 10 });
    });
  }

  // ---- kopiuj / wklej osoby ----
  copyPerson(code) {
    this.clip = this.clip === code ? null : code;
    this.tokens.forEach((t) => this.drawToken(t));
    this.drawPalette();
    if (this.clip) this.app.toast.show(`Skopiowano: ${PEOPLE[code].name} – kliknij zadanie, aby wkleić`, { color: theme.green });
  }

  assign(t, code) {
    if (t.people.includes(code)) {
      this.app.toast.show(`${PEOPLE[code].name} jest już w „${t.name}”`);
      return;
    }
    t.people.push(code);
    this.app.toast.show(`${PEOPLE[code].name} → „${t.name}”`, { color: theme.green });
    this.cards.forEach((c) => this.drawCard(c));
  }

  clickCard(c) {
    const t = c.userData.task;
    if (this.clip) return this.assign(t, this.clip);
    this.app.taskDialog.open(this.project, t, {
      onChange: () => {
        this.critical = criticalSet(this.project.tasks);
        this.layout();
        this.cards.forEach((x) => this.drawCard(x));
      },
      onDelete: () => this.open(this.project),
    });
  }

  boardPoint(ray, plane) {
    const p = new THREE.Vector3();
    if (!ray.intersectPlane(plane, p)) return null;
    return this.boardGroup.worldToLocal(p);
  }

  boardPlane(point) {
    const n = new THREE.Vector3(0, 0, 1).transformDirection(this.boardGroup.matrixWorld);
    return new THREE.Plane().setFromNormalAndCoplanarPoint(n, point);
  }

  startTokenDrag(tok, e) {
    // przeciągamy kopię ikonki – oryginał zostaje w palecie
    const ghost = new Panel(TOKEN, TOKEN, { ppm: 1400 });
    const code = tok.userData.code;
    ghost.draw((ctx, W, H) => avatar(ctx, code, W / 2, H / 2, W * 0.45, PEOPLE[code], { ring: true }));
    ghost.position.copy(tok.position).setZ(0.06);
    this.boardGroup.add(ghost);
    this.tokenDrag = { code, ghost, plane: this.boardPlane(e.hit.point), pointer: e.pointer };
  }

  doTokenDrag(e) {
    const d = this.tokenDrag;
    if (!d) return;
    const p = this.boardPoint(e.ray, d.plane);
    if (!p) return;
    d.ghost.position.set(p.x, p.y, 0.06);
    const target = this.cards.find((c) => Math.abs(c.position.x - p.x) < CARD_W / 2 && Math.abs(c.position.y - p.y) < CARD_H / 2) ?? null;
    if (target !== this.tokenTarget) {
      const prev = this.tokenTarget;
      this.tokenTarget = target;
      if (prev) this.drawCard(prev);
      if (target) {
        this.drawCard(target);
        d.pointer.pulse(0.3, 15);
      }
    }
  }

  endTokenDrag() {
    const d = this.tokenDrag;
    if (!d) return;
    this.tokenDrag = null;
    this.boardGroup.remove(d.ghost);
    d.ghost.dispose();
    const target = this.tokenTarget;
    this.tokenTarget = null;
    if (target) {
      this.drawCard(target);
      this.assign(target.userData.task, d.code);
    }
  }

  // ---- przeciąganie kart ----
  startDrag(c, e) {
    const plane = this.boardPlane(e.hit.point);
    const lp = this.boardGroup.worldToLocal(e.hit.point.clone());
    this.drag = { card: c, plane, offset: lp.sub(c.position), pointer: e.pointer };
    c.position.z = 0.05;
    c.renderOrder = 5;
    this.drawCard(c);
  }

  doDrag(e) {
    const d = this.drag;
    if (!d) return;
    const p = this.boardPoint(e.ray, d.plane);
    if (!p) return;
    p.sub(d.offset);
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
      if (newStatus === 'done') t.progress = 100;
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
