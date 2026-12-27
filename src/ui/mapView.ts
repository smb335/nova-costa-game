/** Показує стан партії на 3D-карті. */
import type * as THREE from 'three';
import { neighbours, tilesWithin } from '../game/grid';
import { attackTargets, reachableTiles, type ReachStep } from '../game/movement';
import { NATIONS, UNITS } from '../game/plot';
import { colonyAt, isNaval, isWater, state, terrain, villageAt } from '../game/state';
import type { GoodId, Tile, Unit } from '../game/types';
import { updateVision } from '../game/vision';
import { isMyTurn } from '../online/room';
import { tileCenter } from '../render/coords';
import { createColony, createVillage } from '../render/models/buildings';
import { createUnitModel } from '../render/models/units';
import { world } from '../render/world';
import { app, selectedUnit } from './app';
import { element, prefersReducedMotion } from './dom';
import { colonyLabel, GARRISON_OFFSET, hideUnitBadge, modelHeight, unitBadge, villageLabel } from './labels';
import { isLandingActive, showLandingMarks } from './landing';
import { updateMinimap } from './minimap';

/** Вигляд поля за тим, що на ньому вирощують (див. groundColor.glsl). */
const FIELD_LOOK: Partial<Record<GoodId, number>> = { food: 255, tobacco: 180, cotton: 100 };
/** Радіус місця без дерев. */
const COLONY_CLEARING = 0.86;
const VILLAGE_CLEARING = 0.76;
const UNIT_CLEARING = 0.46;

/** Оновлює все: туман, межі, поля, моделі, підписи. */
export function refreshMap() {
  app.visibleTiles = updateVision(state.me);
  const explored = state.explored[state.me];
  const owners: Record<Tile, string> = {};
  const fields: Record<Tile, number> = {};
  const clearings: Record<Tile, number> = {};

  for (const { tile, nation } of [...state.colonies, ...state.villages]) {
    if (!explored[tile]) continue;
    for (const around of tilesWithin(tile, 1)) owners[around] ??= NATIONS[nation].color;
  }
  for (const colony of state.colonies) {
    clearings[colony.tile] = COLONY_CLEARING;
    for (const [key, good] of Object.entries(colony.fields)) {
      const tile = Number(key);
      if (terrain[tile] === 'plain') fields[tile] = FIELD_LOOK[good] ?? 0;
    }
  }
  for (const village of state.villages) clearings[village.tile] = VILLAGE_CLEARING;
  for (const unit of shownUnits()) clearings[unit.tile] = Math.max(clearings[unit.tile] ?? 0, UNIT_CLEARING);

  world.terrain.update({ explored, visible: app.visibleTiles, owners, fields, clearings });
  drawModels();
  updateMinimap();
}

const shownUnits = () =>
  state.units.filter((unit) => !unit.voyage && (unit.nation === state.me || app.visibleTiles.has(unit.tile)));

/* ---------- Моделі ---------- */

const modelCache = new Map<string, THREE.Mesh>();
/** Куди дивиться юніт після останнього руху. */
const facing = new Map<number, number>();

/** Моделі будуються довго, тому однакові беремо з кешу. */
function getModel(key: string, create: () => THREE.Mesh): THREE.Mesh {
  let model = modelCache.get(key);
  if (!model) {
    model = create();
    modelCache.set(key, model);
  }
  return model.clone();
}

/** Нова карта: інші висоти, тож старі колонії не підходять. */
export function forgetModels() {
  modelCache.clear();
  facing.clear();
}

export function drawModels() {
  world.models.clear();
  const labels: string[] = [];
  const explored = state.explored[state.me];

  for (const colony of state.colonies) {
    if (!explored[colony.tile]) continue;
    const { tile, nation, population, buildings } = colony;
    const [x, z] = tileCenter(tile);
    const key = ['colony', tile, nation, population, ...buildings].join();
    const model = getModel(key, () =>
      createColony(
        colony,
        NATIONS[nation].color,
        (dx, dz) => world.heightAt(x + dx, z + dz),
        dockAngle(tile),
      ),
    );
    model.position.set(x, 0, z);
    world.models.add(model);
    labels.push(colonyLabel(colony));
  }

  for (const village of state.villages) {
    if (!explored[village.tile]) continue;
    const [x, z] = tileCenter(village.tile);
    const model = getModel(`village,${village.tile}`, () =>
      createVillage(village, NATIONS[village.nation].color, (dx, dz) => world.heightAt(x + dx, z + dz)),
    );
    model.position.set(x, 0, z);
    world.models.add(model);
    labels.push(villageLabel(village));
  }

  const stacks = new Map<Tile, Unit[]>();
  for (const unit of shownUnits()) stacks.set(unit.tile, [...(stacks.get(unit.tile) ?? []), unit]);
  for (const stack of stacks.values()) {
    const unit = representative(stack);
    const isGarrison = !!(colonyAt(unit.tile) || villageAt(unit.tile));
    addUnitModel(unit, isGarrison);
    labels.push(unitBadge(unit, stack.length, isGarrison));
  }
  element('labels').innerHTML = labels.join('');
  updateMarks();
  world.redraw(true);
}

