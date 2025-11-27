// src/totem-pole-svg.js
// Modern Three.js + SVG extrusion version of your totem code
// ES module (Vite / modern bundler). Drop into your project and import it.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

// ---------- CONFIG (tweak these) ----------
var CAMERA_DISTANCE = 5;
var CAMERA_AZIMUTH = 0.8;
var CAMERA_ELEVATION = 0.25;
var CAMERA_TARGET_Y = 0;

var BASE_WIDTH = 1.0;
var BASE_DEPTH = 1.0;
var BASE_HEIGHT = 0.12;
var BASE_GAP = 0.02;

var BASE_COLOR = 0x050505;
var BASE_EMISSIVE = 0x1a1a1a;
var BACKGROUND_COLOR = 0xf2e9e9;

// --- Wing Configuration ---
var WINGS_ENABLED = true;
var WING_LEVELS = [1, 3, 5];
var WING_OFFSET_X = 0.735;
var WING_SCALE = 1.0;

// Opacity for cube bodies
var CUBE_OPACITY = 0.0;

// ---------- Extrusion config ----------
var EXTRUDE_DEPTH = 0.12;   // depth for extruded SVG solids (world units)
EXTRUDE_DEPTH = 20;   // adjust as needed
var EXTRUDE_BEVEL = false;
var SVG_UNIT_SCALE = 1.0;   // further scaling after auto-fit; tweak if SVGs use odd units

// ---------- Asset lists (edit paths) ----------
var svgPaths = [
  '/assets/svg/1.svg',
  '/assets/svg/2.svg',
  '/assets/svg/3.svg',
  '/assets/svg/4.svg',
  '/assets/svg/5.svg',
  '/assets/svg/6.svg'
];

var wingSvgPaths = {
  left: ['/assets/svg/wing-left.svg'],
  right: ['/assets/svg/wing-right.svg']
};

// Optional PNG fallback (keeps resilience)
var pngFallbackPaths = [
  '/assets/monochrome/1.png',
  '/assets/monochrome/2.png'
];

// Totem geometry params (same as before)
var poleHeight = 6;
var segmentHeight = 0.5;
var width = 0.8;
var depth = 0.08;
var gap = 0.015;

// ---------- Scene Setup ----------
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(BACKGROUND_COLOR, 0.97);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
document.body.appendChild(renderer.domElement);

var orbitControl = new OrbitControls(camera, renderer.domElement);
orbitControl.enableDamping = true;

// lighting
var pointLight = new THREE.PointLight(0xffffff, 1.0);
pointLight.position.set(6, 10, 8);
scene.add(pointLight);
scene.add(new THREE.AmbientLight(0x888888, 0.9));

// Keep references
var totemGroup = null;
var baseMesh = null;

// ---------- RoundedBoxGeometry (unchanged style) ----------
function RoundedBoxGeometry(w, h, d, radius, smoothness) {
  var shape = new THREE.Shape();
  var eps = 0.00001;

  shape.absarc(eps, eps, eps, -Math.PI/2, -Math.PI, true);
  shape.absarc(eps, h - radius*2, eps, Math.PI, Math.PI/2, true);
  shape.absarc(w - radius*2, h - radius*2, eps, Math.PI/2, 0, true);
  shape.absarc(w - radius*2, eps, eps, 0, -Math.PI/2, true);

  // Use ExtrudeGeometry (returns BufferGeometry in modern Three.js builds)
  var geometry = new THREE.ExtrudeGeometry(shape, {
    depth: d - radius * 2,
    bevelEnabled: false,
    bevelSegments: Math.max(1, smoothness * 2),
    steps: 1,
    bevelSize: radius,
    bevelThickness: radius,
    curveSegments: smoothness
  });

  geometry.computeBoundingBox();
  var min = geometry.boundingBox.min;
  var max = geometry.boundingBox.max;
  var offset = new THREE.Vector3();
  offset.addVectors(min, max).multiplyScalar(-0.5);

  // center geometry
  geometry.translate(offset.x, offset.y, offset.z);
  geometry.computeBoundingBox();
  return geometry;
}

