import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VARIETIES, BRIX_SCALE, NOMOR_WA } from './data.js';
import {
  createHangingMelon,
  createDetailMelon,
  createChefKnife,
  createCuttingBoard,
  buildDenseVines,
} from './models.js';
import { createSkyDome, buildGreenhouseEnvironment } from './environment.js';

const $ = (id) => document.getElementById(id);
const hint = $('hint');
const prompt = $('prompt');
const crosshair = $('crosshair');
const detailEl = $('detail');
const hudEl = $('lighting');
const btnCut = $('btnCut');
const sliderTime = $('lightTime');

const EYE = 1.6;
const PLAYER_RADIUS = 0.4;
const SPEED = 3.8;

const FEATURES = {
  melonDetail: true,
  cutMelon: true,
};

// ---------- Renderer & Environment Reflections ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.localClippingEnabled = true;
$('app').appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
pmrem.dispose();

// ---------- Scenes & Cameras ----------
const gardenScene = new THREE.Scene();
gardenScene.background = new THREE.Color(0xa8d8ea);
gardenScene.fog = new THREE.FogExp2(0xc4e2ef, 0.0085);
gardenScene.environment = envRT.texture;
gardenScene.environmentIntensity = 0.55;

const detailScene = new THREE.Scene();
detailScene.background = new THREE.Color(0x181e22);
detailScene.environment = envRT.texture;
detailScene.environmentIntensity = 0.85;

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.05, 220);
camera.position.set(0, EYE, 7); // Mulai di luar depan pintu masuk greenhouse

const detailCam = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 50);
detailCam.position.set(0, 1.4, 4.4);

