/** Рослини на карті: де ростуть, які видно, які потрапляють на екран. */
import * as THREE from 'three';
import { MAP_HEIGHT, MAP_WIDTH, seededRandom } from '../game/grid';
import type { TerrainId, Tile } from '../game/types';
import { HEX_WIDTH, ROW_HEIGHT, tileAtPoint } from './coords';
import { createSpeckledMaterial, type QualityLevel, releaseMaterial } from './materials';
import { noise } from './noise';
import { getPlantModels, type PlantKind } from './plantModels';
import { sampleRelief, weights } from './relief';

const SPACING = 0.165;
const FIELD_CLEARING = 0.72;
const PLANT_KINDS: PlantKind[] = ['oak', 'beech', 'fir', 'palm', 'reed', 'rock'];
/** На простій графіці дерев менше, зате вони більші. */
const SCALE_BY_QUALITY: Record<QualityLevel, number> = { 0: 1.22, 1: 1.08, 2: 1 };

interface Plant {
  kind: PlantKind;
  position: [x: number, y: number, z: number];
  scale: number;
  rotation: number;
  brightness: number;
  tile: Tile;
  distanceFromCenter: number;
}

/** Рослини одного виду, які зараз можна показувати. */
interface VisibleGroup {
  count: number;
  matrices: Float32Array;
  brightness: Float32Array;
}

export interface PlantFilter {
  explored: number[];
  /** Клітинки з полями колоній. */
  fields: Record<Tile, unknown>;
  /** Клітинка → радіус розчищеного місця під колонію, поселення чи юніта. */
  clearings: Record<Tile, number>;
}

export class Plants {
  private plants: Plant[] = [];
  private groups: Partial<Record<PlantKind, VisibleGroup>> = {};
  private meshes = {} as Record<PlantKind, THREE.InstancedMesh>;
  private quality: QualityLevel = 2;
  private leafMaterial = createSpeckledMaterial(1, { roughness: 0.92 });
  private thinMaterial = createSpeckledMaterial(0.25, { roughness: 0.8, side: THREE.DoubleSide });

  constructor(private terrain: TerrainId[]) {}

  /** Висаджує рослини по всій карті. `pause` дає браузеру час оновити екран завантаження. */
  async grow(scene: THREE.Scene, pause: (progress: number) => Promise<void>) {
    const random = seededRandom(12);
    for (let z = 0; z < MAP_HEIGHT * ROW_HEIGHT; z += SPACING) {
      for (let x = 0; x < MAP_WIDTH * HEX_WIDTH; x += SPACING) {
        const plant = this.tryPlant(x + (random() - 0.5) * 0.15, z + (random() - 0.5) * 0.15, random);
        if (plant) this.plants.push(plant);
      }
      await pause(z / MAP_HEIGHT / ROW_HEIGHT);
    }

    const { detailed } = getPlantModels();
    for (const kind of PLANT_KINDS) {
      const count = this.plants.filter((plant) => plant.kind === kind).length;
      const isThin = kind === 'palm' || kind === 'reed';
      const material = isThin ? this.thinMaterial : this.leafMaterial;
      const mesh = new THREE.InstancedMesh(detailed[kind], material, Math.max(1, count));
      mesh.castShadow = kind !== 'reed';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      this.meshes[kind] = mesh;
      scene.add(mesh);
    }
    this.setQuality(this.quality);
  }

  private tryPlant(x: number, z: number, random: () => number): Plant | null {
    const cell = tileAtPoint(x, z, 3);
    if (!cell || this.terrain[cell.tile] === 'water') return null;
    const height = sampleRelief(this.terrain, x, z);
    const [plain, hill, mountain, swamp, jungle, water] = weights;
    if ((height < 0.05 && swamp < 0.4) || height < -0.03) return null;

    const grove = noise(x * 0.9 + 50, z * 0.9);
    const isGentle = (limit: number) => this.slopeAt(x, z, height) < limit;
    const plant = (kind: PlantKind, scale: number): Plant => ({
      kind,
      position: [x, height - 0.012, z],
      scale,
      rotation: random() * Math.PI * 2,
      brightness: 0.8 + random() * 0.4,
      tile: cell.tile,
      distanceFromCenter: cell.distance,
    });

    if (jungle > 0.45 + noise(x * 2.5, z * 2.5) * 0.25 && height > 0.1) {
      const kind = PLANT_KINDS[Math.floor(random() * 3)];
      return plant(kind, 0.72 + random() * 0.62);
    }
    if (water > 0.06 && height > 0.05 && height < 0.14 && swamp < 0.1) {
      return random() < 0.2 ? plant('palm', 0.75 + random() * 0.5) : null;
    }
    if (swamp > 0.45) {
      if (random() < 0.5) return plant('reed', 0.55 + random() * 0.6);
      return random() < 0.05 ? plant('fir', 0.5 + random() * 0.3) : null;
    }
    if (plain > 0.6 && height > 0.1) {
      const isGrove = grove > 0.3 && random() < 0.45;
      if (!isGrove && random() >= 0.011) return null;
      return plant(random() < 0.5 ? 'beech' : 'oak', 0.6 + random() * 0.45);
    }
    if (hill > 0.5) {
      if (grove < -0.02 && random() < 0.3 && isGentle(0.8)) return plant('oak', 0.55 + random() * 0.4);
      return random() < 0.03 ? plant('rock', 0.35 + random() * 0.6) : null;
    }
    if (mountain > 0.35) {
      if (height < 0.72 && random() < 0.4 && isGentle(1.1)) return plant('fir', 0.5 + random() * 0.35);
      return random() < 0.04 && height < 1 ? plant('rock', 0.4 + random() * 0.7) : null;
    }
    return null;
  }

