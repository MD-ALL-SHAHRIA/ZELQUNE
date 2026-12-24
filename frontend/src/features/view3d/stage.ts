import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  CustomBlending,
  DirectionalLight,
  DoubleSide,
  HalfFloatType,
  type IUniform,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  OneFactor,
  OneMinusSrcColorFactor,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
  ZeroFactor,
  type Texture,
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

/** The longest one picture may take, and how long to work before the page gets a turn. */
const BAKE_MS = 200;
const TURN_MS = 12;

/** Lets the page answer touches and draw before the next piece of work. */
export const breathe = () => new Promise<void>((done) => setTimeout(done));

/**
 * Adds many faint shadows on the table together into one soft picture, worked out once. `aim` puts
 * the light in its place for each of the `count` shadows. The scene must hold no other light.
 */
async function bakeShadow(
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
  let worked = 0;
  let turn = performance.now();
  let done = 0;
  while (done < count) {
    // Mixed order (101 is a prime above any count), so stopping early still covers the whole sky.
    aim((done * 101) % count);
    renderer.render(scene, eye);
    done++;
    if (done % 4) continue;
    // Reading one pixel waits for the graphics chip: a weak phone settles for fewer shadows.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
    const spent = performance.now() - turn;
    if (worked + spent > BAKE_MS) break;
    if (spent < TURN_MS) continue;
    worked += spent;
    await breathe();
    turn = performance.now();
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
export async function softShadow(
  renderer: WebGLRenderer,
  scene: Scene,
  reach: number,
  height: number,
  triangles: number,
  from: Vector3 | null,
) {
  const half = reach * 2.6;
  // Fewer passes for a heavy model, so it opens fast on a phone too.
  const count = Math.round(Math.min(96, Math.max(40, 8e6 / triangles)));
  const sun = new DirectionalLight('#fff', 1);
  const r = Math.hypot(reach, height) + 0.1;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: 9 });
  const { target, view } = await bakeShadow(renderer, scene, sun, half, count, 0.007, (i) => {
    // In a room the sun itself throws most of the shadow, with an edge.
    if (from && i % 5 < 3) {
      const a = i * 2.39996;
      const r = 0.09 * Math.sqrt((i % 29) / 29);
      sun.position
        .copy(from)
        .add(new Vector3(r * Math.cos(a), r * Math.sin(a), r * Math.cos(a * 1.7)));
      sun.position.multiplyScalar(4);
      return;
    }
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
export async function lampGlow(
  renderer: WebGLRenderer,
  scene: Scene,
  at: Vector3,
  lampHeight: number,
) {
  const half = 3.2;
  const count = 28;
  // A bulb behind a shade is not a point, so its shadows are soft: many lights close together.
  const spot = new SpotLight('#fff', 1, 0, Math.PI * 0.43);
  spot.shadow.camera.near = 0.02;
  const { target, view } = await bakeShadow(renderer, scene, spot, half, count, 0.0028, (i) => {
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
    /** The shadows it throws, for a table that has its own lamplight. */
    shadow: { map: target.texture, view },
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

/** What a room's own table needs to mirror (uniforms of its material). */
export interface Mirror extends Record<string, IUniform> {
  mirrorMap: IUniform<Texture | null>;
  mirrorView: IUniform<Matrix4>;
  mirrorEye: IUniform<Vector3>;
  mirrorHigh: IUniform<number>;
  mirrorOn: IUniform<number>;
}

/**
 * A polished table: the piece mirrored in it, sharp where it stands and softer and fainter the
 * higher it goes. `hidden` is what the table must not mirror (its own shadow and glow).
 */
export function polishedTable(centre: Vector3, reach: number, hidden: Object3D[]) {
  const target = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const mirror = new PerspectiveCamera();
  const view = new Matrix4();
  const eye = new Vector3();
  const material = new ShaderMaterial({
    uniforms: {
      map: { value: target.texture },
      view: { value: view },
      eye: { value: eye },
      middle: { value: new Vector3(centre.x, 0, centre.z) },
      reach: { value: reach },
      strength: { value: 0 },
      aspect: { value: 1 },
    },
    vertexShader: `uniform mat4 view; varying vec4 vAt; varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vAt = view * w;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 eye; uniform vec3 middle;
      uniform float reach; uniform float strength; uniform float aspect;
      varying vec4 vAt; varying vec3 vWorld;
      void main() {
        vec2 at = vAt.xy / vAt.w * 0.5 + 0.5;
        vec3 look = eye - vWorld;
        // How high up the piece this point of the table mirrors.
        float ahead = dot(vWorld.xz - middle.xz, normalize(eye.xz - middle.xz));
        float up = max(0.0, ahead - reach * 0.45) * look.y / max(length(look.xz), 0.05);
        float blur = 0.0016 + 0.03 * min(up, 0.8);
        float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
        vec4 sum = vec4(0.0);
        for (int i = 0; i < 14; i++) {
          float a = turn + float(i) * 2.39996;
          float r = sqrt((float(i) + 0.5) / 14.0) * blur;
          sum += texture2D(map, at + r * vec2(cos(a), sin(a) * aspect));
        }
        sum /= 14.0;
        // Polish mirrors more at a low angle.
        float low = pow(1.0 - clamp(look.y / length(look), 0.0, 1.0), 2.0);
        float k = strength * (0.35 + 0.65 * low) * exp(-up * 3.2);
        // Dimmed as light, before the picture is developed, so a lit shade stays warm in it.
        gl_FragColor = vec4(sum.rgb / max(sum.a, 0.001) * pow(k, 1.7), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * sum.a, sum.a * k);
      }`,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(7, 7), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0015;
  const size = new Vector2();
  return {
    mesh,
    setStrength: (v: number) => void (material.uniforms.strength!.value = v),
    /** Lets the table of a room mirror instead of this one. */
    lend(to: Mirror) {
      to.mirrorMap.value = target.texture;
      to.mirrorView.value = view;
      to.mirrorEye.value = eye;
    },
    /** Draws the mirrored piece; call it before the picture itself. */
    update(
      renderer: WebGLRenderer,
      scene: Scene,
      camera: PerspectiveCamera,
      at: Vector3,
      behind?: Scene,
    ) {
      renderer.getDrawingBufferSize(size).multiplyScalar(0.5).floor();
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      material.uniforms.aspect!.value = size.x / size.y;
      eye.copy(camera.position);
      mirror.fov = camera.fov * 1.3;
      mirror.aspect = camera.aspect;
      mirror.near = camera.near;
      mirror.far = camera.far;
      mirror.updateProjectionMatrix();
      mirror.position.set(eye.x, -eye.y, eye.z);
      mirror.up.set(0, -1, 0);
      mirror.lookAt(at.x, -at.y, at.z);
      mirror.updateMatrixWorld();
      view.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      const shown = [mesh, ...hidden].filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      if (behind) renderer.render(behind, mirror);
      const { autoClear } = renderer;
      renderer.autoClear = !behind;
      renderer.render(scene, mirror);
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(null);
      for (const o of shown) o.visible = true;
    },
    dispose() {
      target.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

/** Light spilling over the edges of whatever is bright, as a camera lens sees a lit lamp. */
export function lensGlow() {
  const make = () => new WebGLRenderTarget(4, 4, { type: HalfFloatType });
  const [bright, soft] = [make(), make()];
  const vertexShader =
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position, 1.0); }';
  const spread = new ShaderMaterial({
    uniforms: { map: { value: null }, by: { value: new Vector2() }, cut: { value: 0 } },
    vertexShader,
    fragmentShader: `uniform sampler2D map; uniform vec2 by; uniform float cut; varying vec2 vUv;
        void main() {
          vec3 c = vec3(0.0); float n = 0.0;
          for (int i = -10; i <= 10; i++) {
            float w = exp(-float(i * i) / 40.0);
            vec3 s = texture2D(map, vUv + by * float(i)).rgb;
            c += s * smoothstep(cut, cut + 0.6, max(s.r, s.g) + step(cut, 0.0)) * w; n += w;
          }
          gl_FragColor = vec4(c / n, 1.0);
        }`,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const blur = new FullScreenQuad(spread);
  const lay = new ShaderMaterial({
    uniforms: { map: { value: bright.texture }, light: { value: 0 } },
    vertexShader,
    fragmentShader: `uniform sampler2D map; uniform float light; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(map, vUv).rgb * vec3(0.5, 0.31, 0.18) * light;
          float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          gl_FragColor = vec4(max(c / (1.0 + c) + grain / 255.0 * step(0.002, c.r), 0.0), 0.0);
        }`,
    transparent: true,
    premultipliedAlpha: true,
    // "Screen": lifts the dark around the light and leaves the bright shade its detail.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcColorFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  const add = new FullScreenQuad(lay);
  const size = new Vector2();
  return {
    /** Adds the glow on top of the picture that was just drawn. */
    draw(
      renderer: WebGLRenderer,
      scene: Scene,
      camera: PerspectiveCamera,
      light: number,
      hidden: Object3D[],
    ) {
      renderer.getDrawingBufferSize(size).multiplyScalar(0.25).floor();
      if (bright.width !== size.x || bright.height !== size.y) {
        bright.setSize(size.x, size.y);
        soft.setSize(size.x, size.y);
      }
      const shown = hidden.filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      renderer.setRenderTarget(bright);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      for (const o of shown) o.visible = true;
      const u = spread.uniforms;
      const pass = (
        from: WebGLRenderTarget,
        to: WebGLRenderTarget,
        x: number,
        y: number,
        cut: number,
      ) => {
        u.map!.value = from.texture;
        u.by!.value.set(x, y);
        u.cut!.value = cut;
        renderer.setRenderTarget(to);
        blur.render(renderer);
      };
      // The same reach on every screen: a share of its height.
      const step = 0.0042;
      const across = (step * size.y) / size.x;
      pass(bright, soft, across, 0, 0.55);
      pass(soft, bright, 0, step, 0);
      pass(bright, soft, across * 2.3, 0, 0);
      pass(soft, bright, 0, step * 2.3, 0);
      renderer.setRenderTarget(null);
      lay.uniforms.light!.value = light;
      const { autoClear } = renderer;
      renderer.autoClear = false;
      add.render(renderer);
      renderer.autoClear = autoClear;
    },
    dispose() {
      for (const t of [bright, soft]) t.dispose();
      for (const q of [blur, add]) {
        q.material.dispose();
        q.dispose();
      }
    },
  };
}
