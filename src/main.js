import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VARIETIES, NUTRI_LABELS } from './data.js';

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
const SPEED = 3.5;         

const FEATURES = {
  melonDetail: true, 
  cutMelon: true, 
};

// Render
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('app').appendChild(renderer.domElement);

// Kamera
const gardenScene = new THREE.Scene();
gardenScene.background = new THREE.Color(0xa8d8ea);
gardenScene.fog = new THREE.Fog(0xa8d8ea, 30, 90);

const detailScene = new THREE.Scene();
detailScene.background = new THREE.Color(0x1d2328);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
camera.position.set(0, EYE, 7); // mulai di depan pintu masuk

const detailCam = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 50);
detailCam.position.set(0, 1.2, 4.5);

const controls = new PointerLockControls(camera, renderer.domElement);
const orbit = new OrbitControls(detailCam, renderer.domElement);
orbit.enableDamping = true;
orbit.enablePan = false;
orbit.minDistance = 2;
orbit.maxDistance = 7;
orbit.target.set(0, 0, 0);
orbit.enabled = false;

// ---------- Helper tekstur ----------
function canvasTexture(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

// ---------- Lighting & shading ----------
const rigs = [];

function createLights(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x4a5a3a, 0.9);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -25; cam.right = 25; cam.top = 25; cam.bottom = -25;
  cam.near = 1; cam.far = 120;
  cam.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  sun.target.position.set(0, 0, -15);
  scene.add(hemi, sun, sun.target);
  return { hemi, sun };
}

rigs.push(createLights(gardenScene), createLights(detailScene));

// t: 0 = pagi, 0.5 = siang, 1 = sore
function applyLighting() {
  const t = Number(sliderTime.value);
  const k = 1;
  const a = Math.PI * t;
  for (const r of rigs) {
    r.sun.position.set(-Math.cos(a) * 20, 3 + Math.sin(a) * 22, -10);
    r.sun.color.setHSL(0.09, 0.6, 0.6 + 0.3 * Math.sin(a));
    r.sun.intensity = 2.2 * k * (0.4 + 0.6 * Math.sin(a));
    r.hemi.intensity = 0.9 * k;
  }
  gardenScene.background.setHSL(0.55, 0.5, 0.6 + 0.12 * Math.sin(a) * k * 0.5);
}
sliderTime.addEventListener('input', applyLighting);

// ---------- Greenhouse ----------
const soilTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#6b4f36';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) {
    const v = Math.random();
    g.fillStyle = `rgba(${40 + v * 60 | 0},${30 + v * 40 | 0},${20 + v * 20 | 0},0.5)`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}, 10);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 60),
  new THREE.MeshStandardMaterial({ map: soilTex, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, -15);
ground.receiveShadow = true;
gardenScene.add(ground);

const path = new THREE.Mesh(
  new THREE.PlaneGeometry(2.6, 40),
  new THREE.MeshStandardMaterial({ color: 0xc9b89a, roughness: 0.9 })
);
path.rotation.x = -Math.PI / 2;
path.position.set(0, 0.01, -20);
path.receiveShadow = true;
gardenScene.add(path);

// Atap & dinding plastik (prisma segitiga yang diekstrusi)
const W = 12, H = 4.5, L = 40;
const shape = new THREE.Shape();
shape.moveTo(-W, 0);
shape.lineTo(W, 0);
shape.lineTo(0, H);
shape.closePath();
const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
roofGeo.translate(0, 0, -L); // z: -40 .. 0, pintu masuk di z = 0
const plastic = new THREE.MeshStandardMaterial({
  color: 0xffffff, transparent: true, opacity: 0.25, roughness: 0.15,
  side: THREE.DoubleSide, depthWrite: false,
});
gardenScene.add(new THREE.Mesh(roofGeo, plastic));

// Rangka (rib) greenhouse
const ribMat = new THREE.LineBasicMaterial({ color: 0x2f5d2f });
for (let z = -L; z <= 0; z += 4) {
  const pts = [
    new THREE.Vector3(-W, 0, z),
    new THREE.Vector3(0, H, z),
    new THREE.Vector3(W, 0, z),
  ];
  gardenScene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ribMat));
}

