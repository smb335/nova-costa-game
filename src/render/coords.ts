/** Клітинки карти ↔ координати 3D-світу. Відстань від центра клітинки до кута дорівнює 1. */
import { columnOf, MAP_HEIGHT, MAP_WIDTH, rowOf } from '../game/grid';
import type { Tile } from '../game/types';

export const HEX_WIDTH = Math.sqrt(3);
export const ROW_HEIGHT = 1.5;

export const cellCenter = (column: number, row: number): [x: number, z: number] => [
  HEX_WIDTH * (column + 0.5 * (row & 1)),
  ROW_HEIGHT * row,
];
export const tileCenter = (tile: Tile) => cellCenter(columnOf(tile), rowOf(tile));

/** Клітинка під точкою світу або null за межами карти. */
export function tileAtPoint(
  x: number,
  z: number,
  maxDistance = 1.1,
): { tile: Tile; distance: number } | null {
  let nearest: { tile: Tile; distance: number } | null = null;
  const middleRow = Math.round(z / ROW_HEIGHT);
  for (let row = middleRow - 1; row <= middleRow + 1; row++) {
    const middleColumn = Math.round(x / HEX_WIDTH - 0.5 * (row & 1));
    for (let column = middleColumn - 1; column <= middleColumn + 1; column++) {
      if (row < 0 || row >= MAP_HEIGHT || column < 0 || column >= MAP_WIDTH) continue;
      const [centerX, centerZ] = cellCenter(column, row);
      const distance = Math.hypot(centerX - x, centerZ - z);
      if (distance < (nearest?.distance ?? maxDistance))
        nearest = { tile: row * MAP_WIDTH + column, distance };
    }
  }
  return nearest;
}
