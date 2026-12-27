/** Карта на екрані: земля, вода, рослини, туман війни та позначки клітинок. */
import * as THREE from 'three';
import { ALL_TILES, MAP_HEIGHT, MAP_WIDTH } from '../game/grid';
import type { TerrainId, Tile } from '../game/types';
import { HEX_WIDTH, ROW_HEIGHT, tileCenter } from './coords';
import {
  createGroundDepthMaterial,
  createGroundMaterial,
  createWaterMaterial,
  mapUniforms,
  type QualityLevel,
  releaseMaterial,
  setShaderQuality,
} from './materials';
import { type PlantFilter, Plants } from './plants';
import { sampleRelief, weights } from './relief';

/** Лівий верхній кут і розмір світу разом із морем навколо карти. */
const ORIGIN = -4;
const WORLD_WIDTH = MAP_WIDTH * HEX_WIDTH + 8;
const WORLD_DEPTH = MAP_HEIGHT * ROW_HEIGHT + 7;

const CHUNK_CELLS = 104;
const FOG_PIXELS_PER_UNIT = 9;
const FOG_SPOT_RADIUS = 1.34;
/** Після стількох мілісекунд роботи даємо браузеру оновити екран. */
const WORK_SLICE = 60;

export interface MapSnapshot extends PlantFilter {
  visible: Set<Tile>;
  /** Клітинка → колір країни-власниці. */
  owners: Record<Tile, string>;
  /** Клітинка → вигляд поля: 60 – волокно, 180 – тютюн, 255 – зерно. */
  fields: Record<Tile, number>;
}

export interface TerrainViewOptions {
  scene: THREE.Scene;
  terrain: TerrainId[];
  sun: THREE.Vector3;
  /** Крок сітки рельєфу: менший – докладніше, але повільніше. */
  gridStep: number;
  onProgress(progress: number): void;
}

const createTileTexture = () => {
  const texture = new THREE.DataTexture(new Uint8Array(MAP_WIDTH * MAP_HEIGHT * 4), MAP_WIDTH, MAP_HEIGHT);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  return texture;
};

export class TerrainView {
  private readonly plants: Plants;
  private readonly ownerMap = createTileTexture();
  private readonly markMap = createTileTexture();
  private readonly fogCanvas = document.createElement('canvas');
  private readonly fogTexture: THREE.CanvasTexture;
  private readonly groundMaterial = createGroundMaterial();
  private readonly waterMaterial = createWaterMaterial();

  private constructor(private readonly terrain: TerrainId[]) {
    this.plants = new Plants(terrain);
    this.fogCanvas.width = Math.floor(WORLD_WIDTH * FOG_PIXELS_PER_UNIT);
    this.fogCanvas.height = Math.floor(WORLD_DEPTH * FOG_PIXELS_PER_UNIT);
    this.fogTexture = new THREE.CanvasTexture(this.fogCanvas);
    this.fogTexture.flipY = false;
    this.fogTexture.generateMipmaps = false;
    this.fogTexture.minFilter = THREE.LinearFilter;
  }

  static async create({
    scene,
    terrain,
    sun,
    gridStep,
    onProgress,
  }: TerrainViewOptions): Promise<TerrainView> {
    const view = new TerrainView(terrain);
    mapUniforms.sun.value = sun;
    mapUniforms.mapBox.value.set(ORIGIN, ORIGIN, WORLD_WIDTH, WORLD_DEPTH);
    mapUniforms.mapSize.value.set(MAP_WIDTH, MAP_HEIGHT);
    mapUniforms.fogMap.value = view.fogTexture;
    mapUniforms.ownerMap.value = view.ownerMap;
    mapUniforms.markMap.value = view.markMap;

    let sliceStart = performance.now();
    const pauseWithin = (from: number, share: number) => async (progress: number) => {
      if (performance.now() - sliceStart <= WORK_SLICE) return;
      onProgress(from + progress * share);
      await new Promise((resolve) => setTimeout(resolve));
      sliceStart = performance.now();
    };
    await view.buildGround(scene, gridStep, pauseWithin(0, 0.8));
    view.addWater(scene);
    await view.plants.grow(scene, pauseWithin(0.8, 0.2));
    return view;
  }

