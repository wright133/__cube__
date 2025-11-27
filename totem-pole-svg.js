import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf2e9e9);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth/window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 10);

const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

const ambient = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambient);

const dir = new THREE.DirectionalLight(0xffffff, 1.4);
dir.position.set(3, 6, 5);
scene.add(dir);

const testBox = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true })
);
testBox.position.set(0, 0, 0);
scene.add(testBox);


const loader = new SVGLoader();
loader.load('/assets/svg/4.svg', (data) => {
    data.paths.forEach((path) => {

        // Skip invisible / fill="none" / outline paths
        if (!path.currentStyle || path.currentStyle.fill === 'none') return;

        const shapes = SVGLoader.createShapes(path);

        shapes.forEach((shape) => {
            const geom = new THREE.ExtrudeGeometry(shape, {
            depth: 0.2,       // thinner depth for clean presentation
            bevelEnabled: false
            });

            geom.computeBoundingBox();

            const xMid = (geom.boundingBox.max.x + geom.boundingBox.min.x) / 2;
            const yMid = (geom.boundingBox.max.y + geom.boundingBox.min.y) / 2;

            // Center it
            geom.translate(-xMid, -yMid, 0);

            // Scale down drastically — this is key
            geom.scale(0.005, 0.005, 0.005);

            // IMPORTANT: Make the shape face the viewer
            geom.rotateX(Math.PI);

            // MATERIAL — readable + stylish
            const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.3,
            metalness: 0.5,
            side: THREE.DoubleSide
            });

            const mesh = new THREE.Mesh(geom, mat);
            
            // Push forward in Z so it's not flat inside origin
            mesh.position.z = -0.1;

            scene.add(mesh);
        });
    });
});


function animate(){
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
