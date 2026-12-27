/**
 * Генератор континенту. Карту не зберігають: її щоразу відтворюють із початкового числа,
 * тому будь-яка зміна тут змінить карту в уже початих партіях.
 */
import { ALL_TILES, columnOf, MAP_HEIGHT, MAP_WIDTH, neighbours, rowOf, TILE_COUNT } from './grid';
import type { TerrainId, Tile } from './types';

const LAND_LEVEL = 0.06;
const MOUNTAIN_SHARE = 0.09;
const HIGHLAND_SHARE = 0.26; // гори разом із холмами
const JUNGLE_SHARE = 0.36;
const DRY_SHARE = 0.89; // решта низовини – болота

/** Плавний шум: сусідні точки мають схожі значення від 0 до 1. */
function createNoise(seed: number) {
  const offset = seed % 997;
  const hash = (x: number, y: number, layer: number) => {
    const value = Math.sin(x * 127.1 + y * 311.7 + (layer + offset) * 74.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const smooth = (x: number, y: number, layer: number) => {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    return (
      (hash(left, top, layer) * (1 - u) + hash(left + 1, top, layer) * u) * (1 - v) +
      (hash(left, top + 1, layer) * (1 - u) + hash(left + 1, top + 1, layer) * u) * v
    );
  };
  return (x: number, y: number, layer: number) =>
    smooth(x, y, layer) * 0.6 +
    smooth(x * 2.1, y * 2.1, layer + 1) * 0.28 +
    smooth(x * 4.3, y * 4.3, layer + 2) * 0.12;
}

/** Найбільший суцільний материк, щоб до кожної клітинки можна було дійти. */
function largestLandmass(land: Tile[]): Tile[] {
  const unvisited = new Set(land);
  let largest: Tile[] = [];
  while (unvisited.size) {
    const [first] = unvisited;
    unvisited.delete(first);
    const island = [first];
    for (const tile of island) {
      for (const next of neighbours(tile)) if (unvisited.delete(next)) island.push(next);
    }
    if (island.length > largest.length) largest = island;
  }
  return largest;
}

export function generateMap(seed: number): TerrainId[] {
  const noise = createNoise(seed);
  const terrain = Array<TerrainId>(TILE_COUNT).fill('water');

  const land = ALL_TILES.filter((tile) => {
    const x = columnOf(tile);
    const y = rowOf(tile);
    const inside = x > 1 && x < MAP_WIDTH - 2 && y > 0 && y < MAP_HEIGHT - 1;
    const centerCloseness = 1 - ((x - 20) / 16) ** 2 - ((y - 12.5) / 11.5) ** 2;
    return inside && centerCloseness * 0.55 + noise(x / 6, y / 6, 3) - 0.5 > LAND_LEVEL;
  });

  const rankBy = (tiles: Tile[], layer: number) =>
    tiles
      .map((tile) => ({ tile, value: noise(columnOf(tile) / 5, rowOf(tile) / 5, layer) }))
      .sort((a, b) => b.value - a.value)
      .map(({ tile }) => tile);

  const byHeight = rankBy(largestLandmass(land), 11);
  const mountains = Math.floor(byHeight.length * MOUNTAIN_SHARE);
  const highlands = Math.floor(byHeight.length * HIGHLAND_SHARE);
  byHeight.forEach((tile, i) => {
    terrain[tile] = i < mountains ? 'mountain' : i < highlands ? 'hill' : 'plain';
  });

  const byMoisture = rankBy(byHeight.slice(highlands), 29);
  byMoisture.forEach((tile, i) => {
    if (i < byMoisture.length * JUNGLE_SHARE) terrain[tile] = 'jungle';
    else if (i > byMoisture.length * DRY_SHARE) terrain[tile] = 'swamp';
  });
  return terrain;
}