  /** Висота, на якій стоять юніти: під водою – рівень моря. */
  heightAt(x: number, z: number): number {
    return Math.max(0, sampleRelief(this.terrain, x, z));
  }

  private async buildGround(
    scene: THREE.Scene,
    gridStep: number,
    pause: (progress: number) => Promise<void>,
  ) {
    const columns = Math.round(WORLD_WIDTH / gridStep);
    const rows = Math.round(WORLD_DEPTH / gridStep);
    const stride = columns + 1;
    const count = stride * (rows + 1);
    const heights = new Float32Array(count);
    const positions = new Float32Array(count * 3);
    const mainWeights = new Float32Array(count * 4);
    const extraWeights = new Float32Array(count * 2);

    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const i = row * stride + column;
        const x = ORIGIN + (WORLD_WIDTH * column) / columns;
        const z = ORIGIN + (WORLD_DEPTH * row) / rows;
        heights[i] = sampleRelief(this.terrain, x, z);
        positions.set([x, heights[i], z], i * 3);
        mainWeights.set(weights.subarray(0, 4), i * 4);
        extraWeights.set(weights.subarray(4, 6), i * 2);
      }
      await pause(row / rows);
    }

    const attributes = {
      position: new THREE.BufferAttribute(positions, 3),
      normal: new THREE.BufferAttribute(computeNormals(heights, columns, rows), 3),
      terrainWeights: new THREE.BufferAttribute(mainWeights, 4),
      terrainWeights2: new THREE.BufferAttribute(extraWeights, 2),
    };
    const depthMaterial = createGroundDepthMaterial();
    // Земля поділена на шматки, щоб не малювати ті, що за екраном
    for (let top = 0; top < rows; top += CHUNK_CELLS) {
      for (let left = 0; left < columns; left += CHUNK_CELLS) {
        const geometry = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
        geometry.setIndex(new THREE.BufferAttribute(chunkIndices(left, top, columns, rows), 1));
        const centerX = ORIGIN + ((left + CHUNK_CELLS / 2) * WORLD_WIDTH) / columns;
        const centerZ = ORIGIN + ((top + CHUNK_CELLS / 2) * WORLD_DEPTH) / rows;
        const radius = CHUNK_CELLS * gridStep * 0.75 + 1;
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(centerX, 0.4, centerZ), radius);
        const chunk = new THREE.Mesh(geometry, this.groundMaterial);
        chunk.receiveShadow = chunk.castShadow = true;
        chunk.customDepthMaterial = depthMaterial;
        scene.add(chunk);
      }
    }
    mapUniforms.heightMap.value = createHeightMap(heights, mainWeights, stride, rows + 1);
  }

  private addWater(scene: THREE.Scene) {
    const surface = new THREE.PlaneGeometry(260, 260)
      .rotateX(-Math.PI / 2)
      .translate(WORLD_WIDTH / 2, 0, WORLD_DEPTH / 2);
    const water = new THREE.Mesh(surface, this.waterMaterial);
    water.renderOrder = 2;
    scene.add(water);
  }

  /** Показує новий стан карти: туман, межі, поля, рослини. */
  update(snapshot: MapSnapshot) {
    this.drawFog(snapshot.explored, snapshot.visible);
    const owners = this.ownerMap.image.data;
    const marks = this.markMap.image.data;
    const color = new THREE.Color();
    for (const tile of ALL_TILES) {
      const owner = snapshot.owners[tile];
      if (owner) {
        const hex = color.set(owner).getHex();
        owners.set([hex >> 16, (hex >> 8) & 255, hex & 255, 255], tile * 4);
      } else {
        owners.fill(0, tile * 4, tile * 4 + 4);
      }
      marks[tile * 4 + 3] = snapshot.fields[tile] || 0;
    }
    this.ownerMap.needsUpdate = this.markMap.needsUpdate = true;
    this.plants.filter(snapshot);
  }

  /** Малює м'які плями: червоний канал – розвідане, зелений – видиме зараз. */
  private drawFog(explored: number[], visible: Set<Tile>) {
    const context = this.fogCanvas.getContext('2d')!;
    const { width, height } = this.fogCanvas;
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';

    const radius = FOG_SPOT_RADIUS * FOG_PIXELS_PER_UNIT;
    const drawSpot = (tile: Tile, rgb: string) => {
      const [worldX, worldZ] = tileCenter(tile);
      const x = ((worldX - ORIGIN) * width) / WORLD_WIDTH;
      const y = ((worldZ - ORIGIN) * height) / WORLD_DEPTH;
      const gradient = context.createRadialGradient(x, y, radius * 0.45, x, y, radius);
      gradient.addColorStop(0, `rgba(${rgb},1)`);
      gradient.addColorStop(1, `rgba(${rgb},0)`);
      context.fillStyle = gradient;
      context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    };
    for (const tile of ALL_TILES) {
      if (explored[tile]) drawSpot(tile, '255,0,0');
      if (visible.has(tile)) drawSpot(tile, '0,255,0');
    }
    this.fogTexture.needsUpdate = true;
  }

  /** Позначає клітинки: куди можна дійти, кого атакувати, що вибрано. */
  mark(reachable: Iterable<Tile>, targets: Iterable<Tile>, selected: Tile | null) {
    const marks = this.markMap.image.data;
    for (const tile of ALL_TILES) marks.fill(0, tile * 4, tile * 4 + 3);
    for (const tile of reachable) marks[tile * 4] = 255;
    for (const tile of targets) marks[tile * 4 + 1] = 255;
    if (selected !== null) marks[selected * 4 + 2] = 255;
    this.markMap.needsUpdate = true;
  }

  cullPlants(camera: THREE.Camera, margin: number) {
    this.plants.cull(camera, margin);
  }

  setQuality(level: QualityLevel) {
    setShaderQuality(level);
    this.plants.setQuality(level);
  }

  dispose() {
    releaseMaterial(this.groundMaterial);
    releaseMaterial(this.waterMaterial);
    this.plants.dispose();
    for (const texture of [this.fogTexture, this.ownerMap, this.markMap]) texture.dispose();
  }
}

