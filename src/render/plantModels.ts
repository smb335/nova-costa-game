/** Моделі рослин і каміння. */
import * as THREE from 'three';
import { bend, createBlob, mergeGeometries, paint, paintSolid } from './geometry';

export type PlantKind = 'oak' | 'beech' | 'fir' | 'palm' | 'reed' | 'rock';
type TreeKind = 'oak' | 'beech' | 'fir';

const FULL_TURN = Math.PI * 2;

const TREE_LOOK: Record<TreeKind, { seed: number; bottomColor: string; topColor: string }> = {
  oak: { seed: 1, bottomColor: '#0f2410', topColor: '#33591f' },
  beech: { seed: 20, bottomColor: '#142c10', topColor: '#4a6c26' },
  fir: { seed: 33, bottomColor: '#0d2413', topColor: '#274d23' },
};

function createTrunk(bottomRadius: number, topRadius: number, height: number, curve: number, color: string) {
  const trunk = new THREE.CylinderGeometry(topRadius, bottomRadius, height, 5, 4, true).translate(
    0,
    height / 2,
    0,
  );
  bend(trunk, (x, y, z) => [x + curve * (y / height) ** 2, y, z]);
  return paintSolid(trunk, color);
}

function createTree(kind: TreeKind) {
  const { seed, ...colors } = TREE_LOOK[kind];
  const leaves = { ...colors, flatten: 0.75 };
  return mergeGeometries([
    createTrunk(0.02, 0.014, 0.2, 0, '#4a3826'),
    createBlob({ ...leaves, radius: 0.115, at: [0, 0.28, 0], seed }),
    createBlob({ ...leaves, radius: 0.085, at: [0.1, 0.22, 0.04], seed: seed + 3 }),
    createBlob({ ...leaves, radius: 0.08, at: [-0.085, 0.235, 0.07], seed: seed + 5 }),
    createBlob({ ...leaves, radius: 0.075, at: [-0.02, 0.215, -0.1], seed: seed + 8 }),
  ]);
}

/** Дерево для слабких відеокарт: учетверо менше трикутників. */
function createSimpleTree(kind: TreeKind) {
  const { seed, ...colors } = TREE_LOOK[kind];
  const leaves = { ...colors, flatten: 0.75, detail: 0 };
  return mergeGeometries([
    createBlob({ ...leaves, radius: 0.125, at: [0.01, 0.27, 0], flatten: 0.8, seed }),
    createBlob({ ...leaves, radius: 0.1, at: [0.075, 0.22, 0.04], seed: seed + 3 }),
    createBlob({ ...leaves, radius: 0.1, at: [-0.07, 0.225, -0.02], seed: seed + 5 }),
  ]);
}

function createPalm() {
  const LEAVES = 9;
  const parts: THREE.BufferGeometry[] = [createTrunk(0.016, 0.01, 0.4, 0.1, '#7b6446')];
  const light = new THREE.Color('#7f9638');
  for (let i = 0; i < LEAVES; i++) {
    const leaf = new THREE.PlaneGeometry(0.27, 0.06, 5, 2).translate(0.135, 0, 0);
    bend(leaf, (x, y) => [
      x,
      0.05 * Math.sin(x * 9) - x * x * 2.1 - Math.abs(y) * 0.6,
      y * Math.sin(Math.min(1, (0.29 - x) * 5) * 1.5),
    ]);
    leaf.rotateY((i * FULL_TURN) / LEAVES + 0.2).translate(0.1, 0.4, 0);
    parts.push(paint(leaf, (color, _x, y) => color.set('#36591d').lerp(light, Math.max(0, (y - 0.25) * 4))));
  }
  return mergeGeometries(parts);
}

function createReed() {
  const STEMS = 7;
  const dry = new THREE.Color('#a59a50');
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < STEMS; i++) {
    const angle = i * 2.4;
    const stem = new THREE.PlaneGeometry(0.016, 0.22, 1, 3).translate(0, 0.11, 0);
    bend(stem, (x, y) => [x * (1 - y * 3.6), y, y * y * 1.6]);
    stem.rotateY(angle).translate(Math.cos(angle) * 0.03, 0, Math.sin(angle) * 0.03);
    parts.push(paint(stem, (color, _x, y) => color.set('#3d5222').lerp(dry, y * 4)));
  }
  return mergeGeometries(parts);
}

const createRock = () =>
  createBlob({
    radius: 0.1,
    at: [0, 0.02, 0],
    flatten: 0.7,
    seed: 41,
    bottomColor: '#5d564c',
    topColor: '#a49b8a',
  });

export interface PlantModels {
  detailed: Record<PlantKind, THREE.BufferGeometry>;
  simple: Record<PlantKind, THREE.BufferGeometry>;
}

let models: PlantModels | null = null;

export function getPlantModels(): PlantModels {
  if (models) return models;
  const shared = { palm: createPalm(), reed: createReed(), rock: createRock() };
  models = {
    detailed: { oak: createTree('oak'), beech: createTree('beech'), fir: createTree('fir'), ...shared },
    simple: {
      oak: createSimpleTree('oak'),
      beech: createSimpleTree('beech'),
      fir: createSimpleTree('fir'),
      ...shared,
    },
  };
  return models;
}
