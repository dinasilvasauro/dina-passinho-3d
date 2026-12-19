// The set: a night baile funk on a favela quadra (neighborhood concrete court).
// Everything is built from code, so there are no extra image or model files.
// Keep the area within 7.9 m of the dancer clear: the camera orbits there.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FEVER_COLOR = new THREE.Color(0xff8a2a);
const COLORS = { pink: 0xff2e93, cyan: 0x19d3ff, yellow: 0xffd21f, green: 0x35e06f };
const STREET_LAMP = 0xff9a3d;

const WALL_Z = -9.4; // Centre of the speaker wall.
const WALL_DEPTH = 1.1;
const WALL_FRONT = WALL_Z + WALL_DEPTH / 2;
const BOOTH = { x: 2.75, z: -8 };

// Same layout on every visit.
let seed = 7;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const between = (min, max) => min + random() * (max - min);
const pick = (list) => list[Math.floor(random() * list.length)];

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

function colorTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Places many copies of one geometry. Each item: { p, s, ry, color }.
function addInstances(parent, geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach(({ p, s = [1, 1, 1], ry = 0, color: tint }, i) => {
    dummy.position.set(...p);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(...s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (tint !== undefined) mesh.setColorAt(i, color.set(tint));
  });
  parent.add(mesh);
  return mesh;
}

export function buildBaile(scene) {
  const animated = { beams: [], crowd: [], cones: null, drawPanel: null, lights: [], halo: null };

  // ---------- Sky ----------

  function buildSky() {
    const [canvas, ctx] = makeCanvas(4, 256);
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#05040c');
    sky.addColorStop(0.3, '#0b0716');
    sky.addColorStop(0.44, '#1d1230');
    sky.addColorStop(0.5, '#43243a'); // City glow on the horizon.
    sky.addColorStop(1, '#0b0716');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 4, 256);
    scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(70, 24, 24),
      new THREE.MeshBasicMaterial({ map: colorTexture(canvas), side: THREE.BackSide, fog: false })
    ));
  }

  // ---------- Quadra ----------

  function buildCourt() {
    const width = 17;
    const depth = 13;
    const scale = 120; // Pixels per metre.
    const W = width * scale;
    const H = depth * scale;
    const [canvas, ctx] = makeCanvas(W, H);

    ctx.fillStyle = '#55535a';
    ctx.fillRect(0, 0, W, H);

    const blotch = (context, x, y, radius, rgb, alpha) => {
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
      gradient.addColorStop(1, `rgba(${rgb},0)`);
      context.fillStyle = gradient;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };
    for (let i = 0; i < 150; i++) {
      blotch(ctx, random() * W, random() * H, between(40, 260), pick(['18,16,22', '22,20,24', '125,118,112']), between(0.1, 0.3));
    }
    // Grit.
    for (let i = 0; i < 42000; i++) {
      ctx.fillStyle = random() < 0.6 ? 'rgba(12,11,15,0.38)' : 'rgba(185,178,170,0.24)';
      const size = between(1, 3.2);
      ctx.fillRect(random() * W, random() * H, size, size);
    }

    // Paint goes on its own layer, so wear can scratch it off.
    const [paintCanvas, paint] = makeCanvas(W, H);
    paint.translate(W / 2, H / 2);
    paint.scale(scale, scale);
    const stroke = (color, lineWidth, draw) => {
      paint.strokeStyle = color;
      paint.lineWidth = lineWidth;
      paint.beginPath();
      draw();
      paint.stroke();
    };
    const white = '#e9e4d6';
    const yellow = '#e3b02c';
    const X = 7.7;
    const Z = 5.7;
    for (const side of [-1, 1]) {
      // Basketball: key, free-throw circle and three-point arc.
      stroke(yellow, 0.07, () => {
        paint.rect(side > 0 ? X - 3.6 : -X, -1.5, 3.6, 3);
        paint.moveTo(side * (X - 3.6) + 1.1, 0);
        paint.arc(side * (X - 3.6), 0, 1.1, 0, Math.PI * 2);
      });
      stroke(yellow, 0.07, () => {
        const start = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        paint.arc(side * (X - 0.6), 0, 4.6, start, start + Math.PI);
      });
      // Futsal: goal area and penalty spot.
      stroke(white, 0.085, () => {
        const start = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        paint.arc(side * X, 0, 3.9, start, start + Math.PI);
      });
      paint.fillStyle = white;
      paint.beginPath();
      paint.arc(side * (X - 3), 0, 0.09, 0, Math.PI * 2);
      paint.fill();
    }
    stroke(white, 0.095, () => paint.rect(-X, -Z, X * 2, Z * 2));
    stroke(white, 0.095, () => { paint.moveTo(0, -Z); paint.lineTo(0, Z); });
    stroke(white, 0.095, () => paint.arc(0, 0, 2, 0, Math.PI * 2));
    stroke(yellow, 0.07, () => paint.arc(0, 0, 1.25, 0, Math.PI * 2));

    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 30000; i++) {
      paint.fillStyle = `rgba(0,0,0,${between(0.2, 0.9)})`;
      paint.fillRect(random() * W, random() * H, between(1, 8), between(1, 4));
    }
    for (let i = 0; i < 90; i++) {
      blotch(paint, random() * W, random() * H, between(30, 150), '0,0,0', between(0.3, 0.85));
    }
    ctx.globalAlpha = 0.74;
    ctx.drawImage(paintCanvas, 0, 0);
    ctx.globalAlpha = 1;

    // Slab joints and cracks run over the paint.
    ctx.strokeStyle = 'rgba(10,9,13,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 1; x < 5; x++) { ctx.moveTo((x * W) / 5, 0); ctx.lineTo((x * W) / 5, H); }
    for (let y = 1; y < 4; y++) { ctx.moveTo(0, (y * H) / 4); ctx.lineTo(W, (y * H) / 4); }
    ctx.stroke();
    for (let i = 0; i < 22; i++) {
      let x = random() * W;
      let y = random() * H;
      let angle = random() * Math.PI * 2;
      ctx.lineWidth = between(1, 2.6);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let step = 0; step < 14; step++) {
        angle += between(-0.6, 0.6);
        x += Math.cos(angle) * 24;
        y += Math.sin(angle) * 24;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Mostly rough, with smoother damp patches that pick up the party lights.
    const [roughCanvas, rough] = makeCanvas(512, 392);
    rough.fillStyle = 'rgb(0,225,0)';
    rough.fillRect(0, 0, 512, 392);
    for (let i = 0; i < 34; i++) {
      blotch(rough, random() * 512, random() * 392, between(16, 60), '0,105,0', between(0.4, 0.9));
    }

    const court = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({
        map: colorTexture(canvas),
        roughnessMap: new THREE.CanvasTexture(roughCanvas),
        color: 0x9c98a0,
      })
    );
    court.rotation.x = -Math.PI / 2;
    court.receiveShadow = true;
    scene.add(court);

    const street = new THREE.Mesh(
      new THREE.CircleGeometry(60, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b1920, roughness: 1 })
    );
    street.rotation.x = -Math.PI / 2;
    street.position.y = -0.04;
    scene.add(street);

    // A futsal goal and a basketball hoop at each end.
    const metal = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.7 });
    const bars = [];
    const boards = [];
    for (const side of [-1, 1]) {
      const x = side * 8.15;
      bars.push(
        { p: [x, 1, -1.5], s: [0.08, 2, 0.08] },
        { p: [x, 1, 1.5], s: [0.08, 2, 0.08] },
        { p: [x, 2, 0], s: [0.08, 0.08, 3.08] },
        { p: [x + side * 0.5, 1.8, 0], s: [0.12, 3.6, 0.12] }
      );
      boards.push({ p: [x + side * 0.3, 3.35, 0], s: [0.06, 1, 1.6] });
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.23, 0.02, 6, 20),
        new THREE.MeshStandardMaterial({ color: 0xc2461c, roughness: 0.7 })
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(x, 3, 0);
      scene.add(hoop);
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), metal, [...bars, ...boards]);
  }

  // ---------- Paredão ----------

  function buildParedao() {
    const wall = new THREE.Group();
    wall.position.z = WALL_Z;
    scene.add(wall);

    const [skin, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#3c3a40';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#17161a';
    ctx.fillRect(4, 4, 120, 120);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.3)' : 'rgba(120,118,128,0.16)';
      ctx.fillRect(4 + random() * 118, 4 + random() * 118, 2, 2);
    }

    const cabinets = [];
    const woofers = []; // [x, y, radius]
    const horns = [];
    const GAP = 0.03;
    const cabinet = (x, y, w, h) => cabinets.push({
      p: [x, y + h / 2, between(-0.03, 0)],
      s: [w - GAP, h - GAP, WALL_DEPTH],
    });

    // Bass bins lie on their sides at the bottom, two big woofers in each.
    for (let row = 0; row < 2; row++) {
      for (const x of [-2.7, 0, 2.7]) {
        cabinet(x, row * 1.15, 2.7, 1.15);
        woofers.push([x - 0.66, row * 1.15 + 0.575, 0.49], [x + 0.66, row * 1.15 + 0.575, 0.49]);
      }
    }
    // Single-woofer boxes above them.
    for (let column = 0; column < 6; column++) {
      const x = (column - 2.5) * 1.35;
      cabinet(x, 2.3, 1.35, 1);
      woofers.push([x, 2.8, 0.41]);
    }
    // Mids and horns on both sides of the LED panel.
    for (const side of [-1, 1]) {
      for (const column of [1.5, 2.5]) {
        const x = side * column * 1.35;
        cabinet(x, 3.3, 1.35, 0.85);
        woofers.push([x - 0.3, 3.725, 0.25], [x + 0.3, 3.725, 0.25]);
        cabinet(x, 4.15, 1.35, 0.5);
        horns.push({ p: [x, 4.4, WALL_DEPTH / 2], s: [1.05, 0.26, 0.04] });
      }
    }
    addInstances(
      wall,
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: colorTexture(skin), roughness: 0.7 }),
      cabinets
    );
    addInstances(
      wall,
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x77747f, roughness: 0.35, metalness: 0.5 }),
      horns
    );

    const place = (z) => woofers.map(([x, y, r]) => ({ p: [x, y, z], s: [r, r, r] }));
    addInstances(
      wall,
      new THREE.TorusGeometry(1, 0.075, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0x8d8a96, roughness: 0.4, metalness: 0.5 }),
      place(WALL_DEPTH / 2)
    );
    // Cones and caps move together on the beat.
    animated.cones = new THREE.Group();
    wall.add(animated.cones);
    const funnel = new THREE.CylinderGeometry(0.95, 0.36, 0.3, 28, 1, true);
    funnel.rotateX(Math.PI / 2);
    addInstances(
      animated.cones,
      funnel,
      new THREE.MeshStandardMaterial({ color: 0x3f3d47, roughness: 0.6, side: THREE.DoubleSide }),
      place(WALL_DEPTH / 2 + 0.02)
    );
    const cap = new THREE.SphereGeometry(0.38, 18, 10);
    cap.scale(1, 1, 0.45);
    addInstances(
      animated.cones,
      cap,
      new THREE.MeshStandardMaterial({ color: 0x9b98a6, roughness: 0.35, metalness: 0.3 }),
      place(WALL_DEPTH / 2 + 0.01)
    );

    // LED panel: a coarse equaliser, one canvas pixel per lamp.
    const [screen, led] = makeCanvas(54, 26);
    const panelTexture = colorTexture(screen);
    panelTexture.magFilter = THREE.NearestFilter;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.68, 1.35, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x18171c, roughness: 0.6 })
    );
    frame.position.y = 3.98;
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(2.54, 1.22),
      new THREE.MeshBasicMaterial({ map: panelTexture, color: 0xc8c8c8 })
    );
    panel.position.z = 0.41;
    frame.add(panel);
    wall.add(frame);

    const barColors = ['#ff2e93', '#d63cff', '#5a6bff', '#19d3ff', '#35e06f', '#ffd21f'];
    let lastFrame = -1;
    animated.drawPanel = (beat) => {
      const frameIndex = Math.floor(beat * 4);
      if (frameIndex === lastFrame) return;
      lastFrame = frameIndex;
      led.fillStyle = '#0d0620';
      led.fillRect(0, 0, 54, 26);
      for (let bar = 0; bar < 18; bar++) {
        const wave = Math.sin(frameIndex * 0.55 + bar * 0.9) + Math.sin(frameIndex * 0.31 - bar * 1.7);
        const height = Math.round(11 + wave * 4.5);
        led.fillStyle = barColors[Math.floor(bar / 3)];
        for (let y = 0; y < height; y += 2) led.fillRect(bar * 3, 24 - y, 2, 1);
      }
      panelTexture.needsUpdate = true;
    };
    animated.drawPanel(0);
  }

  function buildBooth() {
    const booth = new THREE.Group();
    booth.position.set(BOOTH.x, 0, BOOTH.z);
    booth.rotation.y = -0.25;
    scene.add(booth);

    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2830, roughness: 0.7 });
    const gear = new THREE.MeshStandardMaterial({ color: 0x6d6a76, roughness: 0.4, metalness: 0.4 });
    const unit = new THREE.BoxGeometry(1, 1, 1);
    addInstances(booth, unit, dark, [
      { p: [0, 0.48, 0], s: [1.7, 0.96, 0.6] },
      { p: [0.05, 1.18, 0.06], s: [0.46, 0.3, 0.02] }, // Laptop lid, back to the court.
    ]);
    addInstances(booth, unit, gear, [
      { p: [-0.55, 1, 0], s: [0.42, 0.08, 0.42] },
      { p: [0.6, 1, 0], s: [0.42, 0.08, 0.42] },
      { p: [0.05, 1, -0.1], s: [0.46, 0.06, 0.3] },
    ]);
    const strip = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: COLORS.cyan }));
    strip.scale.set(1.7, 0.035, 0.02);
    strip.position.set(0, 0.93, 0.31);
    booth.add(strip);

    const dj = new THREE.Mesh(personGeometry(0.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x4a3a4c, roughness: 0.9 }));
    dj.position.set(0, 0.12, -0.42);
    const headphones = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.03, 6, 16, Math.PI), gear);
    headphones.position.y = 1.6;
    dj.add(headphones);
    booth.add(dj);
  }

  // ---------- Favela ----------

  function buildFavela() {
    // Bare brick in a concrete frame, the usual unplastered wall.
    const [brick, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#8f8880';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 37; row++) {
      for (let column = -1; column < 19; column++) {
        const shade = between(0.7, 1.05);
        ctx.fillStyle = `rgb(${172 * shade},${104 * shade},${78 * shade})`;
        ctx.fillRect(column * 14 + (row % 2) * 7, row * 7, 13, 6);
      }
    }
    ctx.fillStyle = '#8f8880';
    ctx.fillRect(0, 0, 12, 256);
    ctx.fillRect(244, 0, 12, 256);

    const brickHouses = [];
    const plasterHouses = [];
    const slabs = [];
    const tanks = [];
    const lids = [];
    const posts = [];
    const litWindows = [];
    const darkWindows = [];
    const plaster = [0x8c8a90, 0x6f7f92, 0x9a7f6a, 0x7d8f80, 0x9c6f74];
    const warm = [0xffb45c, 0xffd08a, 0xff9547];

    const addHouse = (angle, radius, base, storeys, width) => {
      const depth = between(2.6, 3.4);
      const height = storeys * 2.5;
      const top = base + height;
      const ry = angle + Math.PI + between(-0.14, 0.14); // Front faces the court.
      const centre = [Math.sin(angle) * radius, Math.cos(angle) * radius];
      // From house coordinates (x across, z out of the front) to the scene.
      const at = (x, y, z) => [
        centre[0] + Math.cos(ry) * x + Math.sin(ry) * z,
        y,
        centre[1] - Math.sin(ry) * x + Math.cos(ry) * z,
      ];

      // Walls go well below the base so the hillside has no holes.
      const body = { p: at(0, top - (height + 4) / 2, 0), s: [width, height + 4, depth], ry };
      if (random() < 0.62) brickHouses.push({ ...body, color: new THREE.Color().setScalar(between(0.55, 1)) });
      else plasterHouses.push({ ...body, color: pick(plaster) });

      for (let storey = 1; storey <= storeys; storey++) {
        slabs.push({ p: at(0, base + storey * 2.5, 0.1), s: [width + 0.25, 0.18, depth + 0.3], ry });
      }
      // The laje: a low wall, rebar columns waiting for the next floor, a water tank.
      slabs.push({ p: at(0, top + 0.35, depth / 2), s: [width, 0.6, 0.1], ry });
      if (random() < 0.45) {
        for (const x of [-1, 1]) posts.push({ p: at(x * (width / 2 - 0.1), top + 0.7, -0.6), s: [0.09, 1.4, 0.09], ry });
      }
      if (random() < 0.62) {
        const x = between(-0.3, 0.3) * width;
        const size = between(0.8, 1.15);
        const color = random() < 0.75 ? 0x2f6fb5 : 0x8a8d92;
        tanks.push({ p: at(x, top + 0.75 + size * 0.4, 0), s: [size, size, size], ry, color });
        lids.push({ p: at(x, top + 0.75 + size * 0.85, 0), s: [size, size, size], ry, color });
        slabs.push({ p: at(x, top + 0.4, 0), s: [size * 0.8, 0.75, size * 0.8], ry });
      }

      const perFloor = width > 3 ? 2 : 1;
      for (let storey = 0; storey < storeys; storey++) {
        for (let i = 0; i < perFloor; i++) {
          const x = (i - (perFloor - 1) / 2) * width * 0.46;
          const spot = { p: at(x, base + storey * 2.5 + 1.4, depth / 2 + 0.03), s: [between(0.5, 0.8), between(0.65, 0.9), 1], ry };
          if (random() < 0.38) {
            litWindows.push({ ...spot, color: new THREE.Color(pick(warm)).multiplyScalar(between(0.45, 0.95)) });
          } else {
            darkWindows.push(spot);
          }
        }
      }
    };

    // Rings of houses climbing the hill on every side.
    for (let tier = 0; tier < 6; tier++) {
      const radius = 20 + tier * 3.3;
      let angle = random();
      const end = angle + Math.PI * 2;
      while (angle < end - 0.1) {
        const width = between(2.6, 4.2);
        addHouse(angle + width / 2 / radius, radius + between(-0.6, 0.6), tier * 1.6 - 0.1, tier === 0 ? pick([1, 2, 2]) : pick([1, 1, 2]), width);
        angle += (width + between(0, 0.35)) / radius;
      }
    }

    const box = new THREE.BoxGeometry(1, 1, 1);
    const matte = (options) => new THREE.MeshLambertMaterial(options);
    addInstances(scene, box, matte({ map: colorTexture(brick), color: 0xa39aa8 }), brickHouses);
    addInstances(scene, box, matte({ color: 0x928d9c }), plasterHouses);
    addInstances(scene, box, matte({ color: 0x57525c }), slabs);
    addInstances(scene, box, matte({ color: 0x5a4d48 }), posts);
    addInstances(scene, new THREE.CylinderGeometry(0.55, 0.45, 0.8, 14), matte({ color: 0x9a96a2 }), tanks);
    addInstances(scene, new THREE.CylinderGeometry(0.3, 0.58, 0.12, 14), matte({ color: 0x9a96a2 }), lids);
    const pane = new THREE.PlaneGeometry(1, 1);
    addInstances(scene, pane, new THREE.MeshBasicMaterial({ fog: false }), litWindows);
    addInstances(scene, pane, new THREE.MeshBasicMaterial({ color: 0x0d0a14 }), darkWindows);
  }

  // ---------- Street lamps and wires ----------

  function buildStreet() {
    // [x, z, height, casts light]. The second one stands behind the paredão, so
    // narrow screens see a lamp too.
    const lamps = [
      [-7.4, -8.6, 5.6, true],
      [-2.75, -11.6, 6.1, false],
      [7.4, -8.6, 5.6, true],
      [9.6, 7.4, 5.6, false],
      [-9.6, 7.4, 5.6, true],
    ];
    const [halo, ctx] = makeCanvas(64, 64);
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,225,170,1)');
    glow.addColorStop(0.2, 'rgba(255,165,75,0.5)');
    glow.addColorStop(1, 'rgba(255,130,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    const haloMaterial = new THREE.SpriteMaterial({
      map: colorTexture(halo),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });

    animated.halo = haloMaterial;

    const concrete = new THREE.MeshLambertMaterial({ color: 0x6a655f });
    const poles = [];
    const arms = [];
    const heads = [];
    for (const [x, z, height, casts] of lamps) {
      const reach = 0.9;
      const ry = Math.atan2(-x, -z); // The arm points at the court.
      const hx = x + Math.sin(ry) * reach;
      const hz = z + Math.cos(ry) * reach;
      poles.push({ p: [x, height / 2, z], s: [1, height, 1] });
      arms.push({ p: [(x + hx) / 2, height - 0.1, (z + hz) / 2], s: [0.07, 0.07, reach], ry });
      heads.push({ p: [hx, height - 0.14, hz], s: [0.2, 0.1, 0.42], ry });
      const sprite = new THREE.Sprite(haloMaterial);
      sprite.scale.setScalar(2.6);
      sprite.position.set(hx, height - 0.2, hz);
      scene.add(sprite);
      if (casts) {
        const light = new THREE.PointLight(STREET_LAMP, 60, 24, 1.7);
        light.position.set(hx, height - 0.4, hz);
        scene.add(light);
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    addInstances(scene, new THREE.CylinderGeometry(0.07, 0.12, 1, 8), concrete, poles);
    addInstances(scene, box, concrete, arms);
    addInstances(scene, box, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), heads);

    // Tangled power lines, plus warm bulbs strung above the court.
    const points = [];
    const bulbs = [];
    const wire = (from, to, sag, bulbCount = 0) => {
      const a = new THREE.Vector3(...from);
      const b = new THREE.Vector3(...to);
      const middle = a.clone().lerp(b, 0.5);
      middle.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
      const line = curve.getPoints(24);
      for (let i = 1; i < line.length; i++) points.push(line[i - 1], line[i]);
      for (let i = 1; i < bulbCount; i++) bulbs.push({ p: curve.getPoint(i / bulbCount).toArray() });
    };
    const order = [0, 1, 2, 3, 4, 0].map((i) => lamps[i]);
    for (let i = 1; i < order.length; i++) {
      const [ax, az, ah] = order[i - 1];
      const [bx, bz, bh] = order[i];
      for (let n = 0; n < 4; n++) wire([ax, ah - n * 0.16, az], [bx, bh - n * 0.16, bz], between(0.5, 1.5));
    }
    for (const [x, z, height] of lamps) {
      for (let n = 0; n < 2; n++) {
        const angle = Math.atan2(x, z) + between(-0.35, 0.35);
        wire([x, height, z], [Math.sin(angle) * 20, between(4.5, 6), Math.cos(angle) * 20], 0.6);
      }
    }
    wire([-7.4, 5.3, -8.6], [7.4, 5.3, -8.6], 0.9, 26);
    scene.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x15111c })
    ));
    const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffc670 });
    addInstances(scene, new THREE.SphereGeometry(0.05, 8, 6), bulbMaterial, bulbs);
  }

  // ---------- Crowd ----------

  // A low-poly standing figure, 1.72 m tall. Arm angles: 0 is down, 3 is straight up.
  function personGeometry(leftArm, rightArm) {
    const parts = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.085, 0.06, 0.82, 6);
      leg.rotateZ(side * 0.09);
      leg.translate(side * 0.12, 0.41, 0);
      const foot = new THREE.BoxGeometry(0.1, 0.07, 0.24);
      foot.translate(side * 0.16, 0.035, 0.05);
      const arm = new THREE.CylinderGeometry(0.05, 0.04, 0.6, 5);
      arm.translate(0, -0.3, 0);
      arm.rotateZ(side * (side < 0 ? leftArm : rightArm));
      arm.translate(side * 0.21, 1.36, 0);
      parts.push(leg, foot, arm);
    }
    const torso = new THREE.CylinderGeometry(0.22, 0.17, 0.62, 8);
    torso.scale(1, 1, 0.62);
    torso.translate(0, 1.1, 0);
    const neck = new THREE.CylinderGeometry(0.055, 0.065, 0.14, 6);
    neck.translate(0, 1.45, 0);
    const head = new THREE.SphereGeometry(0.115, 10, 8);
    head.scale(1, 1.2, 1.05);
    head.translate(0, 1.59, 0);
    parts.push(torso, neck, head);
    return mergeGeometries(parts);
  }

  function buildCrowd() {
    const poses = [[0.2, 0.25], [0.3, 2.75], [2.5, 2.6], [0.9, 1], [2.1, 0.4], [0.15, 1.5]];
    const groups = poses.map(() => []);
    const phones = [];
    const placed = [];
    const clothes = [0x2b2433, 0x1e2533, 0x33222c, 0x2a2a2e, 0x232d2c, 0x3a2f2a];

    const tryPlace = (x, z, gap) => {
      const radius = Math.hypot(x, z);
      if (radius < 8.05) return;
      if (Math.abs(x) < 4.5 && z < WALL_FRONT + 0.35 && z > WALL_Z - 1.2) return; // Paredão.
      if (Math.abs(x - BOOTH.x) < 1.5 && Math.abs(z - BOOTH.z) < 1) return;
      if (Math.abs(x) > 7.9 && Math.abs(x) < 9.1 && Math.abs(z) < 1.7) return; // Goals.
      if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < gap)) return;
      placed.push([x, z]);

      const pose = Math.floor(random() * poses.length);
      const size = between(0.9, 1.07);
      // Some face the dancer, some face a friend.
      const ry = Math.atan2(-x, -z) + (random() < 0.7 ? between(-0.5, 0.5) : between(-2, 2));
      groups[pose].push({ p: [x, 0, z], s: [size * between(0.95, 1.15), size, size], ry, color: pick(clothes) });
      if (pose === 1 && random() < 0.5) {
        // A phone filming in the raised right hand.
        const hand = 0.21 + Math.sin(2.75) * 0.6;
        phones.push({
          p: [x + Math.cos(ry) * hand * size, (1.36 + 0.62) * size, z - Math.sin(ry) * hand * size],
          s: [0.085, 0.16, 0.015],
          ry,
        });
      }
    };

    // A few people right in front of the speakers, then a packed ring.
    for (const x of [-3.9, -3.2, -2.5, -1.75, 1.1]) tryPlace(x, -8.25 + between(-0.05, 0.1), 0.4);
    for (let i = 0; i < 1500 && placed.length < 340; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 8.1 + Math.pow(random(), 1.3) * 5;
      tryPlace(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.5);
    }

    const material = new THREE.MeshLambertMaterial();
    groups.forEach((items, i) => {
      animated.crowd.push(addInstances(scene, personGeometry(...poses[i]), material, items));
    });
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xbfd8ff }), phones);
  }

  // ---------- Lights ----------

  function buildLights() {
    scene.add(new THREE.HemisphereLight(0x9c8fd0, 0x3a2420, 0.75));

    // Keeps the dancer readable and gives the main shadow.
    const key = new THREE.DirectionalLight(0xffdfb8, 1.7);
    key.position.set(2.5, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3.5, bottom: -3, near: 1, far: 15 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    // Party lights on top of the paredão, sweeping the court.
    const spots = [
      { color: COLORS.pink, x: -3.6, aim: -3.2 },
      { color: COLORS.cyan, x: 3.6, aim: 3.2 },
      { color: COLORS.green, x: -1.7, aim: 2.2 },
    ];
    spots.forEach(({ color, x, aim }, i) => {
      const light = new THREE.SpotLight(color, 75, 24, 0.3, 1, 1.6);
      light.position.set(x, 4.9, WALL_FRONT);
      scene.add(light, light.target);
      animated.beams.push({ light, aim: [aim, 0, -1.5], swing: [1.8, 0, 2], phase: i * 1.7 });
    });
    // Coloured wash across the speaker fronts.
    const wash = new THREE.SpotLight(0xc9a0ff, 60, 16, 0.75, 1, 1.5);
    wash.position.set(-4.5, 4.5, -3.5);
    wash.target.position.set(0.5, 2, WALL_FRONT);
    scene.add(wash, wash.target);
    const panelGlow = new THREE.PointLight(0xe04dff, 5, 7, 1.6);
    panelGlow.position.set(0, 3.6, WALL_FRONT + 1.3);
    scene.add(panelGlow);

    // Visible shafts. They fan out sideways and up, so they never cross the dancer.
    const shaftGeometry = new THREE.ConeGeometry(0.85, 13, 28, 1, true);
    shaftGeometry.translate(0, -6.5, 0);
    shaftGeometry.rotateX(-Math.PI / 2); // Points along +Z, so lookAt() aims it.
    const fan = [
      [-3.8, COLORS.pink, [-11, 5.5, -1]],
      [-2.4, COLORS.cyan, [-6.5, 11, -4]],
      [-1.6, COLORS.yellow, [-1.5, 14, -5]],
      [1.6, COLORS.pink, [2.5, 14, -5]],
      [2.4, COLORS.green, [6.5, 11, -4]],
      [3.8, COLORS.cyan, [11, 5.5, -1]],
    ];
    const lampGeometry = new THREE.BoxGeometry(0.24, 0.26, 0.24);
    const lampMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3842, roughness: 0.5 });
    fan.forEach(([x, color, aim], i) => {
      const shaft = new THREE.Mesh(
        shaftGeometry,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        })
      );
      shaft.position.set(x, 4.85, WALL_Z + 0.3);
      const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
      lamp.position.copy(shaft.position);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color }));
      lens.position.copy(shaft.position);
      lens.position.z += 0.1;
      scene.add(shaft, lamp, lens);
      animated.beams.push({ shaft, aim, swing: [2, 1.2, 1], phase: i * 1.1 });
    });
  }

  buildSky();
  buildCourt();
  buildParedao();
  buildBooth();
  buildFavela();
  buildStreet();
  buildCrowd();
  buildLights();

  // Remember how every light looks normally, so a flare can return to it.
  scene.traverse((light) => {
    if (light.isLight) animated.lights.push({ light, intensity: light.intensity, color: light.color.clone() });
  });

  const target = new THREE.Vector3();
  // `flare` goes from 0 (normal) to 1 (fever: brighter and warmer).
  return function animateBaile(time, beat, flare = 0) {
    const pulse = Math.pow(1 - (beat % 1), 3);

    for (const { light, intensity, color } of animated.lights) {
      light.intensity = intensity * (1 + flare * (0.55 + pulse * 0.35));
      light.color.copy(color).lerp(FEVER_COLOR, flare * 0.4);
    }
    animated.halo.color.setScalar(1 + flare * 0.8);

    animated.cones.position.z = pulse * 0.06;
    animated.drawPanel(beat);
    // The crowd dips on the beat, in two alternating halves. Feet stay down.
    animated.crowd.forEach((mesh, i) => {
      mesh.scale.y = 1 - 0.045 * Math.pow(Math.sin((beat + (i % 2) * 0.5) * Math.PI), 2);
    });
    for (const { light, shaft, aim, swing, phase } of animated.beams) {
      target.set(
        aim[0] + Math.sin(time * 0.7 + phase) * swing[0],
        aim[1] + Math.sin(time * 0.4 + phase) * swing[1],
        aim[2] + Math.cos(time * 0.5 + phase) * swing[2]
      );
      if (light) light.target.position.copy(target);
      if (shaft) {
        shaft.lookAt(target);
        shaft.material.opacity = 0.1 + flare * 0.14;
      }
    }
  };
}
