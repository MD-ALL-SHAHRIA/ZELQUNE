// Replants a finished model with real plants and soil (docs/3d-models.md).
// node plants.mjs pots <model.glb> <slug> <pots.json>       writes down where its pots are
// node plants.mjs plant <model.glb> <plants.glb> <out.glb>  puts in what plants.py made
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dequantize,
  flatten,
  join,
  mergeDocuments,
  prune,
  quantize,
  reorder,
  textureCompress,
  unpartition,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const heart = { model: 'potted_plant_02', parts: ['potted_plant_02_leaves'] };
const calathea = { model: 'calathea_orbifolia_01', parts: ['calathea_orbifolia_01_b'] };
const anthurium = (v) => ({ model: 'anthurium_botany_01', parts: [`anthurium_botany_01_${v}`] });
/** What grows in each pot, from left to right; width in metres. */
const PLANTS = {
  'fairy-tree-planter': [
    {
      model: 'pachira_aquatica_01',
      parts: ['pachira_aquatica_01_bark_b', 'pachira_aquatica_01_leaves_b'],
      width: 0.175,
      turn: 20,
    },
  ],
  'crescent-planter-set': [
    { ...anthurium('c'), width: 0.25, turn: 20 },
    { ...calathea, width: 0.18, turn: -30 },
  ],
  'drape-tulip-planter-duo': [
    { ...heart, width: 0.25, turn: 200 },
    { ...calathea, width: 0.21, turn: 40 },
  ],
  'spiral-tide-planter-pair': [
    { ...heart, width: 0.2, turn: 30 },
    { ...anthurium('b'), width: 0.16, turn: -20 },
  ],
};
const GREEN = /^(leaf|soil|bark)/;
const [, , job, model, ...rest] = process.argv;
const d = await io.read(model);
const root = d.getRoot();

if (job === 'pots') {
  const [slug, out] = rest;
  await d.transform(dequantize());
  const at = [];
  for (const node of root.listNodes()) {
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      if (p.getMaterial()?.getName() !== 'soil') continue;
      const a = p.getAttribute('POSITION');
      const m = node.getWorldMatrix();
      for (let i = 0; i < a.getCount(); i++) {
        const [x, y, z] = a.getElement(i, []);
        at.push([0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]));
      }
    }
  }
  // Blender's axes: x, -z, y. Two pots stand side by side.
  const plants = PLANTS[slug];
  const xs = at.map((p) => p[0]);
  const half = (Math.min(...xs) + Math.max(...xs)) / 2;
  const pots = plants.map((plant, i) => {
    const own = plants.length === 1 ? at : at.filter((p) => p[0] < half === (i === 0));
    const [lo, hi] = [Math.min, Math.max].map((f) =>
      [0, 1, 2].map((k) => f(...own.map((p) => p[k]))),
    );
    const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
    return { ...plant, at: [c[0], -c[2], c[1]], radius: (hi[0] - lo[0]) / 2 };
  });
  fs.writeFileSync(out, JSON.stringify(pots, null, 1));
  console.log(
    slug,
    pots.map((p) => [p.model, ...p.at, p.radius].join(' ')),
  );
} else {
  const [plants, out] = rest;
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives()))
    if (GREEN.test(p.getMaterial()?.getName() ?? '')) p.dispose();
  const scene = root.listScenes()[0];
  mergeDocuments(d, await io.read(plants));
  for (const s of root.listScenes().slice(1)) {
    for (const n of s.listChildren()) scene.addChild(n);
    s.dispose();
  }
  for (const m of root.listMaterials()) {
    const kind = GREEN.exec(m.getName())?.[1];
    if (!kind) continue;
    m.setName(kind)
      .setMetallicFactor(0)
      .setOcclusionTexture(null)
      .setDoubleSided(kind === 'leaf');
    if (kind === 'leaf') m.setAlphaMode('MASK').setAlphaCutoff(0.45);
    else m.setAlphaMode('OPAQUE');
  }
  // Some scans have a black ground around the leaf that would show as an outline: cut it off, and
  // let the leaf's own green run on underneath.
  for (const m of root.listMaterials()) {
    const t = m.getName() === 'leaf' ? m.getBaseColorTexture() : null;
    if (!t || !/potted_plant_02/.test(t.getName() + t.getURI())) continue;
    const size = 1024;
    const px = await sharp(t.getImage()).resize(size, size).removeAlpha().raw().toBuffer();
    const n = size * size;
    const own = Buffer.alloc(n);
    for (let i = 0; i < n; i++)
      own[i] = Math.max(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]) > 34 ? 255 : 0;
    const one = { raw: { width: size, height: size, channels: 1 } };
    const alpha = await sharp(own, one).median(5).blur(1.6).extractChannel(0).raw().toBuffer();
    const sum = Buffer.alloc(n * 3);
    for (let i = 0; i < n * 3; i++) sum[i] = alpha[(i / 3) | 0] > 200 ? px[i] : 0;
    const kept = Buffer.alloc(n);
    for (let i = 0; i < n; i++) kept[i] = alpha[i] > 200 ? 255 : 0;
    const three = { raw: { width: size, height: size, channels: 3 } };
    const wide = await sharp(sum, three).blur(8).raw().toBuffer();
    const share = await sharp(kept, one).blur(8).extractChannel(0).raw().toBuffer();
    const out = Buffer.alloc(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++)
        out[i * 4 + k] = kept[i]
          ? px[i * 3 + k]
          : Math.min(255, (wide[i * 3 + k] * 255) / Math.max(24, share[i]));
      // Steeper than it is wide, so the cut runs just inside the leaf.
      out[i * 4 + 3] = Math.max(0, Math.min(255, (alpha[i] - 110) * 2.2));
    }
    t.setImage(
      await sharp(out, { raw: { width: size, height: size, channels: 4 } })
        .png()
        .toBuffer(),
    );
    t.setMimeType('image/png');
  }
  const small = (slots, size, quality, pattern = null) =>
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      slots,
      pattern,
      resize: [size, size],
      quality,
    });
  await d.transform(
    dequantize(),
    prune(),
    flatten(),
    join(),
    weld(),
    // Bark and soil are only ever seen small.
    small(/./, 512, 74, /bark|_pot_/),
    small(/baseColor/, 1024, 82),
    small(/normal/, 1024, 72),
    small(/metallicRoughness/, 512, 70),
    prune(),
    unpartition(),
    reorder({ encoder: MeshoptEncoder }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }),
  );
  d.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(out, d);
  console.log(out.split('/').pop(), Math.round(fs.statSync(out).size / 1024) + ' KB');
}