function computeNormals(heights: Float32Array, columns: number, rows: number): Float32Array {
  const stride = columns + 1;
  const normals = new Float32Array(heights.length * 3);
  const spanX = (2 * WORLD_WIDTH) / columns;
  const spanZ = (2 * WORLD_DEPTH) / rows;
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const i = row * stride + column;
      const slopeX = (heights[column < columns ? i + 1 : i] - heights[column ? i - 1 : i]) / spanX;
      const slopeZ = (heights[row < rows ? i + stride : i] - heights[row ? i - stride : i]) / spanZ;
      const scale = 1 / Math.hypot(slopeX, slopeZ, 1);
      normals[i * 3] = -slopeX * scale;
      normals[i * 3 + 1] = scale;
      normals[i * 3 + 2] = -slopeZ * scale;
    }
  }
  return normals;
}

function chunkIndices(left: number, top: number, columns: number, rows: number): Uint32Array {
  const indices: number[] = [];
  for (let row = top; row < Math.min(rows, top + CHUNK_CELLS); row++) {
    for (let column = left; column < Math.min(columns, left + CHUNK_CELLS); column++) {
      const here = row * (columns + 1) + column;
      const below = here + columns + 1;
      indices.push(here, below, here + 1, here + 1, below, below + 1);
    }
  }
  return new Uint32Array(indices);
}

/** Текстура для води: R – висота дна, G – частка болота. */
function createHeightMap(heights: Float32Array, mainWeights: Float32Array, width: number, height: number) {
  const data = new Uint8Array(heights.length * 4);
  heights.forEach((value, i) => {
    data[i * 4] = Math.max(0, Math.min(255, (value + 0.7) * 255));
    data[i * 4 + 1] = Math.min(255, mainWeights[i * 4 + 3] * 255);
  });
  const texture = new THREE.DataTexture(data, width, height);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
