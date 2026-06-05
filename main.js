import * as THREE from 'three';

// ─── DATA ────────────────────────────────────────────────────────────────────

const ITEMS = [
  {
    type: 'publication',
    label: 'Neural Network Architectures\nSatisfying Geometric Constraints',
    meta: 'NeurIPS Workshop · 2025',
    authors: 'Tianli Qu, Kian Rosenblum, Arushi Katyal, Grady Ma',
    desc: 'Developed transformer architectures that provably enforce geometric constraints, with applications to constrained ML and flow-matching on geometric spaces. Advised by Professor Rishi Sonthalia.',
    image: 'images/image22.gif',
  },
  {
    type: 'project',
    label: 'AI Foul Detection',
    meta: '2025',
    authors: '',
    desc: 'Developed a computer-vision model to automatically detect basketball fouls from game footage using deep learning. \n\n Worked with NBA referees to cross-reference predictions, achieving 86% accuracy in detecting charging fouls.',
    image: 'images/FoulDetect.png'
  },
  {
    type: 'project',
    label: 'LectureToLatex',
    meta: '2025',
    authors: '',
    desc: 'Built a ReactJS application with an OpenCV OCR pipeline that transcribes, summarizes, and explains handwritten blackboard content. Deployed cross-platform with Expo.',
    image: 'images/MarkReader.png',
  },
  {
    type: 'project',
    label: 'LiDAR Volume Estimation',
    meta: '2024',
    authors: '',
    desc: 'Built a volume-estimation pipeline inspired by the linear algebra concepts of exterior products and determinants. Processed LiDAR point-cloud data with Delaunay triangulation meshes in Python using Open3D, SciPy, and NumPy.',
    image: 'images/convexhull.png',
  },
  {
    type: 'project',
    label: 'Indoor Visible-Light\nPositioning System',
    meta: '2023–2024 · BC Engineering',
    authors: '',
    desc: 'Researched a low-cost indoor positioning system using consumer lightbulbs and an autonomous ROS2 robot. Developed ML models to predict mm-wave (60 GHz) blockage for 5 GHz / 60 GHz band switching.',
  },
];

// ─── RENDERER ────────────────────────────────────────────────────────────────

const canvas = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1510);
scene.fog = new THREE.Fog(0x0e1510, 55, 90);

// ─── CAMERA ──────────────────────────────────────────────────────────────────

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 100);
const CAM_DIST = 18;
const LOOK_TARGET = new THREE.Vector3(1, 3.5, -3);
camera.position.set(0, 6, CAM_DIST - 4);
camera.lookAt(LOOK_TARGET);

// ─── ROOM CONSTANTS ───────────────────────────────────────────────────────────

const Z_BACK  = 34;   // wide end (camera side)
const Z_FRONT = -24;  // narrow end (chalkboard)
const HW_BACK  = 26;  // half-width at back
const HW_FRONT = 17;  // half-width at front  (ratio ≈1.53 — subtle taper)
const Y_FLOOR_BACK  = -1.5;
const Y_FLOOR_FRONT = -5.5;
const Y_CEIL_BACK   = 13.0;
const Y_CEIL_FRONT  =  8.5;

