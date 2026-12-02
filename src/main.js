import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Interaction } from './core/interaction.js';
import { updateTweens } from './core/tween.js';
import { createEnvironment } from './views/environment.js';
import { App } from './app.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(0.5);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.02, 100);
camera.position.set(0, 1.6, 0.9);

// "rig" gracza – kamera i kontrolery są jego dziećmi (łatwo dodać później teleport / przesuwanie)
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

const env = createEnvironment(scene, renderer);

// Interakcja musi zarejestrować pointerdown PRZED OrbitControls (żeby przechwycić klik na obiekcie).
const interaction = new Interaction({ renderer, camera, rig, dom: renderer.domElement });
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.3, -1.4);
controls.enableDamping = true;
controls.minDistance = 0.3;
controls.maxDistance = 6;
controls.update();
interaction.onDesktopControlsLock = (locked) => (controls.enabled = !locked);
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

const app = new App({ scene, camera, renderer, interaction, controls });
window.app = app; // do debugowania z konsoli

// ---------- wejście do WebXR ----------
const btnVR = document.getElementById('btn-vr');
const btnMR = document.getElementById('btn-mr');
let desktopPose = null;

async function setupXRButton(btn, mode, label) {
  const ok = navigator.xr && (await navigator.xr.isSessionSupported(mode).catch(() => false));
  if (!ok) {
    btn.textContent = `${label} – niedostępne`;
    btn.title = window.isSecureContext ? 'Ta przeglądarka/urządzenie nie obsługuje tego trybu' : 'WebXR wymaga HTTPS';
    return;
  }
  btn.disabled = false;
  btn.textContent = `Wejdź w ${label}`;
  btn.onclick = async () => {
    if (renderer.xr.isPresenting) return renderer.xr.getSession().end();
    const session = await navigator.xr.requestSession(mode, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'],
    });
    desktopPose = { pos: camera.position.clone(), target: controls.target.clone() };
    controls.enabled = false;
    env.setPassthrough(mode === 'immersive-ar');
    session.addEventListener('end', () => {
      env.setPassthrough(false);
      controls.enabled = true;
      if (desktopPose) {
        camera.position.copy(desktopPose.pos);
        controls.target.copy(desktopPose.target);
      }
      btnVR.textContent = 'Wejdź w VR';
      btnMR.textContent = 'Wejdź w MR (passthrough)';
    });
    await renderer.xr.setSession(session);
    btn.textContent = 'Wyjdź';
  };
}
setupXRButton(btnVR, 'immersive-vr', 'VR');
setupXRButton(btnMR, 'immersive-ar', 'MR (passthrough)');

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- pętla ----------
const timer = new THREE.Timer();
timer.connect(document);
let elapsed = 0;
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  elapsed += dt;
  updateTweens(dt);
  if (!renderer.xr.isPresenting) controls.update();
  interaction.update(dt);
  app.update(dt, elapsed);
  renderer.render(scene, camera);
});
document.getElementById('loading').remove();
