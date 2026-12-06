import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import {
  getMelonTextures,
  getFleshTextures,
  getLeafTextures,
  getWoodTextures,
} from './textures.js';

// ---------- GLB / Blender Model Loader & Normalizer ----------
const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/gltf/');
gltfLoader.setDRACOLoader(dracoLoader);

const glbCache = new Map();
const rawGlbCache = new Map();

function loadRawGlb(url) {
  if (rawGlbCache.has(url)) return rawGlbCache.get(url);

  const promise = new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => {
        console.warn(`Gagal memuat model GLB (${url}):`, err);
        reject(err);
      }
    );
  });
  rawGlbCache.set(url, promise);
  return promise;
}

function prepareGlbMeshes(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function loadGlbTemplate(url) {
  if (glbCache.has(url)) return glbCache.get(url);

  const promise = loadRawGlb(url).then((scene) => {
    const raw = scene.clone(true);
    raw.updateMatrixWorld(true);

    // Compute bounds from the largest mesh (fruit body) so tall stems don't skew centering
    let bodyBox = null;
    let bestVol = -1;
    raw.traverse((child) => {
      if (child.isMesh) {
        const mb = new THREE.Box3().setFromObject(child);
        const ms = new THREE.Vector3();
        mb.getSize(ms);
        const vol = ms.x * ms.y * ms.z;
        if (vol > bestVol) {
          bestVol = vol;
          bodyBox = mb;
        }
      }
    });

    const box = bodyBox || new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Normalize by horizontal fruit width so a tall stem doesn't shrink the melon
    const horizMax = Math.max(size.x, size.z) || size.y || 1;
    const scale = 1.85 / horizMax;
    const bodyCenterY = center.y;

    raw.position.set(-center.x, -bodyCenterY, -center.z);

    const template = new THREE.Group();
    template.add(raw);
    template.scale.setScalar(scale);
    prepareGlbMeshes(template);

    template.updateMatrixWorld(true);
    const normBox = new THREE.Box3().setFromObject(template);
    const normSize = new THREE.Vector3();
    normBox.getSize(normSize);
    template.userData.scale = scale;
    template.userData.bodyCenterY = bodyCenterY;
    template.userData.centerZ = center.z;
    template.userData.minY = normBox.min.y;
    template.userData.eqRadius = (normSize.x + normSize.z) * 0.25;

    return template;
  });

  glbCache.set(url, promise);
  return promise;
}

function normalizeVerticalGlbHalf(rawObj, refData) {
  const clone = rawObj.clone(true);
  clone.position.set(0, 0, 0);
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = refData?.scale || 1.85 / (Math.max(size.x * 2, size.z) || size.y || 1);
  const bodyCenterY =
    refData?.bodyCenterY ??
    (size.y > Math.max(size.x * 2, size.z) * 1.25 ? box.min.y + Math.max(size.x * 2, size.z) * 0.62 : center.y);
  const centerZ = refData?.centerZ ?? center.z;

  // Keep X unshifted so the Blender cut face at x = 0 stays cleanly at x = 0
  clone.position.set(0, -bodyCenterY, -centerZ);

  const group = new THREE.Group();
  group.add(clone);
  group.scale.setScalar(scale);
  prepareGlbMeshes(group);

  group.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(group);
  group.userData.minY = normBox.min.y;
  return group;
}

// ---------- Variety Shape Profiles ----------
function getMelonShapeProfile(v) {
  if (v.id === 'inthanon') return { yScale: 1.08, ribAmp: 0.024, lobes: 10 };
  if (v.id === 'the-blues') return { yScale: 1.06, ribAmp: 0.02, lobes: 10 };
  if (v.id === 'dalmatian') return { yScale: 1.05, ribAmp: 0.012, lobes: 10 };
  return { yScale: 0.99, ribAmp: 0.006, lobes: 10 }; // honey-globe
}

// ---------- Organic Sculpted Melon Geometry ----------
export function createOrganicMelonGeometry(
  radius = 1,
  wSeg = 72,
  hSeg = 48,
  v = {},
  thetaStart = 0,
  thetaLength = Math.PI,
  phiStart = 0,
  phiLength = Math.PI * 2
) {
  const { yScale, ribAmp, lobes } = getMelonShapeProfile(v);
  const geo = new THREE.SphereGeometry(
    radius,
    wSeg,
    hSeg,
    phiStart,
    phiLength,
    thetaStart,
    thetaLength
  );
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  // Preserve seamless U coordinates when slicing vertically (phiLength < 2*PI)
  if (phiLength < Math.PI * 2 - 1e-4) {
    const uOffset = phiStart / (Math.PI * 2);
    const uScale = phiLength / (Math.PI * 2);
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, uOffset + uv.getX(i) * uScale);
    }
  }

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const rHoriz = Math.sqrt(x * x + z * z);
    const rAll = Math.sqrt(x * x + y * y + z * z) || 1;
    const ny = y / rAll; // 1 at top, -1 at bottom
    const phi = Math.acos(THREE.MathUtils.clamp(ny, -1, 1));
    const theta = Math.atan2(z, x);

    // Subtle longitudinal ribs strongest around equator
    const eqFactor = Math.sin(phi);
    const rib = 1 + ribAmp * Math.cos(lobes * theta) * eqFactor;

    // Slight stem-socket indentation at top & blossom dimple at bottom
    let poleIndent = 1;
    if (ny > 0.92) {
      const t = (ny - 0.92) / 0.08;
      poleIndent -= 0.035 * t * t;
    } else if (ny < -0.9) {
      const t = (-ny - 0.9) / 0.1;
      poleIndent -= 0.045 * t * t;
    }

    const scaleXZ = rib * poleIndent;
    x *= scaleXZ;
    z *= scaleXZ;
    y *= yScale * poleIndent;

    // Preserve radius ratio smoothly near equator
    if (rHoriz > 1e-5) {
      pos.setXYZ(i, x, y, z);
    } else {
      pos.setXYZ(i, x, y, z);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

// ---------- Woody Melon Stem (Peduncle) ----------
export function createMelonStem(scale = 1, includeCrossbar = true) {
  const group = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x5c4c32,
    roughness: 0.88,
    metalness: 0.02,
  });
  const calyxMat = new THREE.MeshStandardMaterial({
    color: 0x4f6132,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  // Slightly curved vertical peduncle
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02 * scale, 0),
    new THREE.Vector3(0.01 * scale, 0.06 * scale, 0.005 * scale),
    new THREE.Vector3(0.028 * scale, 0.14 * scale, 0.015 * scale),
  ]);
  const stalkGeo = new THREE.TubeGeometry(curve, 8, 0.032 * scale, 8, false);
  const stalk = new THREE.Mesh(stalkGeo, stemMat);
  stalk.castShadow = true;
  group.add(stalk);

  // Flared base collar where stem joins rind
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035 * scale, 0.068 * scale, 0.035 * scale, 10),
    calyxMat
  );
  collar.position.y = 0.005 * scale;
  group.add(collar);

  // Dried star-like calyx leaves around collar
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.2;
    const sepal = new THREE.Mesh(
      new THREE.ConeGeometry(0.022 * scale, 0.065 * scale, 4),
      calyxMat
    );
    sepal.position.set(
      Math.cos(angle) * 0.045 * scale,
      0.01 * scale,
      Math.sin(angle) * 0.045 * scale
    );
    sepal.rotation.z = -Math.cos(angle) * 1.15;
    sepal.rotation.x = Math.sin(angle) * 1.15;
    group.add(sepal);
  }

  // T-shaped harvested vine node
  if (includeCrossbar) {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08 * scale, 0.135 * scale, -0.01 * scale),
      new THREE.Vector3(0.028 * scale, 0.142 * scale, 0.015 * scale),
      new THREE.Vector3(0.11 * scale, 0.155 * scale, 0.03 * scale),
    ]);
    const bar = new THREE.Mesh(
      new THREE.TubeGeometry(barCurve, 8, 0.022 * scale, 7, false),
      stemMat
    );
    bar.castShadow = true;
    group.add(bar);
  }

  return group;
}

