import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  join,
  flatten,
  reorder,
  quantize,
  textureCompress,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
import { shade } from './shade.mjs';
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const lin = (h) => {
  const c = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((x) => (x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92));
  return [...c, 1];
};
const C = {
  ivory: ['EAE3D4', 0.62],
  cocoa: ['5C4033', 0.6],
  terracotta: ['AA6046', 0.65],
  tan: ['C6AE90', 0.65],
  desert: ['DDC4A0', 0.7],
  darkbrown: ['3A2920', 0.6],
  buttercream: ['F3EBDC', 0.6],
  charcoal: ['2E2B29', 0.6],
  gold: ['C89B4B', 0.35, 0.85],
  soil: ['2E2118', 0.95],
  face: ['3F261B', 0.6],
  shade_ivory: ['F1E9DB', 0.55],
  shade_cream: ['F3EBDC', 0.55],
  shade_amber: ['C98B48', 0.5],
};
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(3)) {
  const d = await io.read(f);
  for (const m of d.getRoot().listMaterials()) {
    const c = C[m.getName()];
    if (c) {
      m.setBaseColorFactor(lin(c[0]))
        .setRoughnessFactor(c[1])
        .setMetallicFactor(c[2] ?? 0)
        .setDoubleSided(true);
    } else {
      m.setName('leaf')
        .setMetallicFactor(0)
        .setNormalTexture(null)
        .setMetallicRoughnessTexture(null)
        .setOcclusionTexture(null)
        .setRoughnessFactor(0.6)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.4)
        .setDoubleSided(true);
    }
  }
  for (const p of d
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())) {
    for (const s of p.listSemantics())
      if (
        /^(TANGENT|COLOR|TEXCOORD_[1-9])/.test(s) ||
        (s === 'TEXCOORD_0' && !p.getMaterial()?.getBaseColorTexture())
      )
        p.setAttribute(s, null);
  }
  shade(d);
  await d.transform(
    dedup(),
    flatten(),
    join(),
    weld(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 78 }),
    prune(),
    reorder({ encoder: MeshoptEncoder }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }),
  );
  d.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const o = process.argv[2] + '/' + f.split('/').pop();
  await io.write(o, d);
  console.log(
    o.split('/').pop(),
    Math.round(fs.statSync(o).size / 1024) + 'KB',
    d
      .getRoot()
      .listMaterials()
      .map((m) => m.getName())
      .join(','),
  );
}
