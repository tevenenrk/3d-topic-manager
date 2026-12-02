// Dokumentacja: przykładowy schemat elektryczny (3 arkusze) rysowany wektorowo na canvas.
// W wersji docelowej: PDF renderowany przez pdf.js do tekstury (strona po stronie).
import * as THREE from 'three';
import { View } from './base.js';
import { Panel } from '../core/panel.js';
import { animateTo } from '../core/tween.js';

const PW = 1.4;
const PH = 0.99;
const VW = 1400; // wirtualne jednostki rysunku
const VH = 990;
const SHEETS = { power: 'Zasilanie 3×400 V AC', control: 'Obwody sterowania 24 V DC', plc: 'Sterownik PLC – wejścia/wyjścia' };

export class DocsView extends View {
  build(p) {
    this.page = 0;
    this.pages = p.docs;
    this.holder = new THREE.Group();
    this.home = new THREE.Vector3(0, 1.38, -1.28);
    this.holder.position.copy(this.home);
    this.root.add(this.holder);

    this.sheet = new Panel(PW, PH, { ppm: 1460 });
    this.sheet.material.transparent = false;
    this.holder.add(this.sheet);
    this.interactive(this.sheet, {
      onGrab: (e) => {
        this.grabbedBy = e.pointer;
        e.pointer.grip.attach(this.holder);
      },
      onRelease: () => {
        this.grabbedBy = null;
        this.root.attach(this.holder);
      },
      onZoom: (d) => this.holder.scale.setScalar(THREE.MathUtils.clamp(this.holder.scale.x * (1 + d), 0.3, 4)),
      onClick: (e) => {
        // klik w prawą / lewą połowę = następna / poprzednia strona
        if (e.hit?.uv) this.go(e.hit.uv.x > 0.5 ? 1 : -1);
      },
    });

    const bar = new THREE.Group();
    bar.position.set(0, 0.8, -1.1);
    bar.rotation.x = -0.55;
    this.root.add(bar);
    const prev = this.button({ iconName: 'back', w: 0.08, h: 0.07, onClick: () => this.go(-1) });
    this.pageBtn = this.button({ label: '', w: 0.5, h: 0.07, onClick: () => this.go(1) });
    const next = this.button({ iconName: 'next', w: 0.08, h: 0.07, onClick: () => this.go(1) });
    const zoomIn = this.button({ label: '+', w: 0.07, h: 0.07, onClick: () => this.zoom(1.2) });
    const zoomOut = this.button({ label: '−', w: 0.07, h: 0.07, onClick: () => this.zoom(1 / 1.2) });
    const reset = this.button({ iconName: 'reset', w: 0.07, h: 0.07, onClick: () => this.resetPose() });
    prev.position.x = -0.32;
    this.pageBtn.position.x = 0.0;
    next.position.x = 0.32;
    zoomOut.position.x = 0.42;
    zoomIn.position.x = 0.5;
    reset.position.x = 0.58;
    bar.add(prev, this.pageBtn, next, zoomIn, zoomOut, reset);
    this.render();
  }

  go(d) {
    this.page = (this.page + d + this.pages.length) % this.pages.length;
    this.render();
  }

  zoom(f) {
    const s = THREE.MathUtils.clamp(this.holder.scale.x * f, 0.6, 2.2);
    animateTo(this.holder, { scale: s, duration: 0.3 });
  }

  resetPose() {
    if (this.grabbedBy) return;
    animateTo(this.holder, { position: this.home, quaternion: new THREE.Quaternion(), scale: 1, duration: 0.6 });
  }

  render() {
    const kind = this.pages[this.page];
    this.pageBtn.setLabel(`Ark. ${this.page + 1}/${this.pages.length}: ${SHEETS[kind]}`);
    this.sheet.draw((ctx, W, H) => {
      ctx.scale(W / VW, H / VH);
      drawSheet(ctx, kind, this.project, this.page + 1, this.pages.length);
    });
  }

