import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// To swap the character, replace this file. Keep the path.
const MODEL_URL = 'assets/dina.glb';
const MODEL_HEIGHT = 2; // Any model is scaled to this height, feet on the floor.
const BEATS_PER_SECOND = 130 / 60;
const COLORS = { pink: 0xff2e93, cyan: 0x19d3ff, yellow: 0xffd21f, green: 0x35e06f };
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
scene.fog = new THREE.Fog(NIGHT, 14, 42);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.1, 0);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 2.5;
controls.maxDistance = 11;
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = Math.PI / 2 - 0.04; // Never go under the floor.

// ---------- Party stage ----------

// Same layout on every visit.
let seed = 7;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

const speakerCones = [];
const beams = [];
const bulbs = [];
const tiles = [];

function buildFloor() {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(45, 48),
    new THREE.MeshStandardMaterial({ color: 0x120c20, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.36;
  scene.add(ground);

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.5, 0.34, 64),
    new THREE.MeshStandardMaterial({ color: 0x1d1530, roughness: 0.5, metalness: 0.2 })
  );
  platform.position.y = -0.18;
  platform.receiveShadow = true;
  scene.add(platform);

  // Light-up dance floor tiles.
  const tileGeometry = new THREE.BoxGeometry(0.74, 0.02, 0.74);
  const palette = Object.values(COLORS);
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      if (Math.hypot(x, z) > 3.7) continue;
      const tile = new THREE.Mesh(
        tileGeometry,
        new THREE.MeshStandardMaterial({
          color: 0x2a2142,
          roughness: 0.35,
          emissive: palette[Math.floor(random() * palette.length)],
          emissiveIntensity: 0.1,
        })
      );
      tile.position.set(x * 0.8, 0, z * 0.8);
      tile.receiveShadow = true;
      tile.userData.phase = Math.floor(random() * 4);
      scene.add(tile);
      tiles.push(tile);
    }
  }

  const edge = new THREE.Mesh(
    new THREE.TorusGeometry(3.45, 0.035, 8, 96),
    new THREE.MeshBasicMaterial({ color: COLORS.pink })
  );
  edge.rotation.x = Math.PI / 2;
  edge.position.y = -0.02;
  scene.add(edge);
}

// A wall of stacked speakers behind the dancer, as at a street baile.
function buildSpeakers() {
  const boxGeometry = new THREE.BoxGeometry(1.2, 1.2, 0.9);
  const boxMaterial = new THREE.MeshStandardMaterial({ color: 0x2b2438, roughness: 0.75 });
  const coneGeometry = new THREE.CylinderGeometry(0.4, 0.17, 0.14, 32, 1, true);
  const coneMaterial = new THREE.MeshStandardMaterial({
    color: 0x554a6b,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  const capGeometry = new THREE.SphereGeometry(0.17, 20, 12);
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0x8c80a8, roughness: 0.3, metalness: 0.4 });
  const ringGeometry = new THREE.TorusGeometry(0.45, 0.028, 8, 40);
  const ringMaterials = Object.values(COLORS).map((color) => new THREE.MeshBasicMaterial({ color }));

  const addSpeaker = (parent, x, y, colorIndex) => {
    const box = new THREE.Mesh(boxGeometry, boxMaterial);
    box.position.set(x, y, 0);
    const ring = new THREE.Mesh(ringGeometry, ringMaterials[colorIndex % ringMaterials.length]);
    ring.position.z = 0.46;
    const cone = new THREE.Group();
    const funnel = new THREE.Mesh(coneGeometry, coneMaterial);
    funnel.rotation.x = Math.PI / 2;
    const cap = new THREE.Mesh(capGeometry, capMaterial);
    cap.scale.z = 0.5;
    cone.add(funnel, cap);
    cone.position.z = 0.47;
    box.add(ring, cone);
    parent.add(box);
    speakerCones.push(cone);
  };

  const wall = new THREE.Group();
  wall.position.set(0, -0.36, -4.4);
  for (let column = 0; column < 6; column++) {
    const rows = column === 0 || column === 5 ? 3 : 2;
    for (let row = 0; row < rows; row++) {
      addSpeaker(wall, (column - 2.5) * 1.24, 0.6 + row * 1.23, column + row);
    }
  }
  scene.add(wall);

  for (const side of [-1, 1]) {
    const stack = new THREE.Group();
    stack.position.set(side * 4.7, -0.36, -2);
    stack.rotation.y = -side * 0.75;
    for (let row = 0; row < 3; row++) addSpeaker(stack, 0, 0.6 + row * 1.23, row + (side > 0 ? 1 : 2));
    scene.add(stack);
  }
}