function tRoom(z) { return (z - Z_BACK) / (Z_FRONT - Z_BACK); } // 0 at back, 1 at front
function halfWidthAt(z) { return HW_BACK + (HW_FRONT - HW_BACK) * tRoom(z); }
function floorYAt(z)    { return Y_FLOOR_BACK + (Y_FLOOR_FRONT - Y_FLOOR_BACK) * tRoom(z); }
function ceilYAt(z)     { return Y_CEIL_BACK  + (Y_CEIL_FRONT  - Y_CEIL_BACK)  * tRoom(z); }

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Build a quad mesh from 4 corner points (p0..p3 are [x,y,z] arrays)
function makeQuad(p0, p1, p2, p3, color) {
  const verts = new Float32Array([
    ...p0, ...p1, ...p2,
    ...p0, ...p2, ...p3,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function seededRand(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

// Canvas-based wood-grain texture
function makeWoodTexture(seed) {
  const W = 512, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const r = seededRand(seed);

  ctx.fillStyle = '#2c1a0c';
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 120; i++) {
    const y  = r() * H;
    const h  = 0.5 + r() * 2.8;
    const col = r() > 0.55 ? '#3d2412' : '#180c04';
    ctx.globalAlpha = 0.1 + r() * 0.22;
    ctx.fillStyle = col;
    ctx.fillRect(0, y, W, h);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);   // tile 3× along depth, 2× along height
  return tex;
}

// Quad with UV coordinates (needed for textured walls)
function makeQuadTextured(p0, p1, p2, p3, texture) {
  // Vertex order: p0=back-bottom, p1=back-top, p2=front-top, p3=front-bottom
  // UVs: p0→(0,0), p1→(0,1), p2→(1,1), p3→(1,0)
  const verts = new Float32Array([
    ...p0, ...p1, ...p2,
    ...p0, ...p2, ...p3,
  ]);
  const uvs = new Float32Array([
    0, 0,  0, 1,  1, 1,
    0, 0,  1, 1,  1, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv',       new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// ─── ROOM GEOMETRY ───────────────────────────────────────────────────────────

// Floor (trapezoidal, sloped)
makeQuad(
  [-HW_BACK,  Y_FLOOR_BACK,  Z_BACK],
  [ HW_BACK,  Y_FLOOR_BACK,  Z_BACK],
  [ HW_FRONT, Y_FLOOR_FRONT, Z_FRONT],
  [-HW_FRONT, Y_FLOOR_FRONT, Z_FRONT],
  0x2a1608
);

// Ceiling (trapezoidal, sloped)
makeQuad(
  [-HW_BACK,  Y_CEIL_BACK,  Z_BACK],
  [ HW_BACK,  Y_CEIL_BACK,  Z_BACK],
  [ HW_FRONT, Y_CEIL_FRONT, Z_FRONT],
  [-HW_FRONT, Y_CEIL_FRONT, Z_FRONT],
  0x1a1208
);

// Left side wall — wood grain texture
const woodTexL = makeWoodTexture(42);
makeQuadTextured(
  [-HW_BACK,  Y_FLOOR_BACK,  Z_BACK],
  [-HW_BACK,  Y_CEIL_BACK,   Z_BACK],
  [-HW_FRONT, Y_CEIL_FRONT,  Z_FRONT],
  [-HW_FRONT, Y_FLOOR_FRONT, Z_FRONT],
  woodTexL
);

// Right side wall — wood grain texture (different seed)
const woodTexR = makeWoodTexture(77);
makeQuadTextured(
  [ HW_BACK,  Y_FLOOR_BACK,  Z_BACK],
  [ HW_BACK,  Y_CEIL_BACK,   Z_BACK],
  [ HW_FRONT, Y_CEIL_FRONT,  Z_FRONT],
  [ HW_FRONT, Y_FLOOR_FRONT, Z_FRONT],
  woodTexR
);

// Back wall (rectangular)
const backH = Y_CEIL_BACK - Y_FLOOR_BACK;
const backMidY = (Y_CEIL_BACK + Y_FLOOR_BACK) / 2;
box(HW_BACK * 2, backH, 0.5, 0x241408, 0, backMidY, Z_BACK);

// Wood paneling strips on back wall
for (let py = Y_FLOOR_BACK + 1; py < Y_CEIL_BACK; py += 1.1) {
  box(HW_BACK * 2 - 0.2, 0.09, 0.32, 0x1e1008, 0, py, Z_BACK - 0.15);
}

// ─── LIGHTING ────────────────────────────────────────────────────────────────

scene.add(new THREE.AmbientLight(0xfff0d0, 1.8));

const boardDir = new THREE.DirectionalLight(0xd8f0ff, 1.4);
boardDir.position.set(0, 8, 4);
boardDir.target.position.set(0, 3, Z_FRONT + 3);
scene.add(boardDir);
scene.add(boardDir.target);

// Hanging light fixtures — 7 rows × 3 lateral fixtures = 21 total
const FIXTURE_Z_ROWS = [-16, -9, -2, 5, 12, 19, 26];
FIXTURE_Z_ROWS.forEach(fz => {
  const ceilY = ceilYAt(fz);
  const rodH  = 1.2;
  const housingY = ceilY - rodH - 0.09;
  const hw = halfWidthAt(fz);

  // Three lateral positions: centre, left, right
  const fxX = [0, -hw * 0.38, hw * 0.38];
  fxX.forEach(fx => {
    box(0.07, rodH, 0.07, 0x888070, fx, ceilY - rodH / 2, fz);
    box(3.8, 0.20, 0.22, 0xb8a860, fx, housingY, fz);
    box(3.6, 0.05, 0.16, 0xfff8e0, fx, housingY - 0.12, fz);

    const pl = new THREE.PointLight(0xfff5c0, 55, 30);
    pl.position.set(fx, housingY - 0.3, fz);
    scene.add(pl);
  });
});

// ─── STAIR FLOOR GEOMETRY ────────────────────────────────────────────────────

const STAGE_Y = -5.0;   // flat floor level: stage, door, table, lectern

// Flat stage slab (front lecturer area, z = Z_FRONT → first tier)
{
  const stageDepth = 6 - Z_FRONT;                // 6 - (-24) = 30
  const stageMidZ  = (Z_FRONT + 6) / 2;          // -9
  const stageW     = halfWidthAt(stageMidZ) * 2 - 0.4;
  box(stageW, 0.30, stageDepth, 0x2a1608, 0, STAGE_Y - 0.15, stageMidZ);
}

// ─── TIERED SEATING ───────────────────────────────────────────────────────────

const TIERS = [
  { yFloor:  0.0, zStart:  6 },
  { yFloor:  1.0, zStart: 11 },
  { yFloor:  2.0, zStart: 16 },
  { yFloor:  3.0, zStart: 21 },
  { yFloor:  4.0, zStart: 26 },
  { yFloor:  5.0, zStart: 31 },
];

const SEAT_COLS    = 9;
const SEAT_SPACING = 2.5;

function buildSeat(x, y, z) {
  const seatY = y + 0.52;
  box(0.80, 0.10, 0.70, 0x2a3a4a, x, seatY, z);           // cushion
  box(0.80, 0.65, 0.10, 0x1e2e3c, x, seatY + 0.40, z + 0.32); // backrest (faces –Z)
  box(0.08, 0.22, 0.55, 0x223040, x - 0.42, seatY + 0.18, z + 0.06); // L armrest
  box(0.08, 0.22, 0.55, 0x223040, x + 0.42, seatY + 0.18, z + 0.06); // R armrest
  box(0.12, 0.50, 0.12, 0x1a2030, x, seatY - 0.28, z - 0.15); // pedestal
  box(0.65, 0.05, 0.38, 0x3a2e20, x, seatY + 0.62, z + 0.10); // fold desk
}

TIERS.forEach(({ yFloor, zStart }, i) => {
  // Tread slab — covers full z-depth of this tier
  const nextZ    = TIERS[i + 1]?.zStart ?? Z_BACK + 4;
  const treadD   = nextZ - zStart;
  const treadMid = zStart + treadD / 2;
  const treadW   = halfWidthAt(treadMid) * 2 - 0.4;
  box(treadW, 0.30, treadD, 0x2a1608, 0, yFloor - 0.15, treadMid);

  // Riser — vertical face at front edge of this step
  const prevY  = i === 0 ? STAGE_Y : TIERS[i - 1].yFloor;
  const riserH = yFloor - prevY;
  const riserW = halfWidthAt(zStart) * 2 - 0.4;
  box(riserW, riserH, 0.35, 0x1a1008, 0, prevY + riserH / 2, zStart - 0.18);

  // Seats on top of tread
  const startX = -((SEAT_COLS - 1) / 2) * SEAT_SPACING;
  for (let c = 0; c < SEAT_COLS; c++) {
    buildSeat(startX + c * SEAT_SPACING, yFloor + 0.3, zStart + 0.8);
  }
});

// ─── CHALKBOARD ───────────────────────────────────────────────────────────────

const CB_W     = 30;
const CB_Z     = Z_FRONT + 1.4;   // -22.6
const CB_TOP_H = 5.0;
const CB_BOT_H = 5.5;
const CB_TOP_Y = 5.8;
const CB_BOT_Y = 0.8;
const HALF_W   = (CB_W - 0.25) / 2;  // ~14.875
const L_CX     = -(HALF_W / 2 + 0.125);  // left column centre x
const R_CX     =  (HALF_W / 2 + 0.125);  // right column centre x

const CB_MID_Y = (CB_TOP_Y + CB_BOT_Y) / 2;  // vertical midpoint

// Outer frame (full board)
box(CB_W + 0.5, CB_TOP_H + CB_BOT_H + 0.7, 0.20, 0x4a3010, 0, CB_MID_Y, CB_Z);

// Four slate panels
box(HALF_W, CB_TOP_H, 0.14, 0x1a2420, L_CX, CB_TOP_Y, CB_Z + 0.04);  // TL
box(HALF_W, CB_TOP_H, 0.14, 0x1a2420, R_CX, CB_TOP_Y, CB_Z + 0.04);  // TR
box(HALF_W, CB_BOT_H, 0.14, 0x1a2420, L_CX, CB_BOT_Y, CB_Z + 0.04);  // BL
box(HALF_W, CB_BOT_H, 0.14, 0x1a2420, R_CX, CB_BOT_Y, CB_Z + 0.04);  // BR

// Dividers
const divH = CB_TOP_H + CB_BOT_H + 0.4;
box(0.25, divH, 0.18, 0x4a3010, 0, CB_MID_Y, CB_Z + 0.05);  // vertical divider
const gapY = (CB_TOP_Y - CB_TOP_H / 2 + CB_BOT_Y + CB_BOT_H / 2) / 2;
box(CB_W, 0.28, 0.18, 0x4a3010, 0, gapY, CB_Z + 0.05);  // horizontal divider

// Chalk tray
box(CB_W + 0.5, 0.12, 0.26, 0x4a3010, 0, CB_BOT_Y - CB_BOT_H / 2 - 0.12, CB_Z + 0.10);

// ─── TABLE + LECTERN + DOOR ──────────────────────────────────────────────────

const tableZ = CB_Z + 3.0;
const tableFloorY = STAGE_Y;

// Long teacher's table
box(10, 0.12, 2.0, 0x3a2010, 0, tableFloorY + 1.1, tableZ);
[[-4.5, -0.8], [-4.5, 0.8], [4.5, -0.8], [4.5, 0.8]].forEach(([lx, lz]) => {
  box(0.15, 1.1, 0.15, 0x2a1608, lx, tableFloorY + 0.55, tableZ + lz);
});

// Lectern / podium
const lectZ = CB_Z + 1.8;
const lectFloorY = STAGE_Y;
box(2.2, 1.6, 1.4, 0x3a2010, 0, lectFloorY + 0.8, lectZ);
const lectTop = new THREE.Mesh(
  new THREE.BoxGeometry(2.4, 0.08, 1.2),
  new THREE.MeshLambertMaterial({ color: 0x4a2e18 })
);
lectTop.position.set(0, lectFloorY + 1.65, lectZ);
lectTop.rotation.x = -0.2;
scene.add(lectTop);

// Exit door — left wall, toward the front of the room (visible without panning)
const doorZ = -19;
const doorFloorY = STAGE_Y;
// Wall surface x at this z. Door sits flush against it from the inside.
const wallSurfaceX  = -halfWidthAt(doorZ);
const DOOR_THICK    = 0.22;   // how far door protrudes into room (≈ wall thickness)
const doorX         = wallSurfaceX + DOOR_THICK / 2;  // centre of door = half-thickness inward
const wallAngle     = -Math.atan2(HW_BACK - HW_FRONT, Z_BACK - Z_FRONT); // ≈ -0.154 rad
// Sign faces into the room from the wall:  rotation.y = π/2 + wallAngle
const signFaceAngle = Math.PI / 2 + wallAngle;

function rotatedBox(w, h, d, color, x, y, z, ry) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  scene.add(m);
  return m;
}

// Door geometry: thin (DOOR_THICK) in local-X → world-X, wide in local-Z → world-Z (along wall)
// rotatedBox(width_in_X, height, depth_in_Z, …)
const DW = 4.2, DH = 5.5;   // door opening size (Z × Y)

// Wooden frame (slightly wider/taller than panel)
rotatedBox(DOOR_THICK + 0.08, DH + 0.5, DW + 0.6, 0x3a2010,
  doorX, doorFloorY + DH / 2, doorZ, wallAngle);

// Door panel
rotatedBox(DOOR_THICK, DH, DW, 0x2a1608,
  doorX, doorFloorY + DH / 2, doorZ, wallAngle);

// Upper window pane
rotatedBox(DOOR_THICK + 0.01, DH * 0.28, DW * 0.55, 0x1a2a38,
  doorX + 0.01, doorFloorY + DH * 0.77, doorZ, wallAngle);

// Crash bar — horizontal steel bar at hip height, protruding out from door face
rotatedBox(DOOR_THICK + 0.18, 0.14, DW * 0.70, 0x9a9a9a,
  doorX + 0.09, doorFloorY + DH * 0.45, doorZ, wallAngle);
// Crash bar bracket ends
rotatedBox(0.12, 0.22, 0.12, 0x888888,
  doorX + 0.09, doorFloorY + DH * 0.45, doorZ + DW * 0.31, wallAngle);
rotatedBox(0.12, 0.22, 0.12, 0x888888,
  doorX + 0.09, doorFloorY + DH * 0.45, doorZ - DW * 0.31, wallAngle);

// EXIT sign — flush against wall, facing into room
{
  const signCv = document.createElement('canvas');
  signCv.width = 512; signCv.height = 160;
  const sCtx = signCv.getContext('2d');
  sCtx.fillStyle = '#002800';
  sCtx.fillRect(0, 0, 512, 160);
  sCtx.fillStyle = '#00ee44';
  sCtx.font = 'bold 120px Arial, Helvetica, sans-serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText('EXIT', 256, 85);
  const exitTex = new THREE.CanvasTexture(signCv);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.75),
    new THREE.MeshBasicMaterial({ map: exitTex })
  );
  // Position sign on the wall face (just barely inward), facing the room
  exitSign.position.set(wallSurfaceX + 0.04, doorFloorY + DH + 0.62, doorZ);
  exitSign.rotation.y = signFaceAngle;
  scene.add(exitSign);
  const exitLight = new THREE.PointLight(0x00ee44, 20, 7);
  exitLight.position.set(wallSurfaceX + 0.8, doorFloorY + DH + 0.8, doorZ);
  scene.add(exitLight);
}

// ─── ANALOG CLOCK (right wall) ───────────────────────────────────────────────

const CLOCK_Z = -17;
const CLOCK_Y = 3.0;   // eye-level; room is toward the front so walls are in sightline
const CLOCK_X = halfWidthAt(CLOCK_Z) - 0.35;
const CLOCK_R = 1.6;

// Canvas clock face
{
  const fc = document.createElement('canvas');
  fc.width = fc.height = 512;
  const fCtx = fc.getContext('2d');
  const cx = 256, cy = 256, r = 230;

  // Wooden ring
  fCtx.fillStyle = '#2c1a08';
  fCtx.beginPath(); fCtx.arc(cx, cy, r + 14, 0, Math.PI * 2); fCtx.fill();

  // Cream face
  fCtx.fillStyle = '#f4ede0';
  fCtx.beginPath(); fCtx.arc(cx, cy, r, 0, Math.PI * 2); fCtx.fill();

  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI * 2 / 12 - Math.PI / 2;
    fCtx.strokeStyle = '#1a0e04';
    fCtx.lineWidth = 5;
    fCtx.beginPath();
    fCtx.moveTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    fCtx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    fCtx.stroke();
  }
  // Minute ticks
  for (let i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    const a = i * Math.PI * 2 / 60 - Math.PI / 2;
    fCtx.strokeStyle = '#3a2a14';
    fCtx.lineWidth = 1.5;
    fCtx.beginPath();
    fCtx.moveTo(cx + Math.cos(a) * r * 0.89, cy + Math.sin(a) * r * 0.89);
    fCtx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    fCtx.stroke();
  }
  // Centre dot
  fCtx.fillStyle = '#1a0e04';
  fCtx.beginPath(); fCtx.arc(cx, cy, 7, 0, Math.PI * 2); fCtx.fill();

  const clockFaceTex = new THREE.CanvasTexture(fc);

  const clockGroup = new THREE.Group();
  clockGroup.position.set(CLOCK_X, CLOCK_Y, CLOCK_Z);
  clockGroup.rotation.y = -(Math.PI / 2 - 0.154); // face inward, corrected for wall taper
  scene.add(clockGroup);

  // Wooden frame behind face
  const clockFrame = new THREE.Mesh(
    new THREE.BoxGeometry(CLOCK_R * 2 + 0.25, CLOCK_R * 2 + 0.25, 0.12),
    new THREE.MeshLambertMaterial({ color: 0x3a2010 })
  );
  clockFrame.position.set(0, 0, -0.07);
  clockGroup.add(clockFrame);

  // Face disc
  const clockFace = new THREE.Mesh(
    new THREE.PlaneGeometry(CLOCK_R * 2, CLOCK_R * 2),
    new THREE.MeshLambertMaterial({ map: clockFaceTex })
  );
  clockGroup.add(clockFace);

  // Hand factory — base at origin, tip points +Y
  function makeHand(w, len, depth, color) {
    const geo = new THREE.BoxGeometry(w, len, depth);
    geo.translate(0, len / 2, 0);
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  }

  const hourHand = makeHand(0.09, CLOCK_R * 0.55, 0.04, 0x1a0e04);
  const minHand  = makeHand(0.055, CLOCK_R * 0.78, 0.04, 0x1a0e04);
  const secHand  = makeHand(0.028, CLOCK_R * 0.88, 0.03, 0xcc2200);
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.12, 0.07),
    new THREE.MeshLambertMaterial({ color: 0x1a0e04 })
  );

  hourHand.position.z = 0.06;
  minHand.position.z  = 0.07;
  secHand.position.z  = 0.08;
  cap.position.z      = 0.09;

  clockGroup.add(hourHand, minHand, secHand, cap);

  // Expose to animate loop
  window.__clockHands = { hour: hourHand, min: minHand, sec: secHand };
}

