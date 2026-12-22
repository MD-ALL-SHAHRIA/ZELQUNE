import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const RAYS = 56;
/** How dark the deepest fold gets (0 = black). */
const FLOOR = 0.3;

/**
 * Soft shading in folds and under edges (ambient occlusion), stored as vertex colours: how much of
 * the room each point can see. A phone cannot work this out live; stored, it costs nothing.
 */
export function shade(doc) {
  const prims = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives());
  const solid = prims.filter((p) => p.getMaterial()?.getName() !== 'leaf');
  const parts = solid.map((p) => ({
    p,
    pos: p.getAttribute('POSITION').getArray(),
    nor: p.getAttribute('NORMAL').getArray(),
    idx: p.getIndices().getArray(),
  }));
  const pos = new Float32Array(parts.reduce((n, a) => n + a.pos.length, 0));
  const idx = new Uint32Array(parts.reduce((n, a) => n + a.idx.length, 0));
  let v = 0;
  let i = 0;
  for (const a of parts) {
    pos.set(a.pos, v * 3);
    for (const k of a.idx) idx[i++] = k + v;
    v += a.pos.length / 3;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setIndex(new BufferAttribute(idx, 1));
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new Vector3());
  const span = Math.max(size.x, size.y, size.z);
  const ground = geo.boundingBox.min.y;
  const bvh = new MeshBVH(geo);
  const reach = span * 0.4;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const ray = new Ray();
  const n = new Vector3();
  const t = new Vector3();
  const b = new Vector3();

  for (const a of parts) {
    const count = a.pos.length / 3;
    const out = new Uint8Array(count * 3);
    for (let q = 0; q < count; q++) {
      n.fromArray(a.nor, q * 3).normalize();
      t.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0)
        .cross(n)
        .normalize();
      b.crossVectors(n, t);
      let blocked = 0;
      for (let r = 0; r < RAYS; r++) {
        // Cosine-weighted directions around the normal.
        const u = (r + 0.5) / RAYS;
        const s = Math.sqrt(u);
        const angle = r * golden;
        ray.direction
          .copy(n)
          .multiplyScalar(Math.sqrt(1 - u))
          .addScaledVector(t, s * Math.cos(angle))
          .addScaledVector(b, s * Math.sin(angle));
        ray.origin.fromArray(a.pos, q * 3).addScaledVector(n, span * 0.0012);
        let far = bvh.raycastFirst(ray, DoubleSide, 0, reach)?.distance ?? Infinity;
        // The table counts too, but it is pale and throws some light back.
        if (ray.direction.y < 0) {
          const table = (ground - ray.origin.y) / ray.direction.y;
          if (table < far) far = table + reach * 0.45;
        }
        if (far < reach) blocked += 1 - (far / reach) ** 2;
      }
      const light = FLOOR + (1 - FLOOR) * (1 - blocked / RAYS) ** 1.25;
      // 24 steps: the eye sees no difference and the file stays small.
      out.fill(Math.round(Math.round(light * 24) * (255 / 24)), q * 3, q * 3 + 3);
    }
    a.p.setAttribute(
      'COLOR_0',
      doc
        .createAccessor()
        .setType('VEC3')
        .setArray(out)
        .setNormalized(true)
        .setBuffer(doc.getRoot().listBuffers()[0]),
    );
  }
}
