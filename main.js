import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const threeCanvas = document.getElementById('threeCanvas');
const tulipCanvas = document.getElementById('tulipCanvas');
const landing = document.getElementById('landing');
const scrollContainer = document.getElementById('scrollContainer');
const revealBtn = document.getElementById('revealBtn');
const btnYes = document.getElementById('btnYes');
const btnNo = document.getElementById('btnNo');
const particleOverlay = document.getElementById('particleOverlay');
const scrollProgress = document.getElementById('scrollProgress');
const scrollProgressFill = document.getElementById('scrollProgressFill');
const cursorGlow = document.getElementById('cursorGlow');

let scene, camera, renderer, model, modelGroup;
let outerPetals = [];
let middlePetals = [];
let innerPetals = [];
let otherMeshes = [];
let clock = new THREE.Clock();
let noClickCount = 0;
let isTransformed = false;
let isRevealed = false;
let isLanding = true;
let holdTimeout = null;
let particleSystem = null;
let particleVelocities = [];
let particleLife = [];
let isParticleActive = false;
let baseScale = 1;
let starParticles = null;
let nebulaSprites = [];
let emberMotes = null;
let emberData = null;
let mercuryBlobs = [];
let silkRibbons = [];
let finaleGlowLight = null;

// Spherical orbit camera state, driven by the scroll timeline and applied
// every frame in animate(). Polar angle is measured from level: polar = 0
// means level with the flower (looking at it horizontally), polar = PI/2
// means directly overhead looking straight down. The page now lands on a
// near-overhead view (set in initScene) and the scroll timeline brings the
// polar angle back down toward level as the reader descends the page —
// the camera always stays aimed at world-origin (the flower's resting
// point); see setupScrollAnimation for how the flower itself shifts to one
// side independently via modelGroup.position.x.
let cameraOrbit = { radius: 9.5, polar: 0, azimuth: 0, targetY: -0.8 };
let orbitActive = false;

const initialRotations = new Map();

const FOCAL = 900;
const NUM_FLOWERS = 3500;
const SPRITE_SIZE = 120;
const COLOR_PALETTES = [
  { o: ['#8B2A2A','#6B1A1A','#4A0E0E','#A84A4A'], m: ['#A84A4A','#8B2A2A','#6B1A1A','#C86A6A'], i: ['#C86A6A','#A84A4A','#8B2A2A','#E08A8A'], c: ['#1A0808','#2A0E0E','#3A1414'] },
  { o: ['#D4A0B0','#C08090','#A06070','#E0C0D0'], m: ['#E0C0D0','#D4A0B0','#C08090','#F0D8E0'], i: ['#F0D8E0','#E0C0D0','#D4A0B0','#FFF0F5'], c: ['#1A0810','#2A1020','#3A1830'] },
  { o: ['#8B7AB0','#6B5A90','#4A3A70','#A89AC8'], m: ['#A89AC8','#8B7AB0','#6B5A90','#C8BAD8'], i: ['#C8BAD8','#A89AC8','#8B7AB0','#E0D8F0'], c: ['#0E0815','#1A1028','#2A1A3A'] },
  { o: ['#2A4A7A','#1A3A6A','#0E2A4A','#4A6A9A'], m: ['#4A6A9A','#2A4A7A','#1A3A6A','#6A8ABA'], i: ['#6A8ABA','#4A6A9A','#2A4A7A','#8AAADA'], c: ['#060E1A','#0E1A2A','#16283A'] },
  { o: ['#D8D0C0','#C8C0B0','#B0A898','#E8E0D0'], m: ['#E8E0D0','#D8D0C0','#C8C0B0','#F0ECE0'], i: ['#F0ECE0','#E8E0D0','#D8D0C0','#FFF8F0'], c: ['#0E0E0A','#1A1A14','#2A2820'] },
];
let flowerSprites = [];
let flowers = [];
let tulipsHidden = false;
let explosionActive = false;
let explosionProgress = 0;
let explosionTween = null;
let W, H, tulipCtx;

let mouseX = -9999, mouseY = -9999;
let smMouseX = -9999, smMouseY = -9999;

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarsePointer = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;

function lerp(a, b, t) { return a + (b - a) * t; }

