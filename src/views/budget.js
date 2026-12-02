// Budżet projektu: pozycje kosztowe (kategoria, nazwa, ilość, cena), suma vs limit, podział na kategorie.
// Edycja: klik w nazwę/cenę = klawiatura, klik w kategorię = następna kategoria, +/− = ilość.
import { View } from './base.js';
import { ZonePanel, card, text, theme, zoneButton, progressBar, icon } from '../core/panel.js';
import { fmtPLN, budgetSum } from '../data/demo.js';

const CATS = ['Mechanika', 'Napędy', 'Pneumatyka', 'Elektryka', 'Automatyka', 'Robotyka', 'Robocizna', 'Inne'];
const CAT_COLORS = ['#4aa3ff', '#3ecf8e', '#5ad1e6', '#f5b742', '#ff7aa8', '#a77bff', '#ff7a59', '#8f9cb9'];
const ROWS = 11;
const ROW_H = 54;

export class BudgetView extends View {
  build(p) {
    this.scroll = 0;
    this.sheet = new ZonePanel(1.66, 1.0, { ppm: 1000 });
    this.sheet.position.set(0, 1.36, -1.32);
    this.root.add(this.sheet);
    this._interactive.push(this.sheet);
    this.sheet.bind(this.app.interaction);
    this.sheet.render((ctx, W, H, z) => this.paint(ctx, W, H, z));
  }

  get items() {
    return this.project.budget.items;
  }

  redraw() {
    this.sheet.render();
  }

  edit(item, field) {
    const kb = this.app.keyboard;
    if (field === 'name') {
      kb.open({ title: 'Nazwa pozycji', value: item.name, onDone: (v) => { if (v) { item.name = v; this.redraw(); } } });
    } else {
      kb.open({
        title: field === 'price' ? 'Cena jednostkowa [zł]' : 'Ilość', value: String(item[field]), numeric: true,
        onDone: (v) => {
          const n = parseFloat(v.replace(/\s/g, '').replace(',', '.'));
          if (Number.isFinite(n) && n >= 0) {
            item[field] = n;
            this.redraw();
          }
        },
      });
    }
  }

  addItem() {
    const item = { id: 'b' + Date.now().toString(36), cat: 'Inne', name: 'Nowa pozycja', qty: 1, price: 0 };
    this.app.keyboard.open({
      title: 'Nazwa nowej pozycji', value: '',
      onDone: (v) => {
        item.name = v || 'Nowa pozycja';
        this.items.push(item);
        this.scroll = Math.max(0, this.items.length - ROWS);
        this.redraw();
        this.edit(item, 'price');
      },
    });
  }