// ─── CHALK TEXTURE HELPERS ────────────────────────────────────────────────────

function makeChalkTexture(drawFn, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  drawFn(cv.getContext('2d'), w, h);
  return new THREE.CanvasTexture(cv);
}

function chalkText(ctx, text, x, y, size, alpha = 0.93) {
  ctx.save();
  ctx.font = `bold ${size}px "Courier New", monospace`;
  ctx.globalAlpha = alpha * 0.7;
  ctx.fillStyle = '#c8c4b8';
  ctx.fillText(text, x + 1, y + 1);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#f0ece0';
  ctx.shadowColor = 'rgba(240,236,224,0.2)';
  ctx.shadowBlur = 2;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function chalkLine(ctx, x1, y1, x2, y2, alpha = 0.35) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#b8b4a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

// ─── IMAGE HELPERS ───────────────────────────────────────────────────────────

const gifAnimators = [];

function makeAnimatedGifTexture(src) {
  const SIZE = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const ctx2 = cv.getContext('2d');
  // Pre-fill with slate so it's never a black square before the GIF loads
  ctx2.fillStyle = '#2d4a3e';
  ctx2.fillRect(0, 0, SIZE, SIZE);
  const tex = new THREE.CanvasTexture(cv);

  const img = document.createElement('img');
  img.onload = () => {};   // no canvas resize — keep fixed SIZE
  img.src = src;

  gifAnimators.push({
    tex,
    update() {
      if (img.complete && img.naturalWidth > 0) {
        ctx2.drawImage(img, 0, 0, SIZE, SIZE);
        tex.needsUpdate = true;
      }
    },
  });
  return tex;
}

// Aspect-correct image plane — fits image within maxW×maxH without stretching.
// Uses MeshBasicMaterial: no lighting, no tint, exact pixel colours.
function addImagePlaneFit(src, cx, cy, cz, maxW, maxH) {
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.position.set(cx, cy, cz);
  mesh.renderOrder = 1;
  scene.add(mesh);

  new THREE.TextureLoader().load(src, tex => {
    const imgAspect = tex.image.width / tex.image.height;
    const boxAspect = maxW / maxH;
    let w, h;
    if (imgAspect > boxAspect) { w = maxW; h = maxW / imgAspect; }
    else                        { h = maxH; w = maxH * imgAspect; }
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(w, h);
    mat.map = tex;
    mat.needsUpdate = true;
  });

  return mesh;
}

// ─── CHALK CARDS ─────────────────────────────────────────────────────────────

const clickables = [];

function addChalkCard(data, cx, cy, cz, cardW, cardH) {
  const PW = 768, PH = Math.round(768 * (cardH / cardW));
  const tSize = cardW > 6 ? 38 : 32;

  const tex = makeChalkTexture((ctx, W, H) => {
    ctx.textAlign = 'left';
    const lines = data.label.split('\n');
    lines.forEach((line, i) => chalkText(ctx, line, 16, 58 + i * (tSize + 5), tSize, 0.95));
  }, PW, PH);

  const mat = new THREE.MeshLambertMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    emissive: new THREE.Color(0x000000),
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), mat);
  mesh.position.set(cx, cy, cz);
  scene.add(mesh);
  clickables.push({ mesh, data });
  return mesh;
}

