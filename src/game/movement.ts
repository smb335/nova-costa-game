/** Рух юнітів і пошук шляху. */
import { atWar } from './diplomacy';
import { neighbours } from './grid';
import { TERRAINS, UNITS } from './plot';
import { colonyAt, isCoast, isHuman, isNaval, isWater, state, terrain, unitsAt, villageAt } from './state';
import type { CountryId, NationId, Tile, Unit, UnitKind } from './types';

type Traveller = { kind: UnitKind; nation: NationId };

/** Чи може юніт стояти на клітинці: своя стихія, жодних чужих юнітів, колоній і поселень. */
export function canEnter(unit: Traveller, tile: Tile): boolean {
  const colony = colonyAt(tile);
  const village = villageAt(tile);
  if (UNITS[unit.kind].naval) {
    const isOwnPort = colony?.nation === unit.nation && isCoast(tile);
    if (!isWater(tile) && !isOwnPort) return false;
  } else if (isWater(tile)) {
    return false;
  }
  if (village && village.nation !== unit.nation) return false;
  if (colony && colony.nation !== unit.nation) return false;
  return !unitsAt(tile).some((other) => other.nation !== unit.nation);
}

export interface ReachStep {
  movesLeft: number;
  previous: Tile | null;
}

/** Куди юніт дійде цього ходу. Людина не може зайти вглиб незвіданих земель далі ніж на крок. */
export function reachableTiles(unit: Unit): Map<Tile, ReachStep> {
  const steps = new Map<Tile, ReachStep>([[unit.tile, { movesLeft: unit.moves, previous: null }]]);
  const explored = state.explored[unit.nation as CountryId];
  const queue = [unit.tile];
  for (const tile of queue) {
    const { movesLeft } = steps.get(tile)!;
    if (movesLeft <= 0) continue;
    for (const next of neighbours(tile)) {
      const isTooFarIntoUnknown = explored && !explored[next] && tile !== unit.tile && isHuman(unit.nation);
      if (!canEnter(unit, next) || isTooFarIntoUnknown) continue;
      const remaining = Math.max(0, movesLeft - TERRAINS[terrain[next]].moveCost);
      const known = steps.get(next);
      if (known && known.movesLeft >= remaining) continue;
      steps.set(next, { movesLeft: remaining, previous: tile });
      queue.push(next);
    }
  }
  return steps;
}

/** Клітинки поруч, які юніт може атакувати. */
export function attackTargets(unit: Unit): Tile[] {
  const { strength, civilian, naval } = UNITS[unit.kind];
  const isFighter = strength > 0 && !civilian && unit.kind !== 'scout' && unit.kind !== 'trader';
  if (!isFighter || unit.moves <= 0) return [];
  return neighbours(unit.tile).filter((tile) => {
    const owners = [...unitsAt(tile), colonyAt(tile), villageAt(tile)].map((target) => target?.nation);
    const hasEnemy = owners.some((nation) => nation && atWar(unit.nation, nation));
    return hasEnemy && isWater(tile) === !!naval;
  });
}

/** Найдешевший шлях до клітинки, для якої `isGoal` поверне true, разом із початковою. */
export function findRoute(unit: Unit, isGoal: (tile: Tile) => boolean, maxCost = 60): Tile[] | null {
  const costs = new Map<Tile, number>([[unit.tile, 0]]);
  const previous = new Map<Tile, Tile>();
  const queue = [{ tile: unit.tile, cost: 0 }];

  const isPassable = (tile: Tile) => {
    const goal = isGoal(tile);
    if (!goal && !canEnter(unit, tile)) return false;
    return isNaval(unit) ? isWater(tile) || goal : !isWater(tile);
  };

  while (queue.length) {
    let cheapest = 0;
    queue.forEach((entry, i) => {
      if (entry.cost < queue[cheapest].cost) cheapest = i;
    });
    const [{ tile, cost }] = queue.splice(cheapest, 1);
    if (cost > costs.get(tile)!) continue;

    if (tile !== unit.tile && isGoal(tile)) {
      const route = [tile];
      while (previous.has(route[0])) route.unshift(previous.get(route[0])!);
      return route;
    }
    if (cost > maxCost) return null;

    for (const next of neighbours(tile)) {
      if (!isPassable(next)) continue;
      const nextCost = cost + TERRAINS[terrain[next]].moveCost;
      if (nextCost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, nextCost);
      previous.set(next, tile);
      queue.push({ tile: next, cost: nextCost });
    }
  }
  return null;
}

export function moveUnit(unit: Unit, tile: Tile, movesLeft: number) {
  unit.tile = tile;
  unit.moves = movesLeft;
  unit.fortified = 0;
  unit.skipped = false;
}