// Papan nama di atas pintu masuk
const signTex = canvasTexture(768, 384, (g, w, h) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b5e20';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 110px system-ui, sans-serif';
  g.fillText('Flow Farm', w / 2, h / 2 - 40);
  g.font = '44px system-ui, sans-serif';
  g.fillStyle = '#555';
  //g.fillText('Pop Up Melon', w / 2, h / 2 + 90);
});
const sign = new THREE.Mesh(
  new THREE.PlaneGeometry(3, 1.5),
  new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
);
sign.position.set(0, 3.3, 0.08);
gardenScene.add(sign);

// Baris tanaman
const ROW_X = [-7.5, -2.5, 2.5, 7.5];
const SLOT_Z = Array.from({ length: 9 }, (_, i) => -4 - i * 3.6);
const colliders = [];
const melons = [];

const bedMat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.9 });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d32, roughness: 0.8, side: THREE.DoubleSide });
const stakeMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.6, roughness: 0.4 });

const leafGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    const r = 0.17 * (1 + 0.28 * Math.cos(5 * t));
    const px = Math.cos(t) * r + 0.17; // geser supaya pangkal ada di origin
    const py = Math.sin(t) * r;
    if (i === 0) s.moveTo(px, py); else s.lineTo(px, py);
  }
  return new THREE.ShapeGeometry(s);
})();

// Satu tanaman
function makeVine() {
  const group = new THREE.Group();

  const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.5, 6), leafMat);
  vine.position.set(0, 1.25, 0);
  group.add(vine);

  for (let y = 0.4; y <= 2.5; y += 0.2 + Math.random() * 0.05) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.scale.setScalar(0.8 + Math.random() * 0.5);
    leaf.rotation.set(-0.9 - Math.random() * 0.4, Math.random() * Math.PI * 2, 0, 'YXZ');
    leaf.position.set(0, y, 0);
    leaf.castShadow = true;
    group.add(leaf);
  }
  return group;
}

const texCache = {};
function getMelonTexture(v) {
  if (texCache[v.id]) return texCache[v.id];
  texCache[v.id] = canvasTexture(512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, v.skin);
    grad.addColorStop(1, v.skinDark);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    if (v.pattern === 'net') {
      g.strokeStyle = 'rgba(110,85,50,0.5)';
      g.lineWidth = 2;
      for (let x = -h; x < w + h; x += 24) {
        g.beginPath();
        g.moveTo(x, 0); g.lineTo(x + h, h);
        g.moveTo(x + h, 0); g.lineTo(x, h);
        g.stroke();
      }
    }
    if (v.pattern === 'spots') {
      for (let i = 0; i < 160; i++) {
        g.fillStyle = `rgba(35,70,35,${0.55 + Math.random() * 0.35})`;
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 3 + Math.random() * 9, 2 + Math.random() * 6, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  return texCache[v.id];
}

const melonMatCache = {};
function getMelonMaterial(v) {
  if (!melonMatCache[v.id]) {
    melonMatCache[v.id] = new THREE.MeshStandardMaterial({ map: getMelonTexture(v), roughness: 0.55 });
  }
  return melonMatCache[v.id];
}

ROW_X.forEach((x, rowIdx) => {
  const v = VARIETIES[rowIdx];

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 34), bedMat);
  bed.position.set(x, 0.25, -20.5);
  bed.castShadow = true;
  bed.receiveShadow = true;
  gardenScene.add(bed);
  colliders.push(new THREE.Box3(
    new THREE.Vector3(x - 0.6, 0, -37.5),
    new THREE.Vector3(x + 0.6, 1, -3.5)
  ));

  SLOT_Z.forEach((z, i) => {
    const side = i % 2 ? 1 : -1;

    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), stakeMat);
    stake.position.set(x, 1.2, z);
    stake.castShadow = true;

    const plant = makeVine();
    plant.position.set(x + side * 0.2, 0, z);

    const melon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 24), getMelonMaterial(v));
    melon.position.set(x - side * 0.3, 0.95, z);
    melon.castShadow = true;
    melon.userData.variety = rowIdx;

    gardenScene.add(stake, plant, melon);
    melons.push(melon);
  });
});

