/** Матеріали й шейдери. Рівень графіки вмикає або вимикає в них дорогі частини. */
import * as THREE from 'three';
import groundColor from './shaders/groundColor.glsl?raw';
import groundNormal from './shaders/groundNormal.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import speckleColor from './shaders/speckleColor.glsl?raw';
import speckleNormal from './shaders/speckleNormal.glsl?raw';
import tiles from './shaders/tiles.glsl?raw';
import water from './shaders/water.glsl?raw';

/** 0 – проста, 1 – середня, 2 – висока. */
export type QualityLevel = 0 | 1 | 2;

/** Спільні для всіх шейдерів дані карти. */
export const mapUniforms = {
  time: { value: 0 },
  gridOpacity: { value: 1 },
  sun: { value: new THREE.Vector3() },
  heightMap: { value: null as THREE.Texture | null },
  fogMap: { value: null as THREE.Texture | null },
  ownerMap: { value: null as THREE.DataTexture | null },
  markMap: { value: null as THREE.DataTexture | null },
  mapBox: { value: new THREE.Vector4() },
  mapSize: { value: new THREE.Vector2() },
};

const adjustable = new Set<THREE.Material>();
let currentQuality: QualityLevel = 2;

function applyQuality(material: THREE.Material) {
  const defines: Record<string, string | number> = (material.defines ??= {});
  delete defines.OCT;
  delete defines.OCK;
  delete defines.LITE;
  if (currentQuality < 2) Object.assign(defines, { OCT: 3, OCK: '1.107' });
  if (currentQuality === 0) defines.LITE = '';
  material.needsUpdate = true;
}

export function setShaderQuality(level: QualityLevel) {
  currentQuality = level;
  adjustable.forEach(applyQuality);
}

function adjustToQuality<Material extends THREE.Material>(material: Material): Material {
  adjustable.add(material);
  applyQuality(material);
  return material;
}

/** Матеріал більше не потрібен: нова партія створює свій. */
export function releaseMaterial(material: THREE.Material) {
  adjustable.delete(material);
  material.dispose();
}

/** Додає код після стандартних частин шейдера Three.js. */
function insertAfter(source: string, chunks: Record<string, string>): string {
  for (const [chunk, code] of Object.entries(chunks)) {
    const include = `#include <${chunk}>`;
    source = source.replace(include, `${include}\n${code}\n`);
  }
  return source;
}

const FOG_UNIFORMS = 'uniform sampler2D fogMap; uniform vec4 mapBox;';
/** Незвідана земля пласка, щоб рельєф нічого не підказував. */
const FLATTEN_UNKNOWN = `
  float known = smoothstep(.25, .75, texture2D(fogMap, (position.xz - mapBox.xy) / mapBox.zw).r);`;

export function createGroundMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mapUniforms);
    const varyings = `
      varying vec4 mainWeights; varying vec2 extraWeights; varying vec3 worldPos; varying vec3 worldNormal;`;
    shader.vertexShader = insertAfter(shader.vertexShader, {
      common: `attribute vec4 terrainWeights; attribute vec2 terrainWeights2; ${varyings} ${FOG_UNIFORMS}`,
      beginnormal_vertex: `${FLATTEN_UNKNOWN}
        objectNormal = normalize(mix(vec3(0., 1., 0.), normal, known));`,
      begin_vertex: `
        transformed.y = mix(.02, position.y, known);
        mainWeights = terrainWeights; extraWeights = terrainWeights2;
        worldPos = position; worldNormal = normal;`,
    });
    shader.fragmentShader = insertAfter(shader.fragmentShader, {
      common: varyings + noise + tiles,
      color_fragment: groundColor,
      normal_fragment_maps: groundNormal,
    });
  };
  return adjustToQuality(material);
}

/** Тінь має повторювати пласку незвідану землю. */
export function createGroundDepthMaterial() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mapUniforms);
    shader.vertexShader = insertAfter(shader.vertexShader, {
      common: FOG_UNIFORMS,
      begin_vertex: `${FLATTEN_UNKNOWN}\n transformed.y = mix(.02, position.y, known);`,
    });
  };
  return material;
}

export function createWaterMaterial() {
  return adjustToQuality(
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: mapUniforms,
      vertexShader: `
        varying vec3 worldPos;
        void main() {
          worldPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: noise + tiles + water,
    }),
  );
}

/** Матеріал рослин і моделей: дрібна зернистість сили `amount`, темніший там, де зараз не видно. */
export function createSpeckledMaterial(amount: number, options: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, ...options });
  material.defines = {
    ...material.defines,
    SPECKLE: amount.toFixed(2),
    SPECKLE_BUMP: (1.15 * amount).toFixed(2),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mapUniforms);
    shader.vertexShader = insertAfter(shader.vertexShader, {
      common: 'varying vec3 worldPos;',
      project_vertex: `
        vec4 modelPos = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        modelPos = instanceMatrix * modelPos;
        #endif
        worldPos = (modelMatrix * modelPos).xyz;`,
    });
    shader.fragmentShader = insertAfter(shader.fragmentShader, {
      common: `varying vec3 worldPos;\n${noise}\n${FOG_UNIFORMS}`,
      color_fragment: speckleColor,
      normal_fragment_maps: speckleNormal,
    });
  };
  return adjustToQuality(material);
}
