// Proceduralne modele maszyn (zamiast prawdziwych plików). Każdy model:
//  - root: THREE.Group (podstawa w y=0, ok. 1 m szerokości),
//  - parts: części do widoku rozstrzelonego (explode),
//  - setExplode(k) 0..1, update(t) – animacja ruchu.
// W wersji docelowej: GLB/GLTF eksportowany z CAD (STEP -> GLB, np. przez CAD Exchanger / FreeCAD / Blender).
import * as THREE from 'three';

function mats(accent) {
  return {
    metal: new THREE.MeshStandardMaterial({ color: 0xbfc6d1, metalness: 0.75, roughness: 0.32 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b313d, metalness: 0.45, roughness: 0.55 }),
    paint: new THREE.MeshStandardMaterial({ color: accent, metalness: 0.25, roughness: 0.45 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf5c542, metalness: 0.2, roughness: 0.5 }),
    belt: new THREE.MeshStandardMaterial({ color: 0x17191e, metalness: 0.1, roughness: 0.9 }),
    carton: new THREE.MeshStandardMaterial({ color: 0xc99a5b, metalness: 0, roughness: 0.85 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0a1a2a, emissive: 0x2a9dff, emissiveIntensity: 0.9 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xffa21f, emissiveIntensity: 1 }),
    beam: new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0.7 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fd0ff, metalness: 0, roughness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }),
  };
}

const box = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  return o;
};
const cyl = (rt, rb, h, m, x = 0, y = 0, z = 0, seg = 24) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  o.position.set(x, y, z);
  return o;
};
const group = (...children) => {
  const g = new THREE.Group();
  children.forEach((c) => g.add(c));
  return g;
};

function finalize(root, parts, update) {
  parts.forEach((p) => (p.base = p.obj.position.clone()));
  let explode = 0;
  return {
    root,
    parts,
    speed: 1,
    get explode() { return explode; },
    setExplode(k) {
      explode = k;
      for (const p of parts) p.obj.position.copy(p.base).addScaledVector(p.dir, k);
    },
    update,
  };
}

// ---------------- MP-200: maszyna pakująca ----------------
function packer(accent) {
  const M = mats(accent);
  const root = new THREE.Group();

  const frame = group();
  for (const x of [-0.45, 0.45]) for (const z of [-0.16, 0.16]) frame.add(box(0.05, 0.46, 0.05, M.paint, x, 0.23, z));
  frame.add(box(0.95, 0.04, 0.05, M.paint, 0, 0.44, -0.16), box(0.95, 0.04, 0.05, M.paint, 0, 0.44, 0.16));
  frame.add(box(0.95, 0.03, 0.03, M.paint, 0, 0.1, -0.16), box(0.95, 0.03, 0.03, M.paint, 0, 0.1, 0.16));

  const conveyor = group();
  conveyor.add(box(1.0, 0.03, 0.26, M.belt, 0, 0.49, 0));
  const rollers = [];
  for (const x of [-0.5, 0.5]) {
    const r = cyl(0.03, 0.03, 0.28, M.metal, x, 0.49, 0);
    r.rotation.x = Math.PI / 2;
    rollers.push(r);
    conveyor.add(r);
  }
  conveyor.add(box(1.0, 0.04, 0.012, M.metal, 0, 0.53, -0.135), box(1.0, 0.04, 0.012, M.metal, 0, 0.53, 0.135));

  const cartons = group();
  const boxes = [];
  for (let i = 0; i < 4; i++) {
    const b = box(0.1, 0.08, 0.12, M.carton, 0, 0.545, 0);
    boxes.push(b);
    cartons.add(b);
  }

  const gantry = group();
  gantry.add(box(0.04, 0.5, 0.04, M.metal, -0.05, 0.75, -0.16), box(0.04, 0.5, 0.04, M.metal, -0.05, 0.75, 0.16));
  gantry.add(box(0.08, 0.06, 0.38, M.paint, -0.05, 1.0, 0));
  gantry.add(cyl(0.035, 0.035, 0.16, M.metal, -0.05, 0.92, 0));
  const rod = group(cyl(0.012, 0.012, 0.2, M.metal, 0, 0.1, 0), box(0.14, 0.02, 0.15, M.dark, 0, 0, 0));
  rod.position.set(-0.05, 0.68, 0);
  gantry.add(rod);

  const hopper = group(cyl(0.17, 0.06, 0.22, M.metal, 0, 0, 0, 32), cyl(0.17, 0.17, 0.06, M.paint, 0, 0.14, 0, 32));
  hopper.position.set(-0.36, 0.84, 0);
  const hopperLegs = group(box(0.02, 0.3, 0.02, M.metal, -0.36, 0.6, 0.12), box(0.02, 0.3, 0.02, M.metal, -0.36, 0.6, -0.12));

  const cabinet = group(box(0.24, 0.52, 0.2, M.dark, 0, 0.26, 0), box(0.14, 0.1, 0.01, M.screen, 0, 0.38, 0.101));
  const lampBase = cyl(0.025, 0.025, 0.04, M.dark, 0, 0.54, 0);
  const lamp = cyl(0.022, 0.022, 0.06, M.lamp, 0, 0.59, 0);
  cabinet.add(lampBase, lamp);
  cabinet.position.set(0.66, 0, -0.12);

  root.add(frame, conveyor, cartons, gantry, hopper, hopperLegs, cabinet);
  const parts = [
    { obj: frame, dir: new THREE.Vector3(0, -0.3, 0) },
    { obj: conveyor, dir: new THREE.Vector3(0, 0, 0.32) },
    { obj: cartons, dir: new THREE.Vector3(0, 0.12, 0.55) },
    { obj: gantry, dir: new THREE.Vector3(0, 0.45, 0) },
    { obj: hopper, dir: new THREE.Vector3(-0.35, 0.4, 0) },
    { obj: hopperLegs, dir: new THREE.Vector3(-0.3, 0.1, -0.1) },
    { obj: cabinet, dir: new THREE.Vector3(0.4, 0, -0.1) },
  ];

  return finalize(root, parts, (t) => {
    for (let i = 0; i < boxes.length; i++) {
      const k = (t * 0.18 + i / boxes.length) % 1;
      boxes[i].position.x = -0.46 + k * 0.92;
      boxes[i].visible = k > 0.02 && k < 0.98;
    }
    rollers.forEach((r) => (r.rotation.y = -t * 6));
    const cyc = (t * 0.9) % 1;
    rod.position.y = 0.68 - (cyc < 0.25 ? Math.sin((cyc / 0.25) * Math.PI) * 0.06 : 0);
    lamp.material.emissiveIntensity = 0.4 + 0.8 * (Math.sin(t * 6) > 0 ? 1 : 0);
  });
}

