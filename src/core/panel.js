// Panele 2D w 3D: rysowanie na <canvas> -> tekstura na płaszczyźnie.
// Prosty i wydajny sposób na czytelny tekst (z polskimi znakami) w WebXR bez zewnętrznych fontów SDF.
import * as THREE from 'three';

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const theme = {
  bg: 'rgba(14,19,30,0.94)',
  card: '#182131',
  cardHover: '#22314b',
  stroke: 'rgba(130,170,255,0.30)',
  strokeHi: 'rgba(130,190,255,0.9)',
  text: '#e9eefb',
  muted: '#8f9cb9',
  accent: '#4aa3ff',
  green: '#3ecf8e',
  amber: '#f5b742',
  red: '#ff5d6c',
  blue: '#6c8cff',
  violet: '#a77bff',
};

export const STATUS = {
  todo: { label: 'Do zrobienia', color: '#6c8cff', hex: 0x6c8cff },
  doing: { label: 'W trakcie', color: '#f5b742', hex: 0xf5b742 },
  done: { label: 'Zrobione', color: '#3ecf8e', hex: 0x3ecf8e },
};

export class Panel extends THREE.Mesh {
  /**
   * @param {number} width  szerokość w metrach
   * @param {number} height wysokość w metrach
   * @param {{ppm?:number, maxPx?:number}} opts ppm = piksele na metr
   */
  constructor(width, height, { ppm = 1100, maxPx = 2048 } = {}) {
    let pw = Math.round(width * ppm);
    let ph = Math.round(height * ppm);
    const k = Math.min(1, maxPx / Math.max(pw, ph));
    pw = Math.max(8, Math.round(pw * k));
    ph = Math.max(8, Math.round(ph * k));
    const canvas = document.createElement('canvas');
    canvas.width = pw;
    canvas.height = ph;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({
      map: texture, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, toneMapped: false,
    });
    super(new THREE.PlaneGeometry(width, height), material);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.texture = texture;
    this.W = pw;
    this.H = ph;
    this.widthM = width;
    this.heightM = height;
    this.pxPerM = pw / width;
  }

  /** fn(ctx, W, H) – rysuje całą zawartość od nowa */
  draw(fn) {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.save();
    fn(ctx, this.W, this.H);
    ctx.restore();
    this.texture.needsUpdate = true;
    return this;
  }

  /** współrzędne UV trafienia -> piksele kanwy */
  uvToPx(uv) {
    return { x: uv.x * this.W, y: (1 - uv.y) * this.H };
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

// ---------- helpery rysowania ----------

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function card(ctx, x, y, w, h, { r = 24, fill = theme.bg, stroke = theme.stroke, lw = 3 } = {}) {
  roundRect(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function text(ctx, str, x, y, { size = 32, weight = 500, color = theme.text, align = 'left', baseline = 'middle', maxWidth, font = FONT } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (maxWidth && ctx.measureText(str).width > maxWidth) {
    // przycięcie z wielokropkiem
    let s = str;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
    str = s + '…';
  }
  ctx.fillText(str, x, y);
}

export function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const { size = 30, weight = 400, color = theme.text, maxLines = 99 } = opts;
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, y + lines * lineHeight, { size, weight, color, baseline: 'top' });
      lines++;
      line = words[i];
      if (lines >= maxLines) return lines;
    } else line = test;
  }
  if (line) {
    text(ctx, line, x, y + lines * lineHeight, { size, weight, color, baseline: 'top' });
    lines++;
  }
  return lines;
}

