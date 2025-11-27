// === gen-rubik-pseudo3d.js ===
// Three.js r63 compatible
// Adds pseudo-3D depth extrusion to PNG textures (no SVGLoader)

// ---------- CONFIG ----------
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

var WINGS_ENABLED = true;
var WING_LEVELS = [1, 3, 5];
var WING_OFFSET_X = 0.735;
var WING_SCALE = 1.0;

var CUBE_OPACITY = 0.0;
var LAYERS = 20;              // depth slices per PNG
var EXTRUDE_DEPTH = 0.2;     // pseudo-3D extrusion depth

// ---------- Texture Paths ----------
var texturePaths = [
  'assets/monochrome/1.png',
  'assets/monochrome/2.png',
  'assets/monochrome/3.png',
  'assets/png/svgtopng_3/OWLS-19.png',
  'assets/monochrome/5.png',
  'assets/monochrome/6.png'
];

var wingTexturePaths = {
  left: ['assets/monochrome/left-wing.png'],
  right: ['assets/monochrome/right-wing.png']
};

// ---------- Scene Setup ----------
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(BACKGROUND_COLOR, 0.97);
document.body.appendChild(renderer.domElement);

var orbitControl = new THREE.OrbitControls(camera, renderer.domElement);
var light = new THREE.PointLight(0xffffff, 1.0);
light.position.set(6, 10, 8);
scene.add(light);
scene.add(new THREE.AmbientLight(0x888888, 0.9));

var totemGroup = null;
var baseMesh = null;