// ---------------- LT-40: linia transportowa ----------------
function conveyorLine(accent) {
  const M = mats(accent);
  const root = new THREE.Group();
  const L = 1.2;

  const legs = group();
  for (const x of [-0.55, 0, 0.55]) for (const z of [-0.14, 0.14]) legs.add(box(0.04, 0.42, 0.04, M.metal, x, 0.21, z));
  legs.add(box(1.15, 0.03, 0.03, M.metal, 0, 0.12, -0.14), box(1.15, 0.03, 0.03, M.metal, 0, 0.12, 0.14));

  const rollersG = group();
  const rollers = [];
  for (let i = 0; i < 16; i++) {
    const r = cyl(0.025, 0.025, 0.26, M.metal, -L / 2 + 0.04 + i * ((L - 0.08) / 15), 0.46, 0, 16);
    r.rotation.x = Math.PI / 2;
    rollers.push(r);
    rollersG.add(r);
  }
  const railL = group(box(L, 0.07, 0.025, M.paint, 0, 0.46, -0.15));
  const railR = group(box(L, 0.07, 0.025, M.paint, 0, 0.46, 0.15));

  const gate = group(
    box(0.03, 0.34, 0.03, M.yellow, 0.2, 0.65, -0.2),
    box(0.03, 0.34, 0.03, M.yellow, 0.2, 0.65, 0.2),
    box(0.03, 0.03, 0.43, M.yellow, 0.2, 0.83, 0),
  );
  const beam = box(0.004, 0.004, 0.38, M.beam, 0.2, 0.56, 0);
  gate.add(beam);

  const motor = group(cyl(0.06, 0.06, 0.16, M.dark, 0, 0, 0), box(0.09, 0.09, 0.09, M.paint, 0, -0.1, 0));
  motor.rotation.x = Math.PI / 2;
  motor.position.set(-0.5, 0.42, 0.26);

  const cartons = group();
  const boxes = [];
  for (let i = 0; i < 4; i++) {
    const b = box(0.14, 0.1, 0.16, M.carton, 0, 0.535, 0);
    boxes.push(b);
    cartons.add(b);
  }

  root.add(legs, rollersG, railL, railR, gate, motor, cartons);
  const parts = [
    { obj: legs, dir: new THREE.Vector3(0, -0.3, 0) },
    { obj: rollersG, dir: new THREE.Vector3(0, 0.05, 0) },
    { obj: railL, dir: new THREE.Vector3(0, 0.05, -0.3) },
    { obj: railR, dir: new THREE.Vector3(0, 0.05, 0.3) },
    { obj: gate, dir: new THREE.Vector3(0, 0.4, 0) },
    { obj: motor, dir: new THREE.Vector3(-0.15, 0, 0.3) },
    { obj: cartons, dir: new THREE.Vector3(0, 0.25, 0) },
  ];
  return finalize(root, parts, (t) => {
    let near = false;
    for (let i = 0; i < boxes.length; i++) {
      const k = (t * 0.14 + i / boxes.length) % 1;
      boxes[i].position.x = -L / 2 + 0.08 + k * (L - 0.16);
      boxes[i].visible = k > 0.01 && k < 0.99;
      if (Math.abs(boxes[i].position.x - 0.2) < 0.07) near = true;
    }
    rollers.forEach((r) => (r.rotation.y = -t * 8));
    beam.material.color.setHex(near ? 0x33ff88 : 0xff3344);
  });
}

