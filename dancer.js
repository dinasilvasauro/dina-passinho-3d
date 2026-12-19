// Dina: fits the model on the court and runs her dance cycle and stumble.
import * as THREE from 'three';

const MODEL_HEIGHT = 2; // Any model is scaled to this height, feet on the floor.

// The only clips ever played, besides the stumble.
export const DANCE_CLIPS = [
  'All_Night_Dance',
  'Arm_Circle_Shuffle',
  'Bass_Beats',
  'Boom_Dance',
  'Cardio_Dance',
  'Fast_Lightning',
  'FunnyDancing_01',
  'Gangnam_Groove',
  'Hip_Hop_Dance_1',
  'Shake_It_Off_Dance',
];
export const STUMBLE_CLIP = 'sliding_stumble';

// The stumble clip opens with 3.6 s of standing still and ends with 2.5 s more.
// Use only the part where she slides, falls and gets up.
const STUMBLE = { from: 3.6, to: 8.8, fps: 30, speed: 1.6 };
const DANCE_FADE = 0.4;
const STUMBLE_FADE = 0.12;
const MIN_DANCE = 2; // Seconds a dance gets before the next switch.

// The clip was made for a fall off a ledge: she starts in the air and travels
// 2 m. [seconds, metres above the floor], measured from the trimmed start.
const STUMBLE_LIFT = [[0, 0.4], [0.4, 0.32], [0.6, 0.21], [0.8, 0]];
const STUMBLE_TRAVEL = 0.45; // Share of the forward slide to keep.

function trimStumble(source) {
  const { from, to, fps } = STUMBLE;
  const clip = THREE.AnimationUtils.subclip(source, STUMBLE_CLIP, Math.round(from * fps), Math.round(to * fps), fps);
  const track = clip.tracks.find(({ name }) => /hips\.position$/i.test(name));
  if (!track) return clip;
  track.values = track.values.slice(); // Leave the loaded clip untouched.
  const { times, values } = track;
  const startZ = values[2];
  for (let i = 0; i < times.length; i++) {
    const next = STUMBLE_LIFT.findIndex(([time]) => time > times[i]);
    if (next > 0) {
      const [t0, lift0] = STUMBLE_LIFT[next - 1];
      const [t1, lift1] = STUMBLE_LIFT[next];
      values[i * 3 + 1] -= THREE.MathUtils.mapLinear(times[i], t0, t1, lift0, lift1);
    }
    values[i * 3 + 2] = startZ + (values[i * 3 + 2] - startZ) * STUMBLE_TRAVEL;
  }
  return clip;
}

export function createDancer(gltf) {
  const model = gltf.scene;
  let hips = null;
  model.traverse((object) => {
    if (object.isBone && /hips$/i.test(object.name)) hips = object;
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false; // Animated limbs can leave the rest-pose bounds.
  });

  // Scale to a set height, centre it, put its feet on the floor.
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  model.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z));
  holder.add(model);
  holder.scale.setScalar(MODEL_HEIGHT / (size.y || 1));
  holder.position.y = 0.012;

  const mixer = new THREE.AnimationMixer(model);
  const findClip = (name) => {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (!clip) throw new Error(`The model has no clip named "${name}".`);
    return clip;
  };
  const dances = DANCE_CLIPS.map((name) => mixer.clipAction(findClip(name)));
  const stumble = mixer.clipAction(trimStumble(findClip(STUMBLE_CLIP)));
  stumble.setLoop(THREE.LoopOnce, 1);
  stumble.clampWhenFinished = true;
  stumble.timeScale = STUMBLE.speed;

  // Fades are done by hand: weights always add up to 1, so a Miss in the middle
  // of a crossfade never shows the rest pose.
  const weights = new Map();
  let current = null;
  let fade = DANCE_FADE;
  let sinceSwitch = 0;
  function switchTo(action, seconds) {
    if (action === current) return;
    action.reset().play();
    if (!weights.has(action)) weights.set(action, current ? 0 : 1);
    current = action;
    fade = seconds;
    sinceSwitch = 0;
  }
  function blend(delta) {
    const weight = Math.min(1, weights.get(current) + delta / fade);
    let others = 0;
    for (const [action, value] of weights) if (action !== current) others += value;
    for (const [action, value] of weights) {
      const next = action === current ? weight : (value / (others || 1)) * (1 - weight);
      if (next <= 0 && action !== current) {
        action.stop();
        weights.delete(action);
      } else {
        weights.set(action, next);
        action.setEffectiveWeight(next);
      }
    }
  }

  // Shuffled rounds: every dance once, never the same one twice in a row.
  let queue = [];
  function nextDance() {
    if (queue.length === 0) {
      queue = [...dances];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (queue[queue.length - 1] === current) queue.reverse();
    }
    switchTo(queue.pop(), DANCE_FADE);
  }

  let slot = 0;
  const focus = new THREE.Vector3();
  nextDance();
  blend(0);
  mixer.update(0);

  return {
    object: holder,
    focus, // Where she is on the court, for the camera.
    get isDown() {
      return current === stumble;
    },
    restart() {
      nextDance();
    },
    stumble() {
      // Already falling: let her finish instead of twitching on every Miss.
      if (current === stumble && stumble.time < stumble.getClip().duration * 0.75) return;
      if (current === stumble) stumble.time = 0;
      else switchTo(stumble, STUMBLE_FADE);
    },
    // `nextSlot` changes whenever it is time for another dance.
    update(delta, nextSlot) {
      if (current === stumble) {
        if (stumble.time >= stumble.getClip().duration - 0.05) nextDance();
      } else if (slot !== nextSlot && sinceSwitch >= MIN_DANCE) {
        nextDance();
      }
      slot = nextSlot;
      sinceSwitch += delta;
      blend(delta);
      mixer.update(delta);
      if (hips) hips.getWorldPosition(focus);
    },
  };
}
