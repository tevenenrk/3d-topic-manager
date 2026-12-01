// Otoczenie: gradientowe niebo, podłoga z siatką, światła. W trybie MR (passthrough) chowamy niebo i podłogę.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function createEnvironment(scene, renderer) {
  const env = new THREE.Group();
  env.name = 'environment';

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0x070b16) }, mid: { value: new THREE.Color(0x15203a) }, bottom: { value: new THREE.Color(0x05070d) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = vP.y; vec3 c = h > 0. ? mix(mid, top, pow(h, .6)) : mix(mid, bottom, pow(-h, .4)); gl_FragColor = vec4(c, 1.); }`,
    }),
  );
  env.add(sky);

  // podłoga z siatką (tekstura generowana proceduralnie)
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(512, 512, 40, 512, 512, 512);
  grd.addColorStop(0, 'rgba(40,70,130,0.55)');
  grd.addColorStop(0.55, 'rgba(20,30,60,0.35)');
  grd.addColorStop(1, 'rgba(10,14,26,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(120,170,255,0.18)';
  g.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke();
  }
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(512, 512, 100, 512, 512, 512);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 1024, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  env.add(floor);

  // pierścień "tu stoisz"
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.32, 64), new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.35 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  env.add(ring);
  scene.add(env);

  // światła (bez cieni – wydajność na Quest)
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x1a1d29, 1.4));
  const dir = new THREE.DirectionalLight(0xffffff, 1.6);
  dir.position.set(1.5, 4, 2.5);
  scene.add(dir);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  return {
    group: env,
    setPassthrough(on) {
      env.visible = !on;
    },
  };
}