const controls = new PointerLockControls(camera, renderer.domElement);
const orbit = new OrbitControls(detailCam, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.enablePan = false;
orbit.minDistance = 2.2;
orbit.maxDistance = 6.8;
orbit.maxPolarAngle = Math.PI * 0.48;
orbit.target.set(0, 0.1, 0);
orbit.enabled = false;

// ---------- Sky Dome & Lighting ----------
const sky = createSkyDome();
gardenScene.add(sky.dome);

const rigs = [];

function createLights(scene, isDetail = false) {
  const hemi = new THREE.HemisphereLight(0xdff1ff, 0x4f5f3b, isDetail ? 0.65 : 0.85);
  const sun = new THREE.DirectionalLight(0xfff2d6, isDetail ? 1.85 : 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  const extent = isDetail ? 4.5 : 28;
  cam.left = -extent;
  cam.right = extent;
  cam.top = extent;
  cam.bottom = -extent;
  cam.near = 1;
  cam.far = isDetail ? 35 : 120;
  cam.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.015;
  sun.target.position.set(0, 0, isDetail ? 0 : -18);
  scene.add(hemi, sun, sun.target);

  if (isDetail) {
    // Soft cool rim light + warm bounce fill for studio-quality fruit inspection
    const warnasiang = new THREE.Color('#cbe5ff');
    const rim = new THREE.DirectionalLight(warnasiang, 1.15);
    rim.position.set(-4, 4, -5);
    const warnasore = new THREE.Color('#ffdfb8');
    const fill = new THREE.DirectionalLight(warnasore, 0.55);
    fill.position.set(4, 1.5, 3);
    scene.add(rim, fill);
  }

  return { hemi, sun };
}

rigs.push(createLights(gardenScene, false), createLights(detailScene, true));

// t: 0 = pagi (golden hour), 0.5 = siang cerah, 1 = sore hangat
function applyLighting() {
  const t = Number(sliderTime.value);
  const a = Math.PI * t;
  const sinA = Math.sin(a);
  const cosA = Math.cos(a);

  const sunX = -cosA * 26;
  const sunY = 4 + sinA * 26;
  const sunZ = -12;

  // Color shifts smoothly from warm golden morning/evening to bright noon sun
  const warmth = 1 - Math.pow(sinA, 0.7);
  const sunCol = new THREE.Color().setHSL(
    THREE.MathUtils.lerp(0.11, 0.06, warmth),
    THREE.MathUtils.lerp(0.28, 0.78, warmth),
    THREE.MathUtils.lerp(0.92, 0.68, warmth)
  );
  const zenithCol = new THREE.Color().setHSL(
    THREE.MathUtils.lerp(0.58, 0.62, warmth),
    THREE.MathUtils.lerp(0.58, 0.42, warmth),
    THREE.MathUtils.lerp(0.52, 0.28, warmth)
  );
  const horizonCol = new THREE.Color().setHSL(
    THREE.MathUtils.lerp(0.55, 0.08, warmth * 0.85),
    THREE.MathUtils.lerp(0.45, 0.65, warmth),
    THREE.MathUtils.lerp(0.82, 0.68, warmth)
  );

  for (let i = 0; i < rigs.length; i++) {
    const r = rigs[i];
    if (i === 0) {
      r.sun.position.set(sunX, sunY, sunZ);
      r.sun.color.copy(sunCol);
      r.sun.intensity = 1.1 + 1.5 * sinA;
      r.hemi.intensity = 0.55 + 0.45 * sinA;
    } else {
      r.sun.position.set(-cosA * 6, 4 + sinA * 6, 5);
      r.sun.color.copy(sunCol);
      r.sun.intensity = 1.4 + 0.7 * sinA;
    }
  }

  sky.uniforms.uSunDir.value.set(sunX, sunY, sunZ + 12).normalize();
  sky.uniforms.uZenithColor.value.copy(zenithCol);
  sky.uniforms.uHorizonColor.value.copy(horizonCol);
  sky.uniforms.uSunColor.value.copy(sunCol);

  gardenScene.background.copy(horizonCol);
  gardenScene.fog.color.copy(horizonCol);
}
sliderTime.addEventListener('input', applyLighting);

// ---------- Greenhouse Environment & Dense Orderly Melon Rows ----------
const ROW_X = [-7.5, -2.5, 2.5, 7.5];
const VINE_COUNT_PER_ROW = 40;
const VINE_Z = Array.from(
  { length: VINE_COUNT_PER_ROW },
  (_, i) => -3.8 - i * (33.4 / (VINE_COUNT_PER_ROW - 1))
);

const { colliders } = buildGreenhouseEnvironment(gardenScene, ROW_X);

const melonGroups = []; // raycast targets (parent groups so GLB multi-mesh works)
const melonEntries = []; // { group, variety, scale }

const slingMat = new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.9 });
const lateralStemMat = new THREE.MeshStandardMaterial({ color: 0x4b772e, roughness: 0.82 });
const vinePlacements = [];

function addHangingMelonSlot(v, rowIdx, vineX, wireX, melonX, melonY, z, radius, rotY) {
  const { group: melonGroup } = createHangingMelon(v, radius);
  melonGroup.position.set(melonX, melonY, z);
  melonGroup.rotation.y = rotY;

  const stemTopY = melonY + radius * 1.12;
  const pTop = new THREE.Vector3(wireX, 2.68, z);
  const pMelon = new THREE.Vector3(melonX, stemTopY, z);
  const slingDir = new THREE.Vector3().subVectors(pTop, pMelon);
  const sling = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0035, slingDir.length(), 5),
    slingMat
  );
  sling.position.addVectors(pMelon, pTop).multiplyScalar(0.5);
  sling.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), slingDir.normalize());

  const pVine = new THREE.Vector3(vineX, melonY + radius * 1.5, z);
  const branchDir = new THREE.Vector3().subVectors(pMelon, pVine);
  const branch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.009, branchDir.length(), 6),
    lateralStemMat
  );
  branch.position.addVectors(pVine, pMelon).multiplyScalar(0.5);
  branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), branchDir.normalize());

  melonGroup.userData.variety = rowIdx;
  melonGroup.userData.entryIndex = melonGroups.length;

  gardenScene.add(melonGroup, sling, branch);
  melonGroups.push(melonGroup);
  melonEntries.push({ group: melonGroup, variety: rowIdx, scale: 1 });
}