  paint(ctx, W, H, z) {
    const p = this.project;
    const items = this.items;
    const sum = budgetSum(p);
    const limit = p.budget.limit;
    const k = sum / limit;
    card(ctx, 4, 4, W - 8, H - 8, { r: 30 });

    // nagłówek
    icon(ctx, 'budget', 56, 56, 48, theme.accent);
    text(ctx, 'Budżet projektu', 96, 46, { size: 38, weight: 800 });
    text(ctx, `${p.num} · ${p.name}`, 96, 82, { size: 22, color: theme.muted });
    const col = k > 1 ? theme.red : k > 0.9 ? theme.amber : theme.green;
    text(ctx, fmtPLN(sum), 1040, 46, { size: 40, weight: 800, align: 'right' });
    text(ctx, 'suma pozycji', 1040, 82, { size: 20, color: theme.muted, align: 'right' });
    const limHov = z.hoverId === 'limit';
    card(ctx, 1070, 18, 260, 80, { r: 16, fill: limHov ? theme.cardHover : theme.card, stroke: limHov ? theme.strokeHi : theme.stroke });
    text(ctx, 'Limit ✎', 1090, 40, { size: 19, color: theme.muted });
    text(ctx, fmtPLN(limit), 1090, 74, { size: 28, weight: 700 });
    z.zone('limit', 1070, 18, 260, 80, () => this.app.keyboard.open({
      title: 'Limit budżetu [zł]', value: String(limit), numeric: true,
      onDone: (v) => { const n = parseFloat(v.replace(/\s/g, '').replace(',', '.')); if (n > 0) { p.budget.limit = n; this.redraw(); } },
    }));
    const left = limit - sum;
    text(ctx, left >= 0 ? 'Pozostało' : 'Przekroczono', 1350, 40, { size: 19, color: theme.muted });
    text(ctx, fmtPLN(Math.abs(left)), 1350, 74, { size: 28, weight: 700, color: col });
    progressBar(ctx, 36, 118, W - 72, 18, Math.min(1, k), col);
    text(ctx, `${Math.round(k * 100)}% limitu`, W - 36, 152, { size: 18, color: theme.muted, align: 'right' });

    // tabela
    const tx = 36, ty = 170;
    const cols = [['Kategoria', 0], ['Pozycja', 170], ['Ilość', 590], ['Cena jedn.', 790], ['Wartość', 1010]];
    cols.forEach(([l, x]) => text(ctx, l, tx + x + (x >= 790 ? 170 : 0), ty + 18, { size: 20, weight: 700, color: theme.muted, align: x >= 790 ? 'right' : 'left' }));
    ctx.fillStyle = 'rgba(130,170,255,0.2)';
    ctx.fillRect(tx, ty + 36, 1200, 2);
    const vis = items.slice(this.scroll, this.scroll + ROWS);
    vis.forEach((it, i) => {
      const y = ty + 44 + i * ROW_H;
      const cy = y + ROW_H / 2;
      if (i % 2) {
        ctx.fillStyle = 'rgba(255,255,255,0.025)';
        ctx.fillRect(tx, y, 1200, ROW_H);
      }
      const ci = Math.max(0, CATS.indexOf(it.cat));
      // kategoria (klik = następna)
      const cHov = z.hoverId === 'cat' + it.id;
      card(ctx, tx, y + 8, 158, ROW_H - 16, { r: 12, fill: cHov ? theme.cardHover : 'rgba(255,255,255,0.04)', stroke: null });
      ctx.fillStyle = CAT_COLORS[ci];
      ctx.beginPath();
      ctx.arc(tx + 18, cy, 7, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, it.cat, tx + 32, cy + 1, { size: 20, weight: 600, maxWidth: 120 });
      z.zone('cat' + it.id, tx, y + 8, 158, ROW_H - 16, () => { it.cat = CATS[(ci + 1) % CATS.length]; this.redraw(); });
      // nazwa
      const nHov = z.hoverId === 'nm' + it.id;
      if (nHov) card(ctx, tx + 166, y + 6, 410, ROW_H - 12, { r: 10, fill: theme.cardHover, stroke: null });
      text(ctx, it.name, tx + 176, cy + 1, { size: 23, weight: 600, maxWidth: 395 });
      z.zone('nm' + it.id, tx + 166, y + 6, 410, ROW_H - 12, () => this.edit(it, 'name'));
      // ilość
      zoneButton(ctx, z, 'q-' + it.id, tx + 590, y + 9, 40, ROW_H - 18, '−', { size: 24, onClick: () => { it.qty = Math.max(0, it.qty - 1); this.redraw(); } });
      const qHov = z.hoverId === 'qty' + it.id;
      if (qHov) card(ctx, tx + 634, y + 9, 92, ROW_H - 18, { r: 10, fill: theme.cardHover, stroke: null });
      text(ctx, String(it.qty), tx + 680, cy + 1, { size: 23, weight: 700, align: 'center' });
      z.zone('qty' + it.id, tx + 634, y + 9, 92, ROW_H - 18, () => this.edit(it, 'qty'));
      zoneButton(ctx, z, 'q+' + it.id, tx + 730, y + 9, 40, ROW_H - 18, '+', { size: 24, onClick: () => { it.qty += 1; this.redraw(); } });
      // cena
      const pHov = z.hoverId === 'pr' + it.id;
      if (pHov) card(ctx, tx + 790, y + 6, 172, ROW_H - 12, { r: 10, fill: theme.cardHover, stroke: null });
      text(ctx, fmtPLN(it.price, ''), tx + 952, cy + 1, { size: 23, align: 'right' });
      z.zone('pr' + it.id, tx + 790, y + 6, 172, ROW_H - 12, () => this.edit(it, 'price'));
      // wartość
      text(ctx, fmtPLN(it.qty * it.price, ''), tx + 1170, cy + 1, { size: 24, weight: 700, align: 'right' });
      zoneButton(ctx, z, 'del' + it.id, tx + 1178, y + 10, 36, ROW_H - 20, '', { iconName: 'close', muted: true, onClick: () => { items.splice(items.indexOf(it), 1); this.scroll = Math.max(0, Math.min(this.scroll, items.length - ROWS)); this.redraw(); } });
    });
    const by = ty + 44 + ROWS * ROW_H + 12;
    zoneButton(ctx, z, 'add', tx, by, 300, 58, 'Dodaj pozycję', { iconName: 'plus', size: 24, onClick: () => this.addItem() });
    if (items.length > ROWS) {
      text(ctx, `${this.scroll + 1}–${Math.min(items.length, this.scroll + ROWS)} z ${items.length}`, tx + 520, by + 30, { size: 20, color: theme.muted });
      zoneButton(ctx, z, 'up', tx + 680, by, 70, 58, '▲', { size: 24, onClick: () => { this.scroll = Math.max(0, this.scroll - 5); this.redraw(); } });
      zoneButton(ctx, z, 'down', tx + 760, by, 70, 58, '▼', { size: 24, onClick: () => { this.scroll = Math.min(items.length - ROWS, this.scroll + 5); this.redraw(); } });
    }
    text(ctx, 'Klik: nazwa/cena/ilość = edycja · kategoria = zmień', tx + 1200, by + 30, { size: 18, color: theme.muted, align: 'right' });

    // podział na kategorie
    const rx = 1272, rw = W - rx - 36;
    card(ctx, rx, 170, rw, 640, { r: 20, fill: 'rgba(255,255,255,0.03)', stroke: null });
    text(ctx, 'Wg kategorii', rx + 20, 200, { size: 24, weight: 700 });
    const byCat = CATS.map((c, i) => ({ c, i, v: items.filter((x) => x.cat === c).reduce((s, x) => s + x.qty * x.price, 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    const max = Math.max(1, ...byCat.map((x) => x.v));
    byCat.forEach((x, j) => {
      const y = 236 + j * 70;
      text(ctx, x.c, rx + 20, y + 10, { size: 20, weight: 600 });
      text(ctx, `${Math.round((x.v / Math.max(1, sum)) * 100)}%`, rx + rw - 20, y + 10, { size: 19, color: theme.muted, align: 'right' });
      ctx.fillStyle = CAT_COLORS[x.i];
      ctx.fillRect(rx + 20, y + 26, (rw - 40) * (x.v / max), 14);
      text(ctx, fmtPLN(x.v), rx + 20, y + 54, { size: 17, color: theme.muted });
    });
  }
}

