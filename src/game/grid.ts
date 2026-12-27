/** Гексагональна сітка: сусіди, відстані, повторювана випадковість. */
import type { Tile } from './types';

export const MAP_WIDTH = 40;
export const MAP_HEIGHT = 26;
export const TILE_COUNT = MAP_WIDTH * MAP_HEIGHT;

export const columnOf = (tile: Tile) => tile % MAP_WIDTH;
export const rowOf = (tile: Tile) => Math.floor(tile / MAP_WIDTH);

/** Усі номери клітинок по порядку. */
export const ALL_TILES: readonly Tile[] = Array.from({ length: TILE_COUNT }, (_, tile) => tile);

const NEIGHBOURS: Tile[][] = ALL_TILES.map((tile) => {
  const column = columnOf(tile);
  const row = rowOf(tile);
  const shift = row & 1; // непарні рядки зсунуто на пів клітинки
  const offsets = [
    [1, 0],
    [shift, -1],
    [shift - 1, -1],
    [-1, 0],
    [shift - 1, 1],
    [shift, 1],
  ];
  return offsets
    .map(([dx, dy]) => [column + dx, row + dy])
    .filter(([x, y]) => x >= 0 && x < MAP_WIDTH && y >= 0 && y < MAP_HEIGHT)
    .map(([x, y]) => y * MAP_WIDTH + x);
});

export const neighbours = (tile: Tile): Tile[] => NEIGHBOURS[tile];

export function distance(from: Tile, to: Tile): number {
  const axial = (tile: Tile) => {
    const row = rowOf(tile);
    return [columnOf(tile) - (row - (row & 1)) / 2, row];
  };
  const [q1, r1] = axial(from);
  const [q2, r2] = axial(to);
  return (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;
}

export function tilesWithin(center: Tile, radius: number): Tile[] {
  const column = columnOf(center);
  const row = rowOf(center);
  const result: Tile[] = [];
  for (let y = Math.max(0, row - radius); y <= Math.min(MAP_HEIGHT - 1, row + radius); y++) {
    for (let x = Math.max(0, column - radius - 1); x <= Math.min(MAP_WIDTH - 1, column + radius + 1); x++) {
      const tile = y * MAP_WIDTH + x;
      if (distance(tile, center) <= radius) result.push(tile);
    }
  }
  return result;
}

export type RandomSource = () => number;

/** Генератор mulberry32: те саме число завжди дає ту саму послідовність. */
export function seededRandom(seed: number): RandomSource {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