function createTulipSprite(palette) {
  const c = document.createElement('canvas');
  c.width = SPRITE_SIZE;
  c.height = SPRITE_SIZE;
  const ctx = c.getContext('2d');
  const hc = SPRITE_SIZE / 2;

  function drawPetal(angle, w, h, colors, showVeins) {
    ctx.save();
    ctx.translate(hc, hc);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-w, -h * 0.3, -w * 0.8, -h * 0.7);
    ctx.quadraticCurveTo(-w * 0.35, -h * 0.95, 0, -h);
    ctx.quadraticCurveTo(w * 0.35, -h * 0.95, w * 0.8, -h * 0.7);
    ctx.quadraticCurveTo(w, -h * 0.3, 0, 0);
    ctx.closePath();

    const g = ctx.createRadialGradient(0, -h * 0.5, 0, 0, -h * 0.5, h * 1.1);
    g.addColorStop(0, colors[0]);
    g.addColorStop(0.4, colors[1]);
    g.addColorStop(1, colors[2]);
    ctx.fillStyle = g;
    ctx.fill();

    if (showVeins) {
      ctx.strokeStyle = colors[3];
      ctx.lineWidth = 0.5;
      ctx.globalAlpha = 0.15;
      for (let v = -1; v <= 1; v++) {
        const ox = v * w * 0.35;
        ctx.beginPath();
        ctx.moveTo(ox * 0.1, -h * 0.05);
        ctx.quadraticCurveTo(ox * 0.7, -h * 0.4, ox * 0.5, -h * 0.8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 15;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;

  const outerW = hc * 0.52, outerH = hc * 0.78;
  const midW = hc * 0.42, midH = hc * 0.62;
  const innerW = hc * 0.32, innerH = hc * 0.46;

  for (let i = 0; i < 3; i++) {
    drawPetal(i / 3 * Math.PI * 2, outerW, outerH, palette.o, true);
  }
  for (let i = 0; i < 3; i++) {
    drawPetal(i / 3 * Math.PI * 2 + Math.PI / 3, midW, midH, palette.m, true);
  }
  for (let i = 0; i < 3; i++) {
    drawPetal(i / 3 * Math.PI * 2, innerW, innerH, palette.i, false);
  }

  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  const cGrad = ctx.createRadialGradient(hc, hc, 0, hc, hc, hc * 0.13);
  cGrad.addColorStop(0, palette.c[0]);
  cGrad.addColorStop(0.6, palette.c[1]);
  cGrad.addColorStop(1, palette.c[2]);
  ctx.beginPath();
  ctx.arc(hc, hc, hc * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = cGrad;
  ctx.fill();

  return c;
}

function initFlowers() {
  flowerSprites = COLOR_PALETTES.map(p => createTulipSprite(p));
  W = window.innerWidth;
  H = window.innerHeight;
  tulipCanvas.width = W;
  tulipCanvas.height = H;
  tulipCtx = tulipCanvas.getContext('2d');

  flowers = [];
  for (let i = 0; i < NUM_FLOWERS; i++) {
    flowers.push({
      baseX: (Math.random() - 0.5) * 1600,
      baseY: (Math.random() - 0.5) * 1200,
      z: Math.random() * 600 - 100,
      smoothedX: 0, smoothedY: 0,
      size: 0.5 + Math.random() * 0.9,
      baseRotation: (Math.random() - 0.5) * 0.12,
      swaySpeed: 0.2 + Math.random() * 0.4,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmount: 0.01 + Math.random() * 0.03,
      swayAmp: 1.5 + Math.random() * 2.5,
      spriteIdx: Math.floor(Math.random() * COLOR_PALETTES.length),
      exitVx: 0, exitVy: 0,
    });
  }
}

function renderFlowers(time) {
  if (tulipsHidden) {
    tulipCtx.clearRect(0, 0, W, H);
    return;
  }

  const hc = SPRITE_SIZE / 2;
  const hw = W / 2;
  const hh = H / 2;

  tulipCtx.clearRect(0, 0, W, H);

  if (explosionActive) {
    const ep = explosionProgress;
    for (let i = 0; i < NUM_FLOWERS; i++) {
      const f = flowers[i];
      const sc = FOCAL / (FOCAL + f.z);
      const sx = f.smoothedX * sc + hw;
      const sy = f.smoothedY * sc + hh;
      const screenX = sx + f.exitVx * ep * ep * 1.2;
      const screenY = sy + f.exitVy * ep * ep * 1.2;
      const sc2 = sc * f.size;
      if (sc2 < 0.01) continue;
      if (screenX < -SPRITE_SIZE || screenX > W + SPRITE_SIZE || screenY < -SPRITE_SIZE || screenY > H + SPRITE_SIZE) continue;

      const swayRot = Math.sin(time * f.swaySpeed + f.swayPhase) * f.swayAmount;
      const rot = f.baseRotation + swayRot;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const a = sc2 * cos;
      const b = sc2 * sin;
      const c = -sc2 * sin;
      const d = sc2 * cos;
      tulipCtx.setTransform(a, b, c, d, screenX, screenY);
      tulipCtx.drawImage(flowerSprites[f.spriteIdx], -hc, -hc);
    }
    tulipCtx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }

  const sxArr = new Float64Array(NUM_FLOWERS);
  const syArr = new Float64Array(NUM_FLOWERS);
  const scArr = new Float64Array(NUM_FLOWERS);
  const zArr = new Float64Array(NUM_FLOWERS);
  const visible = [];

  for (let i = 0; i < NUM_FLOWERS; i++) {
    const f = flowers[i];
    const sc = FOCAL / (FOCAL + f.z);
    sxArr[i] = f.smoothedX * sc + hw;
    syArr[i] = f.smoothedY * sc + hh;
    scArr[i] = sc * f.size;
    zArr[i] = f.z;
  }

  for (let i = 0; i < NUM_FLOWERS; i++) {
    if (scArr[i] >= 0.012 && sxArr[i] > -SPRITE_SIZE && sxArr[i] < W + SPRITE_SIZE && syArr[i] > -SPRITE_SIZE && syArr[i] < H + SPRITE_SIZE) {
      visible.push(i);
    }
  }

  visible.sort((a, b) => zArr[a] - zArr[b]);

  for (let oi = 0, len = visible.length; oi < len; oi++) {
    const i = visible[oi];
    const f = flowers[i];
    const swayRot = Math.sin(time * f.swaySpeed + f.swayPhase) * f.swayAmount;
    const rot = f.baseRotation + swayRot;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const sc = scArr[i];
    const a = sc * cos;
    const b = sc * sin;
    const c = -sc * sin;
    const d = sc * cos;
    tulipCtx.setTransform(a, b, c, d, sxArr[i], syArr[i]);
    tulipCtx.drawImage(flowerSprites[f.spriteIdx], -hc, -hc);
  }
  tulipCtx.setTransform(1, 0, 0, 1, 0, 0);
}

function updateFlowers() {
  if (tulipsHidden || explosionActive) return;

  smMouseX = lerp(smMouseX, mouseX, 0.07);
  smMouseY = lerp(smMouseY, mouseY, 0.07);

  const t = Date.now() * 0.001;
  const hw = W / 2;
  const hh = H / 2;
  const REPULSION_RADIUS = 120;

  for (let i = 0; i < NUM_FLOWERS; i++) {
    const f = flowers[i];
    let tx = f.baseX;
    let ty = f.baseY;

    const sc = FOCAL / (FOCAL + f.z);
    const px = f.smoothedX * sc + hw;
    const py = f.smoothedY * sc + hh;
    const dx = px - smMouseX;
    const dy = py - smMouseY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < REPULSION_RADIUS && dist > 0.5) {
      const force = (REPULSION_RADIUS - dist) / REPULSION_RADIUS;
      const push = force * force * 80;
      tx += (dx / dist) * push;
      ty += (dy / dist) * push;
    }

    tx += Math.sin(t * f.swaySpeed + f.swayPhase) * f.swayAmp;
    ty += Math.cos(t * f.swaySpeed * 0.7 + f.swayPhase * 0.9) * f.swayAmp;
    f.smoothedX = lerp(f.smoothedX, tx, 0.05);
    f.smoothedY = lerp(f.smoothedY, ty, 0.05);
  }
}

function initScene() {
  scene = new THREE.Scene();
  scene.background = null;

  camera = new THREE.PerspectiveCamera(25, window.innerWidth / window.innerHeight, 0.1, 100);
  // Starts looking down at the flower from a high angle, centered — this is
  // the requested landing view ("we start with seeing the tulip from top").
  // y is high and z is small relative to the old level shot, putting the
  // camera nearly overhead while still keeping a little perspective so the
  // bloom doesn't read as a flat circle. Polar angle works out to ~68° from
  // level (see cameraOrbit sync below), short of true 90° to avoid the
  // earlier issue where dead-vertical exposed asymmetry in the scanned mesh.
  camera.position.set(0, 6.6, 2.7);
  camera.lookAt(0, -0.8, 0);

  // Keep the orbit state's spherical coordinates consistent with this
  // starting position, so the very first scroll-driven orbit tween starts
  // from exactly where the camera already is rather than snapping.
  // polar = 0 is level with the flower (looking horizontally); polar grows
  // toward PI/2 as the camera rises overhead. The scroll timeline brings
  // this back down toward level as the flower settles to one side.
  cameraOrbit.targetY = -0.8;
  syncCameraOrbitFromPosition();

  renderer = new THREE.WebGLRenderer({
    canvas: threeCanvas,
    alpha: true,
    antialias: true,
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

function createStarfield() {
  const count = 2500;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const white = new THREE.Color(0xffffff);
  const lightBlue = new THREE.Color(0xe0f2fe);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 40;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 40 - 5;

    const c = Math.random() > 0.5 ? white : lightBlue;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 0.04,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  starParticles = new THREE.Points(geometry, material);
  scene.add(starParticles);
}

function makeRadialGradientTexture(colorStops, size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  colorStops.forEach(([stop, color]) => gradient.addColorStop(stop, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft, slow-drifting nebula clouds behind the starfield: a handful of large
// additive-blended billboards in colors pulled from the tulip's own palette,
// so the whole scene feels like one composed environment rather than a
// generic "flower in front of a sky" setup.
function createNebula() {
  nebulaSprites = [];
  const nebulaTex = makeRadialGradientTexture([
    [0, 'rgba(255,255,255,1)'],
    [1, 'rgba(255,255,255,0)'],
  ]);

  const palette = [
    { color: 0x6e1f3a, scale: 22, opacity: 0.22 },  // deep rose
    { color: 0x2a1840, scale: 26, opacity: 0.18 },  // dusk violet
    { color: 0x16263d, scale: 24, opacity: 0.16 },  // midnight blue
    { color: 0x4a2418, scale: 18, opacity: 0.14 },  // ember umber
  ];

  palette.forEach((p, i) => {
    const mat = new THREE.SpriteMaterial({
      map: nebulaTex,
      color: p.color,
      transparent: true,
      opacity: p.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const angle = (i / palette.length) * Math.PI * 2;
    sprite.position.set(
      Math.cos(angle) * 9 + (Math.random() - 0.5) * 4,
      Math.sin(angle) * 5 + (Math.random() - 0.5) * 4,
      -14 - Math.random() * 8
    );
    sprite.scale.set(p.scale, p.scale, 1);
    sprite.userData.driftSpeed = 0.02 + Math.random() * 0.03;
    sprite.userData.driftPhase = Math.random() * Math.PI * 2;
    sprite.userData.baseX = sprite.position.x;
    sprite.userData.baseY = sprite.position.y;
    sprite.userData.scrollOffsetY = 0;
    scene.add(sprite);
    nebulaSprites.push(sprite);
  });
}

// Tiny warm "ember" motes drifting upward through the scene, like embers
// rising from a candle — reinforces the candlelit/romantic mood and gives
// the empty space around the tulip something alive happening in it.
function createEmberMotes() {
  const count = 90;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 12 - 2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 10 + 2;
    speeds[i] = 0.15 + Math.random() * 0.25;
    phases[i] = Math.random() * Math.PI * 2;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  emberData = { speeds, phases, basePositions: positions.slice() };

  const emberTex = makeRadialGradientTexture([
    [0, 'rgba(255,210,160,1)'],
    [0.4, 'rgba(230,140,100,0.7)'],
    [1, 'rgba(200,100,80,0)'],
  ], 64);

  const material = new THREE.PointsMaterial({
    size: 0.09,
    map: emberTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    color: 0xf0b896,
  });

  emberMotes = new THREE.Points(geometry, material);
  scene.add(emberMotes);
}

// Creates a lightweight gradient-sphere canvas texture that gives metallic
// Three.js materials convincing chrome reflections without a real HDR envmap.
function makeChromeEnvMap() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size * 2; c.height = size;
  const ctx = c.getContext('2d');

  // Simulate a dark studio environment with two soft light sources
  const grad = ctx.createLinearGradient(0, 0, size * 2, size);
  grad.addColorStop(0.0, '#05050a');
  grad.addColorStop(0.15, '#1a1a2a');
  grad.addColorStop(0.3, '#0a0610');
  grad.addColorStop(0.45, '#2a1020');  // warm rose nebula reflection
  grad.addColorStop(0.6, '#0c0c18');
  grad.addColorStop(0.75, '#161624');
  grad.addColorStop(0.9, '#05050a');
  grad.addColorStop(1.0, '#05050a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size * 2, size);

  // Add two soft hot-spot reflections
  for (const [x, y, r, col] of [
    [size * 0.55, size * 0.35, size * 0.18, 'rgba(220,210,255,0.7)'],
    [size * 1.4, size * 0.6, size * 0.12, 'rgba(255,180,120,0.45)'],
  ]) {
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, col);
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, size * 2, size);
  }

  const tex = new THREE.CanvasTexture(c, THREE.EquirectangularReflectionMapping);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Liquid mercury blobs: chrome metaball-like spheres floating behind the
// flower. They pulse/morph with a sine-wave scale, and scroll pulls them
// magnetically toward the flower stem. Each blob's position and morph phase
// is stored in userData so updateMercuryBlobs() can animate them every frame.
function createMercuryBlobs() {
  const envMap = makeChromeEnvMap();
  scene.environment = envMap;

  // 8 blobs hand-placed at distinct orbital positions surrounding the
  // tulip — above, below, four cardinal sides and two diagonals — so
  // they read as genuinely encircling the flower rather than sitting
  // in a flat ring. Positions use the tulip's local anatomy:
  //   y ≈ 0.6  → near the top of the bloom
  //   y ≈ -0.8 → the base / stem junction
  //   z: negative values sit behind the flower relative to the camera.
  // Each blob also stores a unique orbit axis so updateMercuryBlobs can
  // rotate it slowly around that axis for continuous organic motion.
  const BLOB_DEFS = [
    // pos (x, y, z)         pulledTo (x, y, z)       radius  orbitAxis
    { r:[ 0.0,  0.55,  0.5], p:[ 0.0,  0.3,  0.2], sz:0.13, ax:[0,1,0.3] }, // front-top
    { r:[ 0.0,  0.55, -0.9], p:[ 0.0,  0.3, -0.5], sz:0.11, ax:[0,1,-0.3] }, // back-top
    { r:[ 0.7,  0.0,  -0.5], p:[ 0.35, 0.0, -0.4], sz:0.14, ax:[0.2,1,0]  }, // right-mid
    { r:[-0.7,  0.0,  -0.5], p:[-0.35, 0.0, -0.4], sz:0.14, ax:[-0.2,1,0] }, // left-mid
    { r:[ 0.5,  0.4,  -0.8], p:[ 0.25, 0.2, -0.55],sz:0.10, ax:[0.3,1,0.2]}, // upper-right-back
    { r:[-0.5,  0.4,  -0.8], p:[-0.25, 0.2, -0.55],sz:0.10, ax:[-0.3,1,0.2]},// upper-left-back
    { r:[ 0.4, -0.6,  -0.7], p:[ 0.2, -0.5, -0.55],sz:0.12, ax:[0.1,1,0.4] }, // lower-right
    { r:[-0.4, -0.6,  -0.7], p:[-0.2, -0.5, -0.55],sz:0.12, ax:[-0.1,1,0.4]}, // lower-left
  ];

  BLOB_DEFS.forEach((def, i) => {
    const geo = new THREE.SphereGeometry(def.sz, 36, 36);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xbbbbbb,
      metalness: 1.0,
      roughness: 0.02,
      envMap,
      envMapIntensity: 1.5,
    });
    const blob = new THREE.Mesh(geo, mat);
    blob.position.set(...def.r);
    blob.userData = {
      restPos: new THREE.Vector3(...def.r),
      pulledPos: new THREE.Vector3(...def.p),
      orbitAxis: new THREE.Vector3(...def.ax).normalize(),
      morphPhase: (i / BLOB_DEFS.length) * Math.PI * 2,
      morphSpeed: 0.28 + i * 0.04,
      scrollPull: 0,
    };
    scene.add(blob);
    mercuryBlobs.push(blob);
  });
}

// Silk ribbons: 6 tendril-like curves anchored to distinct points on the
// tulip's surface and sweeping outward. Scroll drives them from curled-tight
// (barely visible, hugging the bloom) to fully unfurled (arcing out around
// the flower). Uses in-place BufferAttribute writes — no per-frame allocation.
const RIBBON_STEPS = 48;
function createSilkRibbons() {
  // Each ribbon has an anchor angle (how far around the stem it starts),
  // an anchor height on the stem, an outward sweep direction, and opacity.
  const ribbonDefs = [
    { angle: 0,              height: 0.2,  sweepX:  0.0, sweepY:  1.2, sweepZ:  0.8, color: 0x5a1020, opacity: 0.70 }, // rises straight up from front
    { angle: Math.PI / 3,   height: 0.0,  sweepX:  0.9, sweepY:  0.9, sweepZ: -0.6, color: 0x3d0810, opacity: 0.55 }, // upper-right arc
    { angle: Math.PI * 2/3, height: -0.2, sweepX:  0.7, sweepY: -0.5, sweepZ: -0.9, color: 0x6a1028, opacity: 0.45 }, // lower-right sweep
    { angle: Math.PI,       height: 0.1,  sweepX:  0.0, sweepY:  0.8, sweepZ: -1.1, color: 0x4a0c18, opacity: 0.60 }, // rises from back
    { angle: Math.PI * 4/3, height: -0.1, sweepX: -0.8, sweepY: -0.4, sweepZ: -0.8, color: 0x3d0810, opacity: 0.40 }, // lower-left sweep
    { angle: Math.PI * 5/3, height: 0.1,  sweepX: -0.9, sweepY:  1.0, sweepZ: -0.5, color: 0x5a1020, opacity: 0.50 }, // upper-left arc
  ];

  ribbonDefs.forEach((def, ri) => {
    const count = RIBBON_STEPS + 1;
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    updateRibbonPositions(positions, ri, def, 0, 0);
    geo.attributes.position.needsUpdate = true;
    geo.computeBoundingSphere();

    const mat = new THREE.LineBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: def.opacity,
      depthWrite: false,
    });

    const line = new THREE.Line(geo, mat);
    line.userData = { ribbonIndex: ri, def, scrollProgress: 0 };
    scene.add(line);
    silkRibbons.push(line);
  });
}

// Writes one ribbon's positions in-place. Each ribbon parametrically
// interpolates from a tight curl close to the stem (t near 0) to a
// graceful outward arc (t toward 1). scrollProgress 0–1 drives how far
// the ribbon has unfurled: at 0 it clings close, at 1 it sweeps fully out.
// The `time` param drives the ongoing slow ripple/sway once unfurled.
function updateRibbonPositions(positions, index, def, time, scrollProgress) {
  // Stem radius at this anchor height — loosely modeled on the GLB geometry
  const stemRadius = 0.12 + Math.abs(def.height) * 0.08;
  const anchorX = Math.cos(def.angle) * stemRadius;
  const anchorY = def.height;
  const anchorZ = Math.sin(def.angle) * stemRadius - 0.3; // sit behind bloom center

  // How far out the ribbon sweeps at full unfurl
  const unfurl = scrollProgress;
  const maxSweep = 1.2;

  for (let i = 0; i <= RIBBON_STEPS; i++) {
    const t = i / RIBBON_STEPS;
    // At t=0 the ribbon sits at the anchor; at t=1 it reaches the full sweep
    const reach = t * maxSweep * (0.3 + unfurl * 0.7); // start almost zero, open with scroll
    // Slow organic sway layered on top once the ribbon is out
    const sway = Math.sin(t * Math.PI * 2.5 + time * 0.4 + index * 0.9) * (0.08 + t * 0.12) * unfurl;
    const x = anchorX + def.sweepX * reach + sway * (1 - Math.abs(def.sweepX) * 0.5);
    const y = anchorY + def.sweepY * reach * 0.6;
    const z = anchorZ + def.sweepZ * reach * 0.5;
    positions[i * 3]     = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
  }
}

function updateSilkRibbons(time) {
  if (isCoarsePointer && (Math.round(time * 30) % 2 !== 0)) return;
  silkRibbons.forEach((ribbon) => {
    const { ribbonIndex, def, scrollProgress } = ribbon.userData;
    const posAttr = ribbon.geometry.attributes.position;
    updateRibbonPositions(posAttr.array, ribbonIndex, def, time, scrollProgress);
    posAttr.needsUpdate = true;
  });
}

function setupLights() {
  // Soft ambient — dark, matching the black-cosmos background, slightly warm
  const ambient = new THREE.AmbientLight(0x1a0f0d, 0.55);
  scene.add(ambient);

  // Key light: slightly less intense now that the surface is much rougher —
  // on high-roughness materials a too-bright spotlight creates a hot, flat disc
  const warmSpot = new THREE.SpotLight(0xffd4a0, 7.5);
  warmSpot.position.set(2.5, 5, 4);
  warmSpot.angle = 0.32;
  warmSpot.penumbra = 0.75;
  warmSpot.decay = 1.4;
  warmSpot.distance = 22;
  warmSpot.castShadow = true;
  warmSpot.shadow.mapSize.width = 1024;
  warmSpot.shadow.mapSize.height = 1024;
  warmSpot.target.position.set(0, 0, 0);
  scene.add(warmSpot);
  scene.add(warmSpot.target);

  // Cool rim from upper-left-back — catches the outer petal edges with a
  // cold blue-white halo, giving the flower separation from the dark BG
  const rimLight = new THREE.DirectionalLight(0xb8d4f0, 4.5);
  rimLight.position.set(-2, 3, -5);
  rimLight.target.position.set(0, 0, 0);
  rimLight.castShadow = false;
  scene.add(rimLight);
  scene.add(rimLight.target);

  // Warm fill from below — simulates ambient bounce off the dark ground,
  // so the underside of petals doesn't go pure black
  const belowFill = new THREE.PointLight(0x6b1020, 3.5, 14, 2);
  belowFill.position.set(0, -4, 2);
  scene.add(belowFill);

  // Side fill — keeps the shaded half of the flower from being invisible
  const sideFill = new THREE.DirectionalLight(0xd4b8a0, 0.9);
  sideFill.position.set(-3, 0.5, 2);
  scene.add(sideFill);

  // Inner glow starts off, ramped up by the scroll finale
  finaleGlowLight = new THREE.PointLight(0xffceac, 0, 6, 2);
  finaleGlowLight.position.set(0, 0.3, 0);
  scene.add(finaleGlowLight);
}

// The source model's baked UV atlas is fragmented (visible as the blotchy
// red/black checkerboard on the petals), and it also carries a second UV
// channel that Three.js samples for emissiveMap by default — sampling a
// gradient texture through those broken coordinates is what produced the
// patchy lighting. The fix avoids texture sampling entirely: every mesh
// gets a single flat PBR material, and a per-vertex color (computed once
// from each vertex's local height) blends between a bloom color up top
// and a deeper base color down near the tapered point, giving a clean,
// deliberate two-tone tulip with no UV dependency at all.
// Four palettes, one per section, each with a distinct bloom/base pairing.
// All stay in the same "dark, jewel-toned, desaturated" family established
// for the opening palette so the re-color never feels like a jarring
// material swap — more like the lighting/mood of the scene shifting.
const TULIP_PALETTES = {
  story:    { bloom: 0x5a1018, base: 0x16280e }, // wine-red / forest-green (opening)
  moments:  { bloom: 0x7a3a12, base: 0x3a200a }, // amber-rose / warm umber (golden, nostalgic)
  forever:  { bloom: 0x4a1858, base: 0x141a3a }, // violet-plum / midnight-blue (dreamy)
  proposal: { bloom: 0x6e0f22, base: 0x18300e }, // richer wine-red / forest-green (climactic return)
};
const TULIP_BLEND_CENTER = 0.14;
const TULIP_BLEND_SOFTNESS = 0.32;

// Re-bakes per-vertex bloom/base colors for one mesh using the given
// palette. This is a real CPU cost (iterates every vertex), so it's only
// called a handful of times — once per section transition, from
// setupTulipPaletteShifts — never on a per-frame basis.
function applyHeightVertexColors(mesh, palette) {
  const bloomColor = new THREE.Color(palette ? palette.bloom : TULIP_PALETTES.story.bloom);
  const baseColor = new THREE.Color(palette ? palette.base : TULIP_PALETTES.story.base);
  const geo = mesh.geometry;
  if (!geo.attributes.position) return;
  geo.computeBoundingBox();
  const bbox = geo.boundingBox;
  const minY = bbox.min.y;
  const maxY = bbox.max.y;
  const range = Math.max(maxY - minY, 0.0001);

  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  let colorAttr = geo.attributes.color;
  if (!colorAttr) {
    colorAttr = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geo.setAttribute('color', colorAttr);
  }
  const colors = colorAttr.array;
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const y = posAttr.getY(i);
    const normalized = (y - minY) / range; // 0 at base, 1 at top
    let t = (normalized - TULIP_BLEND_CENTER) / TULIP_BLEND_SOFTNESS + 0.5;
    t = Math.max(0, Math.min(1, t));
    // smoothstep for a softer, more natural transition than a linear blend
    t = t * t * (3 - 2 * t);
    tmp.copy(baseColor).lerp(bloomColor, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  colorAttr.needsUpdate = true;
}

// Re-colors every flower mesh to the given palette, with a brief material
// flash (a quick emissive pulse) so the recolor reads as an intentional
// beat rather than a hard cut. Called from section-crossing triggers.
function recolorTulipToPalette(palette) {
  if (!modelGroup) return;
  modelGroup.traverse((o) => {
    if (o.isMesh && o.geometry && o.geometry.attributes.position) {
      applyHeightVertexColors(o, palette);
    }
  });
}

function applyMaterialToMesh(mesh) {
  if (mesh.isMesh) {
    applyHeightVertexColors(mesh, TULIP_PALETTES.story);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0x8a2030),
      envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    });

    mesh.material = mat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
}

function categorizeMesh(mesh, name) {
  const lower = name.toLowerCase();
  if (lower.includes('outer') || lower.includes('out')) {
    outerPetals.push(mesh);
  } else if (lower.includes('middle') || lower.includes('mid')) {
    middlePetals.push(mesh);
  } else if (lower.includes('inner') || lower.includes('inn')) {
    innerPetals.push(mesh);
  } else if (lower.includes('petal') || lower.includes('bloom') || lower.includes('flower') || lower.includes('corolla')) {
    if (lower.includes('back') || lower.includes('rear') || lower.includes('base')) {
      outerPetals.push(mesh);
    } else if (lower.includes('top') || lower.includes('cent') || lower.includes('core')) {
      innerPetals.push(mesh);
    } else {
      middlePetals.push(mesh);
    }
  } else if (lower.includes('leaf') || lower.includes('stem') || lower.includes('stalk') || lower.includes('root') || lower.includes('branch')) {
    otherMeshes.push(mesh);
  } else {
    otherMeshes.push(mesh);
  }
}

function loadModel() {
  return new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      'tulip.glb',
      (gltf) => {
        model = gltf.scene;
        modelGroup = new THREE.Group();

        model.traverse((child) => {
          applyMaterialToMesh(child);
          if (child.isMesh) {
            categorizeMesh(child, child.name || child.geometry.name || 'unknown');
          }
        });

        if (outerPetals.length === 0 && middlePetals.length === 0 && innerPetals.length === 0) {
          const allMeshes = [];
          model.traverse((child) => {
            if (child.isMesh) allMeshes.push(child);
          });
          const third = Math.floor(allMeshes.length / 3);
          allMeshes.forEach((m, i) => {
            if (i < third) outerPetals.push(m);
            else if (i < third * 2) middlePetals.push(m);
            else innerPetals.push(m);
          });
        }

        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        baseScale = 4 / maxDim;
        modelGroup.scale.set(baseScale, baseScale, baseScale);

        model.position.sub(center);
        modelGroup.add(model);
        modelGroup.position.y = -1.8;
        scene.add(modelGroup);

        storeInitialRotations();
        applyLandingPose();
        attachFinaleGlowToFlower();

        resolve();
      },
      undefined,
      (error) => {
        console.warn('GLTF load failed, creating procedural fallback:', error);
        createFallbackFlower();
        storeInitialRotations();
        applyLandingPose();
        attachFinaleGlowToFlower();
        resolve();
      }
    );
  });
}

// Moves the warm glow light onto the flower itself once it exists, so it
// travels with the bloom during the scroll choreography instead of staying
// fixed in world space. `attach` preserves its current world position while
// reparenting, then we snap it to sit just inside the bloom.
function attachFinaleGlowToFlower() {
  if (!finaleGlowLight) return;
  const parent = model || modelGroup;
  parent.attach(finaleGlowLight);
  finaleGlowLight.position.set(0, 0.3, 0);
}

function storeInitialRotations() {
  const allPetals = [...outerPetals, ...middlePetals, ...innerPetals];
  allPetals.forEach((mesh) => {
    initialRotations.set(mesh, {
      x: mesh.rotation.x,
      y: mesh.rotation.y,
      z: mesh.rotation.z,
    });
  });
}

function applyLandingPose() {
  const allPetals = [...outerPetals, ...middlePetals, ...innerPetals];
  allPetals.forEach((mesh) => {
    const init = initialRotations.get(mesh);
    if (init) {
      mesh.rotation.x = init.x + 0.4;
    }
  });
}

function createFallbackFlower() {
  modelGroup = new THREE.Group();

  const petalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(TULIP_PALETTES.story.bloom),
    roughness: 0.38,
    clearcoat: 0.55,
    clearcoatRoughness: 0.25,
    metalness: 0.05,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xe8a0a8),
    side: THREE.DoubleSide,
  });

  for (let ring = 0; ring < 3; ring++) {
    const count = 6 + ring * 2;
    const isOuter = ring === 0;
    const isMiddle = ring === 1;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const w = 0.6 - ring * 0.1;
      const h = 0.8 - ring * 0.15;
      const geom = new THREE.PlaneGeometry(w, h, 12, 16);
      const mesh = new THREE.Mesh(geom, petalMat.clone());
      mesh.position.set(Math.sin(angle) * (0.25 + ring * 0.2), 0.1 + ring * 0.2, Math.cos(angle) * (0.25 + ring * 0.2));
      mesh.rotation.y = -angle;
      mesh.rotation.x = -0.3 - ring * 0.2;
      mesh.rotation.order = 'YXZ';
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (isOuter) outerPetals.push(mesh);
      else if (isMiddle) middlePetals.push(mesh);
      else innerPetals.push(mesh);

      modelGroup.add(mesh);
    }
  }

  const stemMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(TULIP_PALETTES.story.base),
    roughness: 0.5,
    metalness: 0,
  });
  const stemGeom = new THREE.CylinderGeometry(0.04, 0.06, 1.2, 8);
  const stem = new THREE.Mesh(stemGeom, stemMat);
  stem.position.y = -0.6;
  stem.castShadow = true;
  stem.receiveShadow = true;
  otherMeshes.push(stem);
  modelGroup.add(stem);

  baseScale = 1.5;
  modelGroup.scale.set(baseScale, baseScale, baseScale);
  modelGroup.position.y = -1.8;
  scene.add(modelGroup);
}

