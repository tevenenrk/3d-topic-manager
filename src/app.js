// Maszyna stanów aplikacji: hub -> projekt -> temat.
import * as THREE from 'three';
import { Panel, card, text, theme, makeButton, icon } from './core/panel.js';
import { popIn, popOut, tween, ease } from './core/tween.js';
import { Hub } from './views/hub.js';
import { GanttView } from './views/gantt.js';
import { TasksView } from './views/tasks.js';
import { FilesView } from './views/files.js';
import { AnimView } from './views/anim.js';
import { DocsView } from './views/docs.js';
import { AgentView } from './views/agent.js';
import { BudgetView } from './views/budget.js';
import { Keyboard } from './ui/keyboard.js';
import { TaskDialog } from './ui/taskDialog.js';
import { TOPICS } from './data/demo.js';

const DEFAULT_FOCUS = { pos: new THREE.Vector3(0, 1.6, 0.9), target: new THREE.Vector3(0, 1.3, -1.4) };

export class App {
  constructor({ scene, camera, renderer, interaction, controls }) {
    Object.assign(this, { scene, camera, renderer, interaction, controls });
    this.root = new THREE.Group();
    scene.add(this.root);
    this.state = 'hub';
    this.project = null;
    this.topic = null;

    this.hub = new Hub(this);
    this.views = {
      files: new FilesView(this),
      gantt: new GanttView(this),
      tasks: new TasksView(this),
      budget: new BudgetView(this),
      anim: new AnimView(this),
      docs: new DocsView(this),
      agent: new AgentView(this),
    };
    this.header = new Header(this);
    this.toast = new Toast(this);
    this.keyboard = new Keyboard(this);
    this.taskDialog = new TaskDialog(this);

    interaction.onBack = () => this.back();
    window.addEventListener('keydown', (e) => {
      if (this.keyboard.isOpen) return;
      if (e.key === 'Escape' || e.key === 'Backspace') this.back();
      if (this.state === 'hub' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) this.hub.scrollBy(e.key === 'ArrowLeft' ? -1 : 1);
    });
    this.hub.showHub();
  }

  selectProject(p) {
    this.project = p;
    this.state = 'project';
    this.hub.showProject(p);
    this.focusDesktop(DEFAULT_FOCUS);
  }

  openTopic(key) {
    if (!this.project) return;
    this.taskDialog.close();
    if (this.topic) this.views[this.topic].close();
    const fromProject = this.state === 'project';
    this.topic = key;
    this.state = 'topic';
    if (fromProject) this.hub.hideProject();
    const v = this.views[key];
    v.open(this.project);
    this.header.show(this.project, key);
    this.focusDesktop(v.desktopFocus ?? DEFAULT_FOCUS);
  }

  back() {
    if (this.keyboard.isOpen) return this.keyboard.cancel();
    if (this.taskDialog.isOpen) return this.taskDialog.close();
    if (this.state === 'topic') {
      this.views[this.topic].close();
      this.topic = null;
      this.header.hide();
      this.state = 'project';
      this.hub.showProject(this.project, { fromTopic: true });
      this.focusDesktop(DEFAULT_FOCUS);
    } else if (this.state === 'project') this.goHub();
  }

  goHub() {
    this.taskDialog.close();
    if (this.topic) {
      this.views[this.topic].close();
      this.topic = null;
      this.header.hide();
    }
    this.state = 'hub';
    this.project = null;
    this.hub.showHub();
    this.focusDesktop(DEFAULT_FOCUS);
  }

  /** Na desktopie płynnie przestawia kamerę (w goglach nic nie robi – tam to Ty się ruszasz). */
  focusDesktop({ pos, target }) {
    if (this.renderer.xr.isPresenting || !this.controls) return;
    const p0 = this.camera.position.clone();
    const t0 = this.controls.target.clone();
    this._camTw?.cancel();
    this._camTw = tween({
      duration: 0.9, easing: ease.inOutCubic,
      onUpdate: (k) => {
        this.camera.position.lerpVectors(p0, pos, k);
        this.controls.target.lerpVectors(t0, target, k);
      },
    });
  }