  private slopeAt(x: number, z: number, height: number): number {
    const east = sampleRelief(this.terrain, x + 0.05, z) - height;
    const south = sampleRelief(this.terrain, x, z + 0.05) - height;
    return Math.hypot(east, south) * 20;
  }

  /** Відбирає рослини на розвіданих клітинках, де немає полів і будівель. */
  filter({ explored, fields, clearings }: PlantFilter) {
    const allowed: Partial<Record<PlantKind, Plant[]>> = {};
    let treeNumber = 0;
    for (const plant of this.plants) {
      const { kind, tile, distanceFromCenter } = plant;
      if (!explored[tile]) continue;
      if (distanceFromCenter < (clearings[tile] ?? 0)) continue;
      if (fields[tile] && distanceFromCenter < FIELD_CLEARING) continue;
      const canThinOut = kind !== 'palm' && kind !== 'rock';
      if (this.quality === 0 && canThinOut && treeNumber++ % 5 < 2) continue;
      (allowed[kind] ??= []).push(plant);
    }

    this.groups = {};
    const placement = new THREE.Object3D();
    for (const kind of Object.keys(allowed) as PlantKind[]) {
      const plants = allowed[kind]!;
      const matrices = new Float32Array(plants.length * 16);
      plants.forEach((plant, i) => {
        placement.position.set(...plant.position);
        placement.rotation.set(0, plant.rotation, 0);
        placement.scale.setScalar(plant.scale * SCALE_BY_QUALITY[this.quality]);
        placement.updateMatrix();
        matrices.set(placement.matrix.elements, i * 16);
      });
      const brightness = Float32Array.from(plants, (plant) => plant.brightness);
      this.groups[kind] = { count: plants.length, matrices, brightness };
    }
  }

  /** Передає відеокарті лише рослини, які потрапляють на екран із запасом `margin`. */
  cull(camera: THREE.Camera, margin: number) {
    const projection = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    const sides = new THREE.Frustum().setFromProjectionMatrix(projection).planes.slice(0, 4);
    const point = new THREE.Vector3();

    for (const kind of PLANT_KINDS) {
      const mesh = this.meshes[kind];
      const group = this.groups[kind];
      const instanceColor = mesh.instanceColor!;
      let shown = 0;
      for (let i = 0; i < (group?.count ?? 0); i++) {
        const { matrices, brightness } = group!;
        const start = i * 16;
        point.fromArray(matrices, start + 12);
        if (sides.some((side) => side.distanceToPoint(point) < -margin)) continue;
        (mesh.instanceMatrix.array as Float32Array).set(matrices.subarray(start, start + 16), shown * 16);
        instanceColor.setXYZ(shown, brightness[i], brightness[i], brightness[i]);
        shown++;
      }
      mesh.count = shown;
      mesh.visible = shown > 0;
      mesh.instanceMatrix.updateRange.count = shown * 16;
      instanceColor.updateRange.count = shown * 3;
      mesh.instanceMatrix.needsUpdate = instanceColor.needsUpdate = true;
    }
  }

  setQuality(level: QualityLevel) {
    this.quality = level;
    const { detailed, simple } = getPlantModels();
    for (const kind of PLANT_KINDS) {
      if (this.meshes[kind]) this.meshes[kind].geometry = level === 2 ? detailed[kind] : simple[kind];
    }
  }

  dispose() {
    releaseMaterial(this.leafMaterial);
    releaseMaterial(this.thinMaterial);
    for (const mesh of Object.values(this.meshes)) mesh.dispose();
  }
}