ROW_X.forEach((x, rowIdx) => {
  const v = VARIETIES[rowIdx];

  VINE_Z.forEach((z, i) => {
    // Staggered twin-row aligned neatly over the dual drip pipes & overhead trellis wires
    const side = i % 2 === 0 ? -1 : 1;
    const vineX = x + side * 0.2;
    const wireX = x + side * 0.2;
    const melonX = x + side * 0.34;

    vinePlacements.push({
      x: vineX,
      z,
      yaw: (rowIdx * 1.7 + i * 2.1) % (Math.PI * 2),
      scaleY: 0.96 + ((i + rowIdx) % 3) * 0.03,
    });

    // 1 main melon on every vine (40 per row)
    const melonY = 0.88 + ((i + rowIdx) % 3) * 0.1;
    addHangingMelonSlot(
      v,
      rowIdx,
      vineX,
      wireX,
      melonX,
      melonY,
      z,
      0.22,
      (rowIdx * 1.3 + i * 0.8) % (Math.PI * 2)
    );

    // Additional upper melon on every 3rd vine (+14 per row = 54 melons/row, 216 total)
    if (i % 3 === 0) {
      const upperY = 1.5 + ((i + rowIdx) % 2) * 0.1;
      addHangingMelonSlot(
        v,
        rowIdx,
        vineX,
        wireX,
        x + side * 0.32,
        upperY,
        z + 0.08,
        0.19,
        (rowIdx * 2.1 + i * 1.2) % (Math.PI * 2)
      );
    }
  });
});

buildDenseVines(gardenScene, vinePlacements);

// ---------- Detail Inspection Scene ----------
const dTable = new THREE.Mesh(
  new THREE.CylinderGeometry(5.5, 5.5, 0.2, 64),
  new THREE.MeshStandardMaterial({ color: 0x262c31, roughness: 0.85, metalness: 0.08 })
);
dTable.position.y = -1.32;
dTable.receiveShadow = true;
detailScene.add(dTable);

const cuttingBoard = createCuttingBoard();
cuttingBoard.position.y = -1.2;
detailScene.add(cuttingBoard);

const knife = createChefKnife();
knife.visible = false;
detailScene.add(knife);

let melonRoot = null;
let wholeMesh = null;
let halfRight = null;
let halfLeft = null;
let activeRightClip = null;
let activeLeftClip = null;

function buildDetailMelon(v) {
  if (melonRoot) detailScene.remove(melonRoot);
  activeRightClip = null;
  activeLeftClip = null;
  const built = createDetailMelon(v, (ready) => {
    wholeMesh = ready.wholeMesh;
    halfRight = ready.halfRight;
    halfLeft = ready.halfLeft;
    activeRightClip = ready.rightClipPlane;
    activeLeftClip = ready.leftClipPlane;
    cuttingBoard.position.y = ready.bottomY - 0.15;
    dTable.position.y = cuttingBoard.position.y - 0.13;
    const isSplitState = cutMode === 'splitting' || cutMode === 'split' || cutMode === 'joining';
    setHalves(isSplitState);
  });
  melonRoot = built.root;
  wholeMesh = built.wholeMesh;
  halfRight = built.halfRight;
  halfLeft = built.halfLeft;
  // Snap cutting board top surface flush under melon's bottom pole
  cuttingBoard.position.y = built.bottomY - 0.15;
  dTable.position.y = cuttingBoard.position.y - 0.13;
  detailScene.add(melonRoot);
}

let detailOpen = false;
let cutMode = 'whole'; // whole | cutting | splitting | split | joining
let knifeT = 0;
let sep = 0;
const SPLIT_DIST = 0.68;
const OPEN_ANGLE = 0.42;