// ---------- Hanging Greenhouse Melon ----------
export function createHangingMelon(v, radius = 0.22) {
  const group = new THREE.Group();
  const { yScale } = getMelonShapeProfile(v);
  const tex = getMelonTextures(v);

  const skinMat = new THREE.MeshStandardMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: tex.roughnessMap,
    roughness: 0.85,
    metalness: 0.02,
  });

  const geo = createOrganicMelonGeometry(radius, 36, 24, v);
  const body = new THREE.Mesh(geo, skinMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const stem = createMelonStem(radius, false);
  stem.position.y = radius * yScale * 0.95;
  group.add(stem);

  if (v.model) {
    loadGlbTemplate(v.model)
      .then((template) => {
        group.clear();
        const glbInstance = template.clone(true);
        glbInstance.scale.multiplyScalar(radius);
        group.add(glbInstance);
      })
      .catch(() => {});
  }

  return { group, body };
}

// ---------- Sculpted Vertical Cut Face Geometry (YZ Plane at x = 0) ----------
function createVerticalCutFaceGeometry(radius, isRight, v) {
  const { yScale, ribAmp, lobes } = getMelonShapeProfile(v);
  const radialSegs = 28;
  const angularSegs = 72;

  const positions = [];
  const uvs = [];
  const indices = [];

  const dir = isRight ? 1 : -1;

  for (let ir = 0; ir <= radialSegs; ir++) {
    const rNorm = ir / radialSegs;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const uAngle = ia / angularSegs;
      const theta = uAngle * Math.PI * 2;

      const ribScale = 1 + ribAmp * Math.cos(lobes * theta) * Math.abs(Math.cos(theta));
      const r = rNorm * radius * THREE.MathUtils.lerp(1, ribScale, rNorm);
      const y = Math.sin(theta) * r * yScale;
      const z = Math.cos(theta) * r;

      // Elongated vertical carpel seed cavity
      const carpelWave = 0.04 * Math.cos(theta * 2);
      const cavLim = 0.36 + carpelWave;
      let x = 0;
      if (rNorm < cavLim) {
        const t = 1 - rNorm / cavLim;
        x = dir * 0.18 * radius * Math.pow(t, 1.35);
      } else if (rNorm < 0.88) {
        x = dir * 0.004 * radius * Math.sin((rNorm - cavLim) * 18);
      }

      positions.push(x, y, z);
      uvs.push(0.5 + Math.cos(theta) * rNorm * 0.5, 0.5 + Math.sin(theta) * rNorm * 0.5);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = (ir + 1) * stride + (ia + 1);
      const d = ir * stride + (ia + 1);

      if (isRight) {
        indices.push(a, c, b, a, d, c);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Realistic Teardrop Melon Seed Geometry ----------
function createSeedGeometry() {
  const pts = [
    new THREE.Vector2(0.0, -0.052),
    new THREE.Vector2(0.016, -0.036),
    new THREE.Vector2(0.025, -0.008),
    new THREE.Vector2(0.021, 0.024),
    new THREE.Vector2(0.01, 0.048),
    new THREE.Vector2(0.0, 0.058),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.scale(1, 1, 0.42);
  geo.computeVertexNormals();
  return geo;
}

const sharedSeedGeo = createSeedGeometry();

function addVerticalCutInterior(g, radius, isRight, v, fleshMat, seedMat) {
  const { yScale } = getMelonShapeProfile(v);
  const cutFace = new THREE.Mesh(createVerticalCutFaceGeometry(radius, isRight, v), fleshMat);
  cutFace.receiveShadow = true;
  g.add(cutFace);

  // Place creamy teardrop seeds along vertical central placenta cavity
  const dir = isRight ? 1 : -1;
  for (let row = -3; row <= 3; row++) {
    for (const sideZ of [-1, 1]) {
      const y = row * 0.095 * radius * yScale;
      const z = sideZ * (0.08 + (3 - Math.abs(row)) * 0.032) * radius;
      const rNorm = Math.sqrt((y / (radius * yScale)) ** 2 + (z / radius) ** 2);
      const cavityDepth = dir * 0.14 * radius * Math.pow(Math.max(0, 1 - rNorm / 0.38), 1.25);

      const seed = new THREE.Mesh(sharedSeedGeo, seedMat);
      seed.position.set(cavityDepth + (isRight ? -0.012 : 0.012), y, z);
      seed.rotation.set(sideZ * 0.65, isRight ? -Math.PI / 2 : Math.PI / 2, 0.25);
      seed.scale.setScalar((0.85 + (Math.abs(row) % 2) * 0.14) * radius);
      g.add(seed);
    }
  }
}

function cloneWithClipPlane(template, plane) {
  const clone = template.clone(true);
  clone.traverse((child) => {
    if (child.isMesh && child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const clonedMats = mats.map((m) => {
        const cm = m.clone();
        cm.clippingPlanes = [plane];
        cm.clipShadows = true;
        cm.side = THREE.DoubleSide;
        return cm;
      });
      child.material = Array.isArray(child.material) ? clonedMats : clonedMats[0];
    }
  });
  return clone;
}

function makeRealisticHalf(isRight, v, skinMat, fleshMat, seedMat) {
  const g = new THREE.Group();
  const { yScale } = getMelonShapeProfile(v);
  const phiStart = isRight ? Math.PI / 2 : -Math.PI / 2;

  const skin = new THREE.Mesh(
    createOrganicMelonGeometry(1, 36, 48, v, 0, Math.PI, phiStart, Math.PI),
    skinMat
  );
  skin.castShadow = true;
  skin.receiveShadow = true;
  g.add(skin);

  if (isRight) {
    const stem = createMelonStem(1, true);
    stem.position.y = yScale * 0.96;
    g.add(stem);
  }

  addVerticalCutInterior(g, 0.995, isRight, v, fleshMat, seedMat);
  return g;
}

export function createDetailMelon(v, onModelReady) {
  const root = new THREE.Group();
  const { yScale } = getMelonShapeProfile(v);
  const skinTex = getMelonTextures(v);
  const fleshTex = getFleshTextures(v);

  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex.map,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.025,
    roughnessMap: skinTex.roughnessMap,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const fleshMat = new THREE.MeshPhysicalMaterial({
    map: fleshTex.map,
    bumpMap: fleshTex.bumpMap,
    bumpScale: 0.014,
    roughnessMap: fleshTex.roughnessMap,
    roughness: 0.75,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
    side: THREE.DoubleSide,
  });

  const seedMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6cda0,
    roughness: 0.28,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
  });

  const wholeMesh = new THREE.Group();
  const wholeBody = new THREE.Mesh(createOrganicMelonGeometry(1, 72, 48, v), skinMat);
  wholeBody.castShadow = true;
  wholeBody.receiveShadow = true;
  wholeMesh.add(wholeBody);

  const wholeStem = createMelonStem(1, true);
  wholeStem.position.y = yScale * 0.96;
  wholeMesh.add(wholeStem);

  const halfRight = makeRealisticHalf(true, v, skinMat, fleshMat, seedMat);
  const halfLeft = makeRealisticHalf(false, v, skinMat, fleshMat, seedMat);
  halfRight.visible = false;
  halfLeft.visible = false;

  root.add(wholeMesh, halfRight, halfLeft);
  const bottomY = -yScale * 0.955;

  if (v.model) {
    loadGlbTemplate(v.model)
      .then(async (template) => {
        if (!root.parent) return;

        const glbWhole = template.clone(true);
        const refData = {
          scale: template.userData.scale,
          bodyCenterY: template.userData.bodyCenterY,
          centerZ: template.userData.centerZ,
        };
        let glbRight = null;
        let glbLeft = null;
        let rightClipPlane = null;
        let leftClipPlane = null;
        let botY = template.userData.minY ?? bottomY;

        // Option 1: Separate right & left vertical cut GLB files
        if (v.modelRight && v.modelLeft) {
          try {
            const [rawRight, rawLeft] = await Promise.all([
              loadRawGlb(v.modelRight),
              loadRawGlb(v.modelLeft),
            ]);
            glbRight = normalizeVerticalGlbHalf(rawRight, refData);
            glbLeft = normalizeVerticalGlbHalf(rawLeft, refData);
            botY = Math.min(
              glbRight.userData.minY ?? botY,
              glbLeft.userData.minY ?? botY
            );
          } catch {
            glbRight = null;
            glbLeft = null;
          }
        }

        // Option 2: Single cut GLB containing Half_A (+X) & Half_B (-X)
        if (!glbRight && !glbLeft && v.modelCut) {
          try {
            const cutScene = await loadRawGlb(v.modelCut);
            if (cutScene.children.length >= 2) {
              const sortedByX = [...cutScene.children].sort((a, b) => {
                const ca = new THREE.Box3().setFromObject(a).getCenter(new THREE.Vector3()).x;
                const cb = new THREE.Box3().setFromObject(b).getCenter(new THREE.Vector3()).x;
                return cb - ca; // largest +X first -> right half
              });
              glbRight = normalizeVerticalGlbHalf(sortedByX[0], refData);
              glbLeft = normalizeVerticalGlbHalf(sortedByX[1], refData);
              botY = Math.min(
                glbRight.userData.minY ?? botY,
                glbLeft.userData.minY ?? botY
              );
            }
          } catch {
            glbRight = null;
            glbLeft = null;
          }
        }

        // Fallback: vertical clipping at x = 0 with procedural flesh/seed cap
        if (!glbRight) {
          rightClipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
          const eqR = (template.userData.eqRadius || 0.95) * 0.97;
          glbRight = new THREE.Group();
          glbRight.add(cloneWithClipPlane(template, rightClipPlane));
          addVerticalCutInterior(glbRight, eqR, true, v, fleshMat, seedMat);
        }
        if (!glbLeft) {
          leftClipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
          const eqR = (template.userData.eqRadius || 0.95) * 0.97;
          glbLeft = new THREE.Group();
          glbLeft.add(cloneWithClipPlane(template, leftClipPlane));
          addVerticalCutInterior(glbLeft, eqR, false, v, fleshMat, seedMat);
        }

        if (!root.parent) return;
        root.clear();
        glbRight.visible = false;
        glbLeft.visible = false;
        root.add(glbWhole, glbRight, glbLeft);

        if (onModelReady) {
          onModelReady({
            wholeMesh: glbWhole,
            halfRight: glbRight,
            halfLeft: glbLeft,
            bottomY: botY,
            rightClipPlane,
            leftClipPlane,
          });
        }
      })
      .catch(() => {});
  }

  return { root, wholeMesh, halfRight, halfLeft, bottomY };
}

// ---------- Realistic Chef's Knife ----------
export function createChefKnife() {
  const knife = new THREE.Group();

  // Blade profile (pointing -Z, edge facing -Y or horizontal slice)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.02);
  bladeShape.lineTo(1.85, 0.025);
  bladeShape.quadraticCurveTo(2.15, 0.015, 2.35, -0.05); // pointed tip
  bladeShape.quadraticCurveTo(1.75, -0.22, 0.05, -0.2); // curved belly
  bladeShape.lineTo(0, -0.18);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.012);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe4e9ee,
    metalness: 0.94,
    roughness: 0.16,
  });
  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.castShadow = true;
  knife.add(blade);

  // Bolster
  const bolster = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.16, 0.075),
    steelMat
  );
  bolster.position.set(-0.04, -0.03, 0);
  knife.add(bolster);

  // Ergonomic wooden handle
  const handleShape = new THREE.Shape();
  handleShape.moveTo(-0.08, 0.03);
  handleShape.quadraticCurveTo(-0.55, 0.05, -0.95, 0.02);
  handleShape.quadraticCurveTo(-1.05, -0.04, -0.98, -0.12);
  handleShape.quadraticCurveTo(-0.55, -0.1, -0.08, -0.09);
  handleShape.closePath();

  const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  handleGeo.translate(0, 0, -0.04);

  const woodHandleMat = new THREE.MeshStandardMaterial({
    color: 0x3b2316,
    roughness: 0.45,
    metalness: 0.05,
  });
  const handle = new THREE.Mesh(handleGeo, woodHandleMat);
  handle.castShadow = true;
  knife.add(handle);

  // Brass rivets on handle
  const rivetMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.85,
    roughness: 0.25,
  });
  for (const rx of [-0.26, -0.54, -0.8]) {
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.118, 10), rivetMat);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(rx, -0.035, 0);
    knife.add(rivet);
  }

  // Orient vertically in YZ plane (x = 0): tip pointing -Z, handle toward +Z, sharp edge down (-Y)
  knife.rotation.order = 'YXZ';
  knife.rotation.set(0, Math.PI / 2, 0);
  return knife;
}