function addSectionHeader(label, x, y, z, w) {
  const tex = makeChalkTexture((ctx, W, H) => {
    chalkText(ctx, label, 8, H * 0.74, 26, 0.65);
    chalkLine(ctx, 6, H - 8, W - 6, H - 8, 0.38);
  }, 320, 52);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w * (52 / 320)),
    new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.position.set(x, y, z);
  scene.add(m);
}

// ─── CHALK PHOTO PANEL (bottom-left) ─────────────────────────────────────────

function addChalkPhotoPanel(src, cx, cy, cz, maxW, maxH) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
    `,
    fragmentShader: `
      uniform sampler2D map;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(map, vUv);
        float lum = 0.2126*c.r + 0.7152*c.g + 0.0722*c.b;
        float a = clamp((lum - 0.235) / 0.765, 0.0, 1.0);
        gl_FragColor = vec4(c.rgb, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.position.set(cx, cy, cz);
  mesh.renderOrder = 1;
  scene.add(mesh);

  new THREE.TextureLoader().load(src, tex => {
    const imgAspect = tex.image.width / tex.image.height;
    const boxAspect = maxW / maxH;
    let w, h;
    if (imgAspect > boxAspect) { w = maxW; h = maxW / imgAspect; }
    else                        { h = maxH; w = maxH * imgAspect; }
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(w, h);
    mat.uniforms.map.value = tex;
  });
}

