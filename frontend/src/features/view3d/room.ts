import {
  BackSide,
  type BufferGeometry,
  Color,
  Group,
  HalfFloatType,
  ImageBitmapLoader,
  LinearFilter,
  Matrix4,
  Mesh,
  NoBlending,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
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
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { RoomName } from './models';
import { breathe } from './stage';

/**
 * The rooms a piece can stand in. Their light is worked out beforehand in Blender and stored in
 * pictures (tools/3d-models/rooms.py), so a phone only has to show them.
 */

/** Raise it when a room file changes, so browsers fetch the new one. */
const ROOMS_VERSION = 1;

/** Where the sun stands in each room (as in rooms.py), how much the table shines and
    the colour of its walls. */
export const ROOMS: Record<
  RoomName,
  { sun: [number, number, number]; polish: number; wall: string }
> = {
  bedside: { sun: [-1.9, 1.55, 1], polish: 0.5, wall: '#b3a28e' },
  window: { sun: [-1.9, 1.35, 1.35], polish: 0.22, wall: '#c4b9a8' },
  desk: { sun: [-1.9, 1.5, 1.1], polish: 0.22, wall: '#b2a792' },
};

type Part = 'near' | 'far';
type State = 'day' | 'night' | 'lamp';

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

export async function loadRoom(name: RoomName, renderer: WebGLRenderer, scale: number) {
  const at = (file: string) => `/models/rooms/${name}${file}?v=${ROOMS_VERSION}`;
  const states: State[] = name === 'bedside' ? ['day', 'night', 'lamp'] : ['day'];
  const parts: Part[] = ['near', 'far'];
  const [gltf, ...pictures] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(at('.glb')),
    ...parts.flatMap((p) => states.map((s) => load(at(`_${s}_${p}.webp`)))),
  ]);
  // One at a time to the graphics chip, so the page can answer in between.
  for (const t of pictures) {
    renderer.initTexture(t);
    await breathe();
  }
  const picture = (p: Part, s: State): Texture | null =>
    pictures[parts.indexOf(p) * states.length + states.indexOf(s)] ?? null;

  const material = (part: Part, top: boolean) =>
    new ShaderMaterial({
      defines: { ...(states.length > 1 && { LAMP: 1 }), ...(top && { TOP: 1 }) },
      uniforms: {
        day: { value: picture(part, 'day') },
        nightMap: { value: states.length > 1 ? picture(part, 'night') : null },
        lampMap: { value: states.length > 1 ? picture(part, 'lamp') : null },
        night: { value: 0 },
        lamp: { value: 0 },
        shadow: { value: null },
        view: { value: new Matrix4() },
      },
      vertexShader: `varying vec2 vUv; varying vec2 vAt; uniform mat4 view;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vAt = (view * w).xy * 0.5 + 0.5;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `uniform sampler2D day; varying vec2 vUv; varying vec2 vAt;
        #ifdef LAMP
          uniform sampler2D nightMap; uniform sampler2D lampMap; uniform sampler2D shadow;
          uniform float night; uniform float lamp;
        #endif
        void main() {
          vec3 c = texture2D(day, vUv).rgb;
          #ifdef LAMP
            // Stored brighter than they are (rooms_develop.py).
            c = mix(c, texture2D(nightMap, vUv).rgb / 14.0 * 2.0, night);
            vec3 glow = texture2D(lampMap, vUv).rgb / 6.0 * 2.3 * lamp;
            #ifdef TOP
              // The shadow this very lamp throws on the table.
              glow *= 1.0 - 0.9 * texture2D(shadow, vAt).a;
            #endif
            c += glow;
            float peak = max(c.r, max(c.g, c.b));
            c *= peak > 0.6 ? (0.6 + 0.4 * (1.0 - exp((0.6 - peak) / 0.4))) / peak : 1.0;
          #endif
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });

  const group = new Group();
  const behind = new Scene();
  const farGroup = new Group();
  behind.add(farGroup);
  // Past the walls: daylight outside the window on the left, the rest of the room on the right.
  const beyond = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      wall: { value: new Color(ROOMS[name].wall) },
      night: { value: 0 },
      lamp: { value: 0 },
    },
    vertexShader: `varying vec3 vTo; void main() {
      vTo = position;
      gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    }`,
    fragmentShader: `uniform vec3 wall; uniform float night; uniform float lamp; varying vec3 vTo;
      void main() {
        vec3 to = normalize(vTo);
        float open = smoothstep(0.15, -0.15, to.x);
        vec3 day = mix(wall * (0.8 + 0.5 * to.y), vec3(0.95, 0.91, 0.84), open);
        vec3 dark = mix(wall * vec3(0.07, 0.09, 0.15), vec3(0.035, 0.055, 0.12), open);
        dark += wall * vec3(0.10, 0.05, 0.022) * lamp * (1.0 - open);
        gl_FragColor = vec4(mix(day, dark, night), 1.0);
        #include <colorspace_fragment>
      }`,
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
    const far = o.name === 'far';
    o.material = material(far ? 'far' : 'near', o.name === 'top');
    materials.push(o.material as ShaderMaterial);
    geometries.push(o.geometry as BufferGeometry);
    (far ? farGroup : group).add(o);
  }
  // The room is in metres; the piece's longest side is 1.
  for (const g of [group, farGroup]) g.scale.setScalar(scale);
  group.position.y = -0.001;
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
  const all: Object3D[] = [group, backdrop];
  return {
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
        m.uniforms.lamp!.value = lamp;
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
export const sunOf = (name: RoomName) => new Vector3(...ROOMS[name].sun).normalize();
