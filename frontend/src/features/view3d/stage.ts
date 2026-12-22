import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  HalfFloatType,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Everything around the piece: the room it reflects, the table under it and the glow of a lamp. */

/** A photo studio to reflect: a big softbox left, a slim one right, one above, dim warm walls. */
export function studioRoom(renderer: WebGLRenderer) {
  const room = new Scene();
  const geometry = new BoxGeometry();
  const walls = new Mesh(
    new SphereGeometry(8, 32, 16),
    new MeshBasicMaterial({ color: new Color('#cdbfae').multiplyScalar(0.55), side: BackSide }),
  );
  room.add(walls);
  const panel = (at: [number, number, number], size: [number, number, number], power: number) => {
    const color = new Color('#fff4e6').multiplyScalar(power);
    const m = new Mesh(geometry, new MeshBasicMaterial({ color }));
    m.position.set(...at);
    m.scale.set(...size);
    m.lookAt(0, 0.5, 0);
    room.add(m);
  };
  panel([-4.6, 3.2, 2.6], [3.4, 4.2, 0.1], 7);
  panel([5, 2.2, -1.2], [0.9, 4.6, 0.1], 9);
  panel([0.5, 6, -0.6], [4.5, 2.6, 0.1], 5);
  panel([-1.5, 2.4, -5.6], [1.2, 3.6, 0.1], 4);
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.025);
  pmrem.dispose();
  room.traverse((o) => {
    if (o instanceof Mesh) (o.material as MeshBasicMaterial).dispose();
  });
  geometry.dispose();
  walls.geometry.dispose();
  return env;
}

/** A soft round falloff, with a little noise so a dark screen shows no rings. */
export function softDisc(power: number) {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const image = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const r = Math.min(1, Math.hypot((i % n) - 127.5, Math.floor(i / n) - 127.5) / 127);
    const soft = (1 - r * r) ** power * 255;
    const v = soft + (Math.random() - 0.5) * Math.min(3, soft);
    image.data.fill(255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = v;
  }
  ctx.putImageData(image, 0, 0);
  return new CanvasTexture(c);
}

/** The longest one picture may take. */
const BAKE_MS = 450;

/**
 * Adds many faint shadows on the table together into one soft picture, worked out once. `aim` puts
 * the light in its place for each of the `count` shadows. The scene must hold no other light.
 */