// Base opacity for each of the 4 nebula sprites (rose, violet, midnight-blue,
// ember-umber — see createNebula), captured once so section transitions can
// scale relative to the original design rather than drifting cumulatively.
let nebulaBaseOpacities = [];

// Recolors the tulip and shifts the dominant background nebula hue as each
// section scrolls into view — a real palette swap (re-baked vertex colors)
// for the tulip, and a smooth opacity reweighting across the 4 existing
// nebula clouds for the background, so the whole scene's mood shifts in
// sync rather than just the flower alone. Triggered on section-boundary
// crossings in either scroll direction so scrolling back up reverts both.
function setupTulipPaletteShifts() {
  if (nebulaSprites.length && nebulaBaseOpacities.length === 0) {
    nebulaBaseOpacities = nebulaSprites.map((s) => s.material.opacity);
  }

  // Index order matches createNebula's palette array: [rose, violet, midnightBlue, emberUmber]
  const sectionMoods = [
    { id: '#section-story',    palette: TULIP_PALETTES.story,    nebulaWeights: [1.3, 0.6, 0.6, 0.8] },  // rose-forward
    { id: '#section-moments',  palette: TULIP_PALETTES.moments,  nebulaWeights: [0.7, 0.5, 0.5, 1.6] },  // amber/ember-forward
    { id: '#section-forever',  palette: TULIP_PALETTES.forever,  nebulaWeights: [0.6, 1.7, 1.2, 0.4] },  // violet-forward
    { id: '#section-proposal', palette: TULIP_PALETTES.proposal, nebulaWeights: [1.4, 0.8, 0.6, 0.7] },  // rose-forward, richer
  ];

  sectionMoods.forEach(({ id, palette, nebulaWeights }) => {
    const section = document.querySelector(id);
    if (!section) return;
    const applyMood = () => {
      recolorTulipToPalette(palette);
      nebulaSprites.forEach((sprite, i) => {
        const base = nebulaBaseOpacities[i] ?? sprite.material.opacity;
        const weight = nebulaWeights[i] ?? 1;
        gsap.to(sprite.material, {
          opacity: base * weight,
          duration: 1.8,
          ease: 'sine.inOut',
          overwrite: 'auto',
        });
      });
    };
    ScrollTrigger.create({
      trigger: section,
      start: 'top 60%',
      end: 'bottom 40%',
      onEnter: applyMood,
      onEnterBack: applyMood,
    });
  });
}