export function progressBar(ctx, x, y, w, h, k, color = theme.green) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  if (k > 0) {
    roundRect(ctx, x, y, Math.max(h, w * k), h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** Proste ikony wektorowe rysowane na canvas (nie zależymy od emoji/fontów w goglach). */
export function icon(ctx, name, cx, cy, s, color = theme.text) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s / 100, s / 100);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const P = (pts, close = false) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
    ctx.stroke();
  };
  switch (name) {
    case 'cube':
      P([[0, -42], [38, -21], [38, 21], [0, 42], [-38, 21], [-38, -21]], true);
      P([[-38, -21], [0, 0], [38, -21]]);
      P([[0, 0], [0, 42]]);
      break;
    case 'gantt':
      [[-40, -30, 40], [-20, -6, 45], [5, 18, 35]].forEach(([x, y, w]) => {
        roundRect(ctx, x, y - 7, w, 14, 6);
        ctx.fill();
      });
      P([[-45, -45], [-45, 42], [45, 42]]);
      break;
    case 'tasks':
      for (let i = 0; i < 3; i++) {
        const y = -30 + i * 30;
        P([[-40, y], [-32, y + 8], [-18, y - 8]]);
        P([[-2, y], [42, y]]);
      }
      break;
    case 'play':
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, -20);
      ctx.lineTo(22, 0);
      ctx.lineTo(-12, 20);
      ctx.closePath();
      ctx.fill();
      break;
    case 'doc':
      P([[-30, -42], [14, -42], [32, -24], [32, 42], [-30, 42]], true);
      P([[14, -42], [14, -24], [32, -24]]);
      P([[-16, -6], [-4, -6], [2, -18], [10, 8], [16, -6], [20, -6]]);
      P([[-16, 20], [18, 20]]);
      break;
    case 'mic':
      roundRect(ctx, -14, -44, 28, 52, 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -4, 28, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      P([[0, 24], [0, 42]]);
      P([[-16, 42], [16, 42]]);
      break;
    case 'back':
      P([[20, -30], [-14, 0], [20, 30]]);
      break;
    case 'next':
      P([[-20, -30], [14, 0], [-20, 30]]);
      break;
    case 'home':
      P([[-40, 0], [0, -36], [40, 0]]);
      P([[-28, -10], [-28, 38], [28, 38], [28, -10]]);
      break;
    case 'file':
      P([[-26, -40], [10, -40], [28, -22], [28, 40], [-26, 40]], true);
      P([[10, -40], [10, -22], [28, -22]]);
      break;
    case 'external':
      P([[10, -36], [36, -36], [36, -10]]);
      P([[36, -36], [-4, 4]]);
      P([[18, 8], [18, 36], [-34, 36], [-34, -16], [-8, -16]]);
      break;
    case 'folder':
      P([[-42, -28], [-12, -28], [-4, -18], [42, -18], [42, 32], [-42, 32]], true);
      break;
    case 'pause':
      roundRect(ctx, -26, -32, 16, 64, 4);
      ctx.fill();
      roundRect(ctx, 10, -32, 16, 64, 4);
      ctx.fill();
      break;
    case 'explode':
      for (let a = 0; a < 8; a++) {
        const an = (a / 8) * Math.PI * 2;
        P([[Math.cos(an) * 14, Math.sin(an) * 14], [Math.cos(an) * 40, Math.sin(an) * 40]]);
      }
      break;
    case 'reset':
      ctx.beginPath();
      ctx.arc(0, 0, 32, -0.3 * Math.PI, 1.4 * Math.PI);
      ctx.stroke();
      P([[22, -42], [24, -22], [4, -20]]);
      break;
    case 'speed':
      ctx.beginPath();
      ctx.arc(0, 10, 38, Math.PI, 2 * Math.PI);
      ctx.stroke();
      P([[0, 10], [22, -14]]);
      break;
    case 'agent':
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.stroke();
      [[-14, -6], [14, -6]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.beginPath();
      ctx.arc(0, 8, 18, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
  }
  ctx.restore();
}

/**
 * Przycisk 3D (panel z hoverem). Rejestruje się w systemie interakcji.
 */
export function makeButton(interaction, { label = '', iconName, w = 0.22, h = 0.08, color = theme.accent, onClick, active = false, ppm = 1400 }) {
  const btn = new Panel(w, h, { ppm });
  btn.userData.state = { hover: false, active, label, iconName, color, disabled: false };
  btn.redraw = () => {
    const st = btn.userData.state;
    btn.draw((ctx, W, H) => {
      const r = H * 0.32;
      card(ctx, 3, 3, W - 6, H - 6, {
        r,
        fill: st.active ? st.color : st.hover ? theme.cardHover : theme.card,
        stroke: st.hover || st.active ? theme.strokeHi : theme.stroke,
        lw: 4,
      });
      const fg = st.disabled ? theme.muted : st.active ? '#0b1220' : theme.text;
      const isz = H * 0.46;
      if (st.iconName && st.label) {
        ctx.font = `600 ${H * 0.36}px ${FONT}`;
        const tw = ctx.measureText(st.label).width;
        const total = isz + H * 0.18 + tw;
        const x0 = W / 2 - total / 2;
        icon(ctx, st.iconName, x0 + isz / 2, H / 2, isz, fg);
        text(ctx, st.label, x0 + isz + H * 0.18, H / 2 + 2, { size: H * 0.36, weight: 600, color: fg });
      } else if (st.iconName) {
        icon(ctx, st.iconName, W / 2, H / 2, isz * 1.1, fg);
      } else {
        text(ctx, st.label, W / 2, H / 2 + 2, { size: H * 0.38, weight: 600, color: fg, align: 'center' });
      }
    });
  };
  btn.setLabel = (l) => { btn.userData.state.label = l; btn.redraw(); };
  btn.setIcon = (i) => { btn.userData.state.iconName = i; btn.redraw(); };
  btn.setActive = (a) => { btn.userData.state.active = a; btn.redraw(); };
  btn.redraw();
  interaction.add(btn, {
    onHover: (h) => {
      btn.userData.state.hover = h;
      btn.redraw();
    },
    onClick: (e) => onClick?.(e),
  });
  return btn;
}
