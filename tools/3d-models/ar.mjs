// Makes the files a phone's own camera app shows in the customer's room (docs/3d-models.md):
// frontend/public/ar/<slug>.glb for Android (Scene Viewer) and <slug>.usdz for iPhone (Quick Look).
// Run on a Mac, from a folder that has the packages: node ar.mjs <frontend folder> [slug…]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dequantize, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { execFileSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';

const [, , front, ...only] = process.argv;
const need = createRequire(path.resolve(front, 'package.json'));
const { chromium } = need('@playwright/test');
const three = path.resolve(path.dirname(need.resolve('three')), '..');
const models = path.resolve(front, 'public/models');
const out = path.resolve(front, 'public/ar');
const slugs = only.length
  ? only
  : fs
      .readdirSync(models)
      .filter((f) => f.endsWith('.glb'))
      .map((f) => f.slice(0, -4));
fs.mkdirSync(out, { recursive: true });
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
/** A lamp stands in the customer's room with its light on. */
const GLOW = {
  shade_ivory: [0.5, 0.36, 0.22],
  shade_cream: [0.5, 0.36, 0.22],
  shade_amber: [0.62, 0.27, 0.08],
};
const TRIANGLES = 70_000;

for (const slug of slugs) {
  const d = await io.read(`${models}/${slug}.glb`);
  const root = d.getRoot();
  await d.transform(dequantize());
  for (const m of root.listMaterials()) {
    const glow = GLOW[m.getName()];
    if (glow) m.setEmissiveFactor(glow);
    // Phones light the piece themselves: the plain maps are enough.
    m.setOcclusionTexture(null);
  }
  const all = root.listMeshes().flatMap((m) => m.listPrimitives());
  // The shading painted on the corners would stop the surface from being simplified.
  for (const p of all) p.setAttribute('COLOR_0', null);
  const count = () => all.reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);
  const ratio = Math.min(1, TRIANGLES / count());
  await d.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.0012 }),
    textureCompress({
      encoder: sharp,
      targetFormat: 'jpeg',
      slots: /^(?!baseColor).*/,
      resize: [512, 512],
      quality: 80,
    }),
  );
  // Leaves are cut out by their picture, so that one keeps its see-through part.
  for (const t of root.listTextures()) {
    if (t.getMimeType() !== 'image/webp') continue;
    const image = sharp(t.getImage()).resize(1024, 1024, { fit: 'inside' });
    const solid = (await image.clone().stats()).isOpaque;
    t.setImage(
      await (solid ? image.jpeg({ quality: 84 }) : image.png({ palette: true })).toBuffer(),
    );
    t.setMimeType(solid ? 'image/jpeg' : 'image/png');
  }
  for (const e of root.listExtensionsUsed())
    if (e instanceof EXTMeshoptCompression || e instanceof EXTTextureWebP) e.dispose();
  await d.transform(prune());
  await io.write(`${out}/${slug}.glb`, d);
  console.log(slug, Math.round(count()), 'triangles', kb(`${out}/${slug}.glb`), extensions(root));
}
function kb(f) {
  return Math.round(fs.statSync(f).size / 1024) + ' KB';
}
function extensions(root) {
  return (
    root
      .listExtensionsUsed()
      .map((e) => e.extensionName)
      .join(',') || 'no extensions'
  );
}

// The iPhone file: three writes the scene, Apple's own tools pack it.
const page = `<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
window.pack = async (slug) => {
  const { scene } = await new GLTFLoader().loadAsync('/ar/' + slug + '.glb');
  scene.traverse((o) => { if (o.material?.name === 'leaf') o.material.alphaTest = 0.45; });
  const bytes = await new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 1024 });
  await fetch('/save/' + slug, { method: 'POST', body: bytes });
};
</script>`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-'));
const server = http.createServer((req, res) => {
  if (req.method === 'POST') {
    const parts = [];
    req.on('data', (c) => parts.push(c));
    req.on('end', () => {
      fs.writeFileSync(`${tmp}/${path.basename(req.url)}.zip`, Buffer.concat(parts));
      res.end();
    });
    return;
  }
  const at = req.url.startsWith('/three/')
    ? path.join(three, req.url.slice(7))
    : req.url.startsWith('/ar/')
      ? path.join(out, req.url.slice(4))
      : null;
  if (!at) return res.setHeader('content-type', 'text/html').end(page);
  res.setHeader('content-type', at.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary');
  fs.createReadStream(at)
    .on('error', () => res.writeHead(404).end())
    .pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch();
const tab = await browser.newPage();
tab.on('pageerror', (e) => console.error(e.message));
await tab.goto(`http://127.0.0.1:${server.address().port}/`);
await tab.waitForFunction(() => 'pack' in window);
for (const slug of slugs) {
  await tab.evaluate((s) => window.pack(s), slug);
  const dir = `${tmp}/${slug}`;
  execFileSync('unzip', ['-q', `${tmp}/${slug}.zip`, '-d', dir]);
  const list = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((f) => (f.isDirectory() ? list(`${d}/${f.name}`) : [`${d}/${f.name}`]));
  // Pictures that hide nothing become JPEG: a third of the size.
  const renamed = [];
  for (const f of list(dir).filter((f) => f.endsWith('.png'))) {
    const image = sharp(f);
    if (!(await image.clone().stats()).isOpaque) {
      fs.writeFileSync(f, await image.png({ palette: true }).toBuffer());
      continue;
    }
    fs.writeFileSync(f.replace(/png$/, 'jpg'), await image.jpeg({ quality: 84 }).toBuffer());
    fs.rmSync(f);
    renamed.push(path.basename(f));
  }
  for (const f of list(dir).filter((f) => f.endsWith('.usda'))) {
    let text = fs.readFileSync(f, 'utf8');
    for (const r of renamed) text = text.replaceAll(r, r.replace(/png$/, 'jpg'));
    // The binary form is much smaller; the name inside stays the same, USD reads either.
    fs.writeFileSync(`${f}.usda`, text);
    execFileSync('usdcat', [`${f}.usda`, '-o', f, '--usdFormat', 'usdc'].slice(0, 3).concat([]), {
      stdio: 'pipe',
    });
    fs.rmSync(`${f}.usda`);
  }
  const root = list(dir).find((f) => /model\.usda$/.test(f));
  const usdc = root.replace(/a$/, 'c');
  execFileSync('usdcat', ['--flatten', root, '-o', usdc]);
  const target = `${out}/${slug}.usdz`;
  fs.rmSync(target, { force: true });
  execFileSync('usdzip', [target, '--arkitAsset', path.basename(usdc)], { cwd: dir });
  let verdict = 'ARKit: ok';
  try {
    execFileSync('usdchecker', ['--arkit', target], { stdio: 'pipe' });
  } catch (e) {
    verdict = `ARKit: ${String(e.stdout)}${String(e.stderr)}`.trim();
  }
  console.log(slug, kb(target), verdict);
}
await browser.close();
server.close();
fs.rmSync(tmp, { recursive: true });