function setHalves(show) {
  if (!wholeMesh || !halfRight || !halfLeft) return;
  wholeMesh.visible = !show;
  halfRight.visible = show;
  halfLeft.visible = show;
}

function resetCut() {
  cutMode = 'whole';
  knifeT = 0;
  sep = 0;
  knife.visible = false;
  knife.rotation.z = 0;
  setHalves(false);
  if (halfRight) {
    halfRight.position.set(0, 0, 0);
    halfRight.rotation.set(0, 0, 0);
  }
  if (halfLeft) {
    halfLeft.position.set(0, 0, 0);
    halfLeft.rotation.set(0, 0, 0);
  }
  btnCut.textContent = 'Potong';
}

function brixCategory(min, max) {
  const mid = (min + max) / 2;
  if (mid < 12) return 'Rendah';
  if (mid < 14) return 'Sedang';
  if (mid < 16) return 'Manis';
  return 'Sangat manis';
}

function teksturCategory(min, max) {
  const mid = (min + max) / 2;
  if (mid < 35) return 'Lembut & juicy';
  if (mid < 55) return 'Lembut, agak renyah';
  if (mid < 75) return 'Renyah seimbang';
  return 'Sangat renyah';
}

function linkWA(v) {
  const pesan = `Halo, saya tertarik memesan melon ${v.name} (${v.harga}). Apakah stoknya tersedia?`;
  return `https://wa.me/${NOMOR_WA}?text=${encodeURIComponent(pesan)}`;
}

function fillPanel(v) {
  $('dName').textContent = v.name;
  $('dTraits').innerHTML = [
    ['Warna kulit', v.warnaKulit],
    ['Warna daging', v.warnaDaging],
    ['Bobot per buah', v.bobot],
    ['Harga pasaran', v.harga],
  ]
    .map(([k, val]) => `<tr><th>${k}</th><td>${val}</td></tr>`)
    .join('');
  const [brixMin, brixMax] = v.brix;
  $('dBrixText').textContent = `${brixMin}–${brixMax} °Brix · ${brixCategory(brixMin, brixMax)}`;
  const span = BRIX_SCALE.max - BRIX_SCALE.min;
  const rangeEl = $('dBrixRange');
  rangeEl.style.left = `${((brixMin - BRIX_SCALE.min) / span) * 100}%`;
  rangeEl.style.width = `${((brixMax - brixMin) / span) * 100}%`;

  const [tMin, tMax] = v.tekstur;
  $('dTeksturText').textContent = teksturCategory(tMin, tMax);
  const tRange = $('dTeksturRange');
  tRange.style.left = `${tMin}%`;
  tRange.style.width = `${tMax - tMin}%`;

  $('btnWA').href = linkWA(v);

  $('oName').textContent = v.name;
  $('oHarga').textContent = v.harga;

}

function openDetail(index) {
  const v = VARIETIES[index];
  buildDetailMelon(v);
  resetCut();
  fillPanel(v);
  detailOpen = true;
  controls.unlock();
  orbit.enabled = true;
  orbit.target.set(0, 0.2, 0);
  detailCam.position.set(0, 1.55, 4.9);
  orbit.update();
  detailEl.hidden = false;
  hudEl.hidden = false;
  crosshair.hidden = true;
  prompt.hidden = true;
  hint.hidden = true;
}

function closeDetail() {
  detailOpen = false;
  orbit.enabled = false;
  detailEl.hidden = true;
  if (touchMode) crosshair.hidden = false;
  else controls.lock();
}

$('btnBack').addEventListener('click', closeDetail);
btnCut.addEventListener('click', () => {
  if (!FEATURES.cutMelon) return;
  if (cutMode === 'whole') {
    cutMode = 'cutting';
    knifeT = 0;
    knife.visible = true;
    btnCut.textContent = 'Memotong...';
  } else if (cutMode === 'split') {
    cutMode = 'joining';
    btnCut.textContent = 'Menyatukan...';
  }
});

const _clipNormal = new THREE.Vector3();
const _clipPos = new THREE.Vector3();