// ─── POPULATE CHALKBOARD ─────────────────────────────────────────────────────

const Z_CONTENT = CB_Z + 0.16;
const CARD_W = HALF_W - 0.3;

// Section headers
addSectionHeader('Publications', L_CX - CARD_W / 2 + 1.5, CB_TOP_Y + CB_TOP_H / 2 - 0.35, Z_CONTENT, 3.2);
addSectionHeader('Projects',     R_CX - CARD_W / 2 + 1.5, CB_TOP_Y + CB_TOP_H / 2 - 0.35, Z_CONTENT, 2.8);

// TOP-LEFT: Publication (full width)
addChalkCard(ITEMS[0], L_CX, CB_TOP_Y - 0.1, Z_CONTENT, CARD_W, CB_TOP_H - 0.8);

// TOP-RIGHT: AI Foul + LectureToLatex stacked
const TR_H = (CB_TOP_H - 0.8) / 2;
addChalkCard(ITEMS[1], R_CX, CB_TOP_Y + TR_H / 2 - 0.05, Z_CONTENT, CARD_W, TR_H - 0.05);
addChalkCard(ITEMS[2], R_CX, CB_TOP_Y - TR_H / 2 - 0.05, Z_CONTENT, CARD_W, TR_H - 0.05);

// BOT-LEFT: chalk photo
addChalkPhotoPanel('images/blackboard.jpg', L_CX, CB_BOT_Y, Z_CONTENT, CARD_W, CB_BOT_H - 0.4);

