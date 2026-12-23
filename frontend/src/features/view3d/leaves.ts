import type { IUniform, MeshStandardMaterial } from 'three';

/**
 * Leaves as they are in nature: thin, so the sun shines through them from behind and they glow
 * yellow-green, and light, so they stir a little. They move only while the picture is being drawn
 * anyway, which costs a phone nothing extra.
 *
 * `metre` is one real metre in the picture's units; `rim` is the height of the pots in those same
 * units: there the leaves are held still.
 */
export function livingLeaves(
  mat: MeshStandardMaterial,
  time: IUniform<number>,
  metre: number,
  rim: number,
) {
  mat.customProgramCacheKey = () => 'leaf';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: time,
      uMetre: { value: metre },
      uRim: { value: rim / metre },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uTime; uniform float uMetre; uniform float uRim;',
      )
      .replace(
        '#include <project_vertex>',
        `// The higher above the pot, the further it sways; each leaf a little later than the next.
        vec3 stands = (modelMatrix * vec4(transformed, 1.0)).xyz / uMetre;
        float free = max(0.0, stands.y - uRim);
        float when = uTime * 1.1 + stands.x * 13.0 + stands.z * 9.0;
        vec3 sway = vec3(sin(when) + 0.4 * sin(when * 2.3 + 1.0), 0.5 * sin(when * 1.7 + stands.x * 30.0), 0.7 * cos(when * 0.9));
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        mvPosition.xyz += (viewMatrix * vec4(sway * free * free * 0.06 * uMetre, 0.0)).xyz;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        // Light that went through the leaf: green and yellow pass, blue and red mostly stay.
        vec3 through = diffuseColor.rgb * vec3(1.25, 1.5, 0.45);
        #if NUM_DIR_LIGHTS > 0
          float sun = max(0.0, dot(-geometryNormal, directionalLights[0].direction));
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            // Measured just in front of the leaf, or it would stand in its own shadow.
            DirectionalLightShadow held = directionalLightShadows[0];
            sun *= getShadow(directionalShadowMap[0], held.shadowMapSize, held.shadowIntensity, held.shadowBias - 0.006, held.shadowRadius, vDirectionalShadowCoord[0]);
          #endif
          reflectedLight.directDiffuse += through * directionalLights[0].color * sun * RECIPROCAL_PI;
        #endif
        #ifdef USE_ENVMAP
          reflectedLight.indirectDiffuse += through * getIBLIrradiance(-geometryNormal) * 0.4 * RECIPROCAL_PI;
        #endif
      }`,
    );
  };
}
