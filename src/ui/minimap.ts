/** Мінікарта з прямокутником того, що видно на екрані. */
import { ALL_TILES, columnOf, MAP_HEIGHT, MAP_WIDTH, rowOf } from '../game/grid';
import { NATIONS } from '../game/plot';
import { state, terrain } from '../game/state';
import type { TerrainId, Tile } from '../game/types';
import { HEX_WIDTH, ROW_HEIGHT } from '../render/coords';
import { world } from '../render/world';
import { element } from './dom';

const PAPER = '#cdb484';
const COLORS: Record<TerrainId, string> = {
  water: '#1f6f86',
  plain: '#9aa84e',
  hill: '#a98a55',
  mountain: '#d9dde0',
  swamp: '#5d6038',
  jungle: '#2f5426',
};

let isScheduled = false;

/** Перемальовує не частіше ніж раз на кадр. */
export function updateMinimap() {
  if (isScheduled) return;
  isScheduled = true;
  requestAnimationFrame(() => {
    isScheduled = false;
    if (state) draw();
  });
}

function draw() {
  const canvas = element<HTMLCanvasElement>('minimap');
  const context = canvas.getContext('2d')!;
  const cellWidth = canvas.width / (MAP_WIDTH + 0.5);
  const cellHeight = canvas.height / MAP_HEIGHT;
  const corner = (tile: Tile) => {
    const row = rowOf(tile);
    return [(columnOf(tile) + 0.5 * (row & 1)) * cellWidth, row * cellHeight];
  };
  const explored = state.explored[state.me];

  context.fillStyle = PAPER;
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const tile of ALL_TILES) {
    if (!explored[tile]) continue;
    const [x, y] = corner(tile);
    context.fillStyle = COLORS[terrain[tile]];
    context.fillRect(x, y, cellWidth + 1, cellHeight + 1);
  }
  for (const { tile, nation } of [...state.colonies, ...state.villages]) {
    if (!explored[tile]) continue;
    const [x, y] = corner(tile);
    context.fillStyle = '#fff';
    context.fillRect(x - 3, y - 2, cellWidth + 6, cellHeight + 4);
    context.fillStyle = NATIONS[nation].color;
    context.fillRect(x, y + 1, cellWidth, cellHeight - 2);
  }

  const { x, z, distance } = world.view;
  const halfWidth = distance * 0.36;
  context.strokeStyle = '#fff';
  context.lineWidth = 3;
  context.strokeRect(
    (x / HEX_WIDTH - halfWidth) * cellWidth,
    (z / ROW_HEIGHT - halfWidth * 0.62) * cellHeight,
    2 * halfWidth * cellWidth,
    1.25 * halfWidth * cellHeight,
  );
}

export function listenToMinimap() {
  element('minimap').addEventListener('click', (event) => {
    const area = element('minimap').getBoundingClientRect();
    world.view.x = ((event.clientX - area.left) / area.width) * MAP_WIDTH * HEX_WIDTH;
    world.view.z = ((event.clientY - area.top) / area.height) * MAP_HEIGHT * ROW_HEIGHT;
    world.redraw();
    updateMinimap();
  });
}