function setupScrollAnimation() {
  if (!modelGroup) return;

  const sections = gsap.utils.toArray('.scroll-section');
  const masterTrigger = {
    trigger: '#scrollContainer',
    start: 'top top',
    end: 'bottom bottom',
    scrub: 1,
    invalidateOnRefresh: true,
  };

  // The tulip model is a single fused sculpt rather than separable petal
  // rings, so it is animated as one rigid body: a gentle full-model bow,
  // turn, and drift that tracks the reading position. Nothing here ever
  // rotates a sub-mesh independently, so the bloom can't pull itself apart.
  const tiltTarget = { x: modelGroup.rotation.x, y: modelGroup.rotation.y, z: modelGroup.rotation.z };
  const baseY = modelGroup.position.y;
  const baseModelScale = modelGroup.scale.x;
  // Reduced-motion preference keeps the page navigable without the fuller
  // camera dolly / model swing, while touch devices get a slightly calmer
  // version that won't feel disorienting on smaller, closer screens.
  const motionScale = prefersReducedMotion ? 0.15 : (isCoarsePointer ? 0.65 : 1);

  // From here on the camera is driven by the spherical orbit state
  // (cameraOrbit) rather than raw position tweens, and applyCameraOrbit()
  // re-aims it at world-origin every frame. Resync first, since the warp
  // sequence that ran just before this moved the camera with plain
  // position tweens (a pure dolly-in that preserved the landing angle).
  syncCameraOrbitFromPosition();
  orbitActive = true;
  const orbitStart = { radius: cameraOrbit.radius, polar: cameraOrbit.polar, azimuth: cameraOrbit.azimuth, targetY: cameraOrbit.targetY };

  // The camera's lookAt target always stays at world x = 0 (see
  // applyCameraOrbit), so "the flower moves left/right across the screen"
  // is produced directly by animating modelGroup.position.x — simple,
  // predictable, and immune to the orbit-angle edge cases that caused
  // centering bugs in an earlier version of this scene. The flower now
  // alternates sides per section (right -> left -> right -> center),
  // always opposite whichever side the active card is showing from (see
  // setupSectionReveals, which mirrors this same right/left/right pattern
  // for the card entrance direction) so the two never compete for space.
  const SIDE_OFFSET = 1.55;
  const ACT_X = { story: SIDE_OFFSET, moments: -SIDE_OFFSET, forever: SIDE_OFFSET, proposal: 0 };

  const tl = gsap.timeline({ scrollTrigger: masterTrigger });

  // ACT 1 — "Our Story" (0 -> 0.32): the camera begins its descent from
  // the top-down landing angle, and the flower drifts right, off-center
  // from the card (which arrives from the left — see setupSectionReveals).
  tl.to(modelGroup.rotation, { x: tiltTarget.x - 0.12 * motionScale, y: tiltTarget.y + 0.35 * motionScale, duration: 0.32, ease: 'none' }, 0)
    .to(modelGroup.position, { x: ACT_X.story * motionScale, duration: 0.32, ease: 'power1.inOut' }, 0)
    .to(cameraOrbit, { polar: orbitStart.polar - (orbitStart.polar - 0.55) * 0.45 * motionScale, duration: 0.32, ease: 'none' }, 0);

  // ACT 2 — "The Moments" (0.32 -> 0.60): the flower crosses the screen to
  // settle on the LEFT this time (the card now arrives from the right),
  // camera keeps descending toward a comfortable mid-height viewing angle.
  tl.to(modelGroup.rotation, { x: tiltTarget.x + 0.02 * motionScale, y: tiltTarget.y + 0.7 * motionScale, duration: 0.28, ease: 'none' }, 0.32)
    .to(modelGroup.position, { x: ACT_X.moments * motionScale, y: baseY + 0.3 * motionScale, duration: 0.28, ease: 'power1.inOut' }, 0.32)
    .to(cameraOrbit, { polar: orbitStart.polar - (orbitStart.polar - 0.55) * 0.8 * motionScale, azimuth: orbitStart.azimuth - 0.12 * motionScale, duration: 0.28, ease: 'none' }, 0.32);

  // ACT 3 — "Forever" (0.60 -> 0.86): the flower crosses back to the RIGHT
  // (card arrives from the left again), then glides to center as the
  // section closes out, leading into the proposal. The crossing gets most
  // of the act's width (0.18 of 0.26) so its pace roughly matches the
  // earlier two crossings, with a shorter dedicated glide-to-center beat
  // at the end rather than cramming everything into Act 4.
  tl.to(modelGroup.rotation, { x: tiltTarget.x + 0.1 * motionScale, y: tiltTarget.y + 0.95 * motionScale, duration: 0.26, ease: 'none' }, 0.60)
    .to(modelGroup.position, { x: ACT_X.forever * motionScale, y: baseY + 0.45 * motionScale, duration: 0.18, ease: 'power1.inOut' }, 0.60)
    .to(modelGroup.position, { x: ACT_X.proposal, duration: 0.08, ease: 'power2.inOut' }, 0.78)
    .to(cameraOrbit, { polar: 0.55 * motionScale, azimuth: orbitStart.azimuth - 0.05 * motionScale, duration: 0.26, ease: 'none' }, 0.60);

  if (finaleGlowLight) {
    tl.to(finaleGlowLight, { intensity: 1.1 * motionScale, duration: 0.26, ease: 'none' }, 0.60);
  }

  // ACT 4 — "The Proposal" (0.86 -> 1.0): the camera settles to azimuth 0
  // and the flower (already back at center from the glide above) finishes
  // its final rise and turn — the centerpiece for the question itself.
  tl.to(modelGroup.rotation, { x: tiltTarget.x + 0.04 * motionScale, y: tiltTarget.y + 1.1 * motionScale, duration: 0.14, ease: 'none' }, 0.86)
    .to(modelGroup.position, { y: baseY + 0.55 * motionScale, duration: 0.14, ease: 'power2.inOut' }, 0.86)
    .to(cameraOrbit, { azimuth: 0, polar: 0.42 * motionScale, duration: 0.14, ease: 'none' }, 0.86)
    .to(modelGroup.scale, {
      x: baseModelScale * (1 + 0.05 * motionScale),
      y: baseModelScale * (1 + 0.05 * motionScale),
      z: baseModelScale * (1 + 0.05 * motionScale),
      duration: 0.14, ease: 'none'
    }, 0.86);

  if (finaleGlowLight) {
    tl.to(finaleGlowLight, { intensity: 1.7 * motionScale, duration: 0.14, ease: 'none' }, 0.86);
  }

  // Starfield and nebula drift opposite the camera for parallax depth, and
  // the tulip canvas (the flat decorative field of tulips) gently dims as
  // we move into the narrative so focus shifts to the story content.
  if (starParticles) {
    tl.to(starParticles.rotation, { y: `+=${0.6 * motionScale}`, x: `+=${0.15 * motionScale}`, duration: 1, ease: 'none' }, 0);
    tl.to(starParticles.position, { y: -0.8 * motionScale, duration: 1, ease: 'none' }, 0);
  }

  // Mercury blobs spiral inward toward the stem as scroll progresses
  mercuryBlobs.forEach((blob) => {
    tl.to(blob.userData, { scrollPull: 1 * motionScale, duration: 1, ease: 'power2.in' }, 0);
  });
  // Ribbons unfurl outward from the bloom as scroll progresses —
  // starts curled tight, sweeps fully open by the end of the page
  silkRibbons.forEach((ribbon) => {
    tl.to(ribbon.userData, { scrollProgress: 1 * motionScale, duration: 1, ease: 'power1.inOut' }, 0);
  });
  nebulaSprites.forEach((sprite, i) => {
    tl.to(sprite.userData, { scrollOffsetY: -1.5 * motionScale, duration: 1, ease: 'none' }, 0);
  });

  tl.to({}, {
    duration: 1,
    onUpdate: function () {
      const p = this.progress();
      if (tulipCanvas) tulipCanvas.style.opacity = String(1 - Math.min(p * 1.4, 1) * 0.85);
    }
  }, 0);

  // Per-section: each narrative card gets its own slight independent sway
  // so the model doesn't feel locked to a single timeline beat.
  sections.forEach((section, i) => {
    gsap.to(modelGroup.rotation, {
      z: tiltTarget.z + (i % 2 === 0 ? 0.06 : -0.06) * motionScale,
      ease: 'sine.inOut',
      scrollTrigger: {
        trigger: section,
        start: 'top bottom',
        end: 'bottom top',
        scrub: 2,
      }
    });
  });
}