// Detailing
const detailRig = rigs[1];
const dGround = new THREE.Mesh(
  new THREE.CircleGeometry(4, 64),
  new THREE.MeshStandardMaterial({ color: 0x2b3238, roughness: 1 })
);
dGround.rotation.x = -Math.PI / 2;
dGround.position.y = -1.05;
dGround.receiveShadow = true;
detailScene.add(dGround);

const knife = new THREE.Mesh(
  new THREE.BoxGeometry(3.2, 0.02, 0.3),
  new THREE.MeshStandardMaterial({ color: 0xdde3e8, metalness: 0.9, roughness: 0.2 })
);
knife.visible = false;
detailScene.add(knife);

let melonRoot = null, wholeMesh = null, halfTop = null, halfBot = null;

function makeHalf(isTop, skinMat, fleshMat, seedMat) {
  const g = new THREE.Group();
  const start = isTop ? 0 : Math.PI / 2;
  const skin = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64, 0, Math.PI * 2, start, Math.PI / 2), skinMat
  );
  const flesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 96, 64, 0, Math.PI * 2, start, Math.PI / 2), fleshMat
  );
  const cut = new THREE.Mesh(new THREE.CircleGeometry(0.9, 96), fleshMat);
  cut.rotation.x = isTop ? Math.PI / 2 : -Math.PI / 2;
  g.add(skin, flesh, cut);

  // biji di bidang potong
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.55;
    const seed = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), seedMat);
    seed.scale.set(1, 0.6, 1.4);
    seed.position.set(Math.cos(a) * r, isTop ? -0.03 : 0.03, Math.sin(a) * r);
    g.add(seed);
  }
  return g;
}

function buildDetailMelon(v) {
  if (melonRoot) detailScene.remove(melonRoot);
  melonRoot = new THREE.Group();
  detailScene.add(melonRoot);

  const skinMat = new THREE.MeshStandardMaterial({ map: getMelonTexture(v), roughness: 0.55, side: THREE.DoubleSide });
  const fleshMat = new THREE.MeshStandardMaterial({ color: v.flesh, roughness: 0.35, side: THREE.DoubleSide });
  const seedMat = new THREE.MeshStandardMaterial({ color: 0x2a1d10, roughness: 0.5 });

  wholeMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), skinMat);
  wholeMesh.castShadow = true;
  wholeMesh.receiveShadow = true;
  melonRoot.add(wholeMesh);

  halfTop = makeHalf(true, skinMat, fleshMat, seedMat);
  halfBot = makeHalf(false, skinMat, fleshMat, seedMat);
  halfTop.visible = false;
  halfBot.visible = false;
  melonRoot.add(halfTop, halfBot);
}

let detailOpen = false;
let cutMode = 'whole'; // whole | cutting | splitting | split | joining
let knifeT = 0;
let sep = 0;
const SPLIT_DIST = 0.45;

function setHalves(show) {
  if (!wholeMesh || !halfTop || !halfBot) return; // belum ada model melon
  wholeMesh.visible = !show;
  halfTop.visible = show;
  halfBot.visible = show;
}

function resetCut() {
  cutMode = 'whole';
  knifeT = 0;
  sep = 0;
  knife.visible = false;
  setHalves(false);
  btnCut.textContent = 'Potong';
}

function fillPanel(v) {
  $('dName').textContent = v.name;
  $('dDesc').textContent = v.desc;
  $('dTraits').innerHTML = Object.entries(v.traits)
    .map(([k, val]) => `<tr><th>${k}</th><td>${val}</td></tr>`).join('');
  $('dNutri').innerHTML = Object.entries(NUTRI_LABELS)
    .map(([key, label]) => `<tr><th>${label}</th><td>${v.nutrition[key]}</td></tr>`).join('');
  $('dSource').textContent = `${v.nutrition.basis}. ${v.nutrition.source}`;
  $('dFun').innerHTML = v.funFacts.map((f) => `<li>${f}</li>`).join('');
}