  onClose() {
    if (this.grabbedBy) {
      this.root.attach(this.holder);
      this.grabbedBy = null;
    }
  }
}

// ======================= rysowanie schematów =======================
const INK = '#1a1f2b';
const BLUE = '#1f4fbf';

function L(ctx, ...pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) (i ? ctx.lineTo : ctx.moveTo).call(ctx, pts[i], pts[i + 1]);
  ctx.stroke();
}
function T(ctx, s, x, y, { size = 13, align = 'left', weight = 400, color = INK, base = 'middle' } = {}) {
  ctx.font = `${weight} ${size}px "Segoe UI", Roboto, Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.fillText(s, x, y);
}
function dot(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
}

function frame(ctx, p, title, num, total) {
  ctx.fillStyle = '#fbfaf5';
  ctx.fillRect(0, 0, VW, VH);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, VW - 36, VH - 36);
  ctx.lineWidth = 1;
  // podziałka kolumn
  for (let i = 0; i < 8; i++) {
    const x = 18 + ((VW - 36) / 8) * i;
    L(ctx, x, 18, x, 32);
    T(ctx, String(i + 1), x + (VW - 36) / 16, 26, { size: 11, align: 'center' });
  }
  L(ctx, 18, 32, VW - 18, 32);
  // tabliczka
  const bx = VW - 18 - 460, by = VH - 18 - 110;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx, by, 460, 110);
  L(ctx, bx, by + 40, bx + 460, by + 40);
  L(ctx, bx, by + 75, bx + 460, by + 75);
  L(ctx, bx + 300, by + 40, bx + 300, by + 110);
  T(ctx, p.name, bx + 12, by + 20, { size: 17, weight: 700 });
  T(ctx, title, bx + 12, by + 58, { size: 15, weight: 600 });
  T(ctx, 'Opracował: P. Zieliński · Sprawdził: J. K.', bx + 12, by + 93, { size: 11 });
  T(ctx, `Rys. ${p.code}-E0${num}`, bx + 310, by + 58, { size: 13, weight: 700 });
  T(ctx, `Arkusz ${num}/${total} · rew. B`, bx + 310, by + 93, { size: 12 });
  T(ctx, 'DOKUMENTACJA DEMONSTRACYJNA', 36, VH - 34, { size: 11, color: '#8a8f99' });
}

function breaker3(ctx, xs, y, label, rating) {
  xs.forEach((x) => {
    L(ctx, x, y - 30, x, y - 10);
    L(ctx, x, y - 10, x - 10, y + 12);
    L(ctx, x - 4, y - 14, x + 4, y - 6);
    L(ctx, x - 4, y - 6, x + 4, y - 14);
    L(ctx, x, y + 12, x, y + 30);
  });
  ctx.setLineDash([4, 4]);
  L(ctx, xs[0] - 6, y + 1, xs[xs.length - 1] - 4, y + 1);
  ctx.setLineDash([]);
  ctx.strokeRect(xs[xs.length - 1] + 6, y - 8, 14, 14);
  T(ctx, label, xs[0] - 22, y - 4, { size: 14, weight: 700, align: 'right', color: BLUE });
  T(ctx, rating, xs[0] - 22, y + 13, { size: 11, align: 'right' });
}

function contactor3(ctx, xs, y, label) {
  xs.forEach((x) => {
    L(ctx, x, y - 30, x, y - 10);
    L(ctx, x, y + 12, x - 11, y - 10);
    ctx.beginPath();
    ctx.arc(x, y - 10, 3, 0, Math.PI);
    ctx.stroke();
    L(ctx, x, y + 12, x, y + 30);
  });
  ctx.setLineDash([4, 4]);
  L(ctx, xs[0] - 6, y + 1, xs[xs.length - 1] - 6, y + 1);
  ctx.setLineDash([]);
  T(ctx, label, xs[0] - 22, y, { size: 14, weight: 700, align: 'right', color: BLUE });
}

function motor(ctx, x, y, label, desc) {
  ctx.beginPath();
  ctx.arc(x, y, 40, 0, Math.PI * 2);
  ctx.stroke();
  T(ctx, 'M', x, y - 8, { size: 24, weight: 700, align: 'center' });
  T(ctx, '3~', x, y + 18, { size: 15, align: 'center' });
  T(ctx, label, x + 52, y - 10, { size: 14, weight: 700, color: BLUE });
  T(ctx, desc, x + 52, y + 10, { size: 11 });
}

function terminals(ctx, xs, y, names, label) {
  xs.forEach((x, i) => {
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#fbfaf5';
    ctx.fill();
    ctx.stroke();
    T(ctx, names[i], x + 8, y - 9, { size: 10 });
  });
  T(ctx, label, xs[0] - 22, y, { size: 12, weight: 700, align: 'right', color: BLUE });
}

function drawPower(ctx, p) {
  const rails = [['L1', 130], ['L2', 152], ['L3', 174], ['N', 196], ['PE', 218]];
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  rails.forEach(([n, y]) => {
    if (n === 'PE') ctx.setLineDash([12, 4, 3, 4]);
    L(ctx, 210, y, 1330, y);
    ctx.setLineDash([]);
    T(ctx, n, 1340, y, { size: 12, weight: 700 });
  });
  // zasilanie i wyłącznik główny
  T(ctx, '3/N/PE AC 400/230 V 50 Hz', 40, 70, { size: 13, weight: 700 });
  T(ctx, 'z rozdzielni RG-1, kabel YKY 5×10', 40, 88, { size: 11 });
  [130, 152, 174].forEach((y) => {
    L(ctx, 40, y, 110, y);
    L(ctx, 110, y, 132, y - 12);
    L(ctx, 140, y, 210, y);
  });
  L(ctx, 40, 196, 210, 196);
  ctx.setLineDash([12, 4, 3, 4]);
  L(ctx, 40, 218, 210, 218);
  ctx.setLineDash([4, 4]);
  L(ctx, 121, 112, 121, 180);
  ctx.setLineDash([]);
  T(ctx, '-Q1', 121, 100, { size: 14, weight: 700, color: BLUE, align: 'center' });
  T(ctx, 'Wyłącznik główny 63 A', 121, 240, { size: 11, align: 'center' });

  const branch = (x0, n, f, k, m, desc, rating) => {
    const xs = [x0, x0 + 20, x0 + 40];
    xs.forEach((x, i) => {
      dot(ctx, x, rails[i][1]);
      L(ctx, x, rails[i][1], x, 280);
    });
    breaker3(ctx, xs, 310, f, rating);
    xs.forEach((x) => L(ctx, x, 340, x, 400));
    contactor3(ctx, xs, 430, k);
    xs.forEach((x) => L(ctx, x, 460, x, 540));
    terminals(ctx, xs, 545, ['U' + n, 'V' + n, 'W' + n], '-X1');
    xs.forEach((x, i) => L(ctx, x, 550, x, 590, x0 + 20 + (i - 1) * 14, 623));
    motor(ctx, x0 + 20, 660, m, desc);
    // PE
    ctx.setLineDash([12, 4, 3, 4]);
    dot(ctx, x0 + 70, 218);
    L(ctx, x0 + 70, 218, x0 + 70, 700, x0 + 50, 700);
    ctx.setLineDash([]);
  };
  branch(330, 1, '-F1', '-K1', '-M1', 'Napęd taśmy 0,75 kW', '1,6–2,5 A');
  branch(560, 2, '-F2', '-K2', '-M2', 'Pompa podciśnienia 1,1 kW', '2,5–4 A');
  branch(790, 3, '-F3', '-K3', '-M3', 'Wentylator szafy 0,12 kW', '0,4–0,63 A');

  // zasilacz 24 V
  const xL = 1060, xN = 1100;
  dot(ctx, xL, 130);
  dot(ctx, xN, 196);
  L(ctx, xL, 130, xL, 280);
  L(ctx, xN, 196, xN, 280);
  breaker3(ctx, [xL, xN], 310, '-F4', 'B6, 2P');
  L(ctx, xL, 340, xL, 420);
  L(ctx, xN, 340, xN, 420);
  ctx.strokeRect(1030, 420, 100, 120);
  T(ctx, '-T1', 1020, 440, { size: 14, weight: 700, color: BLUE, align: 'right' });
  T(ctx, '230 V AC', 1080, 450, { size: 12, align: 'center' });
  L(ctx, 1045, 480, 1115, 480);
  T(ctx, '24 V DC', 1080, 505, { size: 12, align: 'center' });
  T(ctx, '10 A', 1080, 525, { size: 11, align: 'center' });
  L(ctx, xL, 540, xL, 620);
  L(ctx, xN, 540, xN, 620);
  T(ctx, '+24V', xL, 635, { size: 12, weight: 700, align: 'center' });
  T(ctx, '0V', xN, 635, { size: 12, weight: 700, align: 'center' });
  T(ctx, '→ /2.1', 1080, 660, { size: 12, align: 'center', color: BLUE });

  T(ctx, 'Uwagi:', 40, 820, { size: 13, weight: 700 });
  T(ctx, '1. Przekroje przewodów silnikowych 4×1,5 mm² (OWY / ekranowany przy falowniku).', 40, 842, { size: 12 });
  T(ctx, '2. Nastawy wyłączników silnikowych wg tabliczek znamionowych silników.', 40, 862, { size: 12 });
}

function contactNO(ctx, x, y, label, sub, button = false) {
  L(ctx, x, y - 34, x, y - 12);
  L(ctx, x, y + 14, x - 13, y - 12);
  L(ctx, x, y + 14, x, y + 34);
  if (button) {
    ctx.setLineDash([3, 3]);
    L(ctx, x - 7, y, x - 30, y);
    ctx.setLineDash([]);
    L(ctx, x - 30, y - 8, x - 30, y + 8);
  }
  T(ctx, label, x + 12, y - 6, { size: 13, weight: 700, color: BLUE });
  if (sub) T(ctx, sub, x + 12, y + 10, { size: 10 });
}
function contactNC(ctx, x, y, label, sub, kind) {
  L(ctx, x, y - 34, x, y - 12);
  L(ctx, x, y - 12, x + 12, y - 12);
  L(ctx, x, y + 14, x + 14, y - 16);
  L(ctx, x, y + 14, x, y + 34);
  if (kind) {
    ctx.setLineDash([3, 3]);
    L(ctx, x + 6, y, x - 26, y);
    ctx.setLineDash([]);
    if (kind === 'estop') {
      ctx.beginPath();
      ctx.arc(x - 30, y, 10, Math.PI / 2, -Math.PI / 2);
      ctx.stroke();
      L(ctx, x - 30, y - 10, x - 30, y + 10);
    } else L(ctx, x - 26, y - 8, x - 26, y + 8);
  }
  T(ctx, label, x + 18, y - 6, { size: 13, weight: 700, color: BLUE });
  if (sub) T(ctx, sub, x + 18, y + 10, { size: 10 });
}
function coil(ctx, x, y, label, sub, valve = false) {
  L(ctx, x, y - 34, x, y - 16);
  ctx.strokeRect(x - 22, y - 16, 44, 32);
  if (valve) L(ctx, x - 22, y + 16, x + 22, y - 16);
  L(ctx, x, y + 16, x, y + 34);
  T(ctx, label, x + 30, y - 6, { size: 13, weight: 700, color: BLUE });
  if (sub) T(ctx, sub, x + 30, y + 10, { size: 10 });
}
function lamp(ctx, x, y, label, sub) {
  L(ctx, x, y - 34, x, y - 16);
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.stroke();
  L(ctx, x - 11, y - 11, x + 11, y + 11);
  L(ctx, x - 11, y + 11, x + 11, y - 11);
  L(ctx, x, y + 16, x, y + 34);
  T(ctx, label, x + 24, y - 6, { size: 13, weight: 700, color: BLUE });
  if (sub) T(ctx, sub, x + 24, y + 10, { size: 10 });
}

function drawControl(ctx) {
  const top = 110, bot = 780;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  L(ctx, 60, top, 1330, top);
  L(ctx, 60, bot, 1330, bot);
  T(ctx, '+24V  (z /1.7)', 60, top - 16, { size: 12, weight: 700 });
  T(ctx, '0V', 60, bot + 16, { size: 12, weight: 700 });

  // ścieżka 1: obwód bezpieczeństwa i samopodtrzymanie K1
  const x1 = 170;
  dot(ctx, x1, top);
  L(ctx, x1, top, x1, 180);
  contactNC(ctx, x1, 214, '-S0', 'STOP awaryjny', 'estop');
  L(ctx, x1, 248, x1, 290);
  contactNC(ctx, x1, 324, '-S1', 'Stop', 'btn');
  L(ctx, x1, 358, x1, 400);
  contactNO(ctx, x1, 434, '-S2', 'Start', true);
  // samopodtrzymanie
  dot(ctx, x1, 400);
  L(ctx, x1, 400, x1 + 90, 400, x1 + 90, 400);
  contactNO(ctx, x1 + 90, 434, '-K1', '13–14');
  L(ctx, x1 + 90, 400, x1 + 90, 400);
  L(ctx, x1 + 90, 468, x1 + 90, 500, x1, 500);
  dot(ctx, x1, 500);
  L(ctx, x1, 468, x1, 590);
  coil(ctx, x1, 624, '-K1', 'Stycznik taśmy');
  L(ctx, x1, 658, x1, bot);
  dot(ctx, x1, bot);

  // ścieżki zasilane z wyjść PLC
  const paths = [
    [420, 'Q0.1', () => coil(ctx, 420, 624, '-Y1', 'Zawór docisku', true)],
    [600, 'Q0.2', () => coil(ctx, 600, 624, '-Y2', 'Zawór wyrzutnika', true)],
    [780, 'Q0.3', () => lamp(ctx, 780, 624, '-H1', 'Praca (zielona)')],
    [960, 'Q0.4', () => lamp(ctx, 960, 624, '-H2', 'Awaria (czerwona)')],
    [1140, 'Q0.0', () => coil(ctx, 1140, 624, '-K2', 'Pompa podciśn.')],
  ];
  paths.forEach(([x, q, draw]) => {
    ctx.strokeRect(x - 30, 380, 60, 40);
    T(ctx, '-A1', x - 36, 390, { size: 11, weight: 700, color: BLUE, align: 'right' });
    T(ctx, q, x, 400, { size: 13, weight: 700, align: 'center' });
    L(ctx, x, 420, x, 590);
    draw();
    L(ctx, x, 658, x, bot);
    dot(ctx, x, bot);
    T(ctx, '/3.' + (paths.findIndex((pp) => pp[0] === x) + 2), x, 366, { size: 10, align: 'center', color: BLUE });
  });

  // tabela styków K1
  T(ctx, 'K1:', 120, 700, { size: 11, weight: 700 });
  T(ctx, '1–2 /1.2   3–4 /1.2   5–6 /1.2   13–14 /2.1', 145, 700, { size: 11 });
  T(ctx, 'Wszystkie obwody bezpieczeństwa wg PN-EN ISO 13849-1, PL c (demo).', 60, 860, { size: 12 });
}

function drawPlc(ctx) {
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  const bx = 520, by = 120, bw = 360, bh = 600;
  ctx.strokeRect(bx, by, bw, bh);
  T(ctx, '-A1', bx + bw / 2, by - 30, { size: 16, weight: 700, color: BLUE, align: 'center' });
  T(ctx, 'Sterownik PLC', bx + bw / 2, by + 30, { size: 18, weight: 700, align: 'center' });
  T(ctx, 'CPU 24 V DC · 14 DI / 10 DQ', bx + bw / 2, by + 54, { size: 12, align: 'center' });
  const ins = [['I0.0', '-S0', 'STOP awaryjny OK'], ['I0.1', '-S2', 'Start'], ['I0.2', '-S1', 'Stop'], ['I0.3', '-B1', 'Obecność kartonu'], ['I0.4', '-B2', 'Siłownik – góra'], ['I0.5', '-B3', 'Siłownik – dół'], ['I0.6', '-F1', 'Zabezp. silnika M1'], ['I0.7', '-S3', 'Osłona zamknięta']];
  const outs = [['Q0.0', '-K2', 'Pompa podciśnienia'], ['Q0.1', '-Y1', 'Zawór docisku'], ['Q0.2', '-Y2', 'Zawór wyrzutnika'], ['Q0.3', '-H1', 'Lampka Praca'], ['Q0.4', '-H2', 'Lampka Awaria'], ['Q0.5', '-H3', 'Kolumna sygnal.']];
  ins.forEach(([a, dev, d], i) => {
    const y = by + 110 + i * 60;
    L(ctx, bx - 160, y, bx, y);
    ctx.beginPath();
    ctx.arc(bx - 160, y, 5, 0, Math.PI * 2);
    ctx.stroke();
    T(ctx, a, bx + 12, y, { size: 13, weight: 700 });
    T(ctx, dev, bx - 175, y - 9, { size: 13, weight: 700, color: BLUE, align: 'right' });
    T(ctx, d, bx - 175, y + 9, { size: 11, align: 'right' });
  });
  outs.forEach(([a, dev, d], i) => {
    const y = by + 110 + i * 60;
    L(ctx, bx + bw, y, bx + bw + 160, y);
    ctx.beginPath();
    ctx.arc(bx + bw + 160, y, 5, 0, Math.PI * 2);
    ctx.stroke();
    T(ctx, a, bx + bw - 12, y, { size: 13, weight: 700, align: 'right' });
    T(ctx, dev, bx + bw + 175, y - 9, { size: 13, weight: 700, color: BLUE });
    T(ctx, d, bx + bw + 175, y + 9, { size: 11 });
  });
  // zasilanie i sieć
  L(ctx, bx + 60, by + bh, bx + 60, by + bh + 60);
  L(ctx, bx + 120, by + bh, bx + 120, by + bh + 60);
  T(ctx, 'L+', bx + 60, by + bh + 75, { size: 12, weight: 700, align: 'center' });
  T(ctx, 'M', bx + 120, by + bh + 75, { size: 12, weight: 700, align: 'center' });
  ctx.setLineDash([8, 5]);
  L(ctx, bx + bw - 60, by + bh, bx + bw - 60, by + bh + 50, bx + bw + 120, by + bh + 50);
  ctx.setLineDash([]);
  ctx.strokeRect(bx + bw + 120, by + bh + 20, 150, 60);
  T(ctx, '-A2 Panel HMI 7"', bx + bw + 195, by + bh + 42, { size: 12, weight: 700, align: 'center' });
  T(ctx, 'PROFINET', bx + bw + 195, by + bh + 62, { size: 11, align: 'center' });
}

function drawSheet(ctx, kind, p, num, total) {
  frame(ctx, p, SHEETS[kind], num, total);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  if (kind === 'power') drawPower(ctx, p);
  else if (kind === 'control') drawControl(ctx);
  else drawPlc(ctx);
}
