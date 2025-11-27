// rubik.js - full Rubik(...) function (STANDARD GRADE BUILD + gen-art features)
// element: a jQuery object containing the DOM element to use
// dimensions: the number of cubes per row/column (default 3)
// background: the scene background colour
function Rubik(element, dimensions, background) {

  dimensions = dimensions || 3;
  background = background || 0x303030;

  var width = element.innerWidth(),
      height = element.innerHeight();

  var debug = false;

  /*** three.js boilerplate ***/
  var scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000),
      renderer = new THREE.WebGLRenderer({ antialias: true });

  // ----- LEGACY SHIMS -----
  // Some older helpers (THREEx / Projector) expect projectionMatrixInverse on camera.
  if (!camera.projectionMatrixInverse) {
    camera.projectionMatrixInverse = new THREE.Matrix4();
  }
  function updateProjectionInverse() {
    if (typeof camera.projectionMatrixInverse.invert === 'function') {
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    } else if (typeof camera.projectionMatrixInverse.getInverse === 'function') {
      camera.projectionMatrixInverse.getInverse(camera.projectionMatrix);
    }
  }
  camera.updateProjectionMatrix();
  updateProjectionInverse();

  renderer.setClearColor(background, 1.0);
  renderer.setSize(width, height);
  // legacy property support
  if ('shadowMap' in renderer && renderer.shadowMap) renderer.shadowMap.enabled = true;
  else renderer.shadowMapEnabled = true;
  element.append(renderer.domElement);

  camera.position = new THREE.Vector3(-20, 20, 30);
  camera.position.z = 40; // for now 

  camera.lookAt(scene.position);
  // THREEx.DomEvent integration (legacy if present)
  if (THREE.Object3D && THREE.Object3D._threexDomEvent && typeof THREE.Object3D._threexDomEvent.camera === 'function') {
    THREE.Object3D._threexDomEvent.camera(camera);
  }

  /*** Lights ***/
  scene.add(new THREE.AmbientLight(0xffffff));
  // Add a directional light for shading
  var directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(20, 30, 10);
  scene.add(directionalLight);

  /*** Camera controls ***/
  var orbitControl = new THREE.OrbitControls(camera, renderer.domElement);

  function enableCameraControl() {
    orbitControl.noRotate = false;
  }

  function disableCameraControl() {
    orbitControl.noRotate = true;
  }

  /*** Debug aids ***/
  if(debug) {
    scene.add(new THREE.AxisHelper( 20 ));
  }

  /*** Click handling ***/

  //Do the given coordinates intersect with any cubes?
  var SCREEN_HEIGHT = window.innerHeight;
  var SCREEN_WIDTH = window.innerWidth;

  var raycaster = new THREE.Raycaster(),
      projector = (typeof THREE.Projector !== 'undefined') ? new THREE.Projector() : null;

  function isMouseOverCube(mouseX, mouseY) {
    // Normalized device coords
    var ndcX = ( mouseX / SCREEN_WIDTH ) * 2 - 1;
    var ndcY = - ( mouseY / SCREEN_HEIGHT ) * 2 + 1;

    if (typeof raycaster.setFromCamera === 'function') {
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    } else if (projector) {
      // legacy projector route
      var directionVector = new THREE.Vector3(ndcX, ndcY, 1);
      projector.unprojectVector(directionVector, camera);
      directionVector.sub(camera.position);
      directionVector.normalize();
      raycaster.set(camera.position, directionVector);
    } else {
      // fallback — try setFromCamera anyway (modern three has it)
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    }

    return raycaster.intersectObjects(allCubes, true).length > 0;
  }

  //Return the axis which has the greatest magnitude for the vector v
  function principalComponent(v) {
    var maxAxis = 'x',
        max = Math.abs(v.x);
    if(Math.abs(v.y) > max) {
      maxAxis = 'y';
      max = Math.abs(v.y);
    }
    if(Math.abs(v.z) > max) {
      maxAxis = 'z';
      max = Math.abs(v.z);
    }
    return maxAxis;
  }

  //For each mouse down, track the position of the cube that
  // we clicked (clickVector) and the face object that we clicked on 
  // (clickFace)
  var clickVector, clickFace;

  //Keep track of the last cube that the user's drag exited, so we can make
  // valid movements that end outside of the Rubik's cube
  var lastCube;

  var onCubeMouseDown = function(e, cube) {
    disableCameraControl();

    if(true || !isMoving) {
      clickVector = cube.rubikPosition.clone();

      // e.targetFace (THREEx.DomEvent) legacy
      if (e && e.targetFace && e.targetFace.centroid) {
        var centroid = e.targetFace.centroid.clone();
        centroid.applyMatrix4(cube.matrixWorld);

        if(nearlyEqual(Math.abs(centroid.x), maxExtent))
          clickFace = 'x';
        else if(nearlyEqual(Math.abs(centroid.y), maxExtent))
          clickFace = 'y';
        else if(nearlyEqual(Math.abs(centroid.z), maxExtent))
          clickFace = 'z';
      } else if (e && e.face && e.object) {
        var c = (e.face.centroid ? e.face.centroid.clone() : new THREE.Vector3());
        c.applyMatrix4(e.object.matrixWorld);
        if(nearlyEqual(Math.abs(c.x), maxExtent))
          clickFace = 'x';
        else if(nearlyEqual(Math.abs(c.y), maxExtent))
          clickFace = 'y';
        else if(nearlyEqual(Math.abs(c.z), maxExtent))
          clickFace = 'z';
      }
    }  
  };

  //Matrix of the axis mapping for drag-to-rotation
  var transitions = {
    'x': {'y': 'z', 'z': 'y'},
    'y': {'x': 'z', 'z': 'x'},
    'z': {'x': 'y', 'y': 'x'}
  }

  var onCubeMouseUp = function(e, cube) {

    if(clickVector) {
      var dragVector = cube.rubikPosition.clone();
      dragVector.sub(clickVector);

      if(dragVector.length() > cubeSize) {
        var dragVectorOtherAxes = dragVector.clone();
        dragVectorOtherAxes[clickFace] = 0;

        var maxAxis = principalComponent(dragVectorOtherAxes);

        var rotateAxis = transitions[clickFace][maxAxis],
            direction = dragVector[maxAxis] >= 0 ? 1 : -1;

        if(clickFace == 'z' && rotateAxis == 'x' || 
           clickFace == 'x' && rotateAxis == 'z' ||
           clickFace == 'y' && rotateAxis == 'z')
          direction *= -1;

        if(clickFace == 'x' && clickVector.x > 0 ||
           clickFace == 'y' && clickVector.y < 0 ||
           clickFace == 'z' && clickVector.z < 0)
          direction *= -1;

        pushMove(cube, clickVector.clone(), rotateAxis, direction);
        startNextMove();
        enableCameraControl();
      } else {
        // too small a drag — ignore
      }
    }
  };

  var onCubeMouseOut = function(e, cube) {
    lastCube = cube;
  }

  element.on('mouseup', function(e) {
    if(!isMouseOverCube(e.clientX, e.clientY)) {
      if(lastCube)
        onCubeMouseUp(e, lastCube);
    }
  });

  /*** Build 27 cubes (with gen-art variables) ***/
  // scaleFactor so the cube fills roughly ~70% of the smaller screen dimension
  var scaleFactor = Math.min(width, height) / 400; // tweak divisor to taste
  var baseCubeSize = 3 * scaleFactor,               // the "unit" cube size
      spacing = 0.5 * scaleFactor;

  // GEN-ART: for generative appearance
  var outerElongation = 2.6;       // multiplier for outer-most cubelets on the axis they are outer on
  var topElongation   = 1.8;       // multiplier for cubes on the top-most face (positive Y)
  var thicknessMin    = 0.7;       // min random thickness multiplier
  var thicknessMax    = 1.3;       // max random thickness multiplier
  var enableRandomThickness = true; // randomize thickness per cubelet
  var elongateSides = true;        // allow sideways elongation on outer sides

  var cubeSize = baseCubeSize,     // used later for drag threshold etc
      increment = cubeSize + spacing,
      maxExtent = (cubeSize * dimensions + spacing * (dimensions - 1)) / 2, 
      allCubes = [];

  // -------- Texture loading (safe & efficient) --------
  var textureLoader = new THREE.TextureLoader();
  var texturePaths = [
    // 'assets/png/1.png',
    // 'assets/png/2.png',
    // 'assets/png/3.png',
    // 'assets/png/4.png',
    // 'assets/png/5.png',
    // 'assets/png/6.png'
    'assets/png/svgtopng_2/OWLS-10.png',
    'assets/png/svgtopng_2/OWLS-11.png',
    'assets/png/svgtopng_2/OWLS-12.png',
    'assets/png/svgtopng_2/OWLS-16.png',
    'assets/png/svgtopng_2/OWLS-14.png',
    'assets/png/svgtopng_2/OWLS-15.png',
  ];

  // fallback colors for faces if textures fail
  var fallbackColours = [0xC41E3A, 0x009E60, 0x0051BA, 0xFF5800, 0xFFD500, 0xFFFFFF];

  var loaded = 0;
  var textures = new Array(6);

  function onAllTexturesReady() {
    // Build per-face materials AFTER textures are ready (or fallback)
    var faceMaterials = textures.map(function(tex, i) {
      if (tex) {
        // safer defaults for NPOT / legacy GL
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        return new THREE.MeshLambertMaterial({ map: tex });
      } else {
        return new THREE.MeshLambertMaterial({ color: fallbackColours[i] });
      }
    });

    // Legacy per-face container
    var cubeMaterials = new THREE.MeshFaceMaterial(faceMaterials);

    // Build cubelets — keep your structure: newCube(x,y,z,cubeMaterials)
    var positionOffset = (dimensions - 1) / 2;
    for(var i = 0; i < dimensions; i ++) {
      for(var j = 0; j < dimensions; j ++) {
        for(var k = 0; k < dimensions; k ++) {

          var x = (i - positionOffset) * increment,
              y = (j - positionOffset) * increment,
              z = (k - positionOffset) * increment;

          newCube(x, y, z, cubeMaterials, i, j, k);
        }
      }
    }
  }

  // Load textures, but ensure we always call onAllTexturesReady once all attempts complete
  texturePaths.forEach(function(path, index) {
    textureLoader.load(
      path,
      function(tex) {
        textures[index] = tex;
        loaded++;
        if (loaded === texturePaths.length) onAllTexturesReady();
      },
      undefined,
      function() {
        console.warn('Failed to load texture:', path, '— using color fallback.');
        textures[index] = null;
        loaded++;
        if (loaded === texturePaths.length) onAllTexturesReady();
      }
    );
  });

  /**
   * newCube
   * x,y,z - cube center position
   * cubeMaterials - MeshFaceMaterial (per-face)
   * i,j,k - integer indices (0..dimensions-1) used to decide outer-ness & stretches
   *
   * Important: we keep the existing function signature and behaviour; only add optional
   * generative geometry sizing for outer / top / random thickness.
   */
  function newCube(x, y, z, cubeMaterials, iIndex, jIndex, kIndex) {
    // Determine if this cubelet is on an outer face on each axis
    var posOffset = (dimensions - 1) / 2;
    var ix = (typeof iIndex !== 'undefined') ? iIndex : Math.round((x / increment) + posOffset);
    var jy = (typeof jIndex !== 'undefined') ? jIndex : Math.round((y / increment) + posOffset);
    var kz = (typeof kIndex !== 'undefined') ? kIndex : Math.round((z / increment) + posOffset);

    var isOuterX = (ix === 0 || ix === dimensions - 1);
    var isOuterY = (jy === 0 || jy === dimensions - 1);
    var isOuterZ = (kz === 0 || kz === dimensions - 1);

    // base extents for this cubelet
    var sx = cubeSize, sy = cubeSize, sz = cubeSize;

    // apply outer elongation along the axis that is outer:
    if (elongateSides) {
      if (isOuterX) sx *= outerElongation;
      if (isOuterZ) sz *= outerElongation;
    }

    // apply top elongation (positive Y is "top" if jIndex === dimensions-1)
    if (isOuterY && jy === dimensions - 1) {
      sy *= topElongation;
    }

    // random thickness variation (keeps cublets varied)
    if (enableRandomThickness) {
      var t = thicknessMin + Math.random() * (thicknessMax - thicknessMin);
      // apply t to one axis to create thin/thick effects
      // choose randomly which axis gets thickness variance (helps generative variety)
      var axisChoice = Math.floor(Math.random() * 3);
      if (axisChoice === 0) sx *= t;
      else if (axisChoice === 1) sy *= t;
      else sz *= t;
    }

    // Create geometry using legacy CubeGeometry
    var cubeGeometry = new THREE.CubeGeometry(sx, sy, sz);

    // Optionally pop outer-most faces slightly outward (small cosmetic offset)
    // NOTE: outward offset is applied by translating geometry before creating mesh.
    var outwardPop = 0; // set to >0 to visually separate outer facelets (optional)
    if (outwardPop !== 0 && (isOuterX || isOuterY || isOuterZ)) {
      // compute outward direction vector from cube center sign(x,y,z)
      var dir = new THREE.Vector3(
        x === 0 ? 0 : Math.sign(x),
        y === 0 ? 0 : Math.sign(y),
        z === 0 ? 0 : Math.sign(z)
      );
      var m = new THREE.Matrix4().makeTranslation(dir.x * outwardPop, dir.y * outwardPop, dir.z * outwardPop);
      if (typeof cubeGeometry.applyMatrix === 'function') {
        cubeGeometry.applyMatrix(m);
      } else if (typeof cubeGeometry.applyMatrix4 === 'function') {
        cubeGeometry.applyMatrix4(m);
      }
    }

    var cube = new THREE.Mesh(cubeGeometry, cubeMaterials);
    cube.castShadow = true;

    // position and rubikPosition (used by interaction code)
    cube.position = new THREE.Vector3(x, y, z);
    cube.rubikPosition = cube.position.clone();

    // THREEx.DomEvent handlers may exist in legacy builds; attach if present
    if (typeof cube.on === 'function') {
      cube.on('mousedown', function(e) {
        onCubeMouseDown(e, cube);
      });

      cube.on('mouseup', function(e) {
        onCubeMouseUp(e, cube);
      });

      cube.on('mouseout', function(e) {
        onCubeMouseOut(e, cube);
      });
    }

    scene.add(cube);
    allCubes.push(cube);
  }

  /*** Manage transition states ***/
  var moveEvents = $({});
  var moveQueue = [],
      completedMoveStack = [],
      currentMove;

  var isMoving = false,
      moveAxis, moveN, moveDirection,
      rotationSpeed = 0.2;

  var pivot = new THREE.Object3D(),
      activeGroup = [];

  function nearlyEqual(a, b, d) {
    d = d || 0.001;
    return Math.abs(a - b) <= d;
  }

  function setActiveGroup(axis) {
    if(clickVector) {
      activeGroup = [];

      allCubes.forEach(function(cube) {
        if(nearlyEqual(cube.rubikPosition[axis], clickVector[axis])) {
          activeGroup.push(cube);
        }
      });
    } else {
      // nothing to move
    }
  }

  var pushMove = function(cube, clickVector, axis, direction) {
    moveQueue.push({ cube: cube, vector: clickVector, axis: axis, direction: direction });
  }

  var startNextMove = function() {
    var nextMove = moveQueue.pop();

    if(nextMove) {
      clickVector = nextMove.vector;

      var direction = nextMove.direction || 1,
          axis = nextMove.axis;

      if(clickVector) {

        if(!isMoving) {
          isMoving = true;
          moveAxis = axis;
          moveDirection = direction;

          setActiveGroup(axis);

          pivot.rotation.set(0,0,0);
          pivot.updateMatrixWorld();
          scene.add(pivot);

          activeGroup.forEach(function(e) {
            // attach to pivot using legacy SceneUtils if available
            if (THREE.SceneUtils && typeof THREE.SceneUtils.attach === 'function') {
              THREE.SceneUtils.attach(e, scene, pivot);
            } else {
              pivot.add(e);
            }
          });

          currentMove = nextMove;
        } else {
          // already moving
        }
      } else {
        // nothing to move
      }
    } else {
      moveEvents.trigger('deplete');
    }
  }

  function doMove() {
    if(pivot.rotation[moveAxis] >= Math.PI / 2) {
      pivot.rotation[moveAxis] = Math.PI / 2;
      moveComplete();
    } else if(pivot.rotation[moveAxis] <= Math.PI / -2) {
      pivot.rotation[moveAxis] = Math.PI / -2;
      moveComplete();
    } else {
      pivot.rotation[moveAxis] += (moveDirection * rotationSpeed);
    }
  }

  var moveComplete = function() {
    isMoving = false;
    moveAxis, moveN, moveDirection = undefined;
    clickVector = undefined;

    pivot.updateMatrixWorld();
    scene.remove(pivot);

    activeGroup.forEach(function(cube) {
      cube.updateMatrixWorld();

      // update rubikPosition from pivot's world transform
      cube.rubikPosition = cube.position.clone();
      cube.rubikPosition.applyMatrix4(pivot.matrixWorld);

      // detach using SceneUtils if available
      if (THREE.SceneUtils && typeof THREE.SceneUtils.detach === 'function') {
        THREE.SceneUtils.detach(cube, pivot, scene);
      } else {
        scene.add(cube);
      }
    });

    completedMoveStack.push(currentMove);

    moveEvents.trigger('complete');

    startNextMove();
  }

  function render() {
    // keep camera inverse fresh for legacy Projector code
    updateProjectionInverse();

    if(isMoving) {
      doMove();
    }

    renderer.render(scene, camera);
    requestAnimationFrame(render);
  }

  /*** Util ***/
  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1) + min);
  }

  // Handle resize to keep everything in sync
  function onResize() {
    var w = element.innerWidth(),
        h = element.innerHeight();
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    updateProjectionInverse();
    SCREEN_WIDTH = window.innerWidth;
    SCREEN_HEIGHT = window.innerHeight;
  }
  window.addEventListener('resize', onResize, false);

  //Go!
  render();

  //Public API (unchanged structure)
  return {
    shuffle: function() {
      function randomAxis() {
        return ['x', 'y', 'z'][randomInt(0,2)];
      }

      function randomDirection() {
        var x = randomInt(0,1);
        if(x == 0) x = -1;
        return x;
      }

      function randomCube() {
        var i = randomInt(0, allCubes.length - 1);
        return allCubes[i];
      }

      var nMoves = randomInt(10, 40);
      for(var i = 0; i < nMoves; i ++) {
        var cube = randomCube();
        pushMove(cube, cube.position.clone(), randomAxis(), randomDirection());
      }

      startNextMove();
    },

    solve: function() {
      if(!isMoving) {
        completedMoveStack.forEach(function(move) {
          pushMove(move.cube, move.vector, move.axis, move.direction * -1);
        });

        completedMoveStack = [];

        moveEvents.one('deplete', function() {
          completedMoveStack = [];
        });

        startNextMove();
      }
    },

    undo: function() {
      if(!isMoving) {
        var lastMove = completedMoveStack.pop();
        if(lastMove) {
          var stackToRestore = completedMoveStack.slice(0);
          pushMove(lastMove.cube, lastMove.vector, lastMove.axis, lastMove.direction * -1);

          moveEvents.one('complete', function() {
            completedMoveStack = stackToRestore;
          });

          startNextMove();
        }
      }
    }
  }
}