// BOT-RIGHT: LiDAR + Indoor VLP stacked
const BR_H = (CB_BOT_H - 0.6) / 2;
addChalkCard(ITEMS[3], R_CX, CB_BOT_Y + BR_H / 2 - 0.05, Z_CONTENT, CARD_W, BR_H - 0.05);
addChalkCard(ITEMS[4], R_CX, CB_BOT_Y - BR_H / 2 - 0.05, Z_CONTENT, CARD_W, BR_H - 0.05);

// ─── MODAL ───────────────────────────────────────────────────────────────────

const overlay  = document.getElementById('overlay');
const closeBtn = document.getElementById('close-btn');

function openModal(data) {
  document.getElementById('overlay-title').textContent   = data.label.replace(/\n/g, ' ');
  document.getElementById('overlay-meta').textContent    = data.meta;
  document.getElementById('overlay-authors').textContent = data.authors || '';
  document.getElementById('overlay-desc').textContent    = data.desc;

  const imgEl = document.getElementById('overlay-img');
  if (data.image) {
    imgEl.src = data.image;
    imgEl.style.display = 'block';
  } else {
    imgEl.style.display = 'none';
    imgEl.src = '';
  }

  overlay.classList.add('active');
}

closeBtn.addEventListener('click', e => {
  e.stopPropagation();
  overlay.classList.remove('active');
});
overlay.addEventListener('click', e => {
  e.stopPropagation();   // prevent click from reaching window's raycaster
  if (e.target === overlay) overlay.classList.remove('active');
});