// ---------------- RP-6: robot paletyzujący ----------------
function robot(accent) {
  const M = mats(accent);
  const root = new THREE.Group();

  const base = group(cyl(0.16, 0.19, 0.08, M.dark, 0, 0.04, 0, 32));
  const turret = group(cyl(0.12, 0.14, 0.12, M.paint, 0, 0.06, 0, 32));
  turret.position.set(0, 0.08, 0);
  const shoulder = group(box(0.1, 0.42, 0.1, M.paint, 0, 0.21, 0), cyl(0.07, 0.07, 0.14, M.dark, 0, 0, 0));
  shoulder.children[1].rotation.x = Math.PI / 2;
  shoulder.position.set(0, 0.16, 0);
  const elbow = group(box(0.38, 0.08, 0.08, M.paint, 0.19, 0, 0), cyl(0.055, 0.055, 0.12, M.dark, 0, 0, 0));
  elbow.children[1].rotation.x = Math.PI / 2;
  elbow.position.set(0, 0.42, 0);
  const wrist = group(cyl(0.012, 0.012, 0.14, M.metal, 0, -0.07, 0), box(0.16, 0.025, 0.12, M.dark, 0, -0.15, 0));
  for (const x of [-0.05, 0.05]) for (const z of [-0.035, 0.035]) wrist.add(cyl(0.015, 0.02, 0.02, M.yellow, x, -0.172, z, 12));
  wrist.position.set(0.38, 0, 0);
  const carried = box(0.14, 0.1, 0.12, M.carton, 0, -0.23, 0);
  wrist.add(carried);
  elbow.add(wrist);
  shoulder.add(elbow);
  turret.add(shoulder);

  const pallet = group(box(0.4, 0.04, 0.32, M.carton, 0, 0.02, 0));
  pallet.children[0].material = new THREE.MeshStandardMaterial({ color: 0x9b7447, roughness: 0.9 });
  for (let i = 0; i < 6; i++) pallet.add(box(0.12, 0.1, 0.14, M.carton, -0.13 + (i % 3) * 0.13, 0.09, i < 3 ? -0.075 : 0.075));
  pallet.add(box(0.12, 0.1, 0.14, M.carton, -0.13, 0.19, -0.075), box(0.12, 0.1, 0.14, M.carton, 0, 0.19, -0.075));
  pallet.position.set(0.48, 0, 0.12);

  const infeed = group(box(0.5, 0.03, 0.18, M.belt, 0, 0.3, 0));
  for (const x of [-0.22, 0.22]) infeed.add(box(0.03, 0.29, 0.03, M.metal, x, 0.145, 0));
  infeed.position.set(-0.42, 0, 0.2);

  const fence = group();
  for (let i = 0; i < 5; i++) fence.add(box(0.025, 0.7, 0.025, M.yellow, -0.62 + i * 0.31, 0.35, -0.42));
  fence.add(box(1.25, 0.6, 0.005, M.glass, 0, 0.38, -0.42));

  root.add(base, turret, pallet, infeed, fence);
  const parts = [
    { obj: base, dir: new THREE.Vector3(0, -0.2, 0) },
    { obj: turret, dir: new THREE.Vector3(0, 0.12, 0) },
    { obj: shoulder, dir: new THREE.Vector3(0, 0.1, 0) },
    { obj: elbow, dir: new THREE.Vector3(0, 0.12, 0) },
    { obj: wrist, dir: new THREE.Vector3(0.12, 0, 0) },
    { obj: pallet, dir: new THREE.Vector3(0.3, 0, 0.15) },
    { obj: infeed, dir: new THREE.Vector3(-0.3, 0, 0.15) },
    { obj: fence, dir: new THREE.Vector3(0, 0, -0.3) },
  ];
  return finalize(root, parts, (t) => {
    const c = (t * 0.35) % 1; // cykl: pobranie z podajnika -> odłożenie na paletę
    const s = 0.5 - 0.5 * Math.cos(c * Math.PI * 2);
    turret.rotation.y = THREE.MathUtils.lerp(-2.6, -0.25, s);
    const lift = Math.abs(Math.sin(c * Math.PI * 2));
    shoulder.rotation.z = -0.35 + lift * 0.25;
    elbow.rotation.z = -0.1 - lift * 0.3;
    wrist.rotation.z = -(shoulder.rotation.z + elbow.rotation.z);
    carried.visible = c > 0.05 && c < 0.5;
  });
}

