import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildBaile } from './baile.js';

// To swap the character, replace this file. Keep the path.
const MODEL_URL = 'assets/dina.glb';
const MODEL_HEIGHT = 2; // Any model is scaled to this height, feet on the floor.
const NIGHT = 0x0b0716;

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('viewer');
const statusEl = document.getElementById('status');
const playButton = document.getElementById('play');
const clipsEl = document.getElementById('clips');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// iOS Safari can still zoom on double tap over some elements.
document.addEventListener('dblclick', (event) => event.preventDefault());

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (error) {
  statusEl.textContent = 'This browser cannot show 3D graphics. Try another browser or device.';
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(NIGHT);
scene.fog = new THREE.Fog(NIGHT, 16, 58);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.1, 0);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 2.5;
controls.maxDistance = 7.5; // Stay on the court, in front of the crowd and speakers.
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = Math.PI / 2 - 0.04; // Never go under the floor.

const animateBaile = buildBaile(scene);

// ---------- Character and dance controls ----------

let mixer = null;
let currentAction = null;
let playing = false;

function setPlaying(next) {
  playing = next;
  playButton.textContent = playing ? 'Pause' : 'Play';
}

function selectClip(action, button) {
  if (action !== currentAction) {
    // A crossfade needs the mixer running, so switch at once while paused.
    if (!playing) mixer.stopAllAction();
    action.reset().play();
    if (playing && currentAction) currentAction.crossFadeTo(action, 0.3, false);
    currentAction = action;
    if (!playing) mixer.update(0);
  }
  for (const other of clipsEl.children) other.setAttribute('aria-pressed', String(other === button));
}

function clipLabel(name, index) {
  const label = name
    .split('|').pop()
    .replace(/[_.]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  return label || `Move ${index + 1}`;
}

function addModel(gltf) {
  const model = gltf.scene;
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false; // Animated limbs can leave the rest-pose bounds.
  });

  // Fit any model: scale to a set height, centre it, put its feet on the floor.
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  model.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z));
  holder.add(model);
  holder.scale.setScalar(MODEL_HEIGHT / (size.y || 1));
  holder.position.y = 0.012;
  scene.add(holder);

  const clips = gltf.animations;
  if (clips.length === 0) {
    statusEl.textContent = 'This model has no dance yet.';
    return;
  }

  mixer = new THREE.AnimationMixer(model);
  const actions = clips.map((clip) => mixer.clipAction(clip));
  const danceIndex = clips.findIndex((clip) => /dance|passinho/i.test(clip.name));
  const startIndex = Math.max(0, danceIndex);

  if (clips.length > 1) {
    clips.forEach((clip, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = clipLabel(clip.name, i);
      button.addEventListener('click', () => selectClip(actions[i], button));
      clipsEl.append(button);
    });
    clipsEl.hidden = false;
  }

  setPlaying(!reducedMotion);
  selectClip(actions[startIndex], clipsEl.children[startIndex]);
  playButton.disabled = false;
  statusEl.textContent = '';
}

playButton.addEventListener('click', () => setPlaying(!playing));

new GLTFLoader().loadAsync(MODEL_URL).then(addModel).catch((error) => {
  console.error(error);
  statusEl.textContent = 'The dancer could not load. Check your connection and reload the page.';
});

// ---------- Sizing and render loop ----------

let userMovedCamera = false;
controls.addEventListener('start', () => { userMovedCamera = true; });

function resize() {
  const width = stageEl.clientWidth;
  const height = stageEl.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  // Until the visitor takes over, keep the dancer framed at any screen shape.
  if (!userMovedCamera) {
    const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(1.75 / halfFov, 1.4 / (halfFov * camera.aspect));
    camera.position.set(0.1, 0.07, 1).normalize().multiplyScalar(distance).add(controls.target);
    controls.update();
  }
}
new ResizeObserver(resize).observe(stageEl);
resize();

const clock = new THREE.Clock();
let stageTime = 0;
renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.1); // No jump after a hidden tab.
  if (mixer && playing) mixer.update(delta);
  if (!reducedMotion || playing) stageTime += delta;
  animateBaile(stageTime);
  controls.update();
  renderer.render(scene, camera);
});
