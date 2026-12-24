import {
  Box3,
  Color,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PointLight,
  Scene,
  ShaderMaterial,
  Spherical,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Model3d } from './models';
import { livingLeaves } from './leaves';
import { fetchRoom, loadRoom, sunOf } from './room';
import { lampGlow, lensGlow, polishedTable, softShadow, studioRoom } from './stage';

const PRINT_SECONDS = 7;
/** Printed layers are 0.2 mm high; the models are in metres. */
const LAYER = 0.0002;
const WARM = new Color('#ffb27c');

export type View = 'whole' | 'close' | 'above' | 'size';

/** Where the measuring lines go, in pixels: up the side of the piece and along its foot. */
export interface Measure {
  side: { x: number; top: number; bottom: number };
  foot: { y: number; left: number; right: number };
}

/** In its room, or alone in the photo studio where it turns all the way round. */
export type Place = 'room' | 'studio';

export interface Studio {
  /** False when the room could not load: only the studio is there. */
  hasRoom: boolean;
  setPlace(place: Place): void;
  setLit(on: boolean): void;
  /** Builds the piece from the bottom up, like the printer does. */
  print(onDone: () => void): void;
  /** Moves the camera smoothly to a set view. */
  look(view: View): void;
  /** Turns the piece from the keyboard (radians). */
  turn(yaw: number, pitch: number): void;
  zoom(factor: number): void;
  dispose(): void;
}

interface Options {
  /** Start at night with the lamp coming on. */
  lit: boolean;
  /** The visitor asked for less motion. */
  still: boolean;
  /** Pixels at the top and bottom covered by the title and the buttons. */
  inset: { top: number; bottom: number };
  onProgress(share: number): void;
  /** The visitor took the camera: no set view is active any more. */
  onGrab(): void;
  /** In the size view: the measuring lines, whenever they move. */
  onMeasure(at: Measure): void;
}

/**
 * The surface of a printed piece: fine layer lines that show only up close (from afar they would
 * flicker), and for a lampshade a glow that is strongest near the bulb.
 */