function updateDetail(dt) {
  if (cutMode === 'cutting') {
    knifeT = Math.min(knifeT + dt * 0.9, 1);
    const ease = 1 - Math.pow(1 - knifeT, 2);
    // Vertical downward slicing pass along x = 0 plane
    knife.position.set(
      0,
      THREE.MathUtils.lerp(2.45, -0.75, ease),
      THREE.MathUtils.lerp(0.95, 0.15, ease)
    );
    knife.rotation.z = THREE.MathUtils.lerp(-0.24, 0.05, ease);
    if (knifeT >= 1) {
      knife.visible = false;
      cutMode = 'splitting';
      setHalves(true);
    }
  } else if (cutMode === 'splitting') {
    sep = Math.min(sep + dt * 1.0, SPLIT_DIST);
    if (sep >= SPLIT_DIST) {
      cutMode = 'split';
      btnCut.textContent = 'Satukan';
    }
  } else if (cutMode === 'joining') {
    sep = Math.max(sep - dt * 1.0, 0);
    if (sep <= 0) {
      cutMode = 'whole';
      setHalves(false);
      btnCut.textContent = 'Potong';
    }
  }

  if (halfRight && halfLeft) {
    const tNorm = sep / SPLIT_DIST;
    const smooth = tNorm * tNorm * (3 - 2 * tNorm);
    // Split vertically left/right on the cutting board and angle cut faces toward viewer
    halfRight.position.set(smooth * SPLIT_DIST, 0, 0);
    halfRight.rotation.y = smooth * OPEN_ANGLE;
    halfLeft.position.set(-smooth * SPLIT_DIST, 0, 0);
    halfLeft.rotation.y = -smooth * OPEN_ANGLE;

    if (activeRightClip) {
      halfRight.updateMatrixWorld(true);
      _clipNormal.set(1, 0, 0).applyQuaternion(halfRight.quaternion);
      _clipPos.setFromMatrixPosition(halfRight.matrixWorld);
      activeRightClip.setFromNormalAndCoplanarPoint(_clipNormal, _clipPos);
    }
    if (activeLeftClip) {
      halfLeft.updateMatrixWorld(true);
      _clipNormal.set(-1, 0, 0).applyQuaternion(halfLeft.quaternion);
      _clipPos.setFromMatrixPosition(halfLeft.matrixWorld);
      activeLeftClip.setFromNormalAndCoplanarPoint(_clipNormal, _clipPos);
    }
  }
  orbit.update();
}

// ---------- Input & Navigation ----------
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape' && detailOpen) closeDetail();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

controls.addEventListener('lock', () => {
  hint.hidden = true;
  crosshair.hidden = false;
});
controls.addEventListener('unlock', () => {
  if (!detailOpen) {
    hint.hidden = false;
    crosshair.hidden = true;
    prompt.hidden = true;
  }
});

renderer.domElement.addEventListener('click', () => {
  if (touchMode) return;
  if (detailOpen) return;
  if (!controls.isLocked) {
    controls.lock();
    return;
  }
  if (FEATURES.melonDetail && hovered) openDetail(hovered.userData.variety);
});

function canStand(x, z) {
  if (Math.abs(x) > 10.5 || z < -39.0 || z > 9.5) return false;

  // Front greenhouse wall at z = 0: allow passage only through center doorway (|x| <= 1.2)
  if (z >= -0.35 && z <= 0.35 && Math.abs(x) > 1.2) return false;

  for (const b of colliders) {
    if (
      x > b.min.x - PLAYER_RADIUS &&
      x < b.max.x + PLAYER_RADIUS &&
      z > b.min.z - PLAYER_RADIUS &&
      z < b.max.z + PLAYER_RADIUS
    ) {
      return false;
    }
  }
  return true;
}