// ---------- Loading utilities ----------
var svgLoader = new SVGLoader();
var textureLoader = new THREE.TextureLoader();
textureLoader.crossOrigin = 'anonymous';

// Containers for loaded assets
var loadedSVGs = [];   // each entry: { paths: [...] } (SVGLoader output)
var loadedWingSVG = { left: [], right: [] };
var loadedPNGs = []; // fallback textures

// Promise-based loaders for convenience
function loadSVGAsync(url) {
  return new Promise((resolve) => {
    svgLoader.load(url, (data) => resolve(data), undefined, (err) => {
      console.warn('SVG load failed:', url, err);
      resolve(null);
    });
  });
}

function loadTextureAsync(url) {
  return new Promise((resolve) => {
    textureLoader.load(
      url,
      (tex) => {
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.format = THREE.RGBAFormat;
        tex.premultiplyAlpha = true;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => {
        console.warn('Texture load failed:', url, err);
        resolve(null);
      }
    );
  });
}

// Load everything (SVGs preferred; PNG fallback loaded too)
async function loadAllAssets() {
  // load main SVGs
  const svgPromises = svgPaths.map(p => loadSVGAsync(p));
  const svgResults = await Promise.all(svgPromises);
  loadedSVGs = svgResults.filter(Boolean);

  // wing svgs
  const leftWingPromises = wingSvgPaths.left.map(p => loadSVGAsync(p));
  const rightWingPromises = wingSvgPaths.right.map(p => loadSVGAsync(p));
  const leftRes = await Promise.all(leftWingPromises);
  const rightRes = await Promise.all(rightWingPromises);
  loadedWingSVG.left = leftRes.filter(Boolean);
  loadedWingSVG.right = rightRes.filter(Boolean);

  // load PNG fallback textures
  const pngPromises = pngFallbackPaths.map(p => loadTextureAsync(p));
  const pngResults = await Promise.all(pngPromises);
  loadedPNGs = pngResults.filter(Boolean);

  // Now build
  buildSceneAfterSVGs();
}

// ---------- Build scene after SVGs/textures ready ----------
function buildSceneAfterSVGs() {
  // clear old group if exists
  if (totemGroup) {
    scene.remove(totemGroup);
    totemGroup = null;
  }
  if (baseMesh) {
    scene.remove(baseMesh);
    baseMesh = null;
  }

  // create totem group
  totemGroup = new THREE.Object3D();
  scene.add(totemGroup);

  var totalHeight = poleHeight * (segmentHeight + gap);
  var startY = - totalHeight / 2 + segmentHeight / 2;

  for (var i = 0; i < poleHeight; i++) {
    // prefer SVGs; if none, use PNG fallback
    var svgEntry = (loadedSVGs.length > 0) ? loadedSVGs[Math.floor(Math.random() * loadedSVGs.length)] : null;
    var tex = (loadedPNGs.length > 0) ? loadedPNGs[Math.floor(Math.random() * loadedPNGs.length)] : null;

    // create the rounded body
    var geom = RoundedBoxGeometry(width, segmentHeight, depth, 0.04, 2);
    var bodyMat = new THREE.MeshLambertMaterial({
      color: 0x222222,
      transparent: true,
      opacity: CUBE_OPACITY
    });
    var cube = new THREE.Mesh(geom, bodyMat);
    cube.position.y = startY + (segmentHeight + gap) * i;
    totemGroup.add(cube);

    // Attach either SVG-extruded mesh or PNG pseudo-3D stack
    if (svgEntry) {
      createSVGExtrusion(cube, svgEntry, width * 0.92, segmentHeight * 0.9, depth);
    } else if (tex) {
      createPseudo3DLayer(cube, tex, width * 0.92, segmentHeight * 0.9, depth);
    }

    // wings
    if (WINGS_ENABLED && WING_LEVELS.includes(i)) {
      createWingPair(cube.position.y);
    }
  }

  // create base and position it slightly under the lowest cube
  createBase(startY - (segmentHeight/2) - BASE_GAP);

  // center group on screen a bit lower so tall poles are visible (optional)
  totemGroup.position.y = 0;

  // update camera to frame pole
  updateCamera(totalHeight);

  // start rendering
  startRenderLoop();
}


// ---------- SVG extrusion helper ----------
function createSVGExtrusion(parent, svgData, planeW, planeH, planeDepth) {
  // svgData is the object returned by SVGLoader.load
  var svgGroup = new THREE.Object3D();

  // flip Y so SVG appears upright (SVG coordinate Y goes down)
  svgGroup.scale.y = -1;

  // For each path in the SVG, create shapes and extrude
  svgData.paths.forEach(function(path) {
    // createShapes helper returns proper shapes including holes
    var shapes = SVGLoader.createShapes(path);

    shapes.forEach(function(shape) {
      var extrudeSettings = {
        depth: EXTRUDE_DEPTH,
        bevelEnabled: EXTRUDE_BEVEL,
        steps: 1,
        curveSegments: 2
      };

      // geometry produced in SVG units
      var geom3d = new THREE.ExtrudeGeometry(shape, extrudeSettings);
      geom3d.computeBoundingBox();

      var bb = geom3d.boundingBox;
      // Sometimes a path can have degenerate box => guard
      var sizeX = Math.max(1e-6, bb.max.x - bb.min.x);
      var sizeY = Math.max(1e-6, bb.max.y - bb.min.y);
      var sizeZ = Math.max(1e-6, bb.max.z - bb.min.z);

      // compute uniform scale so the SVG fits planeW x planeH (leave some margin)
      var margin = 0.9;
      var scaleX = (planeW * margin) / sizeX;
      var scaleY = (planeH * margin) / sizeY;
      var scale = Math.min(scaleX, scaleY) * SVG_UNIT_SCALE;

      // compute color from path style if present
      var fillColor = new THREE.Color(0xffffff);
      try {
        if (path.userData && path.userData.style && path.userData.style.fill) {
          var f = path.userData.style.fill;
          if (f && f !== 'none') fillColor = new THREE.Color(f);
        } else if (path.userData && path.userData.fill) {
          var f = path.userData.fill;
          if (f && f !== 'none') fillColor = new THREE.Color(f);
        }
      } catch (err) {
        fillColor = new THREE.Color(0xffffff);
      }

      var mat = new THREE.MeshStandardMaterial({
        color: fillColor,
        metalness: 0.05,
        roughness: 0.6,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide
      });

      // center geometry around its own origin BEFORE scaling
      var centerX = (bb.min.x + bb.max.x) / 2;
      var centerY = (bb.min.y + bb.max.y) / 2;
      var centerZ = (bb.min.z + bb.max.z) / 2;
      geom3d.translate(-centerX, -centerY, -centerZ);

      var mesh = new THREE.Mesh(geom3d, mat);

      // scale mesh to fit target
      mesh.scale.set(scale, scale, scale);

      // After scaling, compute front-most z in local space:
      var scaledMaxZ = (bb.max.z - centerZ) * scale;

      // Align front face (maxZ after scale) to sit slightly in front of the cube front
      var desiredFrontZ = (planeDepth / 2) + 0.002;
      mesh.position.z = desiredFrontZ - scaledMaxZ;

      // Vertical & horizontal centering
      mesh.position.x = 0;
      mesh.position.y = 0;

      svgGroup.add(mesh);
    });
  });

  // Put svgGroup slightly in front of the cube and attach
  svgGroup.position.set(0, 0, 0);
  parent.add(svgGroup);
}


// ---------- Pseudo-3D Depth Layering (PNG fallback) ----------
function createPseudo3DLayer(parent, texture, planeW, planeH, planeDepth) {
  // We slightly shrink the plane to leave the rounded box visible as border
  var planeWidth = planeW * 0.94;
  var planeHeight = planeH * 0.94;

  for (var i = 0; i < 20; i++) {
    var zOffset = (i / 20) * PNG_EXTRUDE_DEPTH;
    var opacity = 1.0 * (1 - (i / 20) * 0.5);

    var mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      premultipliedAlpha: true
    });

    var geom = new THREE.PlaneGeometry(planeWidth, planeHeight);
    var plane = new THREE.Mesh(geom, mat);

    // Place planes starting at front face (planeDepth/2) moving backward
    plane.position.z = (planeDepth / 2) - zOffset;
    parent.add(plane);
  }
}