// ---------- Wooden Cutting Board Pedestal ----------
export function createCuttingBoard() {
  const { map, bumpMap } = getWoodTextures();
  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.012,
    roughness: 0.58,
    metalness: 0.02,
  });

  const w = 3.8;
  const d = 2.6;
  const r = 0.22;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -d / 2);
  shape.lineTo(w / 2 - r, -d / 2);
  shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  shape.lineTo(w / 2, d / 2 - r);
  shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  shape.lineTo(-w / 2 + r, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  shape.lineTo(-w / 2, -d / 2 + r);
  shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);

  // Normalize UVs to [0..1] for clean wood grain mapping
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getZ(i) + d / 2) / d);
  }

  const board = new THREE.Mesh(geo, mat);
  board.receiveShadow = true;
  board.castShadow = true;
  return board;
}

// ---------- Realistic 3D Cupped Melon Leaf Geometry ----------
function createCuppedLeafGeometry() {
  const rings = 5;
  const segs = 36;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= rings; ir++) {
    const rFrac = ir / rings;
    for (let ia = 0; ia <= segs; ia++) {
      const t = (ia / segs) * Math.PI * 2;
      // Palmate 5-lobed melon leaf silhouette
      const lobe = 1 + 0.3 * Math.cos(5 * t) + 0.08 * Math.cos(10 * t);
      const maxR = 0.19 * lobe;
      const rad = rFrac * maxR;
      const px = Math.cos(t) * rad + 0.16 * (1 - 0.15 * (1 - rFrac));
      const py = Math.sin(t) * rad;
      // Natural 3D droop toward tip and slight upward cupping at edges
      const droop = -0.055 * Math.pow(rFrac, 1.8) * (0.4 + 0.6 * Math.max(0, Math.cos(t)));
      const cup = 0.025 * Math.pow(rFrac, 1.4) * Math.abs(Math.sin(t));

      positions.push(px, py, droop + cup);
      uvs.push(
        THREE.MathUtils.clamp((px + 0.06) / 0.44, 0, 1),
        THREE.MathUtils.clamp((py + 0.24) / 0.48, 0, 1)
      );
    }
  }

  const stride = segs + 1;
  for (let ir = 0; ir < rings; ir++) {
    for (let ia = 0; ia < segs; ia++) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = (ir + 1) * stride + (ia + 1);
      const d = ir * stride + (ia + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const sharedLeafGeo = createCuppedLeafGeometry();
const sharedPetioleGeo = new THREE.CylinderGeometry(0.004, 0.006, 0.11, 5);
sharedPetioleGeo.rotateZ(Math.PI / 2);
sharedPetioleGeo.translate(0.055, 0, 0);

const sharedFlowerPetalGeo = new THREE.CircleGeometry(0.022, 6);
const sharedFlowerMat = new THREE.MeshStandardMaterial({
  color: 0xf4c430,
  roughness: 0.65,
  side: THREE.DoubleSide,
});
const sharedStemMat = new THREE.MeshStandardMaterial({ color: 0x457d2b, roughness: 0.78 });
const sharedTwineMat = new THREE.MeshStandardMaterial({ color: 0xe6e4d8, roughness: 0.9 });

let sharedLeafMat = null;
function getLeafMaterial() {
  if (!sharedLeafMat) {
    const { map, bumpMap } = getLeafTextures();
    sharedLeafMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.008,
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
  }
  return sharedLeafMat;
}

// ---------- Geometry Merger for Fast Instanced Lush Foliage ----------
function mergeIndexedGeometries(geos) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const count = pos.count;

    positions.set(pos.array, vOffset * 3);
    if (norm) normals.set(norm.array, vOffset * 3);
    if (uv) uvs.set(uv.array, vOffset * 2);

    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[iOffset + i] = idxArr[i] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }
    vOffset += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function createVineTemplate(seed = 1) {
  const stemParts = [];
  const leafParts = [];
  const flowerParts = [];

  // Main climbing vine winding around the trellis twine
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const y = 0.43 + t * 2.22;
    const angle = t * Math.PI * 5.5 + seed * 1.7;
    const rad = 0.022;
    pts.push(new THREE.Vector3(Math.cos(angle) * rad, y, Math.sin(angle) * rad));
  }
  stemParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.013, 6, false));

  const dummy = new THREE.Object3D();

  // Dense, neatly pruned canopy nodes from mulch surface up to trellis wire
  let step = 0;
  for (let y = 0.49; y <= 2.52; y += 0.095) {
    step++;
    const yaw = step * 2.38 + seed * 1.1;
    const heightNorm = (y - 0.49) / 2.03;

    // Petiole
    const pet = sharedPetioleGeo.clone();
    dummy.position.set(0, y, 0);
    dummy.rotation.set(0, yaw, 0.25);
    dummy.scale.set(0.95, 1, 1);
    dummy.updateMatrix();
    pet.applyMatrix4(dummy.matrix);
    stemParts.push(pet);

    // 3D veined leaf (broader in mid/lower canopy, compact near top)
    const leaf = sharedLeafGeo.clone();
    const leafScale = (0.98 - heightNorm * 0.24) * (0.88 + ((step * 37 + seed) % 7) * 0.035);
    const localLeaf = new THREE.Matrix4();
    const qLeaf = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.22 + ((step + seed) % 3) * 0.1, 0, -0.38 - heightNorm * 0.1)
    );
    localLeaf.compose(
      new THREE.Vector3(0.095, 0.02, 0),
      qLeaf,
      new THREE.Vector3(leafScale, leafScale, leafScale)
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    leaf.applyMatrix4(localLeaf);
    leaf.applyMatrix4(dummy.matrix);
    leafParts.push(leaf);

    // Coiling tendril every 4th node
    if (step % 4 === 0) {
      const tPts = [];
      for (let k = 0; k <= 8; k++) {
        const kt = k / 8;
        const ka = kt * Math.PI * 4;
        const kr = 0.014 * (1 - kt * 0.4);
        tPts.push(new THREE.Vector3(0.05 + kt * 0.09, 0.01 + Math.sin(ka) * kr, Math.cos(ka) * kr));
      }
      const tendril = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tPts), 10, 0.003, 4, false);
      tendril.applyMatrix4(dummy.matrix);
      stemParts.push(tendril);
    }

    // Small yellow melon blossom every 5th node
    if (step % 5 === 2) {
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const petal = sharedFlowerPetalGeo.clone();
        const mPetal = new THREE.Matrix4();
        mPetal.compose(
          new THREE.Vector3(0.065 + Math.cos(pa) * 0.015, 0.01, 0.03 + Math.sin(pa) * 0.015),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.35, 0, pa)),
          new THREE.Vector3(1, 1, 1)
        );
        petal.applyMatrix4(mPetal);
        petal.applyMatrix4(dummy.matrix);
        flowerParts.push(petal);
      }
    }
  }

  return {
    stemGeo: mergeIndexedGeometries(stemParts),
    leafGeo: mergeIndexedGeometries(leafParts),
    flowerGeo: flowerParts.length ? mergeIndexedGeometries(flowerParts) : null,
  };
}