// ─── CAMERA PAN ──────────────────────────────────────────────────────────────

const MAX_AZ = THREE.MathUtils.degToRad(15);
const MAX_EL = THREE.MathUtils.degToRad(2);   // tight vertical to prevent floor clip
let targetAz = 0, targetEl = 0, currentAz = 0, currentEl = 0;

// ─── RAYCASTING + HOVER ───────────────────────────────────────────────────────

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let prevHovered = null;

window.addEventListener('mousemove', e => {
  if (window.scrollY > window.innerHeight * 0.4) return;
  if (overlay.classList.contains('active')) return;

  mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

  targetAz = -((e.clientX / window.innerWidth)  * 2 - 1) * MAX_AZ;
  targetEl = -((e.clientY / window.innerHeight) * 2 - 1) * MAX_EL;

  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(clickables.map(c => c.mesh));
  const hit  = hits.length ? hits[0].object : null;

  if (prevHovered && prevHovered !== hit) prevHovered.material.emissive.set(0x000000);
  if (hit) hit.material.emissive.set(0x1a3326);
  prevHovered = hit;

  canvas.style.cursor = hit ? 'pointer' : 'default';
});

window.addEventListener('click', e => {
  if (overlay.classList.contains('active')) return;
  if (window.scrollY > window.innerHeight * 0.4) return;

  mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(clickables.map(c => c.mesh));
  if (hits.length) {
    const found = clickables.find(c => c.mesh === hits[0].object);
    if (found) openModal(found.data);
  }
});