  /** Pozycja ~1 m przed głową użytkownika (do toastów). */
  inFrontOfHead(dist = 0.9, down = 0.25) {
    const cam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    cam.getWorldPosition(p);
    cam.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    fwd.y = 0;
    fwd.normalize();
    const pos = p.clone().addScaledVector(fwd, dist);
    pos.y -= down;
    return { pos, yaw: Math.atan2(-fwd.x, -fwd.z) };
  }

  update(dt, t) {
    this.hub.update(dt, t);
    for (const v of Object.values(this.views)) if (v.isOpen) v.update?.(dt, t);
    this.toast.update(dt);
  }
}

// ---------- pasek nagłówka (okruszki + zakładki tematów) ----------
class Header {
  constructor(app) {
    this.app = app;
    this.group = new THREE.Group();
    this.group.position.set(0, 2.0, -1.38);
    this.group.rotation.x = 0.22;
    this.group.visible = false;
    app.root.add(this.group);

    const back = makeButton(app.interaction, { label: 'Wróć', iconName: 'back', w: 0.16, h: 0.075, onClick: () => app.back() });
    back.position.x = -0.72;
    this.crumb = new Panel(0.56, 0.075, { ppm: 1400 });
    this.crumb.position.x = -0.33;
    this.tabs = TOPICS.map((tp, i) => {
      const b = makeButton(app.interaction, { iconName: tp.icon, w: 0.075, h: 0.075, onClick: () => app.openTopic(tp.key) });
      b.position.x = 0.04 + i * 0.085;
      b.userData.key = tp.key;
      return b;
    });
    this.group.add(back, this.crumb, ...this.tabs);
  }

  show(p, key) {
    const tp = TOPICS.find((x) => x.key === key);
    this.crumb.draw((ctx, W, H) => {
      card(ctx, 3, 3, W - 6, H - 6, { r: H * 0.3 });
      ctx.font = `600 ${H * 0.36}px system-ui, sans-serif`;
      text(ctx, p.code, 30, H / 2 + 2, { size: H * 0.36, weight: 700, color: theme.muted });
      const w1 = ctx.measureText(p.code).width;
      icon(ctx, 'next', 30 + w1 + 30, H / 2, H * 0.3, theme.muted);
      text(ctx, tp.title, 30 + w1 + 60, H / 2 + 2, { size: H * 0.4, weight: 700 });
    });
    this.tabs.forEach((b) => b.setActive(b.userData.key === key));
    if (!this.group.visible) popIn(this.group, { delay: 0.2 });
  }

  hide() {
    popOut(this.group);
  }
}

// ---------- krótkie komunikaty ----------
class Toast {
  constructor(app) {
    this.app = app;
    this.panel = new Panel(0.8, 0.1, { ppm: 1300 });
    this.panel.visible = false;
    this.panel.renderOrder = 10;
    this.panel.material.depthTest = false;
    app.scene.add(this.panel);
    this.ttl = 0;
  }

  show(msg, { color = theme.accent, seconds = 3 } = {}) {
    this.panel.draw((ctx, W, H) => {
      card(ctx, 3, 3, W - 6, H - 6, { r: H * 0.35, fill: 'rgba(12,18,30,0.96)', stroke: color, lw: 5 });
      text(ctx, msg, W / 2, H / 2 + 2, { size: H * 0.34, weight: 600, align: 'center', maxWidth: W - 60 });
    });
    const { pos, yaw } = this.app.inFrontOfHead(0.85, 0.32);
    this.panel.position.copy(pos);
    this.panel.rotation.set(-0.35, yaw, 0, 'YXZ');
    popIn(this.panel, { duration: 0.3 });
    this.ttl = seconds;
  }

  update(dt) {
    if (this.ttl > 0) {
      this.ttl -= dt;
      if (this.ttl <= 0) popOut(this.panel);
    }
  }
}
