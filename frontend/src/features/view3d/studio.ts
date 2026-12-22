import {
  AdditiveBlending,
  Box3,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Scene,
  ShadowMaterial,
  Spherical,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Model3d } from './models';

const PRINT_SECONDS = 7;
const WARM = new Color('#ffb066');

export interface Studio {
  setLit(on: boolean): void;
  /** Builds the piece from the bottom up, like the printer does. */
  print(onDone: () => void): void;
  /** Turns the piece from the keyboard (radians). */
  turn(yaw: number, pitch: number): void;
  zoom(factor: number): void;
  dispose(): void;
}

/** A soft round glow for the table under a lit lamp. */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,190,120,0.85)');
  g.addColorStop(0.35, 'rgba(255,170,95,0.35)');
  g.addColorStop(1, 'rgba(255,160,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

/**
 * The 3D studio: one piece on a table, turned by touch, mouse or keys. The model is scaled so its
 * longest side is 1, which keeps lights and shadows the same for a pen cup and a lamp. It draws
 * only when something moves, so an open view does not drain a phone's battery.
 */
export async function createStudio(
  host: HTMLElement,
  url: string,
  model: Model3d,
  options: { lit: boolean; still: boolean; onProgress(share: number): void },
): Promise<Studio> {
  // Throws when the device has no WebGL: the dialog then shows its message.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(url, (e) => {
      if (e.total) options.onProgress(e.loaded / e.total);
    })
    .catch((error: unknown) => {
      renderer.dispose();
      throw error;
    });

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();

  // The piece, standing on y = 0 with its longest side 1 unit long.
  const piece = new Group();
  piece.add(gltf.scene);
  const raw = new Box3().setFromObject(gltf.scene);
  const products: Mesh[] = [];
  const greens: Mesh[] = [];
  gltf.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const name = (o.material as MeshStandardMaterial).name;
    (name === 'leaf' || name === 'soil' ? greens : products).push(o);
    o.castShadow = o.receiveShadow = true;
  });
  const span = raw.getSize(new Vector3());
  const scale = 1 / Math.max(span.x, span.y, span.z);
  piece.scale.setScalar(scale);
  const height = products.reduce((h, m) => Math.max(h, new Box3().setFromObject(m).max.y), 0);
  scene.add(piece);
  const box = new Box3().setFromObject(piece);
  const size = box.getSize(new Vector3());
  const centre = box.getCenter(new Vector3());

  // Light: a big soft key from the left, the room for everything else.
  const key = new DirectionalLight('#fff1df', 2.2);
  key.position.set(-1.3, 3.4, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(768, 768);
  key.shadow.radius = 9;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, top: 1.3, bottom: -0.9, far: 7 });
  scene.add(key);
  const table = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.15 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  // The bulb: a light inside, and a shade that glows brightest near it.
  const bulbAt = new Vector3(0, height * (model.bulb ?? 0), 0);
  const bulb = new PointLight(WARM, 0, 4, 1.6);
  bulb.position.copy(bulbAt);
  // What the table throws back at the lamp.
  const bounce = new HemisphereLight('#ffc48a', '#ffb070', 0);
  const glowMap = glowTexture();
  const pool = new Mesh(
    new CircleGeometry(0.85, 48),
    new MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.002;
  if (model.bulb) scene.add(bulb, bounce, pool);

  // Printing: everything above the layer line is cut away.
  const cut = new Plane(new Vector3(0, -1, 0), 10);
  const shades: { mat: MeshStandardMaterial; amber: boolean }[] = [];
  const seen = new Set<MeshStandardMaterial>();
  for (const m of products) {
    const mat = m.material as MeshStandardMaterial;
    if (seen.has(mat)) continue;
    seen.add(mat);
    mat.clippingPlanes = [cut];
    mat.clipShadows = true;
    if (!mat.name.startsWith('shade_')) continue;
    shades.push({ mat, amber: mat.name === 'shade_amber' });
    mat.emissive.set(mat.name === 'shade_amber' ? '#ff9d42' : '#ffcf9c');
    mat.emissiveIntensity = 0;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBulb = { value: bulbAt };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGlowPos;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvGlowPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vGlowPos;\nuniform vec3 uBulb;',
        )
        // Thin plastic lit from inside: bright near the bulb, darker where it turns away.
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float glowFar = distance(vGlowPos, uBulb);
          float glowFace = abs(dot(normalize(normal), normalize(vViewPosition)));
          totalEmissiveRadiance *= (0.35 + 0.65 * pow(glowFace, 1.3)) * (0.3 + 0.95 / (1.0 + 9.0 * glowFar * glowFar));`,
        );
    };
  }

  // A small brass nozzle drawing each layer.
  const nozzle = new Group();
  const tip = new Mesh(
    new ConeGeometry(0.028, 0.07, 24),
    new MeshStandardMaterial({ color: '#c89b4b', metalness: 0.9, roughness: 0.3 }),
  );
  tip.rotation.x = Math.PI;
  tip.position.y = 0.036;
  nozzle.add(tip);
  nozzle.visible = false;
  scene.add(nozzle);

  const camera = new PerspectiveCamera(30, 1, 0.05, 30);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(centre.x, size.y * 0.47, centre.z);
  controls.enablePan = false;
  controls.enableDamping = !options.still;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.9;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.autoRotate = !options.still;
  controls.autoRotateSpeed = 1.4;
  let dirty = true;
  controls.addEventListener('change', () => (dirty = true));
  controls.addEventListener('start', () => (controls.autoRotate = false));

  const reach = Math.hypot(size.x, size.z) / 2;
  let fitted = 0;
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // The whole piece fits, however tall or narrow the screen is.
    const v = MathUtils.degToRad(camera.fov) / 2;
    const fit =
      Math.max(reach / (Math.tan(v) * camera.aspect), (size.y * 0.62) / Math.tan(v)) * 1.02 +
      reach * 0.6;
    if (fitted) camera.position.sub(controls.target).multiplyScalar(fit / fitted);
    else camera.position.setFromSpherical(new Spherical(1, 1.28, 0.5)).multiplyScalar(fit);
    camera.position.add(controls.target);
    fitted = fit;
    controls.minDistance = fit * 0.32;
    controls.maxDistance = fit * 1.35;
    dirty = true;
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  resize();

  let light = options.lit && model.bulb ? 1 : 0;
  let lightGoal = light;
  function applyLight() {
    key.intensity = MathUtils.lerp(2.2, 0.22, light);
    scene.environmentIntensity = MathUtils.lerp(0.62, 0.1, light);
    bulb.intensity = light * 1.7;
    bounce.intensity = light * 0.32;
    (pool.material as MeshBasicMaterial).opacity = light * 0.5;
    for (const s of shades) s.mat.emissiveIntensity = light * (s.amber ? 1.9 : 2.1);
  }
  applyLight();

  let printing: { from: number; done: () => void } | null = null;
  const showGreens = (on: boolean) => greens.forEach((g) => (g.visible = on));

  let frame = 0;
  let last = performance.now();
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (light !== lightGoal) {
      const step = options.still ? 1 : dt * 2.2;
      light = MathUtils.clamp(light + Math.sign(lightGoal - light) * step, 0, 1);
      applyLight();
      dirty = true;
    }
    if (printing) {
      const t = (now - printing.from) / 1000 / PRINT_SECONDS;
      const y = Math.min(t, 1) * (height + 0.01);
      cut.constant = y;
      const a = now / 90;
      nozzle.position.set(
        centre.x + Math.cos(a) * size.x * 0.4,
        y,
        centre.z + Math.sin(a * 1.31) * size.z * 0.4,
      );
      dirty = true;
      if (t >= 1) {
        const { done } = printing;
        printing = null;
        cut.constant = 10;
        nozzle.visible = false;
        showGreens(true);
        done();
      }
    }
    controls.update(dt);
    if (!dirty) return;
    dirty = false;
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(tick);

  return {
    setLit(on) {
      lightGoal = on && model.bulb ? 1 : 0;
    },
    print(done) {
      showGreens(false);
      nozzle.visible = true;
      printing = { from: performance.now(), done };
    },
    turn(yaw, pitch) {
      controls.autoRotate = false;
      const s = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      s.theta += yaw;
      s.phi = MathUtils.clamp(s.phi + pitch, controls.minPolarAngle, controls.maxPolarAngle);
      camera.position.setFromSpherical(s).add(controls.target);
      dirty = true;
    },
    zoom(factor) {
      controls.autoRotate = false;
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
      dirty = true;
    },
    dispose() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        const mat = o.material as MeshStandardMaterial;
        mat.map?.dispose();
        mat.dispose();
      });
      env.dispose();
      glowMap.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