// ─── SCROLL ──────────────────────────────────────────────────────────────────

const scrollHint = document.getElementById('scroll-hint');
const hint = document.getElementById('hint');
window.addEventListener('scroll', () => {
  if (window.scrollY > 60) scrollHint.classList.add('hidden');
  else scrollHint.classList.remove('hidden');
  canvas.style.pointerEvents = window.scrollY > window.innerHeight * 0.5 ? 'none' : 'auto';
});
setTimeout(() => hint && hint.classList.add('fade'), 5000);

// ─── RESIZE ──────────────────────────────────────────────────────────────────

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ─── ANIMATE ─────────────────────────────────────────────────────────────────

const LERP = 0.065;

function animate() {
  requestAnimationFrame(animate);

  currentAz += (targetAz - currentAz) * LERP;
  currentEl += (targetEl - currentEl) * LERP;

  const phi   = Math.PI / 2 - currentEl;
  const theta = currentAz;

  camera.position.x = LOOK_TARGET.x + CAM_DIST * Math.sin(phi) * Math.sin(theta);
  camera.position.y = LOOK_TARGET.y + CAM_DIST * Math.cos(phi);
  camera.position.z = LOOK_TARGET.z + CAM_DIST * Math.sin(phi) * Math.cos(theta);
  camera.lookAt(LOOK_TARGET);

  gifAnimators.forEach(g => g.update());

  // Update clock hands to current local time
  if (window.__clockHands) {
    const now = new Date();
    const h = now.getHours() % 12, m = now.getMinutes(),
          s = now.getSeconds(),    ms = now.getMilliseconds();
    window.__clockHands.sec.rotation.z  = -((s + ms / 1000) / 60)  * Math.PI * 2;
    window.__clockHands.min.rotation.z  = -((m + s  / 60)  / 60)  * Math.PI * 2;
    window.__clockHands.hour.rotation.z = -((h + m  / 60)  / 12)  * Math.PI * 2;
  }

  renderer.render(scene, camera);
}

animate();