function bakeShadow(
  renderer: WebGLRenderer,
  scene: Scene,
  light: DirectionalLight | SpotLight,
  half: number,
  count: number,
  blur: number,
  aim: (i: number) => void,
) {
  const target = new WebGLRenderTarget(640, 640, { type: HalfFloatType });
  // Looks up at the table from just under it, close enough that the piece itself is cut off.
  const eye = new OrthographicCamera(-half, half, half, -half, 0.5, 1);
  eye.position.y = -1.0005;
  eye.up.set(0, 0, 1);
  eye.lookAt(0, 0, 0);
  eye.updateMatrixWorld();
  const sheet = new Mesh(
    new PlaneGeometry(half * 2, half * 2),
    new ShadowMaterial({
      color: '#fff',
      opacity: 1 / count,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  // Just below the piece's own underside.
  sheet.position.y = -0.002;
  sheet.rotation.x = -Math.PI / 2;
  sheet.receiveShadow = true;
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  light.shadow.radius = 5;
  light.shadow.bias = -0.002;
  scene.add(sheet, light, light.target);

  const { autoClear } = renderer;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.autoClear = false;
  const gl = renderer.getContext();
  const pixel = new Float32Array(4);
  const start = performance.now();
  let done = 0;
  while (done < count) {
    // Mixed order (101 is a prime above any count), so stopping early still covers the whole sky.
    aim((done * 101) % count);
    renderer.render(scene, eye);
    done++;
    if (done % 4) continue;
    // Reading one pixel waits for the graphics chip: a weak phone settles for fewer shadows.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
    if (performance.now() - start > BAKE_MS) break;
  }
  renderer.autoClear = autoClear;

  // Smoothed here, once, so that drawing the table stays cheap on a phone.
  const smooth = new WebGLRenderTarget(640, 640, { type: HalfFloatType });
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      uniforms: { map: { value: target.texture } },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; varying vec2 vUv;
        void main() {
          float s = 0.0;
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++)
            s += texture2D(map, vUv + vec2(x, y) * ${blur.toFixed(4)}).a;
          gl_FragColor = vec4(0.0, 0.0, 0.0, s / 25.0 * ${(count / done).toFixed(4)});
        }`,
      blending: NoBlending,
    }),
  );
  renderer.setRenderTarget(smooth);
  quad.render(renderer);
  quad.material.dispose();
  quad.dispose();
  target.dispose();
  renderer.setRenderTarget(null);
  scene.remove(sheet, light, light.target);
  sheet.geometry.dispose();
  sheet.material.dispose();
  light.dispose();
  return {
    target: smooth,
    view: new Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse),
  };
}

const ON_TABLE = `uniform mat4 view; varying vec2 vAt; varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vAt = (view * w).xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
/** The baked shadow at this point of the table. */
const SHADOW_HERE = `uniform sampler2D map; varying vec2 vAt; varying vec3 vWorld;
  float shadowHere() { return texture2D(map, vAt * 0.5 + 0.5).a; }`;

/** The daylight shadow: most of it from the whole sky, some from the window on the left. */
export function softShadow(
  renderer: WebGLRenderer,
  scene: Scene,
  reach: number,
  height: number,
  triangles: number,
) {
  const half = reach * 2.6;
  // Fewer passes for a heavy model, so it opens fast on a phone too.
  const count = Math.round(Math.min(96, Math.max(40, 8e6 / triangles)));
  const sun = new DirectionalLight('#fff', 1);
  const r = Math.hypot(reach, height) + 0.1;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: 9 });
  const { target, view } = bakeShadow(renderer, scene, sun, half, count, 0.007, (i) => {
    const window = i % 4 === 0;
    const u = (i + 0.5) / count;
    const up = window ? 0.72 + 0.12 * Math.sin(i) : Math.sqrt(1 - u * 0.93);
    const turn = window ? Math.PI * 0.8 + 0.35 * Math.cos(i * 1.7) : i * 2.39996;
    const flat = Math.sqrt(1 - up * up);
    sun.position.set(flat * Math.cos(turn), up, flat * Math.sin(turn)).multiplyScalar(4);
  });
  const material = new ShaderMaterial({
    uniforms: { map: { value: target.texture }, strength: { value: 1 }, view: { value: view } },
    vertexShader: ON_TABLE,
    fragmentShader: `uniform float strength; ${SHADOW_HERE}
      void main() {
        float s = shadowHere() * smoothstep(1.0, 0.55, length(vAt));
        gl_FragColor = vec4(vec3(0.13, 0.075, 0.045), s * strength);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(half * 2, half * 2), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.001;
  return {
    mesh,
    setStrength: (v: number) => void (material.uniforms.strength!.value = v),
    dispose() {
      target.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

/** A lit lamp in a dark room: its light on the table, with the shadows it throws, and a halo. */
export function lampGlow(renderer: WebGLRenderer, scene: Scene, at: Vector3, lampHeight: number) {
  const half = 3.2;
  const count = 28;
  // A bulb behind a shade is not a point, so its shadows are soft: many lights close together.
  const spot = new SpotLight('#fff', 1, 0, Math.PI * 0.43);
  spot.shadow.camera.near = 0.02;
  const { target, view } = bakeShadow(renderer, scene, spot, half, count, 0.0028, (i) => {
    const r = 0.026 * Math.sqrt((i + 0.5) / count);
    const a = i * 2.39996;
    spot.position.set(
      at.x + r * Math.cos(a),
      at.y + 0.02 * Math.sin(i * 1.9),
      at.z + r * Math.sin(a),
    );
    spot.target.position.set(spot.position.x, 0, spot.position.z + 1e-4);
  });
  const haloMap = softDisc(3.2);
  const ground = new Mesh(
    new PlaneGeometry(half * 2, half * 2),
    new ShaderMaterial({
      uniforms: {
        map: { value: target.texture },
        view: { value: view },
        bulb: { value: at },
        light: { value: 0 },
      },
      vertexShader: ON_TABLE,
      fragmentShader: `uniform vec3 bulb; uniform float light; ${SHADOW_HERE}
        void main() {
          vec3 d = bulb - vWorld;
          float away = max(dot(d, d), 0.02);
          // Lambert and distance, held back near the lamp so the table does not burn out.
          float lit = d.y / sqrt(away) / (0.32 + away);
          lit *= 1.0 - 0.86 * shadowHere();
          lit *= smoothstep(1.0, 0.25, length(vAt));
          float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          vec3 c = vec3(0.62, 0.32, 0.15) * lit * 1.05;
          // Only adds light to the page behind it: no alpha, so the table has no visible edge.
          gl_FragColor = vec4(max(c / (1.0 + c * 0.35) + grain / 255.0 * step(0.002, c.r), 0.0) * light, 0.0);
        }`,
      transparent: true,
      premultipliedAlpha: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.002;
  const halo = (size: number, inFront: boolean) => {
    const s = new Sprite(
      new SpriteMaterial({
        color: '#ffa06a',
        map: haloMap,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    s.position.copy(at);
    s.scale.setScalar(size * lampHeight);
    s.renderOrder = inFront ? 10 : -10;
    return s;
  };
  const back = halo(3.6, false);
  const front = halo(1.9, true);
  const all = [ground, back, front];
  return {
    all,
    set(light: number) {
      ground.material.uniforms.light!.value = light;
      back.material.opacity = light * 0.2;
      front.material.opacity = light * 0.045;
      for (const o of all) o.visible = light > 0;
    },
    dispose() {
      ground.geometry.dispose();
      for (const o of all) o.material.dispose();
      target.dispose();
      haloMap.dispose();
    },
  };
}