function setupSectionReveals() {
  const narrativeCards = gsap.utils.toArray('.narrative-card');
  // Touch devices get a calmer, flatter version: smaller travel distance,
  // no blur (mobile GPUs handle filter blur poorly mid-scroll), and a
  // shorter duration so it doesn't feel sluggish on a smaller screen.
  // Reduced-motion users get a plain, fast cross-fade with no transform.
  const travelScale = prefersReducedMotion ? 0 : (isCoarsePointer ? 0.5 : 1);
  const useBlur = !prefersReducedMotion && !isCoarsePointer;

  narrativeCards.forEach((card) => {
    // The card's `left`/`right` class (set in index.html, one per section)
    // is the mirror of where the tulip sits during that section in
    // setupScrollAnimation's ACT_X map: Story card=left while the tulip
    // goes right, Moments card=right while the tulip goes left, Forever
    // card=left while the tulip goes right again. The card always slides
    // in from its own named side and settles at the screen's horizontal
    // center, while the tulip settles out to the opposite side — so by
    // the time both come to rest, the card occupies the middle and the
    // tulip sits clear of it to one side, never overlapping.
    const isRight = card.classList.contains('right');
    const polaroid = card.querySelector('.polaroid');
    const heading = card.querySelector('h2');
    const paragraphs = card.querySelectorAll('.narrative-text p');
    const sectionNumber = card.querySelector('.section-number');
    const divider = card.querySelector('.divider');

    gsap.set(card, { transformPerspective: 1600 });

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: card,
        start: 'top 88%',
        end: 'top 35%',
        toggleActions: 'play none none reverse',
        onEnter: () => card.classList.add('in-view'),
        onLeaveBack: () => card.classList.remove('in-view'),
      }
    });

    // The card itself condenses into focus — a soft glass pane drifting in
    // from its own named side (the .left/.right class) toward center, while
    // sharpening out of a blur, rather than rising from below. This echoes
    // the glassmorphism already used throughout the page.
    tl.fromTo(card,
      {
        opacity: 0,
        x: (isRight ? 60 : -60) * travelScale,
        scale: 0.94,
        filter: useBlur ? 'blur(10px)' : 'blur(0px)',
      },
      {
        opacity: 1, x: 0, scale: 1, filter: 'blur(0px)',
        duration: prefersReducedMotion ? 0.5 : 1.2,
        ease: 'power3.out',
      }
    );

    // Polaroid reveals through an aperture-style clip-path wipe, like a
    // camera shutter opening, instead of sliding in. The polaroid's signature
    // tilt (set in CSS as rotate(-1.5deg)/(1.5deg) for left/right cards) is
    // included explicitly here, since GSAP's own transform writes would
    // otherwise silently override that stylesheet rotation.
    if (polaroid) {
      const restRotation = isRight ? 1.5 : -1.5;
      tl.fromTo(polaroid,
        { opacity: 0, clipPath: 'inset(38% 38% 38% 38% round 50%)', scale: 1.08, rotate: restRotation },
        {
          opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 1%)', scale: 1, rotate: restRotation,
          duration: 1.0, ease: 'power3.out',
          clearProps: 'transform', // hand control of rotate/scale back to CSS so :hover still works afterward
        },
        0.1
      );
    }

    if (sectionNumber) {
      tl.fromTo(sectionNumber,
        { opacity: 0, letterSpacing: '0.9em' },
        { opacity: 1, letterSpacing: '0.4em', duration: 0.8, ease: 'power2.out' },
        0.2
      );
    }

    if (divider) {
      tl.fromTo(divider,
        { opacity: 0, scaleX: 0, transformOrigin: 'left center' },
        { opacity: 1, scaleX: 1, duration: 0.6, ease: 'power2.out' },
        0.3
      );
    }

    tl.fromTo(heading,
      { opacity: 0, y: 14, filter: useBlur ? 'blur(6px)' : 'blur(0px)' },
      { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.85, ease: 'power3.out' },
      0.3
    );

    tl.fromTo(paragraphs,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.12 },
      0.48
    );
  });

  // Proposal section: a slow, deliberate condensation out of darkness —
  // the destination of the scroll, so it gets the most weight of any reveal.
  const proposalCard = document.querySelector('.proposal-card');
  if (proposalCard) {
    gsap.fromTo(proposalCard,
      { opacity: 0, scale: 0.9, filter: useBlur ? 'blur(14px)' : 'blur(0px)' },
      {
        opacity: 1, scale: 1, filter: 'blur(0px)',
        duration: 1.5, ease: 'power3.out',
        scrollTrigger: { trigger: proposalCard, start: 'top 80%', end: 'top 40%', toggleActions: 'play none none reverse' }
      }
    );
  }
}

