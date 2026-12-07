// Convert the Sketchfab "2027 Formula 1 Car" (Abu Saif, CC-BY-4.0) into a game-ready model:
// game axes (x forward, y up, z right), F1 scale, 4 separate wheels centred on their hubs,
// front/rear wing groups, generated livery UVs on the paint, and two levels of detail.
import { NodeIO, Document } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [, , SRC, OUT, T0 = '70000', T1 = '15000'] = process.argv;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
const doc = await io.read(SRC);

// ---- gather every primitive in world space (model coordinates) ----
const parts = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix();
  const nm = [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]]; // upper 3x3 (uniform scale assumed; normals renormalised)
  for (const prim of mesh.listPrimitives()) {
    const P = prim.getAttribute('POSITION').getArray(), Nn = prim.getAttribute('NORMAL')?.getArray();
    const n = P.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      pos[i * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[i * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[i * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      if (Nn) { const a = Nn[i * 3], b = Nn[i * 3 + 1], c = Nn[i * 3 + 2]; let u = nm[0] * a + nm[3] * b + nm[6] * c, v = nm[1] * a + nm[4] * b + nm[7] * c, w = nm[2] * a + nm[5] * b + nm[8] * c; const l = Math.hypot(u, v, w) || 1; nor[i * 3] = u / l; nor[i * 3 + 1] = v / l; nor[i * 3 + 2] = w / l; }
    }
    const idx = prim.getIndices() ? Uint32Array.from(prim.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
    parts.push({ node: node.getName(), mat: prim.getMaterial()?.getName() || '', pos, nor, idx });
  }
}

// ---- model → game coordinates ----
// front wheel centre z = -1.465, rear -4.48 (model); the game's 2026 car has its axles at x = +1.78 / -1.62.
const S = 3.4 / (4.48 - 1.465), GROUND = -0.38, ZF = -1.465;
const toGame = (p) => { // (x, y, z) model → game: x = forward, y = up, z = right
  for (let i = 0; i < p.pos.length; i += 3) {
    const x = p.pos[i], y = p.pos[i + 1], z = p.pos[i + 2];
    p.pos[i] = (z - ZF) * S + 1.78; p.pos[i + 1] = (y - GROUND) * S; p.pos[i + 2] = -x * S;
    const a = p.nor[i], b = p.nor[i + 1], c = p.nor[i + 2];
    p.nor[i] = c; p.nor[i + 1] = b; p.nor[i + 2] = -a;
  }
};
parts.forEach(toGame);

// ---- classify ----
const bbox = (p) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.pos[i + k]); mx[k] = Math.max(mx[k], p.pos[i + k]); } return { mn, mx }; };
const role = (mat, node) => {
  if (mat === 'FRONT_NOSE__0') return 'paint';
  if (mat.startsWith('Carbon') || mat.startsWith('Fabric') || mat.startsWith('Bamboo')) return 'carbon';
  if (mat.startsWith('Steel')) return 'metal';
  if (mat.startsWith('Glass')) return 'glass';
  if (mat === 'Acrylic_Red' || mat === 'LED_-_SMD_5630_-_50lm_White') return 'light';
  if (mat.startsWith('LED')) return 'lamp';
  if (mat.startsWith('Powder')) return 'sidewall';
  return 'carbon';
};
const WHEEL_NODES = { Body433: 'F', Body579: 'F', Body391: 'R', Body580: 'R' };
const groups = {}; // name → { role → [parts] }
const add = (g, r, p) => ((groups[g] = groups[g] || {})[r] = (groups[g][r] || [])).push(p);

// split a primitive by the sign of z (left / right side of the car)
const splitSide = (p) => {
  const out = { L: [], R: [] };
  for (let t = 0; t < p.idx.length; t += 3) {
    const a = p.idx[t], b = p.idx[t + 1], c = p.idx[t + 2];
    const zc = (p.pos[a * 3 + 2] + p.pos[b * 3 + 2] + p.pos[c * 3 + 2]) / 3;
    out[zc > 0 ? 'R' : 'L'].push(a, b, c);
  }
  return ['L', 'R'].map((s) => ({ ...p, side: s, idx: Uint32Array.from(out[s]) }));
};

