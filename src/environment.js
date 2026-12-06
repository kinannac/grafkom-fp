import * as THREE from 'three';
import {
  canvasTexture,
  getSoilTextures,
  getGrassTextures,
  getPathTextures,
  getMulchTextures,
  getSignTexture,
  getPlasticRoofTexture,
} from './textures.js';
import { VARIETIES } from './data.js';

// ---------- Procedural Atmospheric Sky Dome ----------
export function createSkyDome() {
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0, 1, -0.3).normalize() },
    uZenithColor: { value: new THREE.Color(0x3a82c4) },
    uHorizonColor: { value: new THREE.Color(0xc5e4f3) },
    uSunColor: { value: new THREE.Color(0xfff4d6) },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.55));

        // Sun glow & disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.35;
        col += uSunColor * pow(sunDot, 220.0) * 1.1;

        // Soft drifting clouds above horizon
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv);
          float cloudMask = smoothstep(0.48, 0.78, c) * smoothstep(0.03, 0.22, dir.y);
          vec3 cloudCol = mix(vec3(0.96, 0.98, 1.0), uSunColor, 0.22 + 0.3 * pow(sunDot, 3.0));
          col = mix(col, cloudCol, cloudMask * 0.58);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(145, 32, 20), mat);
  return { dome, uniforms };
}

// ---------- Helper: Cylindrical Beam between two points ----------
function makeBeam(p1, p2, radius, mat) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

// ---------- Exterior Foliage (Trees & Bushes) ----------
function addExteriorLandscape(scene) {
  const grassTex = getGrassTextures();
  const extGrass = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.MeshStandardMaterial({ map: grassTex.map, roughness: 0.96 })
  );
  extGrass.rotation.x = -Math.PI / 2;
  extGrass.position.set(0, -0.02, -20);
  extGrass.receiveShadow = true;
  scene.add(extGrass);

  // Stylized organic trees surrounding the farm
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c432d, roughness: 0.92 });
  const foliageMats = [
    new THREE.MeshStandardMaterial({ color: 0x3b6e2d, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x4c8236, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x2f5924, roughness: 0.88 }),
  ];

  const treeCoords = [
    [-19, -5], [-22, -16], [-18, -28], [-23, -38], [-16, -48],
    [19, -4], [21, -15], [18, -26], [24, -36], [17, -47],
    [-11, -50], [0, -52], [11, -50], [-28, 6], [27, 7],
  ];

  treeCoords.forEach(([tx, tz], i) => {
    const g = new THREE.Group();
    const scale = 0.85 + (i % 4) * 0.22;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.6, 8), trunkMat);
    trunk.position.y = 1.3;
    trunk.castShadow = true;
    g.add(trunk);

    const mat = foliageMats[i % foliageMats.length];
    const blobs = [
      [0, 3.2, 0, 1.5],
      [-0.8, 2.7, 0.5, 1.05],
      [0.85, 2.8, -0.4, 1.1],
      [0.1, 2.9, 0.8, 0.95],
    ];
    for (const [bx, by, bz, br] of blobs) {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 1), mat);
      crown.position.set(bx, by, bz);
      crown.castShadow = true;
      g.add(crown);
    }

    g.position.set(tx, 0, tz);
    g.scale.setScalar(scale);
    scene.add(g);
  });
}

// ---------- Variety Row Marker Sign ----------
function makeRowMarker(varietyName, accentColor) {
  const tex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#fcfcf7';
    g.fillRect(0, 0, w, h);
    g.fillStyle = accentColor;
    g.fillRect(0, 0, w, 18);
    g.strokeStyle = '#2d4a2b';
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#1b3319';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 34px system-ui, sans-serif';
    g.fillText(varietyName, w / 2, h / 2 + 8);
  });

  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x8d9aa0, metalness: 0.7, roughness: 0.35 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 8), postMat);
  post.position.y = 0.425;
  group.add(post);

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.28, 0.02),
    [
      postMat, postMat, postMat, postMat,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }),
      postMat,
    ]
  );
  plate.position.set(0, 0.86, 0);
  plate.rotation.x = -0.25;
  plate.castShadow = true;
  group.add(plate);
  return group;
}

