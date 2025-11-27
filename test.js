// src/main.js
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

// ---------- Scene setup ----------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 2000);
camera.position.set(0, 0, 400);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x111111);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const light = new THREE.DirectionalLight(0xffffff, 1.2);
light.position.set(200, 200, 300);
scene.add(light, new THREE.AmbientLight(0x666666));

// ---------- Load & extrude SVG ----------
const loader = new SVGLoader();

// ⚠️ change this to one of your SVG paths
// const SVG_PATH = '/assets/svg/4.svg';
const SVG_PATH = '/assets/svg/frompng.svg';

loader.load(SVG_PATH, (data) => {
  const group = new THREE.Group();
  group.scale.y = -1; // flip Y for upright display

  data.paths.forEach((path) => {
    const fillColor = path.userData.style.fill && path.userData.style.fill !== 'none'
      ? new THREE.Color(path.userData.style.fill)
      : new THREE.Color(0xffffff);

    const material = new THREE.MeshStandardMaterial({
      color: fillColor,
      metalness: 0.2,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });

    const shapes = SVGLoader.createShapes(path);
    shapes.forEach((shape) => {
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 10,
        bevelEnabled: false
      });

      geometry.computeBoundingBox();
      const centerX = (geometry.boundingBox.max.x + geometry.boundingBox.min.x) / 2;
      const centerY = (geometry.boundingBox.max.y + geometry.boundingBox.min.y) / 2;
      geometry.translate(-centerX, -centerY, 0);

      const mesh = new THREE.Mesh(geometry, material);
      group.add(mesh);
    });
  });

  // scale SVG to visible size
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scaleFactor = 200 / Math.max(size.x, size.y);
  group.scale.multiplyScalar(scaleFactor);

  scene.add(group);
  group.position.z = 0;
  animate(group);
});

// ---------- Animate ----------
function animate(meshGroup) {
  requestAnimationFrame(() => animate(meshGroup));
  if (meshGroup) meshGroup.rotation.y += 0.001;
  controls.update();
  renderer.render(scene, camera);
}

// ---------- Resize ----------
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});