function setupScrollProgress() {
  if (!scrollProgress) return;
  scrollProgress.classList.add('visible');

  ScrollTrigger.create({
    trigger: '#scrollContainer',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      if (scrollProgressFill) scrollProgressFill.style.height = (self.progress * 100) + '%';
    }
  });
}

function setupCursorGlow() {
  if (!cursorGlow || prefersReducedMotion) return;
  let gx = window.innerWidth / 2;
  let gy = window.innerHeight / 2;
  let cx = gx, cy = gy;
  let shown = false;

  document.addEventListener('mousemove', (e) => {
    gx = e.clientX;
    gy = e.clientY;
    if (!shown) {
      shown = true;
      cursorGlow.classList.add('visible');
    }
  });

  gsap.ticker.add(() => {
    cx = lerp(cx, gx, 0.08);
    cy = lerp(cy, gy, 0.08);
    cursorGlow.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
  });
}

// Heart cursor: applied site-wide from the very start, not just on hover.
// Built as an inline SVG data-URI so it needs no extra image file.
// The hotspot (14 12) positions the tip of the heart on the click point.
const HEART_CURSOR_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="26" viewBox="0 0 28 26">
    <path d="M14 25 C14 25 1 16.5 1 8.2 C1 3.6 4.6 0.5 8.6 0.5 C11.2 0.5 13 1.9 14 3.6 C15 1.9 16.8 0.5 19.4 0.5 C23.4 0.5 27 3.6 27 8.2 C27 16.5 14 25 14 25 Z"
      fill="#c84a5a" stroke="#e8ddd0" stroke-width="0.8"/>
  </svg>`
)}`;
const HEART_CURSOR = `url("${HEART_CURSOR_SVG}") 14 12, pointer`;