function printedSurface(mat: MeshStandardMaterial, layer: number, bulb: Vector3 | null) {
  mat.customProgramCacheKey = () => (bulb ? 'printed-shade' : 'printed');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLayer = { value: layer };
    if (bulb) shader.uniforms.uBulb = { value: bulb };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    let fragment = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt; uniform float uLayer; uniform vec3 uBulb;
        // No two layers come out quite the same: a slow, uneven banding, as on a real print.
        float layerOf(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        float bandAt(float y) {
          float n = floor(y); return mix(layerOf(n), layerOf(n + 1.0), smoothstep(0.0, 1.0, y - n)) - 0.5;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wide = fwidth(vAt.y / uLayer);
        float band = bandAt(vAt.y / uLayer / 7.0) * (1.0 - smoothstep(2.0, 5.0, wide))
          + bandAt(vAt.y / uLayer / 23.0) * (1.0 - smoothstep(7.0, 16.0, wide));
        roughnessFactor = clamp(roughnessFactor + band * 0.1, 0.05, 1.0);
        diffuseColor.rgb *= 1.0 + band * 0.022;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float line = vAt.y / uLayer;
        vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float side = 1.0 - abs(dot(normal, up));
        float near = 1.0 - smoothstep(0.18, 0.5, fwidth(line));
        normal = normalize(normal + up * sin(line * 6.28318) * 0.3 * near * side + up * band * 0.035 * side);`,
      );
    if (bulb) {
      // Thin plastic lit from inside: bright near the bulb, darker where it turns away.
      fragment = fragment.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glowFar = distance(vAt, uBulb);
        float glowFace = abs(dot(normalize(normal), normalize(vViewPosition)));
        totalEmissiveRadiance *= (0.35 + 0.65 * pow(glowFace, 1.3)) * (0.2 + 1.15 / (1.0 + 13.0 * glowFar * glowFar));
        #ifdef USE_COLOR
          totalEmissiveRadiance *= mix(vec3(1.0), vColor.rgb, 0.5);
        #endif`,
      );
    }
    shader.fragmentShader = fragment;
  };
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
  options: Options,
): Promise<Studio> {
  // Throws when the device has no WebGL: the dialog then shows its message.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const roomFiles = fetchRoom(model.room);
  // Reported where the room is used; without this a piece that fails first would leave it unheard.
  roomFiles.catch(() => undefined);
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
  const env = studioRoom(renderer);
  scene.environment = env.texture;

  // The piece, standing on y = 0 with its longest side 1 unit long.
  const piece = new Group();
  piece.add(gltf.scene);
  const raw = new Box3().setFromObject(gltf.scene);
  const products: Mesh[] = [];
  const greens: Mesh[] = [];
  gltf.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const name = (o.material as MeshStandardMaterial).name;
    (/^(leaf|soil|bark)$/.test(name) ? greens : products).push(o);
    o.castShadow = o.receiveShadow = true;
  });
  const span = raw.getSize(new Vector3());
  const scale = 1 / Math.max(span.x, span.y, span.z);
  piece.scale.setScalar(scale);
  piece.updateMatrixWorld(true);
  scene.add(piece);
  // A piece without its room is still worth seeing.
  const room = await loadRoom(model.room, roomFiles, renderer, scale).catch(() => null);
  let inRoom = room !== null;
  const height = products.reduce((h, m) => Math.max(h, new Box3().setFromObject(m).max.y), 0);
  const box = new Box3().setFromObject(piece);
  const size = box.getSize(new Vector3());
  // Turns around the piece itself, not around a leaf that reaches out to one side.
  const solid = products.reduce((b, m) => b.expandByObject(m), new Box3());
  const centre = solid.getCenter(new Vector3());
  const radius = (b: Box3) =>
    Math.hypot(
      Math.max(b.max.x - centre.x, centre.x - b.min.x),
      Math.max(b.max.z - centre.z, centre.z - b.min.z),
    );
  const reach = (radius(box) + radius(solid)) / 2;

  const triangles = [...products, ...greens].reduce(
    (n, m) => n + (m.geometry.index?.count ?? 0) / 3,
    0,
  );
  type Shadow = Awaited<ReturnType<typeof softShadow>>;
  // The studio's own shadow is worked out when the studio is first asked for.
  const studioShade = new Group();
  scene.add(studioShade);
  let shadow: Shadow | null = null;
  const sun = room ? sunOf(model.room) : null;
  const sunShadow = sun ? await softShadow(renderer, scene, reach, size.y, triangles, sun) : null;
  if (sunShadow) scene.add(sunShadow.mesh);
  async function bakeStudioShadow() {
    // Only the piece may be there.
    const hidden = scene.children.filter((o) => o !== piece && o.visible);
    for (const o of hidden) o.visible = false;
    const made = await softShadow(renderer, scene, reach, size.y, triangles, null);
    for (const o of hidden) o.visible = true;
    shadow = made;
    studioShade.add(made.mesh);
  }
  if (!room) await bakeStudioShadow();

  // The big soft light on the left. Nothing on the table moves, so its shadow is drawn once.
  const key = new DirectionalLight('#fff0dc', 0);
  key.position.set(-1.9, 2.9, 1.9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0016;
  key.shadow.normalBias = 0.022;
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, top: 1.3, bottom: -0.9, far: 7 });

  // Two slim lights behind the piece that follow the camera: they draw its edges in the dark.
  const rims = [
    { light: new DirectionalLight('#ffe2c4', 0), side: 2.3, night: 2.4, day: 0.5 },
    { light: new DirectionalLight('#dfe6f2', 0), side: -2.15, night: 1.3, day: 0.25 },
  ];

  // The bulb: a light inside that the shade lets through and everything else blocks.
  const bulbAt = new Vector3(0, height * (model.bulb ?? 0), 0);
  const bulb = new PointLight(WARM, 0, 6, 1.7);
  bulb.position.copy(bulbAt);
  bulb.castShadow = true;
  bulb.shadow.mapSize.set(512, 512);
  bulb.shadow.radius = 5;
  bulb.shadow.bias = -0.004;
  bulb.shadow.normalBias = 0.002;
  bulb.shadow.camera.near = 0.02;
  bulb.shadow.autoUpdate = false;
  bulb.shadow.needsUpdate = true;
  // What the table throws back at the lamp.
  const bounce = new HemisphereLight('#ffcfa6', '#ffa672', 0);

  const seeThrough = new ShaderMaterial({
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); discard; }',
  });
  for (const m of products) {
    if (!(m.material as MeshStandardMaterial).name.startsWith('shade_')) continue;
    m.customDistanceMaterial = m.customDepthMaterial = seeThrough;
  }
  const glow = model.bulb ? await lampGlow(renderer, scene, bulbAt, size.y) : null;
  // Daylight does not pass through the shade, only the bulb's light does.
  for (const m of products) m.customDepthMaterial = undefined;
  scene.add(key, ...rims.flatMap((r) => [r.light, r.light.target]));
  if (glow) scene.add(bulb, bounce, ...glow.all);
  // Only now: the shadows above are worked out with nothing else on the table.
  if (room) scene.add(...room.all);
  if (glow && room) room.setLampShadow(glow.shadow.map, glow.shadow.view);

  // What only the eye sees: not mirrored in the table, and no source of glow.
  const effects = [
    studioShade,
    ...(sunShadow ? [sunShadow.mesh] : []),
    ...(glow?.all ?? []),
    ...(room?.all ?? []),
  ];
  // A room's table mirrors the things on it as well, but not itself.
  const table = polishedTable(centre, reach, [
    ...effects.filter((o) => !room?.all.includes(o)),
    ...(room?.unmirrored ?? []),
  ]);
  if (room) table.lend(room.mirror);
  scene.add(table.mesh);
  const lens = glow ? lensGlow() : null;

  // Printing: everything above the layer line is cut away.
  const cut = new Plane(new Vector3(0, -1, 0), 10);
  const shades: { mat: MeshStandardMaterial; amber: boolean }[] = [];
  const seen = new Set<MeshStandardMaterial>();
  for (const m of products) {
    const mat = m.material as MeshStandardMaterial;
    const shade = mat.name.startsWith('shade_');
    if (seen.has(mat)) continue;
    seen.add(mat);
    mat.clippingPlanes = [cut];
    mat.clipShadows = true;
    printedSurface(mat, LAYER * scale, shade ? bulbAt : null);
    if (!shade) continue;
    const amber = mat.name === 'shade_amber';
    shades.push({ mat, amber });
    mat.emissive.set(amber ? '#ff9d4a' : '#ffcf9f');
  }

  // The leaves let the sun through and move in a soft breeze.
  const breeze = { value: 0 };
  for (const m of greens) {
    const mat = m.material as MeshStandardMaterial;
    if (mat.name === 'leaf') livingLeaves(mat, breeze, scale, height);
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

  const camera = new PerspectiveCamera(26, 1, 0.05, 30);
  const controls = new OrbitControls(camera, canvas);
  const middle = new Vector3(centre.x, size.y * 0.48, centre.z);
  controls.target.copy(middle);
  controls.enablePan = false;
  controls.enableDamping = !options.still;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.85;
  controls.autoRotateSpeed = 0.9;
  // The close-up: the upper part of the piece, or of one pot in a set.
  const [aside, up] = model.focus ?? [0, 0.62];
  const detail = new Vector3(
    centre.x + (aside * (solid.max.x - solid.min.x)) / 2,
    height * up,
    centre.z,
  );
  let dirty = true;
  let measuring = false;
  let flight: {
    t: number;
    seconds: number;
    from: Spherical;
    to: Spherical;
    fromAt: Vector3;
    toAt: Vector3;
    spin: boolean;
  } | null = null;
  const grab = () => {
    flight = null;
    measuring = false;
    controls.autoRotate = false;
    options.onGrab();
  };
  controls.addEventListener('change', () => (dirty = true));
  controls.addEventListener('start', grab);

  let fitted = 0;
  const around = () => new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const place = (s: Spherical) => {
    camera.position.setFromSpherical(s).add(controls.target);
    camera.lookAt(controls.target);
    dirty = true;
  };
  const views: Record<View, () => [radius: number, phi: number, theta: number, at: Vector3]> = {
    // Further back in a room, to see where it stands.
    whole: () => (inRoom ? [fitted * stepBack(), 1.43, 0.3, middle] : [fitted, 1.3, 0.5, middle]),
    close: () => [fitted * 0.48, 1.36, 0.28, detail],
    above: () => [
      fitted * (inRoom ? 1.15 : 0.98),
      inRoom ? 0.85 : 0.62,
      inRoom ? 0.4 : 0.7,
      middle,
    ],
    // Straight on, with room for the measuring lines.
    size: () => {
      const edge = (solid.max.x - solid.min.x) / 2;
      const wide = Math.tan(MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
      const room = edge / wide / Math.max(0.3, 1 - 164 / host.clientWidth) + solid.max.z - centre.z;
      return [Math.max(fitted * 1.12, room), 1.45, 0, middle];
    },
  };
  // Small pieces need more room around them before a room shows.
  const stepBack = () =>
    MathUtils.clamp(1.35 + scale * 0.045, 1.5, 1.8) * (camera.aspect < 1 ? 1.08 : 1);
  function fly(view: View, seconds: number) {
    const [radius, phi, theta, at] = views[view]();
    const from = around();
    // The short way round.
    const turn = MathUtils.euclideanModulo(theta - from.theta + Math.PI, Math.PI * 2) - Math.PI;
    const to = new Spherical(radius, phi, from.theta + turn);
    controls.autoRotate = false;
    measuring = view === 'size';
    if (options.still) {
      controls.target.copy(at);
      return place(to);
    }
    const spin = view === 'whole';
    flight = { t: 0, seconds, from, to, fromAt: controls.target.clone(), toAt: at, spin };
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The piece stands in the middle of the free space between the title and the buttons.
    const { top, bottom } = options.inset;
    const free = Math.max(0.4, (h - top - bottom) / h);
    camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h);
    camera.updateProjectionMatrix();
    // The whole piece fits, however tall or narrow the screen is.
    const v = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const fit =
      Math.max((reach * 0.86) / (v * camera.aspect), (size.y * 0.5 + reach * 0.2) / (v * free)) +
      reach * 0.55;
    if (fitted) {
      const k = fit / fitted;
      camera.position.sub(controls.target).multiplyScalar(k).add(controls.target);
      if (flight) {
        flight.from.radius *= k;
        flight.to.radius *= k;
      }
    } else place(new Spherical(fit * 1.6, 1.12, inRoom ? -0.55 : -0.75));
    fitted = fit;
    controls.minDistance = fit * 0.22;
    controls.maxDistance = fit * 2;
    dirty = true;
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  resize();

  // Two dimmers: the daylight in the room and the bulb. A lamp opened at night starts in the dark.
  const night = { now: options.lit ? 1 : 0, goal: options.lit ? 1 : 0 };
  const lamp = { now: 0, goal: options.lit ? 1 : 0 };
  const tableShadow = () => (inRoom ? sunShadow : shadow);
  function applyLight() {
    const on = MathUtils.smoothstep(lamp.now, 0, 1);
    key.intensity = MathUtils.lerp(inRoom ? 3 : 2.7, 0.11, night.now);
    scene.environmentIntensity = MathUtils.lerp(inRoom ? 0.72 : 0.86, 0.15, night.now);
    tableShadow()?.setStrength(MathUtils.lerp(inRoom ? 0.8 : 0.95, 0.4, night.now));
    room?.setLight(night.now, on);
    bulb.intensity = on * 1.35;
    bounce.intensity = on * 0.42;
    for (const r of rims) r.light.intensity = MathUtils.lerp(r.day, r.night, night.now);
    table.setStrength(MathUtils.lerp(0.3, 0.6, night.now));
    glow?.set(on);
    // A room's own table shows the lamplight itself.
    if (glow && inRoom) glow.all[0]!.visible = false;
    for (const s of shades) s.mat.emissiveIntensity = on * (s.amber ? 1.5 : 1.3);
    dirty = true;
  }
  function setPlace(place: Place) {
    inRoom = place === 'room' && room !== null;
    if (room) room.visible = inRoom;
    studioShade.visible = !inRoom;
    if (sunShadow) sunShadow.mesh.visible = inRoom;
    if (inRoom && sun) key.position.copy(sun).multiplyScalar(3.9);
    else key.position.set(-1.9, 2.9, 1.9);
    key.shadow.needsUpdate = true;
    // The room has walls: you look around the piece from the front. The studio turns all the way.
    controls.minAzimuthAngle = inRoom ? -0.8 : -Infinity;
    controls.maxAzimuthAngle = inRoom ? 1.05 : Infinity;
    controls.minPolarAngle = inRoom ? 0.6 : 0.35;
    controls.maxPolarAngle = inRoom ? 1.5 : Math.PI / 2 - 0.02;
    controls.maxDistance = fitted * 2;
    table.mesh.visible = extras && !inRoom;
    scene.environment = inRoom && room ? room.env : env.texture;
    applyLight();
  }
  let extras = true;
  setPlace('room');

  let printing: { from: number; done: () => void } | null = null;
  const showGreens = (on: boolean) => greens.forEach((g) => (g.visible = on));

  let gone = false;
  let frame = 0;
  let drawn = 0;
  let slow = 0;
  let sway = 0;
  let calm = options.still;
  let last = performance.now();
  let paused = false;
  let opening = options.still ? 0 : 0.35;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (paused) return void (last = now);
    const gap = now - last;
    // A very slow device skips ahead, so nothing takes longer than it should.
    const dt = Math.min(gap / 1000, calm ? 1.5 : 0.12);
    last = now;
    // A phone that cannot keep up gets fewer pixels instead of a stutter.
    if (drawn > 4 && drawn < 60) {
      slow += gap > 200 ? 4 : gap > 34 ? 1 : 0;
      if (slow >= 8 && extras) {
        // First to go: the mirror in the table and the glow around the light.
        extras = table.mesh.visible = false;
        if (room) room.mirror.mirrorOn.value = 0;
        dirty = true;
      }
      if (slow >= 16 && renderer.getPixelRatio() > 1) {
        renderer.setPixelRatio(1);
        resize();
      }
      // Still too slow: no turning by itself, so it answers when touched.
      if (slow >= 24) {
        calm = true;
        controls.autoRotate = false;
      }
    }
    opening -= dt;
    if (night.now !== night.goal || (lamp.now !== lamp.goal && opening <= 0)) {
      // The first time, the lamp comes on slowly, like a real one on a dimmer.
      const step = options.still ? 1 : dt * (opening > -2 ? 0.7 : 1.5);
      night.now += MathUtils.clamp(night.goal - night.now, -step, step);
      lamp.now += MathUtils.clamp(lamp.goal - lamp.now, -step, step);
      applyLight();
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
      key.shadow.needsUpdate = true;
      tableShadow()?.setStrength(0.95 * Math.min(1, 0.35 + t));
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
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.seconds);
      const { t, from, to, fromAt, toAt, spin } = flight;
      const k = 1 - (1 - t) ** 4;
      controls.target.lerpVectors(fromAt, toAt, k);
      place(
        new Spherical(
          MathUtils.lerp(from.radius, to.radius, k),
          MathUtils.lerp(from.phi, to.phi, k),
          MathUtils.lerp(from.theta, to.theta, k),
        ),
      );
      if (t === 1) {
        flight = null;
        controls.autoRotate = spin && !calm;
      }
    } else {
      // In a room it sways gently from side to side.
      sway = controls.autoRotate ? sway + dt * 0.35 : 0;
      controls.autoRotateSpeed = inRoom ? 0.9 * Math.cos(sway) : 0.9;
      controls.update(dt);
    }
    if (!dirty) return;
    dirty = false;
    drawn++;
    if (!options.still) breeze.value += dt;
    const { theta: facing, radius: away } = around();
    // Like a camera, less exposure when a lit shade fills the picture.
    const near = 1 - MathUtils.smoothstep(away / fitted, 0.4, 0.95);
    renderer.toneMappingExposure = 1 - 0.42 * near * lamp.now;
    for (const { light, side } of rims) {
      light.position.set(Math.sin(facing + side), 0.55, Math.cos(facing + side)).multiplyScalar(3);
    }
    if (extras && inRoom && room) {
      room.cutBelow(true);
      table.update(renderer, scene, camera, controls.target, room.behind);
      room.cutBelow(false);
      room.mirror.mirrorOn.value = 1;
      room.mirror.mirrorHigh.value = canvas.height / 2;
    } else if (extras) table.update(renderer, scene, camera, controls.target);
    if (inRoom) room?.update(camera, fitted / away);
    renderer.render(scene, camera);
    if (extras && lens && lamp.now > 0) {
      lens.draw(renderer, scene, camera, MathUtils.smoothstep(lamp.now, 0, 1), [
        table.mesh,
        ...effects,
      ]);
    }
    if (measuring) options.onMeasure(measure());
  }
  /** The outline of the pots themselves (not their plants) on the screen. */
  function measure(): Measure {
    const { clientWidth: w, clientHeight: h } = host;
    const pixel = (x: number, y: number, z: number) => {
      const p = new Vector3(x, y, z).project(camera);
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    };
    const left = pixel(solid.min.x, 0, centre.z);
    const right = pixel(solid.max.x, 0, centre.z);
    const front = pixel(centre.x, 0, solid.max.z);
    return {
      side: { x: right.x + 14, top: pixel(centre.x, height, centre.z).y, bottom: left.y },
      foot: { y: front.y + 22, left: left.x, right: right.x },
    };
  }

  // The graphics programs are prepared in the background too.
  await renderer.compileAsync(scene, camera);
  last = performance.now();
  fly('whole', 2);
  frame = requestAnimationFrame(tick);

  return {
    hasRoom: room !== null,
    setPlace(place) {
      const show = () => {
        setPlace(place);
        fly('whole', 1.4);
      };
      if (place === 'room' || shadow) return show();
      if (paused) return;
      paused = true;
      void bakeStudioShadow().then(() => {
        paused = false;
        if (!gone) show();
      });
    },
    setLit(on) {
      night.goal = lamp.goal = on && model.bulb ? 1 : 0;
    },
    print(done) {
      showGreens(false);
      nozzle.visible = true;
      printing = { from: performance.now(), done };
    },
    look: (view) => fly(view, 1.6),
    turn(yaw, pitch) {
      grab();
      const s = around();
      s.theta = MathUtils.clamp(s.theta + yaw, controls.minAzimuthAngle, controls.maxAzimuthAngle);
      s.phi = MathUtils.clamp(s.phi + pitch, controls.minPolarAngle, controls.maxPolarAngle);
      place(s);
    },
    zoom(factor) {
      grab();
      const s = around();
      s.radius = MathUtils.clamp(s.radius * factor, controls.minDistance, controls.maxDistance);
      place(s);
    },
    dispose() {
      gone = true;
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
      seeThrough.dispose();
      shadow?.dispose();
      sunShadow?.dispose();
      room?.dispose();
      table.dispose();
      lens?.dispose();
      for (const r of rims) r.light.dispose();
      glow?.dispose();
      env.dispose();
      key.dispose();
      bulb.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
