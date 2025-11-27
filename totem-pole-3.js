// totem-pole-2.js
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ExtrudedImage } from './extruder.js'; // ✅ from the GitHub repo

// ---------- CONFIG ----------
const CAMERA_DISTANCE = 5;
const CAMERA_AZIMUTH = 0.8;
const CAMERA_ELEVATION = 0.25;
const CAMERA_TARGET_Y = 0;

const BASE_WIDTH = 1.0;
const BASE_DEPTH = 1.0;
const BASE_HEIGHT = 0.12;
const BASE_GAP = 0.02;

const BASE_COLOR = 0x050505;
const BASE_EMISSIVE = 0x1a1a1a;
// const BACKGROUND_COLOR = 0xf2e9e9; 
const palette = [0xf2e9e9, 0xffc3c3, 0xc3f2e9, 0xe9c3f2];
const BACKGROUND_COLOR = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);

const WINGS_ENABLED = true;

function getRandomWingLevels() {
  const allLevels = [0, 1, 2, 3, 4, 5];
  const selectedLevels = [];

  // Decide how many levels to pick (0 to 6)
  const count = Math.floor(Math.random() * (allLevels.length + 1)); // 0 to 6

  // Shuffle array
  const shuffled = allLevels.sort(() => Math.random() - 0.5);

  // Take the first 'count' items
  return shuffled.slice(0, count).sort((a, b) => a - b); // sorted for ascending order
}

// Usage:
const WING_LEVELS = getRandomWingLevels();
console.log(WING_LEVELS);


let WING_OFFSET_X = 0.735;
WING_OFFSET_X = 0.77;
const WING_SCALE = 1.0;

const CUBE_OPACITY = 0.0;

// ---------- Texture Paths ----------
const texturePaths = [
  '/assets/monochrome/1.png',
  '/assets/monochrome/2.png',
  '/assets/monochrome/3.png',
//   '/assets/png/svgtopng_3/OWLS-19.png',
  '/assets/monochrome/5.png',
  '/assets/monochrome/6.png', 
  '/assets/png/6.png', 
  '/assets/png/svgtopng_3/OWLS-17.png', 
  '/assets/png/svgtopng_3/OWLS-19.png', 
  '/assets/png/svgtopng_3/OWLS-23.png', 
  '/assets/png/svgtopng_3/OWLS-30.png', 
  '/assets/png/svgtopng_3/OWLS-31.png', 
  '/assets/png/svgtopng_3/OWLS-39.png', 
];

const wingTexturePaths = {
  left: ['/assets/monochrome/left-wing.png'],
  right: ['/assets/monochrome/right-wing.png']
};

// ---------- SCENE / RENDERER / CAMERA ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(BACKGROUND_COLOR);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(BACKGROUND_COLOR, 0.97);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// ---------- LIGHTS ----------
scene.add(new THREE.AmbientLight(0xffffff, 1.5));

/*
scene.add(new THREE.AmbientLight(0xffffff, 1.5)); // was 0.9
pointLight.intensity = 2.5; // was 1.2
*/

const pointLight = new THREE.PointLight(0xffffff, 2.5);
pointLight.position.set(6, 10, 8);
scene.add(pointLight);

// ---------- Globals ----------
let totemGroup = null;
let baseMesh = null;

// ---------- RoundedBoxGeometry ----------
function RoundedBoxGeometry(w, h, d, radius, smoothness) {
  const shape = new THREE.Shape();
  const eps = 0.00001;

  shape.absarc(eps, eps, eps, -Math.PI / 2, -Math.PI, true);
  shape.absarc(eps, h - radius * 2, eps, Math.PI, Math.PI / 2, true);
  shape.absarc(w - radius * 2, h - radius * 2, eps, Math.PI / 2, 0, true);
  shape.absarc(w - radius * 2, eps, eps, 0, -Math.PI / 2, true);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: d - radius * 2,
    bevelEnabled: false,
    steps: 1,
    curveSegments: smoothness,
  });

  geometry.computeBoundingBox();
  const min = geometry.boundingBox.min;
  const max = geometry.boundingBox.max;
  const offset = new THREE.Vector3();
  offset.addVectors(min, max).multiplyScalar(-0.5);
  geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z));
  geometry.computeBoundingBox();
  return geometry;
}

// ---------- Async Texture Loading ----------
const textureLoader = new THREE.TextureLoader();
textureLoader.crossOrigin = 'anonymous';

function loadTextureAsync(url) {
  return new Promise((res, rej) => {
    textureLoader.load(
      url,
      (tex) => {
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.format = THREE.RGBAFormat;
        tex.premultiplyAlpha = true;
        tex.needsUpdate = true;
        res(tex);
      },
      undefined,
      (err) => {
        console.warn('Texture load failed:', url, err);
        res(null);
      }
    );
  });
}

