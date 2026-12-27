/** Висота землі в кожній точці світу: клітинки зливаються в суцільний рельєф. */
import { MAP_HEIGHT, MAP_WIDTH } from '../game/grid';
import type { TerrainId } from '../game/types';
import { HEX_WIDTH, ROW_HEIGHT } from './coords';
import { layeredNoise, noise, ridgedNoise } from './noise';

/** Порядок ваг місцевості. Шейдери читають їх у тому самому порядку. */
const WEIGHT_INDEX: Record<TerrainId, number> = {
  plain: 0,
  hill: 1,
  mountain: 2,
  swamp: 3,
  jungle: 4,
  water: 5,
};
const WATER = WEIGHT_INDEX.water;
const SEA_FLOOR = -0.62;

/** Частка кожного виду місцевості в точці. Масив спільний, щоб не створювати сотні тисяч об'єктів. */
export const weights = new Float32Array(6);

/** Рахує висоту точки та заповнює `weights`. */
export function sampleRelief(terrain: TerrainId[], x: number, z: number): number {
  const peakCloseness = mixTerrains(terrain, x, z);
  const [plain, hill, mountain, swamp, jungle, water] = weights;
  if (water > 0.999) return SEA_FLOOR + noise(x * 0.9, z * 0.9) * 0.06;

  const unevenness = layeredNoise(x * 0.9, z * 0.9, 4);
  let height = 0;
  if (plain) height += plain * (0.17 + unevenness * 0.09);
  if (hill) {
    const large = Math.max(0, 0.5 + 0.62 * noise(x * 1.25 + 3, z * 1.25));
    const small = Math.max(0, 0.5 + 0.6 * noise(x * 2.3 + 30, z * 2.3));
    height +=
      hill *
      (0.2 + 0.5 * large * large * (3 - 2 * Math.min(1, large)) + 0.13 * small * small + unevenness * 0.08);
  }
  if (mountain) {
    const ridges = ridgedNoise(x * 0.72 + 5, z * 0.72 + 2, 6) * 1.28;
    height += mountain ** 1.45 * (0.12 + Math.max(0, peakCloseness) * 0.5 + ridges) + mountain * 0.17;
  }
  if (swamp) height += swamp * layeredNoise(x * 1.9, z * 1.9 + 8, 3) * 0.21;
  if (jungle) height += jungle * (0.2 + unevenness * 0.14);
  if (water) height += water * (SEA_FLOOR + unevenness * 0.12);
  return height;
}

/** Змішує сусідні клітинки з хвилястими межами. Повертає близькість до вершини гори. */
function mixTerrains(terrain: TerrainId[], x: number, z: number): number {
  const wavyX = x + noise(x * 0.8 + 9, z * 0.8) * 0.3 + noise(x * 2.6, z * 2.6 + 4) * 0.1;
  const wavyZ = z + noise(x * 0.8, z * 0.8 + 31) * 0.3 + noise(x * 2.6 + 17, z * 2.6) * 0.1;
  weights.fill(0);
  let total = 0;
  let peakCloseness = 0;
  const middleRow = Math.round(wavyZ / ROW_HEIGHT);
  for (let row = middleRow - 1; row <= middleRow + 1; row++) {
    const shift = 0.5 * (row & 1);
    const middleColumn = Math.round(wavyX / HEX_WIDTH - shift);
    for (let column = middleColumn - 1; column <= middleColumn + 1; column++) {
      const distanceSquared = (HEX_WIDTH * (column + shift) - wavyX) ** 2 + (ROW_HEIGHT * row - wavyZ) ** 2;
      const weight = Math.exp(-4.3 * distanceSquared);
      if (weight < 1e-5) continue;
      const isOutside = row < 0 || column < 0 || row >= MAP_HEIGHT || column >= MAP_WIDTH;
      const id = isOutside ? 'water' : terrain[row * MAP_WIDTH + column];
      weights[WEIGHT_INDEX[id]] += weight;
      total += weight;
      if (id === 'mountain') peakCloseness = Math.max(peakCloseness, 1 - Math.sqrt(distanceSquared) * 0.9);
    }
  }
  if (!total) {
    weights[WATER] = 1;
    return 0;
  }
  for (let i = 0; i < weights.length; i++) weights[i] /= total;
  return peakCloseness;
}
