import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildBaile } from './baile.js';
import { BAR, BEAT } from './chart.js';
import { createCameraRig } from './camera.js';
import { createDancer } from './dancer.js';
import { createGame } from './game.js';

// To swap the character, replace this file. Keep the path and the clip names
// listed in dancer.js.
const MODEL_URL = 'assets/dina.glb';
const NIGHT = 0x0b0716;

const stageEl = document.getElementById('stage');
const statusEl = document.getElementById('status');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// iOS Safari can still zoom on double tap or pinch over some elements.
for (const type of ['dblclick', 'gesturestart']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('viewer'), antialias: true });
} catch (error) {
  statusEl.textContent = 'This browser cannot show 3D graphics. Try another browser or device.';
  throw error;
}
let pixelRatio = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(NIGHT);
scene.fog = new THREE.Fog(NIGHT, 16, 58);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);

const animateBaile = buildBaile(scene);
const rig = createCameraRig(camera, { reducedMotion });
let dancer = null;

const game = createGame({
  audio: document.getElementById('bg-music'),
  onStart: () => dancer.restart(),
  onMiss: () => {
    dancer.stumble();
    rig.shake();
  },
  onEnd: () => dancer.restart(),
});

new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
  dancer = createDancer(gltf);
  scene.add(dancer.object);
  game.ready();
}).catch((error) => {
  console.error(error);
  statusEl.textContent = 'The dancer could not load. Check your connection and reload the page.';
});

// ---------- Sizing and render loop ----------

function resize() {
  const width = stageEl.clientWidth;
  const height = stageEl.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stageEl);
resize();

// Timing matters more than sharpness: drop resolution on slow devices.
let slowFrames = 0;
function watchFrameRate(delta) {
  slowFrames = delta > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames < 40 || pixelRatio <= 1) return;
  slowFrames = 0;
  pixelRatio = Math.max(1, pixelRatio - 0.25);
  renderer.setPixelRatio(pixelRatio);
}

const clock = new THREE.Clock();
let idleTime = 0;
let flare = 0;
renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.1); // No jump after a hidden tab.
  const run = game.update();
  if (dancer) watchFrameRate(delta);
  if (!run.active) idleTime += delta;
  const time = run.active ? run.time : idleTime;

  flare += ((run.fever ? 1 : 0) - flare) * (1 - Math.exp(-delta * 5));
  renderer.toneMappingExposure = 1 + flare * 0.15;
  animateBaile(time, time / BEAT, flare);
  if (dancer && !run.paused) dancer.update(delta, Math.floor(time / (BAR * 3)));
  rig.update(delta, { time, active: run.active, fever: run.fever, down: dancer?.isDown, focus: dancer?.focus });
  renderer.render(scene, camera);
});
