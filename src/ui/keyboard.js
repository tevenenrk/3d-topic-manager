// Wirtualna klawiatura w VR (w trybie immersyjnym Quest nie pokazuje klawiatury systemowej).
// Na PC działa też fizyczna klawiatura, gdy wirtualna jest otwarta.
import { ZonePanel, card, text, theme, zoneButton } from '../core/panel.js';
import { popIn, popOut } from '../core/tween.js';

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl-', 'zxcvbnm,.', 'ąćęłńóśźż'];
const NUM = ['789', '456', '123', ',0⌫'];

export class Keyboard {
  constructor(app) {
    this.app = app;
    this.panel = new ZonePanel(0.92, 0.56, { ppm: 1100 });
    this.panel.visible = false;
    this.panel.renderOrder = 20;
    app.scene.add(this.panel);
    this.panel.bind(app.interaction);
    this.isOpen = false;
    window.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  /** open({ title, value, numeric, onDone(value), onCancel }) */
  open(opts) {
    this.opts = opts;
    this.value = String(opts.value ?? '');
    this.shift = false;
    this.isOpen = true;
    const { pos, yaw } = this.app.inFrontOfHead(0.75, 0.42);
    this.panel.position.copy(pos);
    this.panel.rotation.set(-0.6, yaw, 0, 'YXZ');
    this.panel.render((ctx, W, H, p) => this.paint(ctx, W, H, p));
    popIn(this.panel, { duration: 0.3, scale: 0.85 });
  }

  close() {
    this.isOpen = false;
    popOut(this.panel, { duration: 0.2 });
  }

  done() {
    const v = this.value.trim();
    const cb = this.opts.onDone;
    this.close();
    cb?.(v);
  }

  cancel() {
    const cb = this.opts.onCancel;
    this.close();
    cb?.();
  }

  press(k) {
    if (k === '⌫') this.value = this.value.slice(0, -1);
    else if (k === '⇧') this.shift = !this.shift;
    else if (k === '␣') this.value += ' ';
    else {
      this.value += this.shift ? k.toUpperCase() : k;
      this.shift = false;
    }
    if (this.value.length > 60) this.value = this.value.slice(0, 60);
    this.panel.render();
  }

  onKey(e) {
    if (!this.isOpen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'Enter') return this.done();
    if (e.key === 'Escape') return this.cancel();
    if (e.key === 'Backspace') return this.press('⌫');
    if (e.key.length === 1) {
      if (this.opts.numeric && !/[0-9.,-]/.test(e.key)) return;
      this.value += e.key;
      this.panel.render();
    }
  }

  paint(ctx, W, H, p) {
    card(ctx, 4, 4, W - 8, H - 8, { r: 30, fill: 'rgba(12,17,28,0.97)', stroke: theme.strokeHi });
    text(ctx, this.opts.title ?? 'Wpisz tekst', 30, 40, { size: 26, color: theme.muted, weight: 600 });
    card(ctx, 24, 64, W - 48, 70, { r: 16, fill: '#0b1018', stroke: theme.stroke });
    const shown = this.value + (Math.floor(performance.now() / 500) % 2 ? '' : '|');
    text(ctx, shown || ' ', 44, 100, { size: 36, weight: 600, maxWidth: W - 90 });
    const top = 150;
    if (this.opts.numeric) {
      const kw = 150, kh = 70, gap = 10, x0 = 40;
      NUM.forEach((row, r) => [...row].forEach((k, c) => {
        zoneButton(ctx, p, 'k' + k, x0 + c * (kw + gap), top + r * (kh + gap), kw, kh, k, { size: 34, onClick: () => this.press(k) });
      }));
      const bx = x0 + 3 * (kw + gap) + 30;
      zoneButton(ctx, p, 'ok', bx, top, W - bx - 40, 150, 'OK', { active: true, size: 36, onClick: () => this.done() });
      zoneButton(ctx, p, 'cancel', bx, top + 160, W - bx - 40, 150, 'Anuluj', { size: 30, onClick: () => this.cancel() });
      return;
    }
    const kh = 58, gap = 6;
    ROWS.forEach((row, r) => {
      const n = row.length;
      const kw = (W - 60 - gap * 9) / 10;
      const x0 = 30 + ((10 - n) * (kw + gap)) / 2;
      [...row].forEach((k, c) => {
        const label = this.shift ? k.toUpperCase() : k;
        zoneButton(ctx, p, 'k' + k, x0 + c * (kw + gap), top + r * (kh + gap), kw, kh, label, { size: 28, onClick: () => this.press(k) });
      });
    });
    const y = top + ROWS.length * (kh + gap);
    zoneButton(ctx, p, 'shift', 30, y, 120, kh, '⇧ Shift', { active: this.shift, size: 24, onClick: () => this.press('⇧') });
    zoneButton(ctx, p, 'space', 160, y, 380, kh, 'spacja', { size: 24, onClick: () => this.press('␣') });
    zoneButton(ctx, p, 'bs', 550, y, 120, kh, '⌫', { size: 30, onClick: () => this.press('⌫') });
    zoneButton(ctx, p, 'cancel', 680, y, 140, kh, 'Anuluj', { size: 24, onClick: () => this.cancel() });
    zoneButton(ctx, p, 'ok', 830, y, W - 860, kh, 'OK', { active: true, size: 28, onClick: () => this.done() });
  }
}
