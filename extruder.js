import * as THREE from 'three';

export class ExtrudedImage extends THREE.Object3D {
  constructor(img, options) {
    super();
    this.options = Object.assign(
      {
        thickness: 1,
        size: 1,
        alphaThreshold: 128,
      },
      options
    );

    this.mesh = null;
    this.geometry = null;
    this.material = null;

    this.generateMesh(img);
  }

  generateMesh(img) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      console.error('Could not get 2D context');
      return;
    }

    const width = img.width;
    const height = img.height;
    canvas.width = width;
    canvas.height = height;

    context.drawImage(img, 0, 0, width, height);
    const imageData = context.getImageData(0, 0, width, height);

    const geometry = this.createGeometryFromImageData(imageData);
    const texture = this.createTextureFromImageData(imageData);

    if (this.options.customMaterial) {
      this.material = this.options.customMaterial;
      this.material.map = texture;
    } else {
      this.material = new THREE.MeshStandardMaterial({
        map: texture,
        alphaTest: this.options.alphaThreshold / 255,
      });
    }

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.scale.set(this.options.size, this.options.size, 1);
    this.add(this.mesh);
  }

  createGeometryFromImageData(imageData) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return new THREE.BufferGeometry();

    const width = imageData.width;
    const height = imageData.height;
    canvas.width = width;
    canvas.height = height;
    context.putImageData(imageData, 0, 0);

    const vts = [];
    const uvs = [];
    const indices = [];
    const d2 = this.options.thickness / 2;
    const w = width;
    const h = height;
    const sx = 1 / w;
    const sy = 1 / h;

    let vt = 0;
    // front and back faces
    vts.push(0, 0, d2, w, 0, d2, w, h, d2, 0, h, d2);
    vts.push(0, 0, -d2, w, 0, -d2, w, h, -d2, 0, h, -d2);
    uvs.push(0, 0, w, 0, w, h, 0, h, 0, 0, w, 0, w, h, 0, h);
    indices.push(0, 1, 2, 2, 3, 0, 4, 7, 6, 6, 5, 4);
    vt += 8;

    const pushFace = (x1, y1, x2, y2) => {
      vts.push(x1, y1, -d2, x2, y2, -d2, x2, y2, d2, x1, y1, d2);
      let ux = Math.min(x1, x2);
      let uy = Math.min(y1, y2);
      ux += y1 < y2 ? -0.5 : 0.5;
      uy += x2 < x1 ? -0.5 : 0.5;
      uvs.push(ux, uy, ux, uy, ux, uy, ux, uy);
      indices.push(vt + 0, vt + 1, vt + 2, vt + 2, vt + 3, vt + 0);
      vt += 4;
    };

    for (let y = -1; y <= h; y++)
      for (let x = -1; x <= w; x++) {
        let left = this.isSolid(imageData, x, y);
        let right = this.isSolid(imageData, x - 1, y);
        let top = this.isSolid(imageData, x, y - 1);
        let bottom = this.isSolid(imageData, x, y);
        if (!left && right) pushFace(x, y, x, y + 1);
        if (left && !right) pushFace(x, y + 1, x, y);
        if (top && !bottom) pushFace(x + 1, y, x, y);
        if (!top && bottom) pushFace(x, y, x + 1, y);
      }

    const g = new THREE.BufferGeometry();
    for (let i = 0; i < uvs.length; i += 2) {
      uvs[i] *= sx;
      uvs[i + 1] *= sy;
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vts), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    g.setIndex(indices);
    g.computeVertexNormals();

    const s = Math.max(sx, sy);
    g.center();
    g.scale(s, s, 1);
    g.rotateX(-Math.PI);

    return g;
  }

  isSolid(imageData, x, y) {
    if (x < 0 || y < 0 || x >= imageData.width || y >= imageData.height) return false;
    const i = (y * imageData.width + x) * 4;
    return imageData.data[i + 3] >= this.options.alphaThreshold;
  }

  createTextureFromImageData(imageData) {
    const texture = new THREE.DataTexture(imageData.data, imageData.width, imageData.height, THREE.RGBAFormat);
    texture.needsUpdate = true;
    texture.flipY = false;
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  dispose() {
    if (this.material) this.material.dispose();
    if (this.mesh?.parent) this.mesh.parent.remove(this.mesh);
    this.mesh = null;
  }
}