/** Напрямок до найближчої води для причалу. */
function dockAngle(tile: Tile): number | null {
  const water = neighbours(tile).find(isWater);
  if (water === undefined) return null;
  const [x, z] = tileCenter(tile);
  const [waterX, waterZ] = tileCenter(water);
  return Math.atan2(waterZ - z, waterX - x);
}

/** З кількох юнітів у клітинці показуємо вибраного або найсильнішого. */
const representative = (stack: Unit[]) =>
  stack.find((unit) => unit.id === app.selectedUnitId) ??
  stack.slice().sort((a, b) => UNITS[b.kind].strength - UNITS[a.kind].strength)[0];

function addUnitModel(unit: Unit, isGarrison: boolean) {
  const model = getModel(['unit', unit.kind, unit.nation].join(), () =>
    createUnitModel(unit.kind, NATIONS[unit.nation].color, unit.nation),
  );
  let [x, z] = tileCenter(unit.tile);
  if (isGarrison) {
    x += GARRISON_OFFSET.x;
    z += GARRISON_OFFSET.z;
  }
  const defaultFacing = isNaval(unit) ? 1.9 : unit.nation === state.me ? 0.5 : -0.5;
  model.position.set(x, modelHeight(unit, x, z), z);
  model.rotation.y = facing.get(unit.id) ?? defaultFacing;
  model.userData.unitId = unit.id;
  world.models.add(model);
}

const modelOf = (unit: Unit) => world.models.children.find((model) => model.userData.unitId === unit.id);
export const isUnitShown = (unit: Unit) => !!modelOf(unit);

/** Плавно веде модель шляхом. */
export function animateMove(unit: Unit, path: Tile[], millisecondsPerTile = 300): Promise<void> {
  const model = modelOf(unit);
  if (!model || prefersReducedMotion) return Promise.resolve();
  hideUnitBadge(unit.tile);

  return new Promise((resolve) => {
    let step = 0;
    let stepStart = performance.now();
    const advance = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - stepStart) / millisecondsPerTile));
      const [fromX, fromZ] = tileCenter(path[step]);
      const [toX, toZ] = tileCenter(path[step + 1]);
      const x = fromX + (toX - fromX) * progress;
      const z = fromZ + (toZ - fromZ) * progress;
      model.position.set(x, modelHeight(unit, x, z), z);
      model.rotation.y = Math.atan2(toX - fromX, toZ - fromZ);
      facing.set(unit.id, model.rotation.y);
      world.redraw();

      if (progress === 1) {
        step++;
        stepStart = now;
        if (step >= path.length - 1) {
          world.redraw(true);
          resolve();
          return;
        }
      }
      requestAnimationFrame(advance);
    };
    requestAnimationFrame(advance);
  });
}

/* ---------- Позначки клітинок ---------- */

/** Куди вибраний юніт дійде цього ходу. */
export let reachable = new Map<Tile, ReachStep>();

export function updateMarks() {
  document.querySelectorAll('#labels .landing-mark').forEach((mark) => mark.remove());
  reachable = new Map();
  if (isLandingActive()) {
    showLandingMarks();
    return;
  }
  const unit = selectedUnit();
  if (!unit || unit.voyage) {
    world.terrain.mark([], [], null);
  } else if (unit.nation !== state.me || app.isBusy || !isMyTurn()) {
    world.terrain.mark([], [], unit.tile);
  } else {
    reachable = reachableTiles(unit);
    const destinations = [...reachable.keys()].filter((tile) => tile !== unit.tile);
    world.terrain.mark(destinations, attackTargets(unit), unit.tile);
  }
  world.redraw();
}
