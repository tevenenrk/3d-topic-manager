// Okno ustawień zadania – w stylu klasycznych planerów (MS Planner / Asana).
// Działa: nazwa, status, priorytet, start, czas trwania, osoby, postęp, poprzedniki, usuwanie.
// Makiety (na później): notatki, lista kontrolna, załączniki, komentarze.
import { ZonePanel, card, text, theme, zoneButton, avatar, STATUS, roundRect } from '../core/panel.js';
import { popIn, popOut } from '../core/tween.js';
import { PEOPLE } from '../data/demo.js';
import { moveTask, resizeTask, enforce, topoOrder, earliestStart, dayToDate, endOf, fmtDate } from '../core/schedule.js';

const PRIO = [['low', 'Niski'], ['normal', 'Normalny'], ['high', 'Wysoki'], ['urgent', 'Pilny']];

export class TaskDialog {
  constructor(app) {
    this.app = app;
    this.panel = new ZonePanel(0.96, 0.98, { ppm: 1000 });
    this.panel.visible = false;
    app.scene.add(this.panel);
    this.panel.bind(app.interaction);
    this.isOpen = false;
  }

  open(project, task, { onChange, onDelete } = {}) {
    Object.assign(this, { project, task, onChange, onDelete });
    this.isOpen = true;
    const { pos, yaw } = this.app.inFrontOfHead(1.0, 0.1);
    this.panel.position.copy(pos);
    this.panel.userData.baseScale = 0.78;
    this.panel.rotation.set(-0.08, yaw, 0, 'YXZ');
    this.panel.render((ctx, W, H, p) => this.paint(ctx, W, H, p));
    popIn(this.panel, { duration: 0.35, scale: 0.78 });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.app.keyboard.isOpen) this.app.keyboard.cancel();
    popOut(this.panel, { duration: 0.2 });
  }

  changed(msg) {
    this.panel.render();
    this.onChange?.();
    if (msg) this.app.toast.show(msg);
  }

  setDeps(dep) {
    const t = this.task;
    const tasks = this.project.tasks;
    if (t.deps.includes(dep)) t.deps = t.deps.filter((d) => d !== dep);
    else {
      t.deps.push(dep);
      try {
        topoOrder(tasks);
      } catch {
        t.deps.pop();
        this.app.toast.show('⛔ To połączenie utworzyłoby pętlę zależności', { color: theme.red });
        return;
      }
    }
    enforce(tasks);
    this.changed();
  }

  paint(ctx, W, H, p) {
    const t = this.task;
    const pr = this.project;
    card(ctx, 4, 4, W - 8, H - 8, { r: 30, fill: 'rgba(13,18,29,0.98)', stroke: theme.strokeHi, lw: 4 });
    text(ctx, 'Ustawienia zadania', 36, 48, { size: 34, weight: 800 });
    text(ctx, `${pr.code} · ${t.id}`, 36, 84, { size: 20, color: theme.muted });
    zoneButton(ctx, p, 'x', W - 92, 22, 64, 56, '', { iconName: 'close', onClick: () => this.close() });

    const L = (s, y) => text(ctx, s, 36, y, { size: 21, weight: 700, color: theme.muted });
    // nazwa
    L('Nazwa', 118);
    const nameHov = p.hoverId === 'name';
    card(ctx, 30, 134, W - 60, 60, { r: 14, fill: nameHov ? theme.cardHover : '#0b1018', stroke: nameHov ? theme.strokeHi : theme.stroke });
    text(ctx, t.name, 48, 165, { size: 30, weight: 650, maxWidth: W - 150 });
    text(ctx, '✎', W - 64, 165, { size: 28, color: theme.muted, align: 'center' });
    p.zone('name', 30, 134, W - 60, 60, () => this.app.keyboard.open({
      title: 'Nazwa zadania', value: t.name,
      onDone: (v) => { if (v) { t.name = v; this.changed(); } },
    }));

    // status + priorytet
    L('Status', 222);
    Object.entries(STATUS).forEach(([k, s], i) => {
      zoneButton(ctx, p, 'st' + k, 30 + i * 148, 238, 140, 50, s.label, { active: t.status === k, color: s.color, size: 21, onClick: () => {
        t.status = k;
        if (k === 'done') t.progress = 100;
        this.changed();
      } });
    });
    text(ctx, 'Priorytet', 500, 222, { size: 21, weight: 700, color: theme.muted });
    PRIO.forEach(([k, l], i) => {
      zoneButton(ctx, p, 'pr' + k, 496 + i * 108, 238, 102, 50, l, { active: (t.priority ?? 'normal') === k, color: k === 'urgent' ? theme.red : k === 'high' ? theme.amber : theme.accent, size: 19, onClick: () => { t.priority = k; this.changed(); } });
    });

    // terminy
    const start = dayToDate(pr.startDate, t.start);
    const end = dayToDate(pr.startDate, endOf(t) - 1);
    L('Start', 316);
    zoneButton(ctx, p, 's-', 30, 332, 56, 56, '−', { size: 32, onClick: () => { moveTask(pr.tasks, t.id, t.start - 1); this.changed(); } });
    card(ctx, 92, 332, 140, 56, { r: 12, fill: '#0b1018' });
    text(ctx, fmtDate(start), 162, 361, { size: 28, weight: 700, align: 'center' });
    zoneButton(ctx, p, 's+', 238, 332, 56, 56, '+', { size: 32, onClick: () => { moveTask(pr.tasks, t.id, t.start + 1); this.changed(); } });

    text(ctx, 'Czas trwania', 330, 316, { size: 21, weight: 700, color: theme.muted });
    zoneButton(ctx, p, 'd-', 326, 332, 56, 56, '−', { size: 32, onClick: () => { resizeTask(pr.tasks, t.id, t.duration - 1); this.changed(); } });
    const durHov = p.hoverId === 'dur';
    card(ctx, 388, 332, 140, 56, { r: 12, fill: durHov ? theme.cardHover : '#0b1018', stroke: durHov ? theme.strokeHi : null });
    text(ctx, `${t.duration} dni`, 458, 361, { size: 28, weight: 700, align: 'center' });
    p.zone('dur', 388, 332, 140, 56, () => this.app.keyboard.open({
      title: 'Czas trwania (dni)', value: String(t.duration), numeric: true,
      onDone: (v) => { const n = parseInt(v, 10); if (n > 0) { resizeTask(pr.tasks, t.id, n); this.changed(); } },
    }));
    zoneButton(ctx, p, 'd+', 534, 332, 56, 56, '+', { size: 32, onClick: () => { resizeTask(pr.tasks, t.id, t.duration + 1); this.changed(); } });
    text(ctx, 'Koniec', 630, 316, { size: 21, weight: 700, color: theme.muted });
    text(ctx, fmtDate(end), 630, 361, { size: 30, weight: 700 });
    const es = earliestStart(pr.tasks, t);
    if (t.start === es && t.deps.length) text(ctx, 'start = koniec poprzednika', 760, 361, { size: 18, color: theme.amber });

    // osoby
    L('Przypisani', 420);
    Object.entries(PEOPLE).forEach(([code, person], i) => {
      const on = t.people.includes(code);
      const x = 30 + i * 150;
      const hov = p.hoverId === 'pp' + code;
      card(ctx, x, 436, 142, 64, { r: 32, fill: on ? 'rgba(74,163,255,0.18)' : hov ? theme.cardHover : theme.card, stroke: on ? theme.strokeHi : theme.stroke });
      avatar(ctx, code, x + 32, 468, 23, person, { ring: on });
      text(ctx, person.name, x + 62, 469, { size: 19, weight: 600, color: on ? theme.text : theme.muted, maxWidth: 76 });
      p.zone('pp' + code, x, 436, 142, 64, () => {
        t.people = on ? t.people.filter((c) => c !== code) : [...t.people, code];
        this.changed();
      });
    });

    // postęp
    L('Postęp', 530);
    [0, 25, 50, 75, 100].forEach((v, i) => {
      zoneButton(ctx, p, 'pg' + v, 30 + i * 110, 546, 102, 46, `${v}%`, { active: (t.progress ?? 0) === v, color: theme.green, size: 21, onClick: () => { t.progress = v; this.changed(); } });
    });

    // poprzedniki
    L('Poprzedniki (zadanie zaczyna się po ich zakończeniu)', 622);
    let x = 30, y = 638;
    pr.tasks.filter((o) => o !== t).forEach((o) => {
      const on = t.deps.includes(o.id);
      ctx.font = `600 19px system-ui, sans-serif`;
      const label = o.name.length > 22 ? o.name.slice(0, 21) + '…' : o.name;
      const w = ctx.measureText(label).width + 30;
      if (x + w > W - 30) { x = 30; y += 44; }
      if (y > 760) return;
      const hov = p.hoverId === 'dep' + o.id;
      roundRect(ctx, x, y, w, 36, 18);
      ctx.fillStyle = on ? theme.accent : hov ? theme.cardHover : theme.card;
      ctx.fill();
      text(ctx, label, x + w / 2, y + 19, { size: 19, weight: 600, align: 'center', color: on ? '#0b1220' : theme.text });
      p.zone('dep' + o.id, x, y, w, 36, () => this.setDeps(o.id));
      x += w + 8;
    });

    // makiety – do zrobienia w kolejnej wersji
    const my = 812;
    [['Notatki', 'Dodaj notatkę…'], ['Lista kontrolna', '0 / 0 punktów'], ['Załączniki', 'Brak plików']].forEach(([a, b], i) => {
      const bx = 30 + i * 300;
      card(ctx, bx, my, 290, 74, { r: 14, fill: 'rgba(255,255,255,0.03)', stroke: 'rgba(130,170,255,0.15)' });
      text(ctx, a, bx + 18, my + 24, { size: 19, weight: 700, color: theme.muted });
      text(ctx, b + '  (wkrótce)', bx + 18, my + 52, { size: 18, color: '#5c6886' });
    });

    // stopka
    zoneButton(ctx, p, 'del', 30, H - 78, 230, 56, 'Usuń zadanie', { danger: true, iconName: 'trash', size: 22, onClick: () => this.remove() });
    zoneButton(ctx, p, 'ok', W - 230, H - 78, 200, 56, 'Gotowe', { active: true, size: 26, onClick: () => this.close() });
  }

  remove() {
    const pr = this.project;
    const id = this.task.id;
    pr.tasks.splice(pr.tasks.indexOf(this.task), 1);
    pr.tasks.forEach((o) => (o.deps = o.deps.filter((d) => d !== id)));
    this.close();
    this.app.toast.show(`Usunięto „${this.task.name}”`, { color: theme.red });
    this.onDelete?.();
  }
}
