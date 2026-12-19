// Automatic stage camera: one shot per musical phrase, always drifting around
// the dancer. There are no user controls.
import * as THREE from 'three';
import { BEAT, PHRASE } from './chart.js';

// angle: radians around her (0 is the front). zoom: share of the full-body
// distance. height and look: metres. drift: radians, and push: share of the
// distance, both covered during the phrase.
const SHOTS = [
  { angle: 0.1, zoom: 1, height: 1.35, look: 1.05, drift: 0.35, push: 0.1 },
  { angle: 0.75, zoom: 0.92, height: 0.6, look: 1.1, drift: -0.4, push: 0.08 },
  { angle: -0.55, zoom: 1.05, height: 2.5, look: 0.95, drift: 0.45, push: 0.18 },
  { angle: -0.95, zoom: 0.88, height: 1.1, look: 1.05, drift: 0.5, push: 0.05 },
  { angle: 0.35, zoom: 0.82, height: 0.45, look: 1.15, drift: -0.5, push: 0.1 },
  { angle: 1.05, zoom: 1.05, height: 1.9, look: 1, drift: -0.55, push: 0.15 },
];
const MAX_RADIUS = 7.6; // The crowd starts at 8 m.

export function createCameraRig(camera, { reducedMotion }) {
  const calm = reducedMotion ? 0.25 : 1;
  const now = { angle: 0.1, distance: 7, height: 1.35, look: 1.05 };
  const centre = new THREE.Vector3();
  const target = new THREE.Vector3();
  let shakeLeft = 0;
  let first = true;

  return {
    shake() {
      if (!reducedMotion) shakeLeft = 0.35;
    },
    update(delta, { time, active, fever, down, focus }) {
      const phrase = Math.floor(time / PHRASE);
      const progress = time / PHRASE - phrase;
      const shot = SHOTS[active ? phrase % SHOTS.length : 0];

      // Full-body distance for any screen shape.
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const full = Math.max(1.6 / half, 1 / (half * camera.aspect));

      let angle;
      let distance;
      let { height, look } = shot;
      if (!active) {
        angle = Math.sin(time * 0.25) * 0.35 * calm;
        distance = full;
      } else if (fever) {
        // Solo close-up.
        angle = Math.sin(time * 0.8) * 0.4 * calm;
        distance = full * 0.56;
        height = 1.3;
        look = 1.25;
      } else {
        angle = shot.angle + shot.drift * (progress - 0.5) * calm;
        distance = full * shot.zoom * (1 - shot.push * progress);
      }

      if (down) {
        // Pull back so the fall stays in view above the touch buttons.
        distance = Math.max(distance, full);
        height = Math.max(height, 1.5);
        look = 0.8;
      }

      const ease = first ? 1 : 1 - Math.exp(-delta * (fever || down ? 4.5 : 2.6));
      now.angle += (angle - now.angle) * ease;
      now.distance += (distance - now.distance) * ease;
      now.height += (height - now.height) * ease;
      now.look += (look - now.look) * ease;
      if (focus) {
        const follow = first ? 1 : 1 - Math.exp(-delta * 2.5);
        centre.x += (focus.x - centre.x) * follow;
        centre.z += (focus.z - centre.z) * follow;
        first = false;
      }

      camera.position.set(
        centre.x + Math.sin(now.angle) * now.distance,
        0,
        centre.z + Math.cos(now.angle) * now.distance
      );
      if (camera.position.length() > MAX_RADIUS) camera.position.setLength(MAX_RADIUS);
      const bob = active && !reducedMotion ? Math.pow(Math.abs(Math.cos((time / BEAT) * Math.PI)), 4) * 0.03 : 0;
      camera.position.y = now.height - bob;
      target.set(centre.x, now.look - bob * 0.5, centre.z);

      if (shakeLeft > 0) {
        shakeLeft -= delta;
        const power = Math.max(0, shakeLeft / 0.35) * 0.09;
        target.x += (Math.random() - 0.5) * 2 * power;
        target.y += (Math.random() - 0.5) * 2 * power;
      }
      camera.lookAt(target);
    },
  };
}