function updateMovement(dt) {
  if (!controls.isLocked && !touchMode) return;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

  const move = new THREE.Vector3();
  if (controls.isLocked) {
    if (keys.KeyW) move.add(fwd);
    if (keys.KeyS) move.sub(fwd);
    if (keys.KeyD) move.add(right);
    if (keys.KeyA) move.sub(right);
  }
  if (touchMode) {
    move.addScaledVector(fwd, -joy.y);
    move.addScaledVector(right, joy.x);
  }
  if (move.lengthSq() === 0) return;
  const mag = Math.min(1, move.length()); // partial stick push = slower walk
  move.normalize().multiplyScalar(SPEED * dt * mag);

  const p = camera.position;
  if (canStand(p.x + move.x, p.z)) p.x += move.x;
  if (canStand(p.x, p.z + move.z)) p.z += move.z;
  p.y = EYE;
}

// ---------- Melon Raycast & Smooth Hover ----------
const raycaster = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);
let hovered = null;

function updateHover(dt) {
  raycaster.far = 5;
  raycaster.setFromCamera(screenCenter, camera);
  const hit = raycaster.intersectObjects(melonGroups, true)[0];
  let hitGroup = hit ? hit.object : null;
  while (hitGroup && hitGroup.userData.entryIndex === undefined) {
    hitGroup = hitGroup.parent;
  }
  hovered = hitGroup;

  const hoverIdx = hovered ? hovered.userData.entryIndex : -1;
  for (let i = 0; i < melonEntries.length; i++) {
    const entry = melonEntries[i];
    const target = i === hoverIdx ? 1.16 : 1.0;
    entry.scale = THREE.MathUtils.lerp(entry.scale, target, Math.min(1, dt * 12));
    entry.group.scale.setScalar(entry.scale);
  }

  const show = FEATURES.melonDetail && controls.isLocked && !!hovered;
  prompt.hidden = !show;
  if (show) prompt.textContent = `Klik untuk lihat ${VARIETIES[hovered.userData.variety].name}`;
}

// ---------- Touch Controls (floating joystick + drag look + tap to inspect) ----------
let touchMode = false; // switched on by the first real touch, so hybrid laptops still work
const joy = { x: 0, y: 0 }; // -1..1, y negative = pushed up
const JOY_RADIUS = 60;
const JOY_DEADZONE = 0.12;
const LOOK_SENS = 0.0052;
const TAP_MAX_MOVE = 10; // px
const TAP_MAX_MS = 250;

camera.rotation.order = 'YXZ'; // same order PointerLockControls uses

const joyBase = document.createElement('div');
Object.assign(joyBase.style, {
  position: 'fixed',
  width: `${JOY_RADIUS * 2}px`,
  height: `${JOY_RADIUS * 2}px`,
  borderRadius: '50%',
  background: 'rgba(255,255,255,0.10)',
  border: '2px solid rgba(255,255,255,0.40)',
  transform: 'translate(-50%, -50%)',
  opacity: '0',
  transition: 'opacity 0.15s',
  pointerEvents: 'none',
  zIndex: '20',
});
const joyKnob = document.createElement('div');
Object.assign(joyKnob.style, {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '52px',
  height: '52px',
  marginLeft: '-26px',
  marginTop: '-26px',
  borderRadius: '50%',
  background: 'rgba(255,255,255,0.35)',
  border: '2px solid rgba(255,255,255,0.55)',
  pointerEvents: 'none',
});
joyBase.appendChild(joyKnob);
document.body.appendChild(joyBase);

let moveId = null;
let lookId = null;
let joyOrigin = { x: 0, y: 0 };
let lookLast = { x: 0, y: 0 };
let lookMoved = 0;
let lookStartTime = 0;

const _ndc = new THREE.Vector2();
function pickMelonAt(cx, cy) {
  _ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  raycaster.far = 6;
  raycaster.setFromCamera(_ndc, camera);
  const hit = raycaster.intersectObjects(melonGroups, true)[0];
  let g = hit ? hit.object : null;
  while (g && g.userData.entryIndex === undefined) g = g.parent;
  return g;
}