// ---------- Complete Greenhouse & Farm Scene Builder ----------
export function buildGreenhouseEnvironment(scene, rowXs) {
  addExteriorLandscape(scene);

  // Greenhouse floor soil inside structure
  const soilTex = getSoilTextures();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 44),
    new THREE.MeshStandardMaterial({
      map: soilTex.map,
      bumpMap: soilTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.96,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0.002, -20);
  ground.receiveShadow = true;
  scene.add(ground);

  // Paver walkway extending outside entrance (z: -40 .. +9)
  const pathTex = getPathTextures();
  const pathMat = new THREE.MeshStandardMaterial({
    map: pathTex.map,
    bumpMap: pathTex.bumpMap,
    bumpScale: 0.015,
    roughness: 0.88,
  });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 49), pathMat);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.014, -15.5);
  path.receiveShadow = true;
  scene.add(path);

  // Concrete curb edging along walkway
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb7b4aa, roughness: 0.88 });
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 49), concreteMat);
    curb.position.set(side * 1.37, 0.035, -15.5);
    curb.receiveShadow = true;
    curb.castShadow = true;
    scene.add(curb);
  }

  // Greenhouse Dimensions (vertical side walls + gabled roof)
  const W = 11.5;
  const wallH = 2.5;
  const ridgeH = 5.1;
  const L = 40;

  // Translucent polyethylene cladding (side walls + roof slopes, open front entrance)
  const roofTex = getPlasticRoofTexture();
  const plasticMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4fafc,
    map: roofTex,
    transparent: true,
    opacity: 0.24,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Left/right side wall panels & roof slopes (built explicitly so front doorway stays open)
  const slopeLen = Math.hypot(W, ridgeH - wallH);
  const slopeAngle = Math.atan2(ridgeH - wallH, W);

  for (const side of [-1, 1]) {
    // Side vertical wall
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(L, wallH), plasticMat);
    wall.position.set(side * W, wallH / 2, -L / 2);
    wall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(wall);

    // Sloped roof pane
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen, L), plasticMat);
    roof.position.set(side * (W / 2), (wallH + ridgeH) / 2, -L / 2);
    roof.rotation.x = -Math.PI / 2;
    roof.rotation.y = side * slopeAngle;
    scene.add(roof);

    // Perimeter concrete foundation curb
    const baseCurb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, L + 0.24), concreteMat);
    baseCurb.position.set(side * W, 0.11, -L / 2);
    baseCurb.receiveShadow = true;
    baseCurb.castShadow = true;
    scene.add(baseCurb);
  }

  // Back gable wall (z = -L)
  const backShape = new THREE.Shape();
  backShape.moveTo(-W, 0);
  backShape.lineTo(W, 0);
  backShape.lineTo(W, wallH);
  backShape.lineTo(0, ridgeH);
  backShape.lineTo(-W, wallH);
  backShape.closePath();
  const backWall = new THREE.Mesh(new THREE.ShapeGeometry(backShape), plasticMat);
  backWall.position.z = -L;
  scene.add(backWall);

  // Front gable wall with central doorway cutout (doorway width = 3.2m, height = 2.85m)
  const frontShape = new THREE.Shape();
  frontShape.moveTo(-W, 0);
  frontShape.lineTo(-1.6, 0);
  frontShape.lineTo(-1.6, 2.85);
  frontShape.lineTo(1.6, 2.85);
  frontShape.lineTo(1.6, 0);
  frontShape.lineTo(W, 0);
  frontShape.lineTo(W, wallH);
  frontShape.lineTo(0, ridgeH);
  frontShape.lineTo(-W, wallH);
  frontShape.closePath();
  const frontWall = new THREE.Mesh(new THREE.ShapeGeometry(frontShape), plasticMat);
  frontWall.position.z = 0;
  scene.add(frontWall);

  // Front concrete curb flanking doorway
  for (const side of [-1, 1]) {
    const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(W - 1.6, 0.22, 0.24), concreteMat);
    frontCurb.position.set(side * (1.6 + (W - 1.6) / 2), 0.11, 0);
    frontCurb.castShadow = true;
    frontCurb.receiveShadow = true;
    scene.add(frontCurb);
  }

  // Galvanized steel frame ribs & purlins
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd1,
    metalness: 0.78,
    roughness: 0.3,
  });

  for (let z = -L; z <= 0; z += 4) {
    const bl = new THREE.Vector3(-W, 0, z);
    const tl = new THREE.Vector3(-W, wallH, z);
    const pk = new THREE.Vector3(0, ridgeH, z);
    const tr = new THREE.Vector3(W, wallH, z);
    const br = new THREE.Vector3(W, 0, z);

    scene.add(
      makeBeam(bl, tl, 0.045, steelMat),
      makeBeam(tl, pk, 0.045, steelMat),
      makeBeam(pk, tr, 0.045, steelMat),
      makeBeam(tr, br, 0.045, steelMat)
    );
  }

  // Longitudinal purlins & ridge beam
  const purlinPoints = [
    [0, ridgeH],
    [-W, wallH],
    [W, wallH],
    [-W * 0.5, (wallH + ridgeH) / 2],
    [W * 0.5, (wallH + ridgeH) / 2],
  ];
  for (const [px, py] of purlinPoints) {
    scene.add(makeBeam(new THREE.Vector3(px, py, 0), new THREE.Vector3(px, py, -L), 0.032, steelMat));
  }

  // Doorway portal frame
  const doorPostL1 = new THREE.Vector3(-1.6, 0, 0);
  const doorPostL2 = new THREE.Vector3(-1.6, 2.85, 0);
  const doorPostR1 = new THREE.Vector3(1.6, 0, 0);
  const doorPostR2 = new THREE.Vector3(1.6, 2.85, 0);
  scene.add(
    makeBeam(doorPostL1, doorPostL2, 0.055, steelMat),
    makeBeam(doorPostR1, doorPostR2, 0.055, steelMat),
    makeBeam(doorPostL2, doorPostR2, 0.055, steelMat)
  );

  // Flow Farm entrance sign above doorway
  const signTex = getSignTexture();
  const signFrameMat = new THREE.MeshStandardMaterial({ color: 0x204e26, roughness: 0.45, metalness: 0.35 });
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.5, 0.08),
    [
      signFrameMat, signFrameMat, signFrameMat, signFrameMat,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }),
      signFrameMat,
    ]
  );
  signMesh.position.set(0, 3.68, 0.12);
  signMesh.castShadow = true;
  scene.add(signMesh);

  // Raised cultivation beds, plastic mulch, drip irrigation, & overhead trellis cables
  const mulchTex = getMulchTextures();
  const mulchMat = new THREE.MeshStandardMaterial({
    color: 0x222426,
    bumpMap: mulchTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.46,
    metalness: 0.05,
  });
  const bedBorderMat = new THREE.MeshStandardMaterial({ color: 0x69645b, roughness: 0.88 });
  const dripPipeMat = new THREE.MeshStandardMaterial({ color: 0x111417, roughness: 0.42 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x9aa6ad, metalness: 0.85, roughness: 0.25 });

  const colliders = [];

  rowXs.forEach((x, rowIdx) => {
    const v = VARIETIES[rowIdx];

    // Raised bed base frame
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.38, 34.2), bedBorderMat);
    bedFrame.position.set(x, 0.19, -20.5);
    bedFrame.castShadow = true;
    bedFrame.receiveShadow = true;
    scene.add(bedFrame);

    // Mulch top mound
    const mulch = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 34), mulchMat);
    mulch.position.set(x, 0.41, -20.5);
    mulch.receiveShadow = true;
    scene.add(mulch);

    // Dual black PE drip irrigation lines running on top of the mulch
    for (const offset of [-0.24, 0.24]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 33.8, 8), dripPipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x + offset, 0.46, -20.5);
      scene.add(pipe);
    }

    // Overhead dual trellis wires & T-bar end support posts
    scene.add(
      makeBeam(new THREE.Vector3(x, 0.4, -3.2), new THREE.Vector3(x, 2.68, -3.2), 0.03, steelMat),
      makeBeam(new THREE.Vector3(x - 0.24, 2.68, -3.2), new THREE.Vector3(x + 0.24, 2.68, -3.2), 0.024, steelMat),
      makeBeam(new THREE.Vector3(x, 0.4, -37.8), new THREE.Vector3(x, 2.68, -37.8), 0.03, steelMat),
      makeBeam(new THREE.Vector3(x - 0.24, 2.68, -37.8), new THREE.Vector3(x + 0.24, 2.68, -37.8), 0.024, steelMat),
      makeBeam(new THREE.Vector3(x - 0.2, 2.68, -3.2), new THREE.Vector3(x - 0.2, 2.68, -37.8), 0.01, cableMat),
      makeBeam(new THREE.Vector3(x + 0.2, 2.68, -3.2), new THREE.Vector3(x + 0.2, 2.68, -37.8), 0.01, cableMat)
    );

    // Variety nameplate at front end of each bed
    const marker = makeRowMarker(v.name, v.skinDark);
    marker.position.set(x, 0, -2.6);
    scene.add(marker);

    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(x - 0.68, 0, -37.8),
        new THREE.Vector3(x + 0.68, 1.5, -3.2)
      )
    );
  });

  return { colliders };
}