function openDetail(index) {
  const v = VARIETIES[index];
  buildDetailMelon(v);
  resetCut();
  fillPanel(v);
  detailOpen = true;
  controls.unlock();
  orbit.enabled = true;
  orbit.target.set(0, 0, 0);
  detailCam.position.set(0, 1.2, 4.5);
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
  controls.lock();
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

function updateDetail(dt) {
  if (cutMode === 'cutting') {
    knifeT = Math.min(knifeT + dt * 0.6, 1);
    knife.position.set(0, 0, THREE.MathUtils.lerp(2.2, -2.2, knifeT));
    if (knifeT >= 1) {
      knife.visible = false;
      cutMode = 'splitting';
      setHalves(true);
    }
  } else if (cutMode === 'splitting') {
    sep = Math.min(sep + dt * 0.8, SPLIT_DIST);
    if (sep >= SPLIT_DIST) {
      cutMode = 'split';
      btnCut.textContent = 'Satukan';
    }
  } else if (cutMode === 'joining') {
    sep = Math.max(sep - dt * 0.8, 0);
    if (sep <= 0) {
      cutMode = 'whole';
      setHalves(false);
      btnCut.textContent = 'Potong';
    }
  }
  if (halfTop) {
    halfTop.position.y = sep;
    halfBot.position.y = -sep;
  }
  orbit.update();
}

// Input
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape' && detailOpen) closeDetail();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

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
  if (detailOpen) return;
  if (!controls.isLocked) {
    controls.lock();
    return;
  }
  if (FEATURES.melonDetail && hovered) openDetail(hovered.userData.variety);
});

// Gerakan
function canStand(x, z) {
  if (Math.abs(x) > 10.5 || z < -38.5 || z > 9.5) return false;
  for (const b of colliders) {
    if (x > b.min.x - PLAYER_RADIUS && x < b.max.x + PLAYER_RADIUS &&
        z > b.min.z - PLAYER_RADIUS && z < b.max.z + PLAYER_RADIUS) {
      return false;
    }
  }
  return true;
}

function updateMovement(dt) {
  if (!controls.isLocked) return;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

  const move = new THREE.Vector3();
  if (keys.KeyW) move.add(fwd);
  if (keys.KeyS) move.sub(fwd);
  if (keys.KeyD) move.add(right);
  if (keys.KeyA) move.sub(right);
  if (move.lengthSq() === 0) return;
  move.normalize().multiplyScalar(SPEED * dt);

  const p = camera.position;
  // sumbu X dan Z dicek terpisah supaya pengguna bisa meluncur di sisi objek
  if (canStand(p.x + move.x, p.z)) p.x += move.x;
  if (canStand(p.x, p.z + move.z)) p.z += move.z;
  p.y = EYE;
}

// Hover melon
const raycaster = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);
let hovered = null;

function updateHover() {
  raycaster.far = 5;
  raycaster.setFromCamera(screenCenter, camera);
  const hit = raycaster.intersectObjects(melons, false)[0];
  hovered = hit ? hit.object : null;
  for (const m of melons) m.scale.setScalar(m === hovered ? 1.2 : 1);
  const show = FEATURES.melonDetail && controls.isLocked && !!hovered;
  prompt.hidden = !show;
  if (show) prompt.textContent = `Klik untuk lihat ${VARIETIES[hovered.userData.variety].name}`;
}

// Resize
addEventListener('resize', () => {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  detailCam.aspect = aspect;
  detailCam.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (detailOpen) {
    updateDetail(dt);
    renderer.render(detailScene, detailCam);
  } else {
    updateMovement(dt);
    updateHover();
    renderer.render(gardenScene, camera);
  }
  requestAnimationFrame(animate);
}

applyLighting();
resetCut();
animate();
