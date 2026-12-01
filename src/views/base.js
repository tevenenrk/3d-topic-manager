// Bazowa klasa widoku tematu. Każdy widok buduje swoją zawartość od nowa przy otwarciu.
import * as THREE from 'three';
import { popIn, popOut } from '../core/tween.js';
import { makeButton } from '../core/panel.js';

export class View {
  constructor(app) {
    this.app = app;
    this.root = new THREE.Group();
    this.root.visible = false;
    app.root.add(this.root);
    this.isOpen = false;
    this._interactive = [];
  }

  /** rejestruje obiekt interaktywny, który zostanie wyrejestrowany przy przebudowie */
  interactive(obj, handlers) {
    this.app.interaction.add(obj, handlers);
    this._interactive.push(obj);
    return obj;
  }

  button(opts) {
    const b = makeButton(this.app.interaction, opts);
    this._interactive.push(b);
    return b;
  }

  clear() {
    this._interactive.forEach((o) => this.app.interaction.remove(o));
    this._interactive = [];
    this.root.traverse((o) => {
      if (o.isMesh || o.isLine) {
        o.geometry?.dispose();
        o.texture?.dispose?.();
      }
    });
    this.root.clear();
  }

  open(project) {
    this.clear();
    this.project = project;
    this.isOpen = true;
    this.build(project);
    popIn(this.root, { delay: 0.2, duration: 0.5 });
  }

  close() {
    this.isOpen = false;
    this.onClose?.();
    popOut(this.root, { duration: 0.25 });
  }

  build() {}
}