// ---------- Wings (SVG-preferred, PNG fallback) ----------
function createWingPair(yPos) {
  ['left', 'right'].forEach(function(side) {
    var sideSign = (side === 'left') ? -1 : 1;

    // try wing SVG first
    var wingList = (side === 'left') ? loadedWingSVG.left : loadedWingSVG.right;

    var geom = RoundedBoxGeometry(0.8 * WING_SCALE, 0.5 * WING_SCALE, 0.08, 0.03, 2);
    var mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: CUBE_OPACITY });
    var wing = new THREE.Mesh(geom, mat);
    wing.position.set(sideSign * WING_OFFSET_X, yPos, 0);
    totemGroup.add(wing);

    if (wingList && wingList.length > 0) {
      // use first wing svg (or random if you prefer)
      var svgEntry = wingList[Math.floor(Math.random() * wingList.length)];
      // create extruded wing with smaller depth
      createSVGExtrusion(wing, svgEntry, 0.8 * WING_SCALE, 0.5 * WING_SCALE, 0.08);
    } else {
      // fallback: no wing asset available
    }
  });
}


// ---------- Base ----------
function createBase(topY) {
  var bw = BASE_WIDTH, bd = BASE_DEPTH, bh = BASE_HEIGHT;
  var geom = new THREE.BoxGeometry(bw, bh, bd);
  var mat = new THREE.MeshLambertMaterial({
    color: BASE_COLOR,
    emissive: BASE_EMISSIVE,
    transparent: true,
    opacity: 0.97
  });
  baseMesh = new THREE.Mesh(geom, mat);
  baseMesh.position.y = topY - (bh / 2);
  scene.add(baseMesh);
}


