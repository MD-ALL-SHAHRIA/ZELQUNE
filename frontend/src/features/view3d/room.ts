import {
  BackSide,
  type BufferGeometry,
  Group,
  HalfFloatType,
  ImageBitmapLoader,
  LinearFilter,
  Matrix4,
  Mesh,
  NoBlending,
  NoColorSpace,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { RoomName } from './models';
import { breathe, type Mirror } from './stage';

/**
 * The rooms a piece can stand in. Their light is worked out beforehand in Blender and stored in
 * pictures (tools/3d-models/rooms.py), so a phone only has to show them.
 */

/** Raise it when a room file changes, so browsers fetch the new one. */
const ROOMS_VERSION = 3;

/** Where the sun stands in each room (as in rooms.py). */
const SUN: Record<RoomName, [number, number, number]> = {
  bedside: [-1.9, 1.55, 1],
  window: [-1.9, 1.35, 1.35],
  desk: [-1.9, 1.5, 1.1],
};

type Part = 'top' | 'near' | 'far';
type State = 'day' | 'night' | 'lamp';

/** Pictures hold light up to these values (rooms_develop.py). */
const HELD: Record<State, number> = { day: 4, night: 2, lamp: 4 };

/** Develops light like film: bright parts roll off softly and lose colour (three's AgX). */
const FILM = `${ShaderChunk.tonemapping_pars_fragment
  .replace('uniform float toneMappingExposure;', '')
  .replaceAll('toneMappingExposure', '1.0')}
  vec3 film(vec3 light) {
    vec3 c = pow(AgXToneMapping(light), vec3(1.12)) * 1.08;
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return clamp(mix(vec3(grey), c, 1.12), 0.0, 1.0);
  }`;

/** Unpacked by the browser in the background: as an <img> it would freeze the page when first drawn. */
const load = (url: string) =>
  new ImageBitmapLoader()
    .setOptions({ colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    .loadAsync(url)
    .then((image) => {
      const t = new Texture(image);
      t.colorSpace = SRGBColorSpace;
      t.flipY = false;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    });

const statesOf = (name: RoomName): State[] =>
  name === 'bedside' ? ['day', 'night', 'lamp'] : ['day'];
const parts: Part[] = ['top', 'near', 'far'];

/** Starts the downloads of a room; asked for at the same time as the piece, not after it. */
export function fetchRoom(name: RoomName) {
  const at = (file: string) => `/models/rooms/${name}${file}?v=${ROOMS_VERSION}`;
  return Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(at('.glb')),
    new HDRLoader().loadAsync(at('_around.hdr')),
    load(`/models/rooms/garden.webp?v=${ROOMS_VERSION}`),
    load(at('_surface.webp')),
    load(at('_relief.webp')),
    ...parts.flatMap((p) => statesOf(name).map((s) => load(at(`_${s}_${p}.webp`)))),
  ]);
}

export async function loadRoom(
  name: RoomName,
  files: ReturnType<typeof fetchRoom>,
  renderer: WebGLRenderer,
  scale: number,
) {
  const states = statesOf(name);
  const [gltf, around, garden, surface, relief, ...light] = await files;
  // One at a time to the graphics chip, so the page can answer in between.
  const pictures = [garden, surface, relief, ...light];
  relief.colorSpace = NoColorSpace;
  for (const t of [surface, relief]) t.wrapS = t.wrapT = RepeatWrapping;
  for (const t of pictures) {
    renderer.initTexture(t);
    await breathe();
  }
  const picture = (p: Part, s: State): Texture | null =>
    light[parts.indexOf(p) * states.length + states.indexOf(s)] ?? null;
  // The light of this room, for the piece to stand in.
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(around);
  pmrem.dispose();
  around.dispose();

  /** What the table mirrors; filled in by `polishedTable`. */
  const mirror: Mirror = {
    mirrorMap: { value: null },
    mirrorView: { value: new Matrix4() },
    mirrorEye: { value: new Vector3() },
    mirrorHigh: { value: 1 },
    mirrorOn: { value: 0 },
  };
  const material = (part: Part) =>
    new ShaderMaterial({
      defines: { ...(states.length > 1 && { LAMP: 1 }), ...(part === 'top' && { TOP: 1 }) },
      uniforms: {
        day: { value: picture(part, 'day') },
        nightMap: { value: states.length > 1 ? picture(part, 'night') : null },
        lampMap: { value: states.length > 1 ? picture(part, 'lamp') : null },
        night: { value: 0 },
        lamp: { value: 0 },
        shadow: { value: null },
        view: { value: new Matrix4() },
        lowest: { value: -1e3 },
        surface: { value: surface },
        relief: { value: relief },
        ...mirror,
      },
      vertexShader: `varying vec2 vUv; varying vec2 vAt; varying vec3 vWorld; uniform mat4 view;
        #ifdef TOP
          attribute vec2 uv1; varying vec2 vTile;
        #endif
        void main() {
          vUv = uv;
          #ifdef TOP
            vTile = uv1;
          #endif
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vAt = (view * w).xy * 0.5 + 0.5;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `uniform sampler2D day; uniform float lowest;
        varying vec2 vUv; varying vec2 vAt; varying vec3 vWorld;
        #ifdef LAMP
          uniform sampler2D nightMap; uniform sampler2D lampMap; uniform sampler2D shadow;
          uniform float night; uniform float lamp;
        #endif
        #ifdef TOP
          uniform sampler2D surface; uniform sampler2D relief; varying vec2 vTile;
          uniform sampler2D mirrorMap; uniform mat4 mirrorView; uniform vec3 mirrorEye;
          uniform float mirrorHigh; uniform float mirrorOn;
        #endif
        ${FILM}
        void main() {
          if (vWorld.y < lowest) discard;
          vec3 c = texture2D(day, vUv).rgb * ${HELD.day.toFixed(1)};
          #ifdef LAMP
            c = mix(c, texture2D(nightMap, vUv).rgb * ${HELD.night.toFixed(1)}, night);
            vec3 glow = texture2D(lampMap, vUv).rgb * ${HELD.lamp.toFixed(1)} * lamp;
            #ifdef TOP
              // The shadow this very lamp throws on the table.
              glow *= 1.0 - 0.9 * texture2D(shadow, vAt).a;
            #endif
            c += glow;
          #endif
          #ifdef TOP
            c = film(c * texture2D(surface, vTile).rgb);
            if (mirrorOn > 0.0 && vWorld.y > -0.004) {
              // The table mirrors the room and the piece: more at a low angle, blurred by its grain.
              vec3 detail = texture2D(relief, vTile).rgb;
              vec3 look = normalize(mirrorEye - vWorld);
              vec4 p = mirrorView * vec4(vWorld, 1.0);
              vec2 at = p.xy / p.w * 0.5 + 0.5 + (detail.xy - 0.5) * vec2(0.02, 0.05);
              float wide = 0.004 + 0.04 * detail.b * detail.b;
              float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
              float lod = log2(max(1.0, wide * mirrorHigh * 0.55));
              vec3 sum = vec3(0.0);
              for (int i = 0; i < 10; i++) {
                float a = turn + float(i) * 2.39996;
                float r = sqrt((float(i) + 0.5) / 10.0) * wide;
                // A rough table draws reflections out towards the eye.
                sum += textureLod(mirrorMap, at + r * vec2(cos(a) * 0.6, sin(a) * 2.2), lod).rgb;
              }
              float shine = 0.04 + 0.96 * pow(1.0 - clamp(look.y, 0.0, 1.0), 5.0);
              float k = min(0.5, shine * 1.25 * (1.0 - detail.b)) * mirrorOn;
              c = c * (1.0 - k) + min(sum / 10.0, vec3(1.4)) * k;
            }
          #else
            c = film(c);
          #endif
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      toneMapped: false,
    });

  const group = new Group();
  const behind = new Scene();
  const farGroup = new Group();
  const topGroup = new Group();
  behind.add(farGroup);
  // Outside the window: a real garden.
  const beyond = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      garden: { value: garden },
      night: { value: 0 },
    },
    vertexShader: `varying vec3 vTo; void main() {
      vTo = position;
      gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    }`,
    fragmentShader: `uniform sampler2D garden; uniform float night; varying vec3 vTo;
      ${FILM}
      void main() {
        vec3 to = normalize(vTo);
        vec2 at = vec2(atan(to.z, to.x) / 6.28318 + 0.5, 0.5 - asin(clamp(to.y, -1.0, 1.0)) / 3.14159);
        vec3 day = textureLod(garden, at, 1.0).rgb * 4.0;
        vec3 dark = dot(day, vec3(0.33)) * vec3(0.012, 0.022, 0.05) + vec3(0.004, 0.008, 0.02);
        gl_FragColor = vec4(film(mix(day, dark, night)), 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  const sphere = new Mesh(new SphereGeometry(10, 32, 16), beyond);
  // Always around the camera, so it is never cut off.
  sphere.frustumCulled = false;
  sphere.renderOrder = -1;
  behind.add(sphere);
  const materials: ShaderMaterial[] = [beyond];
  const geometries: BufferGeometry[] = [sphere.geometry];
  for (const o of [...gltf.scene.children]) {
    if (!(o instanceof Mesh)) continue;
    const part = parts.find((p) => p === o.name) ?? 'near';
    o.material = material(part);
    materials.push(o.material as ShaderMaterial);
    geometries.push(o.geometry as BufferGeometry);
    (part === 'far' ? farGroup : part === 'top' ? topGroup : group).add(o);
  }
  // The room is in metres; the piece's longest side is 1.
  for (const g of [group, topGroup, farGroup]) g.scale.setScalar(scale);
  group.position.y = topGroup.position.y = -0.001;
  behind.updateMatrixWorld(true);

  // What is behind the piece is drawn apart and out of focus, as a camera sees it.
  const targets = [0, 1].map(
    () => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter }),
  ) as [WebGLRenderTarget, WebGLRenderTarget];
  targets[0].samples = 2;
  const vertexShader =
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
  const blurring = new ShaderMaterial({
    uniforms: { map: { value: null }, by: { value: new Vector2() } },
    vertexShader,
    fragmentShader: `uniform sampler2D map; uniform vec2 by; varying vec2 vUv;
      void main() {
        vec3 c = vec3(0.0); float n = 0.0;
        for (int i = -7; i <= 7; i++) {
          float w = exp(-float(i * i) / 22.0);
          c += texture2D(map, vUv + by * float(i)).rgb * w; n += w;
        }
        gl_FragColor = vec4(c / n, 1.0);
      }`,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const blur = new FullScreenQuad(blurring);
  const showing = new ShaderMaterial({
    uniforms: { map: { value: targets[0].texture } },
    vertexShader,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(map, vUv).rgb;
        float edge = length((vUv - vec2(0.5, 0.55)) * vec2(1.0, 0.9));
        c *= 1.0 - 0.55 * smoothstep(0.32, 0.85, edge);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const backdrop = new Mesh(new PlaneGeometry(2, 2), showing);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -100;
  // three draws see-through things last: this one must come first.
  showing.transparent = false;

  const size = new Vector2();
  const all: Object3D[] = [group, topGroup, backdrop];
  return {
    env: env.texture,
    mirror,
    /** Behind everything, also in the mirror. */
    behind,
    /** What the table must not mirror: itself and the flat backdrop. */
    unmirrored: [topGroup, backdrop],
    /** In the mirror the room starts at the table top: nothing below it may be in the way. */
    cutBelow(on: boolean) {
      for (const m of materials) if (m.uniforms.lowest) m.uniforms.lowest.value = on ? 0 : -1e3;
    },
    /** To add to the picture; not mirrored in the table and no source of glow. */
    all,
    set visible(on: boolean) {
      for (const o of all) o.visible = on;
    },
    get visible() {
      return backdrop.visible;
    },
    setLight(night: number, lamp: number) {
      for (const m of materials) {
        m.uniforms.night!.value = night;
        if (m.uniforms.lamp) m.uniforms.lamp.value = lamp;
      }
    },
    setLampShadow(map: Texture, view: Matrix4) {
      for (const m of materials) {
        if (!m.uniforms.shadow) continue;
        m.uniforms.shadow.value = map;
        (m.uniforms.view!.value as Matrix4).copy(view);
      }
    },
    /** Draws what is behind the piece; `close` (1 = the whole piece) blurs it more up close. */
    update(camera: PerspectiveCamera, close: number) {
      renderer.getDrawingBufferSize(size);
      const k = Math.min(1, 900 / size.y);
      size.multiplyScalar(k).floor();
      for (const t of targets)
        if (t.width !== size.x || t.height !== size.y) t.setSize(size.x, size.y);
      renderer.setRenderTarget(targets[0]);
      renderer.render(behind, camera);
      const reach = Math.min(0.0045, 0.0012 * close);
      const pass = (from: number, to: number, x: number, y: number) => {
        blurring.uniforms.map!.value = targets[from]!.texture;
        (blurring.uniforms.by!.value as Vector2).set(x, y);
        renderer.setRenderTarget(targets[to]!);
        blur.render(renderer);
      };
      pass(0, 1, (reach * size.y) / size.x, 0);
      pass(1, 0, 0, reach);
      renderer.setRenderTarget(null);
    },
    dispose() {
      env.dispose();
      for (const t of pictures) {
        t.dispose();
        (t.image as ImageBitmap).close();
      }
      for (const t of targets) t.dispose();
      for (const m of [...materials, blurring, showing]) m.dispose();
      for (const g of geometries) g.dispose();
      backdrop.geometry.dispose();
      blur.dispose();
    },
  };
}

export type Room = Awaited<ReturnType<typeof loadRoom>>;
/** Kept here so the studio does not need to know how the sun is written down. */
export const sunOf = (name: RoomName) => new Vector3(...SUN[name]).normalize();