function setupHoverHeartCursor() {
  if (isCoarsePointer) return; // touch devices don't have a cursor
  // Apply site-wide immediately — buttons and links would normally
  // override body with cursor:pointer, so we inject a style tag to
  // keep the heart on every element across the whole page.
  document.body.style.cursor = HEART_CURSOR;
  const style = document.createElement('style');
  style.textContent = `*, *::before, *::after { cursor: url("${HEART_CURSOR_SVG}") 14 12, pointer !important; }`;
  document.head.appendChild(style);
}

function handleNoButton() {
  function evadeNo() {
    if (isTransformed) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const btnRect = btnNo.getBoundingClientRect();
    const bw = btnRect.width || 160;
    const bh = btnRect.height || 50;
    let x, y, attempts = 0;
    do {
      x = Math.random() * (vw - bw - 40) + 20;
      y = Math.random() * (vh - bh - 40) + 20;
      attempts++;
    } while (
      Math.abs(x - vw / 2 + bw / 2) < 120 &&
      Math.abs(y - vh / 2 + bh / 2) < 80 &&
      attempts < 20
    );
    btnNo.classList.add('evading');
    btnNo.style.left = x + 'px';
    btnNo.style.top = y + 'px';
  }

  function transformToYes() {
    isTransformed = true;
    btnNo.textContent = 'YES';
    btnNo.classList.remove('evading', 'no-btn');
    btnNo.classList.add('transformed', 'yes-btn');
    btnNo.style.position = '';
    btnNo.style.left = '';
    btnNo.style.top = '';
    btnNo.style.transition = 'all 0.6s ease';
    btnNo.removeEventListener('mouseenter', handleNoInteraction);
    btnNo.removeEventListener('click', handleNoInteraction);
    btnNo.addEventListener('click', handleYesSuccess);
    btnNo.addEventListener('mouseenter', handleYesSuccess);
  }

  function handleNoInteraction(e) {
    e.preventDefault();
    e.stopPropagation();
    noClickCount++;
    if (noClickCount >= 10) transformToYes();
    else evadeNo();
  }

  function handleYesSuccess(e) {
    if (e.type === 'mouseenter') return;
    triggerParticleBurst();
    btnYes.removeEventListener('click', handleYesSuccess);
    btnNo.removeEventListener('click', handleYesSuccess);
  }

  btnNo.addEventListener('mouseenter', handleNoInteraction);
  btnNo.addEventListener('click', handleNoInteraction);
  btnYes.addEventListener('click', handleYesSuccess);
}

