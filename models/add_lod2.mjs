// Add a third level of detail (*_lod2, under 5k triangles) to the converted car model, simplified from *_lod1.
// Run after convert.mjs:  node add_lod2.mjs f1car.glb f1car.glb 0.15   (then rebuild f1car.glb.js as base64)
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
const [, , SRC, OUT, RATIO = '0.16'] = process.argv;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
const doc = await io.read(SRC), root = doc.getRoot(), scene = root.listScenes()[0], buf = root.listBuffers()[0];
const rep = {};
for (const node of root.listNodes().filter((n) => /_lod1$/.test(n.getName()))) {
  const name = node.getName().replace(/_lod1$/, '_lod2');
  const mesh = doc.createMesh(name); let tris = 0;
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION').getArray(), idx0 = prim.getIndices().getArray();
    const idx = new Uint32Array(idx0), tri = idx.length / 3;
    if (tri < 300) continue; // tiny bits vanish at this distance
    const want = Math.max(36, Math.round(tri * +RATIO)) * 3;
    let [res] = MeshoptSimplifier.simplify(idx, pos, 3, want, 0.03, []);
    for (const e of [0.08, 0.2]) if (res.length > want * 1.5) [res] = MeshoptSimplifier.simplify(idx, pos, 3, want, e, []);
    if (res.length > want * 1.5 && MeshoptSimplifier.simplifySloppy) { const [r2] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, want, 0.05); if (r2.length >= want * 0.5) res = r2; }
    if (res.length < 3) continue;
    // compact: keep only used vertices
    const remap = new Map(), attrs = {}, names = prim.listSemantics();
    for (const s of names) attrs[s] = { src: prim.getAttribute(s), out: [] };
    const I = [];
    for (const v of res) {
      let k = remap.get(v);
      if (k === undefined) { k = remap.size; remap.set(v, k); for (const s of names) { const a = attrs[s].src, n = a.getElementSize(), arr = a.getArray(); for (let j = 0; j < n; j++) attrs[s].out.push(arr[v * n + j]); } }
      I.push(k);
    }
    const p2 = doc.createPrimitive().setMaterial(prim.getMaterial());
    for (const s of names) p2.setAttribute(s, doc.createAccessor().setType(attrs[s].src.getType()).setArray(new Float32Array(attrs[s].out)).setBuffer(buf));
    p2.setIndices(doc.createAccessor().setType('SCALAR').setArray(remap.size > 65535 ? new Uint32Array(I) : new Uint16Array(I)).setBuffer(buf));
    mesh.addPrimitive(p2); tris += I.length / 3;
  }
  const n2 = doc.createNode(name).setTranslation(node.getTranslation()).setMesh(mesh);
  scene.addChild(n2); rep[name] = tris;
}
await io.write(OUT, doc);
console.log(JSON.stringify(rep));