const BUILDERS = { packer, conveyor: conveyorLine, robot };

export function buildMachine(type, accent = 0x4aa3ff) {
  return BUILDERS[type](accent);
}

// ---------------- części do podglądu plików STEP ----------------
export function buildPart(kind, accent = 0x4aa3ff) {
  const metal = new THREE.MeshStandardMaterial({ color: 0xc5ccd6, metalness: 0.8, roughness: 0.3 });
  const paint = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.3, roughness: 0.45 });
  const g = new THREE.Group();
  const hole = (x, y, r) => {
    const p = new THREE.Path();
    p.absarc(x, y, r, 0, Math.PI * 2, true);
    return p;
  };
  switch (kind) {
    case 'plate': {
      const s = new THREE.Shape();
      s.moveTo(-0.12, -0.08);
      s.lineTo(0.12, -0.08);
      s.lineTo(0.12, 0.05);
      s.lineTo(0.09, 0.08);
      s.lineTo(-0.12, 0.08);
      s.closePath();
      [[-0.09, -0.05], [0.09, -0.05], [-0.09, 0.05], [0.06, 0.05]].forEach(([x, y]) => s.holes.push(hole(x, y, 0.009)));
      s.holes.push(hole(0, 0, 0.03));
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }), paint);
      m.geometry.center();
      g.add(m);
      break;
    }
    case 'shaft': {
      const pts = [[0, -0.15], [0.018, -0.15], [0.018, -0.08], [0.024, -0.08], [0.024, 0.06], [0.032, 0.06], [0.032, 0.08], [0.02, 0.08], [0.02, 0.15], [0, 0.15]].map(([x, y]) => new THREE.Vector2(x, y));
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), metal);
      m.rotation.z = Math.PI / 2;
      g.add(m);
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.008), paint);
      key.position.set(0.11, 0.02, 0);
      g.add(key);
      break;
    }
    case 'bracket': {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(0.16, 0);
      s.lineTo(0.16, 0.012);
      s.lineTo(0.012, 0.012);
      s.lineTo(0.012, 0.14);
      s.lineTo(0, 0.14);
      s.closePath();
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }), paint);
      m.geometry.center();
      g.add(m);
      const rib = new THREE.Shape();
      rib.moveTo(0, 0);
      rib.lineTo(0.09, 0);
      rib.lineTo(0, 0.09);
      rib.closePath();
      const r = new THREE.Mesh(new THREE.ExtrudeGeometry(rib, { depth: 0.008, bevelEnabled: false }), paint);
      r.position.set(-0.074, -0.064, -0.004);
      g.add(r);
      break;
    }
    case 'roller': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 40), metal);
      const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 16), paint);
      body.rotation.z = ax.rotation.z = Math.PI / 2;
      g.add(body, ax);
      break;
    }
    case 'gear': {
      const s = new THREE.Shape();
      const N = 32, r1 = 0.1, r2 = 0.112;
      for (let i = 0; i <= N * 4; i++) {
        const a = (i / (N * 4)) * Math.PI * 2;
        const r = i % 4 < 2 ? r2 : r1;
        i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      s.holes.push(hole(0, 0, 0.02));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        s.holes.push(hole(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.016));
      }
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 6 }), metal);
      m.geometry.center();
      g.add(m);
      break;
    }
    default: {
      // rama
      const P = (w, h, d, x, y, z) => g.add(box(w, h, d, paint, x, y, z));
      for (const x of [-0.12, 0.12]) for (const z of [-0.06, 0.06]) P(0.02, 0.16, 0.02, x, 0, z);
      for (const y of [-0.08, 0.08]) {
        P(0.26, 0.02, 0.02, 0, y, -0.06);
        P(0.26, 0.02, 0.02, 0, y, 0.06);
        P(0.02, 0.02, 0.14, -0.12, y, 0);
        P(0.02, 0.02, 0.14, 0.12, y, 0);
      }
      g.add(box(0.2, 0.006, 0.1, metal, 0, 0.092, 0));
    }
  }
  return g;
}