// Hillside houses with lit windows, all around the stage.
function buildHillside() {
  const houseCount = 260;
  const houses = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ roughness: 1 }),
    houseCount
  );
  const windows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.34, 0.42),
    new THREE.MeshBasicMaterial({ fog: false }),
    houseCount * 2
  );
  const houseColors = [0x5a3350, 0x3c3566, 0x5f4038, 0x2f4660];
  const windowColors = [0xffc76b, 0xffe0a3, 0xff9d5c, 0x8fd8ff];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < houseCount; i++) {
    const tier = Math.floor(random() * 6);
    const angle = random() * Math.PI * 2;
    const radius = 17 + tier * 2.1;
    const height = 1.6 + random() * 1.1;
    const y = tier * 1.15 + height / 2 - 0.4;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;

    dummy.position.set(x, y, z);
    dummy.lookAt(0, y, 0);
    dummy.scale.set(1.7 + random(), height, 1.8);
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);
    houses.setColorAt(i, color.setHex(houseColors[Math.floor(random() * 4)]));

    dummy.scale.set(1, 1, 1);
    dummy.translateZ(0.93);
    dummy.translateX(-0.4);
    for (let w = 0; w < 2; w++) {
      dummy.updateMatrix();
      windows.setMatrixAt(i * 2 + w, dummy.matrix);
      color.setHex(windowColors[Math.floor(random() * 4)]).multiplyScalar(random() < 0.3 ? 0.08 : 0.45);
      windows.setColorAt(i * 2 + w, color);
      dummy.translateX(0.8);
    }
  }
  scene.add(houses, windows);
}

function buildStringLights() {
  const geometry = new THREE.SphereGeometry(0.055, 10, 8);
  const materials = Object.values(COLORS).map((color) => new THREE.MeshBasicMaterial({ color }));
  const wireMaterial = new THREE.LineBasicMaterial({ color: 0x4a3a70 });
  const strings = [
    [[-5.5, 4.6, -4], [5.5, 4.1, -4]],
    [[-5.5, 4.4, -2.2], [5.5, 4.8, -2.6]],
  ];
  for (const [from, to] of strings) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const middle = a.clone().lerp(b, 0.5);
    middle.y -= 1.3;
    const points = new THREE.QuadraticBezierCurve3(a, middle, b).getPoints(22);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wireMaterial));
    points.forEach((point, i) => {
      const bulb = new THREE.Mesh(geometry, materials[i % materials.length]);
      bulb.position.copy(point);
      bulb.userData.phase = i;
      scene.add(bulb);
      bulbs.push(bulb);
    });
  }
}

function buildLights() {
  scene.add(new THREE.HemisphereLight(0xb9a8ff, 0x2a1638, 1.1));

  const key = new THREE.DirectionalLight(0xfff0dc, 2.1);
  key.position.set(2.5, 6, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3.5, bottom: -3, near: 1, far: 15 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const setups = [
    { color: COLORS.pink, x: -3.6, z: -2.6 },
    { color: COLORS.cyan, x: 3.6, z: -2.6 },
    { color: COLORS.yellow, x: -2.6, z: 2.8 },
    { color: COLORS.green, x: 2.6, z: 2.8 },
  ];
  setups.forEach(({ color, x, z }, i) => {
    const light = new THREE.SpotLight(color, 90, 14, 0.36, 0.6, 1.6);
    light.position.set(x, 5.4, z);
    scene.add(light, light.target);

    // Visible beam, only at the back so it never covers the dancer.
    let shaft = null;
    if (z < 0) {
      const geometry = new THREE.ConeGeometry(1.5, 6.5, 40, 1, true);
      geometry.translate(0, -3.25, 0);
      geometry.rotateX(-Math.PI / 2); // Points along +Z, so lookAt() aims it.
      shaft = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.07,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      shaft.position.copy(light.position);
      scene.add(shaft);
    }
    beams.push({ light, shaft, phase: i * 1.7 });
  });
}

buildFloor();
buildSpeakers();
buildHillside();
buildStringLights();
buildLights();

function animateStage(time) {
  const beat = time * BEATS_PER_SECOND;
  const pulse = Math.pow(1 - (beat % 1), 3);
  const step = Math.floor(beat / 2); // Slow colour steps: no strobing.

  for (const cone of speakerCones) cone.position.z = 0.47 + pulse * 0.06;
  for (const tile of tiles) {
    const goal = (tile.userData.phase + step) % 4 === 0 ? 0.75 : 0.08;
    tile.material.emissiveIntensity += (goal - tile.material.emissiveIntensity) * 0.08;
  }
  for (const bulb of bulbs) {
    bulb.scale.setScalar(1 + 0.3 * Math.sin(time * 2 + bulb.userData.phase));
  }
  for (const { light, shaft, phase } of beams) {
    light.target.position.set(Math.sin(time * 0.7 + phase) * 1.4, 0, Math.cos(time * 0.5 + phase) * 1.1);
    if (shaft) shaft.lookAt(light.target.position);
  }
}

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
    camera.position.set(0.12, 0.2, 1).normalize().multiplyScalar(distance).add(controls.target);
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
  animateStage(stageTime);
  controls.update();
  renderer.render(scene, camera);
});