const hubs = {};
for (const p of parts) {
  const base = p.node.replace(/_.*$/, '').replace(/ .*$/, ''), wheelAxle = WHEEL_NODES[base];
  let r = role(p.mat, p.node);
  if (wheelAxle) {
    if (r === 'paint') r = 'tyre';
    if (r === 'carbon') r = 'rim';
    for (const q of splitSide(p)) if (q.idx.length) add('wheel_' + wheelAxle + q.side, r, q);
    continue;
  }
  const { mn, mx } = bbox(p), cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2;
  if (mn[0] > 2.18) add('fwing', r, p); // ahead of the front tyres
  else if (cx < -2.05 && cy > 0.42) add('rwing', r, p); // behind the rear axle, above the diffuser
  else add('body', r, p);
}

// hub centres from the tyre geometry (bounding-box centre of each side)
for (const g of Object.keys(groups).filter((g) => g.startsWith('wheel_'))) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of groups[g].tyre || []) for (let t = 0; t < p.idx.length; t++) { const i = p.idx[t] * 3; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.pos[i + k]); mx[k] = Math.max(mx[k], p.pos[i + k]); } }
  hubs[g] = { x: (mn[0] + mx[0]) / 2, y: (mn[1] + mx[1]) / 2, z: (mn[2] + mx[2]) / 2, r: (mx[1] - mn[1]) / 2, w: mx[2] - mn[2] };
}

// ---- livery UVs on the paint: u along the car (tail 0 → nose 1), v around the section like the game's painter
let XMIN = 1e9, XMAX = -1e9;
for (const p of groups.body.paint) for (let i = 0; i < p.pos.length; i += 3) { XMIN = Math.min(XMIN, p.pos[i]); XMAX = Math.max(XMAX, p.pos[i]); }
// the bodywork's cross-section along the car, in 10 cm slices: its vertical centre and half-height/width,
// so the painter wraps round each slice like it does on the game's own cars (stripes stay continuous)
const NB = Math.ceil((XMAX - XMIN) / 0.1) + 1, sl = Array.from({ length: NB }, () => ({ y0: 1e9, y1: -1e9, z: 0 }));
for (const p of groups.body.paint) for (let i = 0; i < p.pos.length; i += 3) {
  const b = sl[Math.min(NB - 1, Math.floor((p.pos[i] - XMIN) / 0.1))];
  b.y0 = Math.min(b.y0, p.pos[i + 1]); b.y1 = Math.max(b.y1, p.pos[i + 1]); b.z = Math.max(b.z, Math.abs(p.pos[i + 2]));
}
for (let k = 0; k < NB; k++) if (sl[k].y0 > sl[k].y1) sl[k] = { ...sl[k - 1 >= 0 ? k - 1 : k + 1] }; // fill gaps
const sm = sl.map((_, k) => { let y0 = 0, y1 = 0, z = 0, n = 0; for (let q = k - 3; q <= k + 3; q++) { const b = sl[Math.max(0, Math.min(NB - 1, q))]; y0 += b.y0; y1 += b.y1; z += b.z; n++; } return { yc: (y0 + y1) / (2 * n), hh: Math.max(0.05, (y1 - y0) / (2 * n)), hw: Math.max(0.05, z / n) }; });
const uvOf = (p) => {
  const uv = new Float32Array((p.pos.length / 3) * 2);
  for (let i = 0, j = 0; i < p.pos.length; i += 3, j += 2) {
    const x = p.pos[i], b = sm[Math.min(NB - 1, Math.floor((x - XMIN) / 0.1))];
    uv[j] = (x - XMIN) / (XMAX - XMIN);
    // angle round the slice's centre, normalised by its size: 0 bottom, .25 left (+z), .5 top, .75 right
    const a = Math.atan2(p.pos[i + 2] / b.hw, -(p.pos[i + 1] - b.yc) / b.hh);
    uv[j + 1] = ((a / (2 * Math.PI)) + 1) % 1;
  }
  return uv;
};