// ---------- RoundedBoxGeometry ----------
function RoundedBoxGeometry(w, h, d, radius, smoothness) {
  var shape = new THREE.Shape();
  var eps = 0.00001;
  shape.absarc(eps, eps, eps, -Math.PI/2, -Math.PI, true);
  shape.absarc(eps, h - radius*2, eps, Math.PI, Math.PI/2, true);
  shape.absarc(w - radius*2, h - radius*2, eps, Math.PI/2, 0, true);
  shape.absarc(w - radius*2, eps, eps, 0, -Math.PI/2, true);

  var geometry = new THREE.ExtrudeGeometry(shape, {
    amount: d - radius * 2,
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
  geometry.applyMatrix(new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z));
  geometry.computeBoundingBox();
  return geometry;
}

// ---------- Texture Loading ----------
var textureLoader = new THREE.TextureLoader();
textureLoader.crossOrigin = 'anonymous';
var loadedTextures = [];
var loadedWingTextures = { left: [], right: [] };

var texturesToLoad = texturePaths.length;
function onAllTexturesReady() { buildSceneAfterTextures(); }

texturePaths.forEach(function(path){
  textureLoader.load(path, function(tex){
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.format = THREE.RGBAFormat;
    tex.premultiplyAlpha = true;
    tex.needsUpdate = true;
    loadedTextures.push(tex);
    if (--texturesToLoad === 0) onAllTexturesReady();
  });
});

var wingTexturesToLoad = wingTexturePaths.left.length + wingTexturePaths.right.length;
function onAllWingTexturesReady() { if (texturesToLoad === 0) buildSceneAfterTextures(); }

function loadWingTexture(path, side) {
  textureLoader.load(path, function(tex){
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.format = THREE.RGBAFormat;
    tex.premultiplyAlpha = true;
    tex.needsUpdate = true;
    loadedWingTextures[side].push(tex);
    if (--wingTexturesToLoad === 0) onAllWingTexturesReady();
  });
}
wingTexturePaths.left.forEach(p => loadWingTexture(p, 'left'));
wingTexturePaths.right.forEach(p => loadWingTexture(p, 'right'));

// ---------- Build Scene ----------
function buildSceneAfterTextures() {
  if (totemGroup) scene.remove(totemGroup);
  totemGroup = new THREE.Object3D();
  scene.add(totemGroup);

  var poleHeight = 6;
  var segmentHeight = 0.5;
  var width = 0.8;
  var depth = 0.08;
  var gap = 0.015;

  var totalHeight = poleHeight * (segmentHeight + gap);
  var startY = -totalHeight / 2 + segmentHeight / 2;

  for (var i = 0; i < poleHeight; i++) {
    var tex = loadedTextures[Math.floor(Math.random() * loadedTextures.length)];

    var geom = RoundedBoxGeometry(width, segmentHeight, depth, 0.04, 2);
    var cubeMat = new THREE.MeshLambertMaterial({
      color: 0x222222,
      transparent: true,
      opacity: CUBE_OPACITY
    });
    var cube = new THREE.Mesh(geom, cubeMat);
    cube.position.y = startY + (segmentHeight + gap) * i;
    totemGroup.add(cube);

    if (tex) createPseudo3DLayer(cube, tex, width, segmentHeight, depth);

    if (WINGS_ENABLED && WING_LEVELS.includes(i)) createWingPair(cube.position.y);
  }

  createBase(startY - (segmentHeight / 2) - BASE_GAP);
  updateCamera(totalHeight);
  startRenderLoop();
}

// ---------- Pseudo-3D Depth Layering ----------
function createPseudo3DLayer(parent, texture, planeW, planeH, planeDepth) {
  for (var i = 0; i < LAYERS; i++) {
    var zOffset = (i / LAYERS) * EXTRUDE_DEPTH;
    var opacity = 1.0 * (1 - i / LAYERS * 0.5);

    var mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: opacity,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    var geom = new THREE.PlaneGeometry(planeW * 0.9, planeH * 0.9);
    var plane = new THREE.Mesh(geom, mat);
    plane.position.z = (planeDepth / 2) - zOffset;
    parent.add(plane);
  }
}

// ---------- Wings ----------
function createWingPair(yPos) {
  ['left', 'right'].forEach(function(side){
    var sideSign = (side === 'left') ? -1 : 1;
    var texList = loadedWingTextures[side];
    var tex = texList.length ? texList[0] : null;

    var geom = RoundedBoxGeometry(0.8 * WING_SCALE, 0.5 * WING_SCALE, 0.08, 0.03, 2);
    var mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: CUBE_OPACITY });
    var wing = new THREE.Mesh(geom, mat);
    wing.position.set(sideSign * WING_OFFSET_X, yPos, 0);
    totemGroup.add(wing);

    if (tex) createPseudo3DLayer(wing, tex, 0.8 * WING_SCALE, 0.5 * WING_SCALE, 0.08);
  });
}

// ---------- Base ----------
function createBase(topY) {
  var geom = new THREE.CubeGeometry(BASE_WIDTH, BASE_HEIGHT, BASE_DEPTH);
  var mat = new THREE.MeshLambertMaterial({
    color: BASE_COLOR,
    emissive: BASE_EMISSIVE,
    transparent: true,
    opacity: 0.97
  });
  baseMesh = new THREE.Mesh(geom, mat);
  baseMesh.position.y = topY - (BASE_HEIGHT / 2);
  scene.add(baseMesh);
}

// ---------- Camera & Render ----------
function updateCamera(totalHeight) {
  var r = CAMERA_DISTANCE, phi = CAMERA_ELEVATION, theta = CAMERA_AZIMUTH;
  var x = r * Math.cos(phi) * Math.sin(theta);
  var y = r * Math.sin(phi);
  var z = r * Math.cos(phi) * Math.cos(theta);
  camera.position.set(x, y, z);
  camera.lookAt(new THREE.Vector3(0, CAMERA_TARGET_Y, 0));
  orbitControl.target.set(0, CAMERA_TARGET_Y, 0);
  orbitControl.update();
}

var rendering = false;
function startRenderLoop() {
  if (rendering) return;
  rendering = true;
  (function loop() {
    requestAnimationFrame(loop);
    orbitControl.update();
    renderer.render(scene, camera);
  })();
}

window.addEventListener('resize', function(){
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