function triggerParticleBurst() {
  isParticleActive = true;
  if (particleSystem) {
    scene.remove(particleSystem);
    particleSystem.geometry.dispose();
    particleSystem.material.dispose();
  }

  const count = 800;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  particleVelocities = [];
  particleLife = [];

  const petalColors = [
    new THREE.Color(0xe8a0b0), new THREE.Color(0xd08090), new THREE.Color(0xf0b0c0),
    new THREE.Color(0xc87080), new THREE.Color(0xf0c0d0), new THREE.Color(0xd890a0),
    new THREE.Color(0xe8b0b8), new THREE.Color(0xc06070),
  ];

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI;
    const r = 0.5 + Math.random() * 1.5;
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * r + 0.5;
    positions[i * 3 + 2] = Math.cos(phi) * r;
    const col = petalColors[Math.floor(Math.random() * petalColors.length)];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    sizes[i] = 0.03 + Math.random() * 0.08;
    const speed = 0.8 + Math.random() * 1.5;
    particleVelocities.push({ x: (Math.random() - 0.5) * speed, y: (0.5 + Math.random() * 1.2) * speed, z: (Math.random() - 0.5) * speed });
    particleLife.push(1.0);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

  const tc = document.createElement('canvas');
  tc.width = 32; tc.height = 32;
  const ctx = tc.getContext('2d');
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(16, 16, 6, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(16, 16, 4, 8, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fill();
  const particleTexture = new THREE.CanvasTexture(tc);

  const material = new THREE.PointsMaterial({
    size: 0.08, map: particleTexture, blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true, opacity: 1, vertexColors: true,
  });

  particleSystem = new THREE.Points(geometry, material);
  particleSystem.position.set(0, 0.5, 0);
  scene.add(particleSystem);
  particleOverlay.classList.add('active');

  setTimeout(() => {
    isParticleActive = false;
    particleOverlay.classList.remove('active');
  }, 5000);
}

function updateParticles(delta) {
  if (!particleSystem || !isParticleActive) return;
  const positions = particleSystem.geometry.attributes.position.array;
  let alive = false;
  for (let i = 0; i < positions.length / 3; i++) {
    particleLife[i] -= delta * 0.15;
    if (particleLife[i] <= 0) { particleLife[i] = 0; continue; }
    alive = true;
    const vel = particleVelocities[i];
    positions[i * 3] += vel.x * delta;
    positions[i * 3 + 1] += vel.y * delta;
    positions[i * 3 + 2] += vel.z * delta;
    vel.y -= delta * 0.5;
    positions[i * 3 + 1] += vel.y * delta * 0.5;
  }
  particleSystem.geometry.attributes.position.needsUpdate = true;
  particleSystem.material.opacity = Math.min(1, particleLife.reduce((a, b) => a + b, 0) / (positions.length / 3) * 2);
  if (!alive) {
    isParticleActive = false;
    scene.remove(particleSystem);
    particleSystem.geometry.dispose();
    particleSystem.material.dispose();
    particleSystem = null;
    particleOverlay.classList.remove('active');
  }
}

function animateModel() {
  if (modelGroup && isLanding) {
    const time = clock.getElapsedTime();
    modelGroup.rotation.y = Math.sin(time * 0.12) * 0.08;
    modelGroup.position.y = -1.8 + Math.sin(time * 0.25) * 0.015;
  }
}

let resizeRefreshTimeout = null;
function handleResize() {
  W = window.innerWidth;
  H = window.innerHeight;
  if (tulipCanvas) { tulipCanvas.width = W; tulipCanvas.height = H; }
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  renderer.setSize(W, H);

  if (!isLanding && typeof ScrollTrigger !== 'undefined') {
    clearTimeout(resizeRefreshTimeout);
    resizeRefreshTimeout = setTimeout(() => ScrollTrigger.refresh(), 200);
  }
}

// Recomputes the spherical orbit state from wherever the camera actually
// is right now. Needed before switching on orbit-driven camera control,
// since the landing/warp sequence moves the camera with plain position
// tweens — without this resync, applyCameraOrbit's first frame would
// snap the camera back to its pre-warp distance.
function syncCameraOrbitFromPosition() {
  const dy = camera.position.y - cameraOrbit.targetY;
  const dz = camera.position.z;
  const dx = camera.position.x;
  const horizontalDist = Math.sqrt(dx * dx + dz * dz);
  cameraOrbit.radius = Math.sqrt(dy * dy + horizontalDist * horizontalDist);
  cameraOrbit.polar = Math.atan2(dy, horizontalDist);
  cameraOrbit.azimuth = Math.atan2(dx, dz);
}

function applyCameraOrbit() {
  const { radius, polar, azimuth, targetY } = cameraOrbit;
  // Spherical-ish orbit around the flower: azimuth swings the camera
  // sideways around the vertical axis, polar swings it up from level
  // toward directly overhead.
  const horizontalRadius = radius * Math.cos(polar);
  camera.position.x = Math.sin(azimuth) * horizontalRadius;
  camera.position.z = Math.cos(azimuth) * horizontalRadius;
  camera.position.y = targetY + radius * Math.sin(polar);
  camera.lookAt(0, targetY, 0);
}

function updateNebula(time) {
  nebulaSprites.forEach((sprite) => {
    const d = sprite.userData;
    sprite.position.x = d.baseX + Math.sin(time * d.driftSpeed + d.driftPhase) * 1.2;
    sprite.position.y = d.baseY + (d.scrollOffsetY || 0) + Math.cos(time * d.driftSpeed * 0.8 + d.driftPhase) * 0.8;
  });
}

function updateEmberMotes(time) {
  if (!emberMotes || !emberData) return;
  const posAttr = emberMotes.geometry.attributes.position;
  const { speeds, phases, basePositions } = emberData;
  const count = speeds.length;
  for (let i = 0; i < count; i++) {
    const baseX = basePositions[i * 3];
    const baseY = basePositions[i * 3 + 1];
    const baseZ = basePositions[i * 3 + 2];
    const t = time * speeds[i] + phases[i];
    // gentle upward drift that loops, plus a soft horizontal sway
    const riseRange = 10;
    const y = baseY + ((t * 0.6) % riseRange) - riseRange / 2;
    posAttr.setXYZ(i, baseX + Math.sin(t) * 0.4, y, baseZ + Math.cos(t * 0.7) * 0.3);
  }
  posAttr.needsUpdate = true;
}

function updateMercuryBlobs(time) {
  mercuryBlobs.forEach((blob) => {
    const d = blob.userData;

    // Breathe: each blob pulses slightly in scale at its own frequency
    const pulse = 1.0 + Math.sin(time * d.morphSpeed + d.morphPhase) * 0.14
                      + Math.sin(time * d.morphSpeed * 1.6 + d.morphPhase) * 0.06;
    blob.scale.setScalar(pulse);

    // Orbital motion: rotate the rest position around the blob's unique
    // orbit axis, so each blob traces its own slow path around the flower
    // rather than hovering in a static spot. Speed is very gentle so the
    // effect reads as natural "floating" rather than obvious spinning.
    const orbitAngle = time * (0.18 + d.morphPhase * 0.04);
    const cos = Math.cos(orbitAngle);
    const sin = Math.sin(orbitAngle);
    const ax = d.orbitAxis;
    const rp = d.restPos;
    // Rodrigues' rotation formula: v*cos + (axis×v)*sin + axis*(axis·v)*(1−cos)
    const dot = ax.x * rp.x + ax.y * rp.y + ax.z * rp.z;
    const crossX = ax.y * rp.z - ax.z * rp.y;
    const crossY = ax.z * rp.x - ax.x * rp.z;
    const crossZ = ax.x * rp.y - ax.y * rp.x;
    const orbitX = rp.x * cos + crossX * sin + ax.x * dot * (1 - cos);
    const orbitY = rp.y * cos + crossY * sin + ax.y * dot * (1 - cos);
    const orbitZ = rp.z * cos + crossZ * sin + ax.z * dot * (1 - cos);

    // Scroll pull: as user scrolls, each blob spirals inward toward its
    // pulledPos (closer to the stem), so the cluster tightens around the
    // flower in a satisfying magnetic-convergence effect.
    const pull = d.scrollPull;
    const targetX = lerp(orbitX, d.pulledPos.x, pull);
    const targetY = lerp(orbitY, d.pulledPos.y, pull);
    const targetZ = lerp(orbitZ, d.pulledPos.z, pull);

    blob.position.x = lerp(blob.position.x, targetX, 0.03);
    blob.position.y = lerp(blob.position.y, targetY, 0.03);
    blob.position.z = lerp(blob.position.z, targetZ, 0.025);
  });
}


function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const time = clock.getElapsedTime();

  updateFlowers();
  renderFlowers(time);

  if (starParticles) starParticles.rotation.y += delta * 0.02;
  updateNebula(time);
  updateEmberMotes(time);
  updateMercuryBlobs(time);
  updateSilkRibbons(time);
  animateModel();
  updateParticles(delta);
  if (orbitActive) applyCameraOrbit();
  renderer.render(scene, camera);
}

function startFlowerExplosion() {
  explosionActive = true;
  explosionProgress = 0;

  for (let i = 0; i < NUM_FLOWERS; i++) {
    const f = flowers[i];
    const angle = Math.atan2(f.baseY, f.baseX) + (Math.random() - 0.5) * 0.4;
    const speed = 3000 + Math.random() * 4000;
    f.exitVx = Math.cos(angle) * speed;
    f.exitVy = Math.sin(angle) * speed;
  }

  explosionTween = gsap.to(
    { p: 0 },
    {
      p: 1,
      duration: 3,
      ease: 'power2.out',
      onUpdate: function () {
        explosionProgress = this.targets()[0].p;
      },
      onComplete: () => {
        explosionActive = false;
        tulipsHidden = true;
        if (tulipCtx) tulipCtx.clearRect(0, 0, W, H);
      }
    }
  );
}

function onReveal() {
  if (!isLanding) return;
  isLanding = false;

  // Action A: Instantly remove the REVEAL button
  revealBtn.style.display = 'none';

  // Action B: Gracefully scatter flowers off-screen
  startFlowerExplosion();

  // Action C: Keep the intro card text visible, hold frozen for 7 seconds
  holdTimeout = setTimeout(completeReveal, 7000);
}

function completeReveal() {
  if (isRevealed) return;
  isRevealed = true;

  // Step C: Fade out intro text card over 1.5s, then hide from layout
  gsap.to(landing, {
    opacity: 0,
    duration: 1.5,
    ease: 'power2.out',
    onComplete: () => {
      landing.style.visibility = 'hidden';

      // Step D: Only after text is fully gone, trigger 3.5s cosmic warp —
      // a pure dolly-in toward the flower along the camera's current
      // viewing direction, so the top-down landing angle is preserved
      // exactly (no accidental tilt). The scroll timeline alone is
      // responsible for swinging the angle down toward the side-settled view.
      const warpDir = new THREE.Vector3(0, -0.8, 0).sub(camera.position).normalize();
      const warpTarget = camera.position.clone().add(warpDir.multiplyScalar(2.6));
      gsap.to(camera.position, {
        x: warpTarget.x,
        y: warpTarget.y,
        z: warpTarget.z,
        duration: 3.5,
        ease: 'power1.inOut',
      });

      if (starParticles) {
        gsap.to(starParticles.scale, {
          x: 2.5, y: 2.5, z: 2.5,
          duration: 3.5,
          ease: 'power1.inOut',
        });
      }

      // After warp completes, reveal scrollContainer and unlock scrolling
      setTimeout(() => {
        document.body.classList.add('scrollable');
        gsap.to(scrollContainer, {
          visibility: 'visible',
          pointerEvents: 'auto',
          duration: 0.6,
          ease: 'power2.out',
        });
        setupScrollAnimation();
        setupSectionReveals();
        setupTulipPaletteShifts();
        setupScrollProgress();
        ScrollTrigger.refresh();
      }, 3700);
    }
  });
}

async function init() {
  initFlowers();
  initScene();
  createStarfield();
  createNebula();
  createEmberMotes();
  createMercuryBlobs();
  createSilkRibbons();
  setupLights();
  await loadModel();

  document.addEventListener('mousemove', (e) => { mouseX = e.clientX; mouseY = e.clientY; });
  document.addEventListener('touchmove', (e) => { const t = e.touches[0]; mouseX = t.clientX; mouseY = t.clientY; }, { passive: true });

  handleNoButton();
  setupCursorGlow();
  setupHoverHeartCursor();
  revealBtn.addEventListener('click', onReveal);
  window.addEventListener('resize', handleResize);
  animate();
}

init();