// ---- simplify + build the output document ----
const total = parts.reduce((s, p) => s + p.idx.length / 3, 0);
const out = new Document(); const buf = out.createBuffer();
const mats = {};
const matFor = (r) => mats[r] || (mats[r] = out.createMaterial(r));
const scene = out.createScene('car');
const simplifyPart = (p, target, dropTiny) => {
  const tri = p.idx.length / 3;
  if (dropTiny && tri < 2000) return null; // distant cars: skip the small bits
  const want = Math.max(12, Math.round(tri * target)) * 3;
  let idx = p.idx;
  if (want < idx.length) {
    const [res] = MeshoptSimplifier.simplify(p.idx, p.pos, 3, want, 0.02, ['LockBorder']);
    idx = res.length >= 3 ? res : p.idx;
    for (const err of [0.05, 0.15]) if (idx.length > want * 1.6) { const [res2] = MeshoptSimplifier.simplify(p.idx, p.pos, 3, want, err, []); if (res2.length >= 3) idx = res2; }
  }
  return idx;
};
const buildGroup = (name, lod, ratio, origin) => {
  const node = out.createNode(name + '_lod' + lod).setTranslation(origin ? [origin.x, origin.y, origin.z] : [0, 0, 0]);
  const mesh = out.createMesh(name + '_lod' + lod); let tris = 0;
  for (const r of Object.keys(groups[name])) {
    // merge every part of this role into one primitive (re-index, drop unused vertices)
    const P = [], Nn = [], U = [], I = [];
    for (const p of groups[name][r]) {
      const idx = simplifyPart(p, ratio, lod === 1); if (!idx) continue;
      const remap = new Map(), uv = r === 'paint' ? uvOf(p) : null;
      for (let t = 0; t < idx.length; t++) {
        const v = idx[t];
        let k = remap.get(v);
        if (k === undefined) {
          k = P.length / 3; remap.set(v, k);
          P.push(p.pos[v * 3] - (origin ? origin.x : 0), p.pos[v * 3 + 1] - (origin ? origin.y : 0), p.pos[v * 3 + 2] - (origin ? origin.z : 0));
          Nn.push(p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]);
          if (uv) U.push(uv[v * 2], uv[v * 2 + 1]);
        }
        I.push(k);
      }
    }
    if (!I.length) continue;
    tris += I.length / 3;
    const prim = out.createPrimitive()
      .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf))
      .setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(new Float32Array(Nn)).setBuffer(buf))
      .setIndices(out.createAccessor().setType('SCALAR').setArray(P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I)).setBuffer(buf))
      .setMaterial(matFor(r));
    if (U.length) prim.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(new Float32Array(U)).setBuffer(buf));
    mesh.addPrimitive(prim);
  }
  node.setMesh(mesh); scene.addChild(node);
  return tris;
};
const report = {};
for (const [lod, target] of [[0, +T0], [1, +T1]]) {
  const ratio = target / total; let tris = 0;
  for (const g of Object.keys(groups)) if (!g.startsWith('wheel_')) tris += buildGroup(g, lod, ratio, null); // wheels: the game builds perfectly round ones at the hubs
  report['lod' + lod] = tris;
}
out.getRoot().getAsset().extras = {
  title: '2027 Formula 1 Car', author: 'Abu Saif (https://sketchfab.com/abuhossain844)', license: 'CC-BY-4.0',
  source: 'https://sketchfab.com/3d-models/2027-formula-1-car-900b2d93db1b4fd7bfce436067e25287',
  changes: 'Rescaled, re-oriented, split into wheel and wing groups, simplified to two levels of detail, livery UVs added for PITWALL.',
  hubs, xmin: XMIN, xmax: XMAX,
};
await io.write(OUT, out);
console.log(JSON.stringify({ sourceTris: total, ...report, groups: Object.fromEntries(Object.entries(groups).map(([g, r]) => [g, Object.keys(r)])), hubs }, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