function resetJoystick() {
  moveId = null;
  joy.x = 0;
  joy.y = 0;
  joyKnob.style.transform = 'translate(0px, 0px)';
  joyBase.style.opacity = '0';
}

function findTouch(list, id) {
  for (const t of list) if (t.identifier === id) return t;
  return null;
}

renderer.domElement.addEventListener(
  'touchstart',
  (e) => {
    if (detailOpen) return; // let OrbitControls handle touches in the detail view
    e.preventDefault();
    if (!touchMode) {
      touchMode = true;
      hint.hidden = true;
      crosshair.hidden = false;
    }
    for (const t of e.changedTouches) {
      if (t.clientX < window.innerWidth * 0.5 && moveId === null) {
        moveId = t.identifier;
        joyOrigin = { x: t.clientX, y: t.clientY };
        joyBase.style.left = `${t.clientX}px`;
        joyBase.style.top = `${t.clientY}px`;
        joyKnob.style.transform = 'translate(0px, 0px)';
        joyBase.style.opacity = '1';
      } else if (lookId === null) {
        lookId = t.identifier;
        lookLast = { x: t.clientX, y: t.clientY };
        lookMoved = 0;
        lookStartTime = performance.now();
      }
    }
  },
  { passive: false }
);

window.addEventListener(
  'touchmove',
  (e) => {
    if (detailOpen) return;
    const mt = moveId !== null ? findTouch(e.changedTouches, moveId) : null;
    const lt = lookId !== null ? findTouch(e.changedTouches, lookId) : null;
    if (!mt && !lt) return;
    e.preventDefault();

    if (mt) {
      let dx = mt.clientX - joyOrigin.x;
      let dy = mt.clientY - joyOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > JOY_RADIUS) {
        dx = (dx / len) * JOY_RADIUS;
        dy = (dy / len) * JOY_RADIUS;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / JOY_RADIUS;
      const ny = dy / JOY_RADIUS;
      const mag = Math.hypot(nx, ny);
      if (mag < JOY_DEADZONE) {
        joy.x = 0;
        joy.y = 0;
      } else {
        joy.x = nx;
        joy.y = ny;
      }
    }

    if (lt) {
      const dx = lt.clientX - lookLast.x;
      const dy = lt.clientY - lookLast.y;
      lookLast = { x: lt.clientX, y: lt.clientY };
      lookMoved += Math.hypot(dx, dy);
      camera.rotation.y -= dx * LOOK_SENS;
      camera.rotation.x = THREE.MathUtils.clamp(
        camera.rotation.x - dy * LOOK_SENS,
        -Math.PI / 2 + 0.01,
        Math.PI / 2 - 0.01
      );
    }
  },
  { passive: false }
);

function onTouchEnd(e) {
  if (moveId !== null && findTouch(e.changedTouches, moveId)) resetJoystick();

  const lt = lookId !== null ? findTouch(e.changedTouches, lookId) : null;
  if (lt) {
    lookId = null;
    const isTap =
      e.type === 'touchend' &&
      lookMoved < TAP_MAX_MOVE &&
      performance.now() - lookStartTime < TAP_MAX_MS;
    if (isTap && !detailOpen && FEATURES.melonDetail) {
      const g = pickMelonAt(lt.clientX, lt.clientY);
      if (g) openDetail(g.userData.variety);
    }
  }
}
window.addEventListener('touchend', onTouchEnd);
window.addEventListener('touchcancel', onTouchEnd);

// ---------- Resize & Main Loop ----------
addEventListener('resize', () => {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  detailCam.aspect = aspect;
  detailCam.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  sky.uniforms.uTime.value = elapsed;

  if (detailOpen) {
    updateDetail(dt);
    renderer.render(detailScene, detailCam);
  } else {
    updateMovement(dt);
    updateHover(dt);
    renderer.render(gardenScene, camera);
  }
  requestAnimationFrame(animate);
}

applyLighting();
resetCut();
animate();
