// Zunifikowany system wskazywania: mysz (desktop) + 2 kontrolery / dłonie (WebXR).
// Obiekt rejestrujemy przez interaction.add(obj, handlers):
//   onHover(bool, pointer)         – najechanie / zjechanie
//   onHoverMove(hit, pointer)      – ruch po obiekcie (np. podświetlanie wiersza listy)
//   onClick(event)                 – klik (trigger / pinch / LPM bez przeciągania)
//   onDragStart(event) / onDrag(event) / onDragEnd(event) – przeciąganie promieniem
//   onGrab(event) / onRelease(event) – chwyt "grip" (squeeze) kontrolera/dłoni
// event = { hit, ray, pointer }
import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/examples/jsm/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/examples/jsm/webxr/XRHandModelFactory.js';

const CLICK_ANGLE = THREE.MathUtils.degToRad(2.2);

export class Interaction {
  constructor({ renderer, camera, rig, dom }) {
    this.renderer = renderer;
    this.camera = camera;
    this.targets = new Set();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 30;
    this.raycaster.params.Line.threshold = 0.004;
    this.raycaster.params.Points.threshold = 0.004;
    this.pointers = [];
    this.onBack = null;
    this.onDesktopControlsLock = null;

    // ---------- mysz ----------
    this.mouseNdc = new THREE.Vector2(10, 10);
    this.mouse = this.makePointer('mouse');
    this.pointers.push(this.mouse);
    dom.addEventListener('pointermove', (e) => this.onMouseMove(e, dom));
    dom.addEventListener('pointerdown', (e) => this.onMouseDown(e, dom));
    window.addEventListener('pointerup', (e) => this.onMouseUp(e));
    dom.addEventListener('pointerleave', () => this.mouseNdc.set(10, 10));
    // Shift + kółko nad obiektem = przybliż/oddal (desktopowy odpowiednik joysticka)
    dom.addEventListener('wheel', (e) => {
      const h = this.mouse.hover?.userData.interact;
      if (!e.shiftKey || !h?.onZoom) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      h.onZoom(e.deltaY > 0 || e.deltaX > 0 ? -0.08 : 0.08, this.mouse);
    }, { passive: false });
    this.dom = dom;

    // ---------- kontrolery XR ----------
    const cmf = new XRControllerModelFactory();
    const hmf = new XRHandModelFactory();
    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i);
      const grip = renderer.xr.getControllerGrip(i);
      const hand = renderer.xr.getHand(i);
      grip.add(cmf.createControllerModel(grip));
      hand.add(hmf.createHandModel(hand, 'mesh'));
      rig.add(controller, grip, hand);

      const p = this.makePointer('xr' + i);
      p.controller = controller;
      p.grip = grip;
      p.hand = hand;
      p.laser = makeLaser();
      p.laser.visible = false;
      controller.add(p.laser);
      p.reticle = makeReticle();
      p.reticle.visible = false;
      rig.add(p.reticle);
      this.pointers.push(p);