const sharedTwineGeo = new THREE.CylinderGeometry(0.004, 0.004, 2.25, 5);
sharedTwineGeo.translate(0, 1.55, 0);

// ---------- Instanced Dense & Orderly Greenhouse Vines ----------
export function buildDenseVines(scene, placements) {
  const leafMat = getLeafMaterial();
  const variantCount = 6;
  const buckets = Array.from({ length: variantCount }, () => []);

  placements.forEach((p, idx) => {
    buckets[idx % variantCount].push(p);
  });

  // Single instanced mesh for all vertical trellis twines
  const twineInst = new THREE.InstancedMesh(sharedTwineGeo, sharedTwineMat, placements.length);
  const dummy = new THREE.Object3D();
  placements.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    twineInst.setMatrixAt(i, dummy.matrix);
  });
  twineInst.instanceMatrix.needsUpdate = true;
  twineInst.frustumCulled = false;
  scene.add(twineInst);

  buckets.forEach((list, vIdx) => {
    if (list.length === 0) return;
    const tpl = createVineTemplate(vIdx * 7 + 3);

    const stemInst = new THREE.InstancedMesh(tpl.stemGeo, sharedStemMat, list.length);
    const leafInst = new THREE.InstancedMesh(tpl.leafGeo, leafMat, list.length);
    const flowerInst = tpl.flowerGeo
      ? new THREE.InstancedMesh(tpl.flowerGeo, sharedFlowerMat, list.length)
      : null;

    stemInst.castShadow = true;
    stemInst.frustumCulled = false;
    leafInst.castShadow = true;
    leafInst.receiveShadow = true;
    leafInst.frustumCulled = false;
    if (flowerInst) flowerInst.frustumCulled = false;

    list.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, p.yaw ?? 0, 0);
      dummy.scale.set(1, p.scaleY ?? 1, 1);
      dummy.updateMatrix();
      stemInst.setMatrixAt(i, dummy.matrix);
      leafInst.setMatrixAt(i, dummy.matrix);
      if (flowerInst) flowerInst.setMatrixAt(i, dummy.matrix);
    });

    stemInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    scene.add(stemInst, leafInst);
    if (flowerInst) {
      flowerInst.instanceMatrix.needsUpdate = true;
      scene.add(flowerInst);
    }
  });
}

// ---------- Single Climbing Melon Vine (kept for compatibility) ----------
export function makeRealisticVine(seed = 1) {
  const group = new THREE.Group();
  const leafMat = getLeafMaterial();
  const tpl = createVineTemplate(seed);
  const twine = new THREE.Mesh(sharedTwineGeo, sharedTwineMat);
  const stems = new THREE.Mesh(tpl.stemGeo, sharedStemMat);
  const leaves = new THREE.Mesh(tpl.leafGeo, leafMat);
  stems.castShadow = true;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  group.add(twine, stems, leaves);
  if (tpl.flowerGeo) group.add(new THREE.Mesh(tpl.flowerGeo, sharedFlowerMat));
  return group;
}
