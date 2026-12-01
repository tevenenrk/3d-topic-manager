// Minimalny silnik animacji (tweenów) – bez zależności.
import * as THREE from 'three';

const active = new Set();

export const ease = {
  linear: (t) => t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

export function tween({ from = 0, to = 1, duration = 0.5, delay = 0, easing = ease.outCubic, onUpdate, onComplete }) {
  const tw = {
    t: -delay, from, to, duration: Math.max(0.0001, duration), easing, onUpdate, onComplete,
    cancel() { active.delete(tw); },
  };
  active.add(tw);
  return tw;
}

export function updateTweens(dt) {
  for (const tw of [...active]) {
    tw.t += dt;
    if (tw.t < 0) continue;
    const k = Math.min(1, tw.t / tw.duration);
    tw.onUpdate?.(tw.from + (tw.to - tw.from) * tw.easing(k), k);
    if (k >= 1) {
      active.delete(tw);
      tw.onComplete?.();
    }
  }
}

/** Animuje pozycję / skalę / obrót obiektu. Anuluje poprzednią animację tego obiektu. */
export function animateTo(obj, { position, scale, quaternion, rotationY, duration = 0.6, delay = 0, easing = ease.inOutCubic, onComplete } = {}) {
  obj.userData._tw?.cancel();
  const p0 = obj.position.clone();
  const s0 = obj.scale.clone();
  const q0 = obj.quaternion.clone();
  const p1 = position ? position.clone() : null;
  const s1 = scale !== undefined ? (typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : scale.clone()) : null;
  let q1 = quaternion ? quaternion.clone() : null;
  if (rotationY !== undefined) q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotationY, 0));
  const tw = tween({
    duration, delay, easing,
    onUpdate: (k) => {
      if (p1) obj.position.lerpVectors(p0, p1, k);
      if (s1) obj.scale.lerpVectors(s0, s1, k);
      if (q1) obj.quaternion.slerpQuaternions(q0, q1, k);
    },
    onComplete: () => {
      obj.userData._tw = null;
      onComplete?.();
    },
  });
  obj.userData._tw = tw;
  return tw;
}

/** Pokazuje obiekt z animacją "wyskoczenia" ze skali 0. */
export function popIn(obj, { delay = 0, duration = 0.45, scale = 1 } = {}) {
  obj.visible = true;
  obj.scale.setScalar(0.001);
  return animateTo(obj, { scale, delay, duration, easing: ease.outBack });
}

/** Chowa obiekt (skala do 0, potem visible=false). */
export function popOut(obj, { delay = 0, duration = 0.3 } = {}) {
  if (!obj.visible) return null;
  return animateTo(obj, {
    scale: 0.001, delay, duration, easing: ease.inOutCubic,
    onComplete: () => { obj.visible = false; },
  });
}