      controller.addEventListener('connected', (e) => {
        p.inputSource = e.data;
        p.connected = e.data.targetRayMode === 'tracked-pointer';
        p.isHand = !!e.data.hand;
        p.laser.visible = p.connected;
      });
      controller.addEventListener('disconnected', () => {
        p.connected = false;
        p.inputSource = null;
        p.laser.visible = false;
        p.reticle.visible = false;
        this.release(p);
        this.squeezeEnd(p);
        this.setHover(p, null);
      });
      controller.addEventListener('selectstart', () => this.press(p));
      controller.addEventListener('selectend', () => this.release(p));
      controller.addEventListener('squeezestart', () => this.squeezeStart(p));
      controller.addEventListener('squeezeend', () => this.squeezeEnd(p));
    }
    this._tmpMat = new THREE.Matrix4();
  }

  makePointer(id) {
    return {
      id, ray: new THREE.Ray(), hover: null, hoverHit: null, drag: null, down: null, grabbed: null,
      connected: id === 'mouse', isMouse: id === 'mouse', lastButtons: [],
      pulse: (intensity = 0.4, ms = 25) => {
        const ha = this.pointers.find((x) => x.id === id)?.inputSource?.gamepad?.hapticActuators?.[0];
        try { ha?.pulse?.(intensity, ms); } catch { /* brak haptyki */ }
      },
    };
  }

  add(obj, handlers) {
    obj.userData.interact = handlers;
    this.targets.add(obj);
    return obj;
  }

  remove(obj) {
    this.targets.delete(obj);
    for (const p of this.pointers) {
      if (p.hover === obj) this.setHover(p, null);
      if (p.drag === obj) p.drag = null;
      if (p.down?.target === obj) p.down = null;
    }
  }

  static visible(obj) {
    while (obj) {
      if (!obj.visible) return false;
      obj = obj.parent;
    }
    return true;
  }

  pick(ray, exclude) {
    this.raycaster.ray.copy(ray);
    const list = [];
    for (const t of this.targets) if (t !== exclude && Interaction.visible(t) && t.userData.interact?.enabled !== false) list.push(t);
    const hits = this.raycaster.intersectObjects(list, true);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !this.targets.has(o)) o = o.parent;
      if (!o || o === exclude || !Interaction.visible(hit.object)) continue;
      if (hit.object.userData.noPick) continue;
      return { target: o, hit };
    }
    return null;
  }

  setHover(p, target, hit = null) {
    if (p.hover !== target) {
      const prev = p.hover;
      p.hover = target;
      // inny wskaźnik może nadal wskazywać poprzedni obiekt
      if (prev && !this.pointers.some((q) => q !== p && q.hover === prev)) prev.userData.interact?.onHover?.(false, p);
      if (target) {
        target.userData.interact?.onHover?.(true, p);
        p.pulse(0.15, 10);
      }
      if (p.isMouse) this.dom.style.cursor = target ? 'pointer' : 'grab';
    }
    p.hoverHit = hit;
    if (target && hit) target.userData.interact?.onHoverMove?.(hit, p);
  }

  // ---------- zdarzenia wejścia ----------
  press(p) {
    const res = this.pick(p.ray);
    if (!res) return false;
    const h = res.target.userData.interact;
    p.down = { target: res.target, hit: res.hit, dir: p.ray.direction.clone() };
    if (h.onDragStart) {
      p.drag = res.target;
      h.onDragStart({ hit: res.hit, ray: p.ray, pointer: p });
    }
    p.pulse(0.35, 20);
    return true;
  }

  release(p) {
    const down = p.down;
    p.down = null;
    if (p.drag) {
      const t = p.drag;
      p.drag = null;
      t.userData.interact?.onDragEnd?.({ ray: p.ray, pointer: p });
    }
    if (!down) return;
    const angle = down.dir.angleTo(p.ray.direction);
    if (angle < CLICK_ANGLE || !down.target.userData.interact?.onDragStart) {
      const res = this.pick(p.ray);
      const sameTarget = res?.target === down.target;
      if (sameTarget || angle < CLICK_ANGLE) down.target.userData.interact?.onClick?.({ hit: res?.hit ?? down.hit, ray: p.ray, pointer: p });
    }
  }

  squeezeStart(p) {
    const res = this.pick(p.ray);
    // chwyt bliski: jeśli dłoń/kontroler fizycznie dotyka obiektu
    let target = res?.target;
    let hit = res?.hit;
    if (!target?.userData.interact?.onGrab) {
      target = null;
      const gp = new THREE.Vector3();
      p.grip.getWorldPosition(gp);
      for (const t of this.targets) {
        if (!t.userData.interact?.onGrab || t.userData.interact.enabled === false || !Interaction.visible(t)) continue;
        const box = new THREE.Box3().setFromObject(t).expandByScalar(0.05);
        if (box.containsPoint(gp)) {
          target = t;
          break;
        }
      }
    }
    if (!target) {
      // chwyt "w powietrzu" – np. przewijanie karuzeli projektów
      const release = this.onEmptySqueeze?.(p);
      if (release) {
        p.emptyGrab = release;
        p.pulse(0.3, 20);
      }
      return;
    }
    p.grabbed = target;
    target.userData.interact.onGrab({ hit, ray: p.ray, pointer: p });
    p.pulse(0.6, 40);
  }

  squeezeEnd(p) {
    if (p.emptyGrab) {
      const r = p.emptyGrab;
      p.emptyGrab = null;
      r();
    }
    if (!p.grabbed) return;
    const t = p.grabbed;
    p.grabbed = null;
    t.userData.interact?.onRelease?.({ ray: p.ray, pointer: p });
  }

  onMouseMove(e, dom) {
    const r = dom.getBoundingClientRect();
    this.mouseNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  onMouseDown(e, dom) {
    if (this.renderer.xr.isPresenting) return;
    this.onMouseMove(e, dom);
    this.updateMouseRay();
    if (e.button === 2) {
      // PPM = "chwyt" na desktopie (symulacja grip)
      return;
    }
    if (e.button !== 0) return;
    if (this.press(this.mouse)) {
      // obiekt przejął mysz – blokujemy kamerę orbitalną
      this.onDesktopControlsLock?.(true);
    }
  }

  onMouseUp(e) {
    if (e.button !== 0) return;
    this.release(this.mouse);
    this.onDesktopControlsLock?.(false);
  }

  updateMouseRay() {
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.mouse.ray.copy(this.raycaster.ray);
  }

  // ---------- pętla ----------
  update(dt = 1 / 72) {
    this.dt = dt;
    const presenting = this.renderer.xr.isPresenting;
    for (const p of this.pointers) {
      if (p.isMouse) {
        if (presenting) {
          if (p.hover) this.setHover(p, null);
          continue;
        }
        this.updateMouseRay();
      } else {
        if (!presenting || !p.connected) continue;
        p.controller.updateMatrixWorld();
        this._tmpMat.identity().extractRotation(p.controller.matrixWorld);
        p.ray.origin.setFromMatrixPosition(p.controller.matrixWorld);
        p.ray.direction.set(0, 0, -1).applyMatrix4(this._tmpMat).normalize();
        this.pollButtons(p);
      }

      let dist = 3;
      if (p.drag) {
        p.drag.userData.interact?.onDrag?.({ ray: p.ray, pointer: p });
        const res = this.pick(p.ray, p.drag);
        dist = res ? res.hit.distance : 1.2;
        if (p.reticle) p.reticle.visible = false;
      } else {
        const res = this.pick(p.ray);
        this.setHover(p, res?.target ?? null, res?.hit ?? null);
        if (res) dist = res.hit.distance;
        if (p.reticle) {
          p.reticle.visible = !!res;
          if (res) {
            p.reticle.position.copy(res.hit.point);
            p.reticle.parent.worldToLocal(p.reticle.position);
            const n = res.hit.face ? res.hit.face.normal.clone().transformDirection(res.hit.object.matrixWorld) : p.ray.direction.clone().negate();
            p.reticle.lookAt(p.reticle.getWorldPosition(new THREE.Vector3()).add(n));
          }
        }
      }
      if (p.laser) {
        p.laser.scale.z = dist;
        p.laser.material.opacity = p.hover || p.drag ? 0.95 : 0.45;
      }
    }
  }

  pollButtons(p) {
    const gp = p.inputSource?.gamepad;
    if (!gp) return;
    // joystick: przy trzymanym obiekcie przód/tył = przybliż/oddal; w innym wypadku – zdarzenie dla aplikacji
    const ax = gp.axes[2] ?? 0;
    const ay = gp.axes[3] ?? 0;
    const zoomH = p.grabbed?.userData.interact?.onZoom;
    if (zoomH) {
      if (Math.abs(ay) > 0.15) zoomH(-ay * this.dt * 1.4, p);
    } else if (Math.abs(ax) > 0.2 || Math.abs(ay) > 0.2) this.onThumbstick?.(p, ax, ay, this.dt);
    // xr-standard: 4 = A/X, 5 = B/Y  -> B/Y = "wstecz"
    const b = gp.buttons[5]?.pressed ?? false;
    if (b && !p.lastButtons[5]) this.onBack?.();
    p.lastButtons[5] = b;
  }

  get xrPointers() {
    return this.pointers.filter((p) => !p.isMouse);
  }
}

function makeLaser() {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const mat = new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.5 });
  const line = new THREE.Line(geo, mat);
  line.userData.noPick = true;
  return line;
}

function makeReticle() {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.006, 0.01, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }),
  );
  m.renderOrder = 999;
  m.userData.noPick = true;
  return m;
}
