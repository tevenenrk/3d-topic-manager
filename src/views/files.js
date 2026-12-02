// Pliki 3D projektu: lista plików STEP + podgląd bryły, którą można chwycić.
// Otwieranie w zewnętrznym CAD w wersji docelowej: przez "companion" na PC (agent / mały serwer),
// bo przeglądarka w goglach nie uruchomi programu na komputerze.
import * as THREE from 'three';
import { View } from './base.js';
import { Panel, card, text, theme, icon } from '../core/panel.js';
import { buildPart } from '../models/machines.js';
import { popIn } from '../core/tween.js';

const LIST_W = 0.66;
const ROW_H = 0.085;

export class FilesView extends View {
  build(p) {
    this.sel = 0;
    this.hoverRow = -1;

    this.list = new Panel(LIST_W, 0.2 + p.files.length * ROW_H, { ppm: 1200 });
    this.list.position.set(-0.45, 1.35, -1.15);
    this.list.rotation.y = 0.3;
    this.root.add(this.list);
    this.interactive(this.list, {
      onHoverMove: (hit) => {
        const r = this.rowAt(hit);
        if (r !== this.hoverRow) {
          this.hoverRow = r;
          this.drawList();
        }
      },
      onHover: (h) => {
        if (!h) {
          this.hoverRow = -1;
          this.drawList();
        }
      },
      onClick: (e) => {
        const r = this.rowAt(e.hit);
        if (r >= 0) this.select(r);
      },
    });

    // podgląd bryły
    this.stand = new THREE.Group();
    this.stand.position.set(0.42, 1.28, -1.1);
    this.root.add(this.stand);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.01, 48), new THREE.MeshStandardMaterial({ color: 0x1b2233, metalness: 0.5, roughness: 0.4 }));
    disc.position.y = -0.16;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.004, 8, 64), new THREE.MeshBasicMaterial({ color: p.color }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.155;
    this.stand.add(disc, ring);
    this.holder = new THREE.Group();
    this.stand.add(this.holder);
    this.interactive(this.holder, this.grabHandlers(this.holder));

    this.info = new Panel(0.56, 0.32, { ppm: 1200 });
    this.info.position.set(0.42, 0.88, -1.0);
    this.info.rotation.x = -0.35;
    this.root.add(this.info);

    const openBtn = this.button({ label: 'Otwórz w CAD', iconName: 'external', w: 0.27, h: 0.065, onClick: () => this.openExternal() });
    const folderBtn = this.button({ label: 'Pokaż w folderze', iconName: 'folder', w: 0.27, h: 0.065, onClick: () => this.app.toast.show('Demo: w wersji docelowej otworzy folder projektu na PC') });
    openBtn.position.set(0.28, 0.68, -0.93);
    folderBtn.position.set(0.56, 0.68, -0.93);
    openBtn.rotation.x = folderBtn.rotation.x = -0.6;
    this.root.add(openBtn, folderBtn);

    this.select(0);
  }

  rowAt(hit) {
    if (!hit?.uv) return -1;
    const { y } = this.list.uvToPx(hit.uv);
    const r = Math.floor((y - 0.15 * this.list.pxPerM) / (ROW_H * this.list.pxPerM));
    return r >= 0 && r < this.project.files.length ? r : -1;
  }

  drawList() {
    const files = this.project.files;
    const k = this.list.pxPerM;
    this.list.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 30 });
      icon(ctx, 'folder', 50, 0.075 * k, 40, theme.accent);
      text(ctx, `/${this.project.code}/CAD/STEP`, 90, 0.075 * k, { size: 34, weight: 700 });
      files.forEach((f, i) => {
        const y = 0.15 * k + i * ROW_H * k;
        const h = ROW_H * k;
        if (i === this.sel || i === this.hoverRow) {
          card(ctx, 16, y + 4, W - 32, h - 8, { r: 16, fill: i === this.sel ? 'rgba(74,163,255,0.18)' : 'rgba(255,255,255,0.06)', stroke: i === this.sel ? theme.strokeHi : null });
        }
        icon(ctx, 'file', 54, y + h / 2, 40, i === this.sel ? theme.accent : theme.muted);
        text(ctx, f.name, 90, y + h * 0.38, { size: 28, weight: 600, maxWidth: W - 120 });
        text(ctx, `${f.size} · rew. ${f.rev} · ${f.date} · ${f.who}`, 90, y + h * 0.72, { size: 22, color: theme.muted });
      });
    });
  }

  select(i) {
    this.sel = i;
    this.drawList();
    const f = this.project.files[i];
    this.onClose();
    this.holder.clear();
    this.part = buildPart(f.part, this.project.color);
    this.holder.add(this.part);
    this.holder.position.set(0, 0, 0);
    this.holder.quaternion.identity();
    this.holder.scale.setScalar(0.01);
    this.holder.userData._tw?.cancel();
    popIn(this.holder, { duration: 0.5 });
    this.info.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 28 });
      text(ctx, f.name, 30, 46, { size: 30, weight: 700, maxWidth: W - 60 });
      const rows = [['Format', 'STEP AP242 (ISO 10303)'], ['Rozmiar', f.size], ['Rewizja', f.rev], ['Zmieniono', `${f.date} (${f.who})`]];
      rows.forEach(([a, b], j) => {
        text(ctx, a, 30, 106 + j * 52, { size: 26, color: theme.muted });
        text(ctx, b, 220, 106 + j * 52, { size: 26, weight: 600 });
      });
      text(ctx, 'Grip = chwyć bryłę · spust = obracaj', 30, H - 30, { size: 22, color: theme.accent });
    });
  }

  openExternal() {
    const f = this.project.files[this.sel];
    this.app.toast.show(`Demo: „${f.name}” → otwarcie w CAD na PC (przez agenta)`, { seconds: 3.5 });
  }

  /** chwyt (grip) – obiekt podąża za dłonią; spust/LPM – obracanie */
  grabHandlers(obj) {
    return {
      onGrab: (e) => {
        this.grabbedBy = e.pointer;
        e.pointer.grip.attach(obj);
      },
      onRelease: () => {
        this.grabbedBy = null;
        this.stand.attach(obj);
      },
      onDragStart: (e) => {
        this.rot = { dir: e.ray.direction.clone(), q: obj.quaternion.clone() };
      },
      onDrag: (e) => {
        if (!this.rot) return;
        const d0 = this.rot.dir, d1 = e.ray.direction;
        const yaw = Math.atan2(d1.x, -d1.z) - Math.atan2(d0.x, -d0.z);
        const pitch = Math.asin(d1.y) - Math.asin(d0.y);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch * 4, yaw * 4, 0, 'YXZ'));
        obj.quaternion.copy(q).multiply(this.rot.q);
      },
      onDragEnd: () => (this.rot = null),
      onZoom: (d) => obj.scale.setScalar(THREE.MathUtils.clamp(obj.scale.x * (1 + d), 0.3, 4)),
    };
  }

  update(dt, t) {
    if (this.part && !this.grabbedBy && !this.rot) this.part.rotation.y += dt * 0.5;
  }

  onClose() {
    if (this.grabbedBy) {
      this.stand.attach(this.holder);
      this.grabbedBy = null;
    }
  }
}