async function loadAllTextures() {
  const loaded = await Promise.all(texturePaths.map((p) => loadTextureAsync(p)));
  const left = await Promise.all(wingTexturePaths.left.map((p) => loadTextureAsync(p)));
  const right = await Promise.all(wingTexturePaths.right.map((p) => loadTextureAsync(p)));
  return {
    mainTextures: loaded.filter(Boolean),
    wingTextures: { left: left.filter(Boolean), right: right.filter(Boolean) },
  };
}

// ---------- Extruded Image Helper ----------
async function createExtrudedImageLayer(parent, texturePath, width, height) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = texturePath;
  await img.decode();

  const extruded = new ExtrudedImage(img, {
    thickness: 0.06,         // Depth of the solid
    size: 1.0,               // Overall scaling factor
    alphaThreshold: 128,     // Ignore transparent pixels
  });

// extruded.scale.set(width, height, 1); 
  extruded.scale.set(width, -height, 1); // note negative height

  extruded.rotation.x = Math.PI;  // Face camera correctly
  extruded.position.z = 0.04;     // Sit just above rounded box
  parent.add(extruded);
}

// ---------- Scene Builder ----------
async function buildSceneAfterTextures(loadedTexturesObj) {
  const { mainTextures, wingTextures } = loadedTexturesObj;

  if (totemGroup) scene.remove(totemGroup);
  totemGroup = new THREE.Object3D();
  scene.add(totemGroup);

  const poleHeight = 6;
  const segmentHeight = 0.5;
  const width = 0.8;
  const depth = 0.08;
  const gap = 0.015;

  const totalHeight = poleHeight * (segmentHeight + gap);
  const startY = -totalHeight / 2 + segmentHeight / 2;

  for (let i = 0; i < poleHeight; i++) {
    const tex = mainTextures.length ? mainTextures[Math.floor(Math.random() * mainTextures.length)] : null;

    const geom = RoundedBoxGeometry(width, segmentHeight, depth, 0.04, 2);
    const cubeMat = new THREE.MeshLambertMaterial({
      color: 0x222222,
      transparent: true,
      opacity: CUBE_OPACITY,
    });

    const cube = new THREE.Mesh(geom, cubeMat);
    cube.position.y = startY + (segmentHeight + gap) * i;
    totemGroup.add(cube);

    if (tex && tex.image?.src) {
      await createExtrudedImageLayer(cube, tex.image.src, width * 0.94, segmentHeight * 0.94);
    }

    if (WINGS_ENABLED && WING_LEVELS.includes(i)) {
      await createWingPair(cube.position.y, wingTextures);
    }
  }

  createBase(startY - (segmentHeight / 2) - BASE_GAP);
  updateCamera(totalHeight);
  startRenderLoop();
}

// ---------- Wings ----------
async function createWingPair(yPos, loadedWingTextures) {
  for (const side of ['left', 'right']) {
    const sideSign = side === 'left' ? -1 : 1;
    const texList = loadedWingTextures && loadedWingTextures[side] ? loadedWingTextures[side] : [];
    const tex = texList.length ? texList[0] : null;

    const geom = RoundedBoxGeometry(0.8 * WING_SCALE, 0.5 * WING_SCALE, 0.08, 0.03, 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: CUBE_OPACITY });
    const wing = new THREE.Mesh(geom, mat);
    wing.position.set(sideSign * WING_OFFSET_X, yPos, 0);
    totemGroup.add(wing);

    if (tex && tex.image?.src) {
      await createExtrudedImageLayer(wing, tex.image.src, 0.8 * WING_SCALE, 0.5 * WING_SCALE);
    }
  }
}

// ---------- Base ----------
function createBase(topY) {
  const geom = new THREE.BoxGeometry(BASE_WIDTH, BASE_HEIGHT, BASE_DEPTH);
  const mat = new THREE.MeshLambertMaterial({
    color: BASE_COLOR,
    emissive: BASE_EMISSIVE,
    transparent: true,
    opacity: 0.97,
  });
  baseMesh = new THREE.Mesh(geom, mat);
  baseMesh.position.y = topY - BASE_HEIGHT / 2;
  scene.add(baseMesh);
}

// ---------- Camera & Render ----------
function updateCamera(totalHeight) {
  const r = CAMERA_DISTANCE;
  const phi = CAMERA_ELEVATION;
  const theta = CAMERA_AZIMUTH;
  const x = r * Math.cos(phi) * Math.sin(theta);
  const y = r * Math.sin(phi);
  const z = r * Math.cos(phi) * Math.cos(theta);
  camera.position.set(x, y, z);
  camera.lookAt(new THREE.Vector3(0, CAMERA_TARGET_Y, 0));
  controls.target.set(0, CAMERA_TARGET_Y, 0);
  controls.update();
}

let rendering = false;
function startRenderLoop() {
  if (rendering) return;
  rendering = true;
  (function loop() {
    requestAnimationFrame(loop);
    controls.update();
    renderer.render(scene, camera);
  })();
}

// ---------- Responsive ----------
window.addEventListener('resize', function () {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Kick everything off ----------
(async function init() {
  const loaded = await loadAllTextures();
  await buildSceneAfterTextures(loaded);
})();