// ---------- Camera controls / update ----------
function updateCamera(totalHeight) {
  var r = CAMERA_DISTANCE;
  var phi = CAMERA_ELEVATION; // vertical
  var theta = CAMERA_AZIMUTH; // horizontal

  var x = r * Math.cos(phi) * Math.sin(theta);
  var y = r * Math.sin(phi);
  var z = r * Math.cos(phi) * Math.cos(theta);

  camera.position.set(x, y, z);
  camera.lookAt(new THREE.Vector3(0, CAMERA_TARGET_Y, 0));

  orbitControl.target.set(0, CAMERA_TARGET_Y, 0);
  orbitControl.update();
}


// ---------- Render / animation ----------
var _rendering = false;
function startRenderLoop() {
  if (_rendering) return;
  _rendering = true;

  function loop() {
    requestAnimationFrame(loop);
    // subtle rotation for group
    if (totemGroup) totemGroup.rotation.y += 0.002;
    orbitControl.update();
    renderer.render(scene, camera);
  }
  loop();
}


// ---------- Resize ----------
window.addEventListener('resize', function() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});


// ---------- Kickoff ----------
(async function init() {
  // place camera initially so we see the pole
  updateCamera(poleHeight * (segmentHeight + gap));

  // load everything and build scene
  await loadAllAssets();
})();
