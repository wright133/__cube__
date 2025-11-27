// import "./styles.css";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader";

let mesh;
var renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.appendChild(renderer.domElement);
renderer.setSize(window.innerWidth, window.innerHeight);

var camera = new THREE.PerspectiveCamera(
  35,
  window.innerWidth / window.innerHeight,
  0.1,
  3000
);

camera.position.set(0, 0, 0);

var scene = new THREE.Scene();

renderer.render(scene.camera);

let shapes = [];
const svgMarkup = 'assets/svg/OWLS-19.svg';

const loader = new SVGLoader();
const svgData = loader.parse(svgMarkup);

const svgGroup = new THREE.Group();

const material = new THREE.MeshBasicMaterial({ color: "gold" });

svgData.paths.forEach((path, i) => {
  shapes = path.toShapes(true);
});

shapes.forEach((shape, i) => {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 20,
    bevelEnabled: false
  });

  mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0, -1000);

  scene.add(mesh);
});

requestAnimationFrame(render);

function render() {
  mesh.rotation.y += 0.01;
  renderer.render(scene, camera);
  requestAnimationFrame(render);
}
