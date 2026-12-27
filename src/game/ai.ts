/** Ігровий ШІ: ходи країн і племен за простими правилами. */
import { atWar, attitude, declareWar, haveMet, makePeace, nationPower, warStart } from './diplomacy';
import {
  attack,
  type AttackResult,
  attackStrength,
  bestDefender,
  defenceStrength,
  winChance,
} from './combat';
import {
  autoAssign,
  CARGO_SLOTS,
  foundColony,
  hireCost,
  idleCitizens,
  joinColony,
  leaveColony,
  loadGoods,
  MAX_POPULATION,
  sellGoods,
  stockOf,
  taxRate,
  trainTroop,
  usedCargoSlots,
} from './economy';
import { distance, neighbours, tilesWithin } from './grid';
import { attackTargets, canEnter, findRoute, moveUnit } from './movement';
import { BUILDINGS, COUNTRY_IDS, GOODS, isGood, isPerson, TERRAINS, TRIBE_IDS, UNITS } from './plot';
import { canFoundColony, siteScore } from './setup';
import {
  addUnit,
  armyOf,
  coloniesOf,
  colonyAt,
  isAlive,
  isCoast,
  isHuman,
  isLandTroop,
  isNaval,
  isWater,
  random,
  sendPeaceOffer,
  state,
  terrain,
  unitsAt,
  villageAt,
} from './state';
import type { BuildingId, Colony, CountryId, GoodId, NationId, Tile, TribeId, Unit, UnitKind } from './types';
import { updateVision } from './vision';

/** Характер країн: як часто починають війну та скільки колоній хочуть. */
const AGGRESSION: Record<CountryId, number> = { en: 0.05, fr: 0.035, es: 0.09, nl: 0.025 };
const WANTED_COLONIES: Record<CountryId, number> = { en: 6, fr: 5, es: 5, nl: 5 };

/** Податок, за якого торгівля втрачає сенс і країни готуються до війни. */
const WAR_ECONOMY_TAX = 55;
const DANGER_DISTANCE = 3;
const SIEGE_PARTY = 4;

/* ---------- Показ ходів ---------- */

export interface AiObserver {
  onMove(unit: Unit, path: Tile[]): Promise<void>;
  onAttack(unit: Unit, result: AttackResult): Promise<void>;
}

const silentObserver: AiObserver = { onMove: async () => {}, onAttack: async () => {} };
let observer = silentObserver;

/** Інтерфейс підписується, щоб показати рухи суперників. */
export function observeAi(next: AiObserver) {
  observer = next;
}

/* ---------- Спільні дії ---------- */

const isStillAlive = (unit: Unit) => state.units.includes(unit);
const isEnemyNear = (nation: NationId, tile: Tile) =>
  state.units.some(
    (unit) => atWar(nation, unit.nation) && !unit.voyage && distance(unit.tile, tile) <= DANGER_DISTANCE,
  );

/** Веде юніта маршрутом, доки вистачає руху. `stopBefore` – скільки останніх клітинок не проходити. */
async function followRoute(unit: Unit, route: Tile[], stopBefore = 0): Promise<boolean> {
  const path = [unit.tile];
  let movesLeft = unit.moves;
  for (const tile of route.slice(1, route.length - stopBefore)) {
    if (movesLeft <= 0 || !canEnter(unit, tile)) break;
    movesLeft = Math.max(0, movesLeft - TERRAINS[terrain[tile]].moveCost);
    path.push(tile);
  }
  if (path.length < 2) return false;
  await observer.onMove(unit, path);
  moveUnit(unit, path[path.length - 1], movesLeft);
  return true;
}

async function walkTo(unit: Unit, isGoal: (tile: Tile) => boolean, maxCost: number): Promise<boolean> {
  const route = findRoute(unit, isGoal, maxCost);
  if (route) await followRoute(unit, route);
  return !!route;
}

const walkHome = (unit: Unit, maxCost: number) =>
  walkTo(unit, (tile) => colonyAt(tile)?.nation === unit.nation, maxCost);

/** Атакує найвигіднішу ціль поруч, якщо шанс не менший за `minimumChance`. */
async function strike(unit: Unit, minimumChance: number): Promise<boolean> {
  const colonyBonus = (tile: Tile) => (colonyAt(tile) ? 0.05 : 0);
  const [best] = attackTargets(unit)
    .map((tile) => {
      const defender = bestDefender(unit, tile);
      return { tile, chance: defender ? winChance(unit, defender) : 1 };
    })
    .sort((a, b) => b.chance - a.chance + colonyBonus(b.tile) - colonyBonus(a.tile));
  if (!best || best.chance < minimumChance) return false;
  await observer.onAttack(unit, attack(unit, best.tile));
  return true;
}

/* ---------- Хід країни ---------- */

/** Те, що країна знає на початок свого ходу. */
interface Situation {
  country: CountryId;
  colonies: Colony[];
  enemies: CountryId[];
  enemyTribes: TribeId[];
  tax: number;
  isWartime: boolean;
}

/**
 * Хід однієї країни. `asStandIn` – хід замість людини, яка мовчить:
 * без воєн, угод і перестановок у колоніях.
 */
export async function playCountry(country: CountryId, asStandIn = false) {
  if (!isAlive(country)) return;
  const enemies = COUNTRY_IDS.filter((other) => atWar(country, other) && isAlive(other));
  const tax = taxRate(country);
  const situation: Situation = {
    country,
    colonies: coloniesOf(country),
    enemies,
    enemyTribes: TRIBE_IDS.filter((tribe) => atWar(country, tribe)),
    tax,
    isWartime: enemies.length > 0 || tax >= WAR_ECONOMY_TAX,
  };

  updateVision(country);
  manageColonies(situation, asStandIn);
  for (const ship of state.units.filter((unit) => unit.nation === country && isNaval(unit))) {
    await manageShip(ship, situation);
  }
  for (const settler of activeUnits(country).filter((unit) => unit.kind === 'colonist')) {
    if (isStillAlive(settler) && settler.moves > 0) await manageSettler(settler, country);
  }
  await manageArmy(situation);
  updateVision(country);
  if (!asStandIn) manageDiplomacy(situation);
}

const activeUnits = (nation: NationId) =>
  state.units.filter((unit) => unit.nation === nation && !unit.voyage);

/* ---------- Колонії ---------- */

function manageColonies({ country, colonies, tax, isWartime }: Situation, asStandIn: boolean) {
  for (const colony of colonies) {
    if (!asStandIn || idleCitizens(colony) > 0) autoAssign(colony, isWartime);
    colony.construction ??= chooseConstruction(colony, colonies, tax);
    if (!asStandIn) armColony(colony, isWartime);
  }

  if (!asStandIn) {
    for (const colony of colonies) {
      const settlers = state.units.filter(
        (unit) => unit.nation === country && unit.kind === 'colonist',
      ).length;
      const wantsMore = coloniesOf(country).length + settlers < WANTED_COLONIES[country];
      if (idleCitizens(colony) > 1 && colony.population > 4 && wantsMore) leaveColony(colony);
    }
  }
  shareTools(colonies);
}

const WORKSHOP_FOR: Partial<Record<GoodId, BuildingId>> = {
  tobacco: 'tobacconist',
  cotton: 'weaver',
  sugarcane: 'distillery',
  fur: 'furrier',
};

function chooseConstruction(colony: Colony, colonies: Colony[], tax: number): BuildingId | null {
  const has = (id: BuildingId) => colony.buildings.includes(id);
  const wishes: BuildingId[] = [];
  const usefulWorkshops = Object.values(colony.fields)
    .map((good) => WORKSHOP_FOR[good])
    .filter((id): id is BuildingId => !!id && !has(id));
  if (tax < WAR_ECONOMY_TAX && usefulWorkshops.length) wishes.push(usefulWorkshops[0]);

  const hasOreNearby = neighbours(colony.tile).some((tile) => TERRAINS[terrain[tile]].yields.ore);
  if (hasOreNearby || colonies.some((other) => other.stock.ore)) wishes.push('smithy');
  if (has('smithy')) wishes.push('armory');
  wishes.push('fort', 'warehouse');
  return wishes.find((id) => !has(id)) ?? null;
}

function armColony(colony: Colony, isWartime: boolean) {
  const garrison = unitsAt(colony.tile).filter(
    (unit) => unit.nation === colony.nation && isLandTroop(unit),
  ).length;
  const inDanger = isEnemyNear(colony.nation, colony.tile);
  const weapons = stockOf(colony, 'weapons');
  if (weapons >= 30 && isWartime && garrison > 1 && random() < 0.35) {
    trainTroop(colony, 'cannon');
  } else if (weapons >= 20 && colony.population > 4 && isWartime) {
    trainTroop(colony, random() < 0.5 ? 'dragoon' : 'soldier');
  } else if (
    weapons >= 10 &&
    colony.population > (inDanger ? 1 : 3) &&
    (garrison < 1 || isWartime || inDanger)
  ) {
    trainTroop(colony);
  }
}

/** Колонії позичають інструменти сусідам, яким їх бракує для будівництва. */
function shareTools(colonies: Colony[]) {
  for (const colony of colonies) {
    const needed = colony.construction ? (BUILDINGS[colony.construction].toolsCost ?? 0) : 0;
    if (stockOf(colony, 'tools') >= needed) continue;
    const donor = colonies.find(
      (other) => other !== colony && stockOf(other, 'tools') >= 20 && distance(other.tile, colony.tile) < 12,
    );
    if (!donor) continue;
    donor.stock.tools = stockOf(donor, 'tools') - 10;
    colony.stock.tools = stockOf(colony, 'tools') + 10;
  }
}

/* ---------- Кораблі ---------- */

const hasPassengers = (ship: Unit) => !!ship.cargo?.some(([item]) => isPerson(item));

async function manageShip(ship: Unit, situation: Situation) {
  if (ship.voyage === 'port') return tradeInEurope(ship, situation);
  if (ship.voyage) return;
  if (ship.kind === 'warship') {
    await strike(ship, 0.6);
    return;
  }
  if (hasPassengers(ship)) return deliverPassengers(ship, situation);
  if (situation.colonies.length) return collectGoods(ship, situation);
}

function tradeInEurope(ship: Unit, situation: Situation) {
  const { country, colonies, tax } = situation;
  for (const [item, amount] of ship.cargo ?? []) if (isGood(item)) sellGoods(country, item, amount);
  ship.cargo = [];

  const ownUnits = state.units.filter((unit) => unit.nation === country);
  const settlers = ownUnits.filter((unit) => unit.kind === 'colonist').length;
  const traders = ownUnits.filter((unit) => unit.kind === 'trader').length;

  const savesForSecondShip = traders < 2 && colonies.length >= 3 && tax < 60;
  if (savesForSecondShip && state.gold[country] >= hireCost('trader', country)) {
    state.gold[country] -= hireCost('trader', country);
    addUnit('trader', country, ship.tile, { voyage: { to: 'home', turns: 2 }, cargo: [] });
  }

  const canSpend = () => !savesForSecondShip || armyOf(country).length < colonies.length;
  for (let attempts = 0; attempts < 6 && canSpend() && usedCargoSlots(ship) < CARGO_SLOTS; attempts++) {
    const wanted = chooseRecruit(situation, settlers + ship.cargo.length);
    if (!wanted || state.gold[country] < hireCost(wanted, country)) break;
    state.gold[country] -= hireCost(wanted, country);
    state.hired[country][wanted] = (state.hired[country][wanted] || 0) + 1;
    ship.cargo.push([wanted, 1]);
  }
  ship.voyage = { to: 'home', turns: 2 };
}

function chooseRecruit({ country, colonies, tax, isWartime }: Situation, settlers: number): UnitKind | null {
  const wantsColonies = colonies.length < WANTED_COLONIES[country] && settlers < 3;
  if (wantsColonies && (tax < 70 || colonies.length < 2)) return 'colonist';
  if (armyOf(country).length < colonies.length * (isWartime ? 3 : 1.2)) {
    return isWartime && random() < 0.25 && state.gold[country] > 500 ? 'cannon' : 'soldier';
  }
  const hasRoom = colonies.some((colony) => colony.population < 7);
  return hasRoom && state.gold[country] > 250 ? 'colonist' : null;
}

async function deliverPassengers(ship: Unit, { country, colonies }: Situation) {
  const landingSite = state.landingSites[country];
  const hasColony = colonies.length > 0;
  const isArrival = (tile: Tile) =>
    hasColony
      ? colonyAt(tile)?.nation === country
      : isWater(tile) && neighbours(tile).includes(landingSite) && canEnter(ship, tile);

  if (!isArrival(ship.tile)) await walkTo(ship, isArrival, 200);
  if (!isArrival(ship.tile)) return;

  const target = hasColony ? ship.tile : chooseLandingTile(ship, landingSite);
  if (target == null) return;
  for (const [item] of ship.cargo ?? []) if (isPerson(item)) addUnit(item, country, target, { moves: 0 });
  ship.cargo = ship.cargo?.filter(([item]) => isGood(item));
}

function chooseLandingTile(ship: Unit, landingSite: Tile): Tile | undefined {
  const isSiteFree =
    !unitsAt(landingSite).some((unit) => unit.nation !== ship.nation) &&
    !villageAt(landingSite) &&
    !colonyAt(landingSite);
  if (isSiteFree) return landingSite;
  return neighbours(ship.tile).find((tile) => canEnter({ kind: 'soldier', nation: ship.nation }, tile));
}

async function collectGoods(ship: Unit, { country, colonies }: Situation) {
  /** Скільки коштує те, що колонія може продати. Зброю та інструменти країна лишає собі. */
  const exportValue = (colony: Colony) =>
    (Object.keys(colony.stock) as GoodId[])
      .filter((good) => GOODS[good].price && good !== 'weapons' && good !== 'tools')
      .reduce((sum, good) => sum + stockOf(colony, good) * GOODS[good].price, 0);
  const [richestPort] = colonies
    .filter((colony) => isCoast(colony.tile))
    .sort((a, b) => exportValue(b) - exportValue(a));

  const currentPort = colonyAt(ship.tile);
  if (currentPort?.nation === country) loadGoods(ship, currentPort, 8);

  const slots = usedCargoSlots(ship);
  const isLoaded = slots >= CARGO_SLOTS || (slots >= 2 && (!richestPort || exportValue(richestPort) < 120));
  const goesForSettlers =
    state.gold[country] >= hireCost('colonist', country) * 2 &&
    colonies.length < WANTED_COLONIES[country] &&
    state.turn % 3 === 0;
  if (isLoaded || goesForSettlers) {
    ship.voyage = { to: 'europe', turns: 2 };
    return;
  }
  if (richestPort && richestPort.tile !== ship.tile && exportValue(richestPort) > 90) {
    await walkTo(ship, (tile) => tile === richestPort.tile, 200);
  }
}

/* ---------- Колоністи ---------- */

async function manageSettler(settler: Unit, country: CountryId) {
  if (coloniesOf(country).length < WANTED_COLONIES[country] && (await settle(settler, country))) return;
  const colony = colonyAt(settler.tile);
  if (colony) {
    if (colony.population < MAX_POPULATION) joinColony(settler);
    return;
  }
  await walkHome(settler, 60);
}

/** Засновує колонію або йде до місця для неї. */
async function settle(settler: Unit, country: CountryId): Promise<boolean> {
  const own = coloniesOf(country);
  const isGoodEnough = settler.tile === state.landingSites[country] || siteScore(settler.tile) > 5;
  if (!own.length && canFoundColony(settler.tile, country) && isGoodEnough) {
    foundColony(settler, true);
    return true;
  }

  const isNear = (places: { tile: Tile }[], tile: Tile, radius: number) =>
    places.some((place) => distance(place.tile, tile) <= radius);
  const foreign = state.colonies.filter((colony) => colony.nation !== country);
  const value = (tile: Tile) =>
    siteScore(tile) -
    distance(tile, settler.tile) * 0.7 -
    (isNear(own, tile, 2) ? 6 : 0) -
    (isNear(state.villages, tile, 2) ? 3 : 0) -
    (isNear(foreign, tile, 2) ? 5 : 0);

  let best: Tile | null = null;
  let bestValue = own.length ? 1 : -50;
  for (const tile of tilesWithin(settler.tile, 8)) {
    if (!state.explored[country][tile] || !canFoundColony(tile, country)) continue;
    if (value(tile) > bestValue) {
      bestValue = value(tile);
      best = tile;
    }
  }
  if (best === null) return false;
  if (best === settler.tile) {
    foundColony(settler, state.gold[country] > 150);
    return true;
  }
  return walkTo(settler, (tile) => tile === best, 40);
}

/* ---------- Військо ---------- */

async function manageArmy(situation: Situation) {
  const { country, isWartime } = situation;
  const troops = activeUnits(country).filter(isLandTroop);
  const garrison = chooseGarrison(troops, country);
  const field = troops.filter((unit) => !garrison.has(unit));

  const target = chooseTarget(field, situation);
  const force = field.reduce((sum, unit) => sum + attackStrength(unit), 0);
  const defenders = target === null ? [] : unitsAt(target).filter(isLandTroop);
  const defence = defenders.reduce((sum, unit) => sum + defenceStrength(unit), 0);
  const isAttacking = target !== null && force >= Math.max(4, defence * 1.3);
  let siegeStarted = false;

  for (const unit of troops.sort((a, b) => UNITS[b.kind].strength - UNITS[a.kind].strength)) {
    if (!isStillAlive(unit)) continue;
    if (garrison.has(unit)) {
      if (unit.hp > 60) await strike(unit, 0.72);
      if (isStillAlive(unit) && unit.moves === UNITS[unit.kind].moves) unit.fortified ||= 1;
      continue;
    }
    if (unit.hp < 45) {
      if (colonyAt(unit.tile)?.nation !== country) await walkHome(unit, 40);
      continue;
    }

    // Проти окопаного захисника поодинці шансів немає: чекаємо під стінами, доки збереться загін
    const isAtWalls = isAttacking && distance(unit.tile, target) === 1;
    const party = field.filter(
      (other) => isStillAlive(other) && isAttacking && distance(other.tile, target) === 1 && other.moves > 0,
    );
    const isStorming =
      (isAttacking && force > defence * 2.2 && party.length >= SIEGE_PARTY) || (isAtWalls && siegeStarted);
    let minimumChance = 0.65;
    if (isStorming) minimumChance = 0;
    else if (isAttacking) minimumChance = force > defence * 1.6 ? 0.2 : 0.4;
    if (await strike(unit, minimumChance)) {
      if (isAtWalls && isStorming) siegeStarted = true;
      continue;
    }
    if (isAtWalls) continue;

    const undefended = coloniesOf(country).find(
      (colony) => !unitsAt(colony.tile).some((other) => other.nation === country && isLandTroop(other)),
    );
    if (undefended && unit.kind !== 'cannon' && (await walkTo(unit, (tile) => tile === undefended.tile, 60)))
      continue;

    if (isAttacking) {
      const route = findRoute(unit, (tile) => tile === target, 90);
      if (route && route.length > 2) {
        await followRoute(unit, route, 1);
        if (isStillAlive(unit) && unit.moves > 0) await strike(unit, minimumChance);
        continue;
      }
    } else if (unit.kind !== 'cannon' && !isWartime) {
      const isUnknownLand = (tile: Tile) => !state.explored[country][tile] && !isWater(tile);
      if (await walkTo(unit, isUnknownLand, 14)) {
        updateVision(country);
        continue;
      }
    }
    if (!colonyAt(unit.tile)) await walkHome(unit, 60);
  }
}

/** Один вартовий на колонію, два – якщо ворог поруч. Гармати в гарнізон не беремо. */
function chooseGarrison(troops: Unit[], country: CountryId): Set<Unit> {
  const garrison = new Set<Unit>();
  for (const colony of coloniesOf(country)) {
    const needed = isEnemyNear(country, colony.tile) ? 2 : 1;
    troops
      .filter((unit) => unit.tile === colony.tile && unit.kind !== 'cannon')
      .sort((a, b) => a.hp - b.hp)
      .slice(0, needed)
      .forEach((unit) => garrison.add(unit));
  }
  return garrison;
}

/** Найближча ворожа колонія, до якої є дорога: спершу відомі, потім решта, потім поселення. */
function chooseTarget(field: Unit[], { country, enemies, enemyTribes }: Situation): Tile | null {
  if (!field.length) return null;
  const [leader] = field;
  const isKnown = (place: { tile: Tile }) => !!state.explored[country][place.tile];
  const nearestReachable = (places: { tile: Tile }[]): Tile | null => {
    const candidates = places
      .map((place) => place.tile)
      .sort((a, b) => distance(a, leader.tile) - distance(b, leader.tile))
      .slice(0, 8);
    const isReachable = (target: Tile) =>
      field.some((unit) => distance(unit.tile, target) <= 1) ||
      !!findRoute(leader, (tile) => tile === target, 90);
    return candidates.find(isReachable) ?? null;
  };

  const enemyColonies = state.colonies.filter((colony) => enemies.includes(colony.nation));
  if (enemyColonies.length) {
    return (
      nearestReachable(enemyColonies.filter(isKnown)) ??
      nearestReachable(enemyColonies.filter((colony) => !isKnown(colony)))
    );
  }
  return nearestReachable(
    state.villages.filter((village) => enemyTribes.includes(village.nation) && isKnown(village)),
  );
}

/* ---------- Дипломатія ---------- */

function manageDiplomacy({ country, colonies, enemies, enemyTribes, tax }: Situation) {
  if (state.turn > 24 && !enemies.length && colonies.length > 1) considerWar(country, tax);

  for (const enemy of enemies) {
    const warRounds = state.turn - warStart(country, enemy);
    const isLosing = nationPower(country) < nationPower(enemy) * 0.75;
    if (warRounds > 14 && tax < 75 && isLosing && random() < 0.2) {
      if (isHuman(enemy)) sendPeaceOffer(enemy, country);
      else makePeace(country, enemy);
    }
  }
  for (const tribe of enemyTribes) {
    const warRounds = state.turn - warStart(country, tribe);
    if (warRounds > 10 && state.gold[country] > 100 && random() < 0.3) {
      state.gold[country] -= 100;
      makePeace(country, tribe);
    }
  }
}

/** Що вищий податок, то охочіше країни нападають, навіть на сильніших. */
function considerWar(country: CountryId, tax: number) {
  const power = nationPower(country);
  const neededAdvantage = tax >= 70 ? 0.6 : tax >= 45 ? 0.9 : 1.1;
  for (const other of COUNTRY_IDS) {
    if (other === country || !isAlive(other) || atWar(country, other)) continue;
    const isStrangerToHuman = isHuman(other) && !haveMet(country, other) && state.turn < 60;
    if (isStrangerToHuman) continue;
    const feeling = attitude(country, other);
    const moodFactor = feeling > 30 ? 0.25 : feeling < -15 ? 2 : 1;
    const chance = AGGRESSION[country] * (1 + tax / 25) * moodFactor;
    if (power > nationPower(other) * neededAdvantage && random() < chance) {
      declareWar(country, other);
      return;
    }
  }
}

/* ---------- Племена ---------- */

export async function playTribe(tribe: TribeId) {
  const enemies = COUNTRY_IDS.filter((country) => atWar(tribe, country) && isAlive(country));
  for (const warrior of state.units.filter((unit) => unit.nation === tribe)) {
    if (!isStillAlive(warrior)) continue;
    const [home] = state.villages
      .filter((village) => village.nation === tribe)
      .sort((a, b) => distance(a.tile, warrior.tile) - distance(b.tile, warrior.tile));
    if (enemies.length && (await raid(warrior, home?.tile, enemies))) continue;
    if (home) await wander(warrior, home.tile);
  }
}

/** Під час війни воїни нападають, але поселення без варти не лишають. */
async function raid(warrior: Unit, home: Tile | undefined, enemies: CountryId[]): Promise<boolean> {
  if (await strike(warrior, 0.45)) return true;
  if (warrior.tile === home && unitsAt(home).length < 3) return true;
  const isEnemy = (nation: NationId | undefined) => enemies.includes(nation as CountryId);
  const isTarget = (tile: Tile) =>
    tile !== warrior.tile &&
    (isEnemy(colonyAt(tile)?.nation) || unitsAt(tile).some((unit) => isEnemy(unit.nation) && !isNaval(unit)));
  const route = findRoute(warrior, isTarget, 12);
  if (!route || route.length <= 2) return false;
  await followRoute(warrior, route, 1);
  return true;
}

async function wander(warrior: Unit, home: Tile) {
  if (warrior.tile === home) {
    if (unitsAt(home).length <= 2 || random() >= 0.3) return;
    const options = neighbours(home).filter((tile) => canEnter(warrior, tile));
    if (options.length) await followRoute(warrior, [home, options[Math.floor(random() * options.length)]]);
  } else if (random() < 0.6) {
    const isNextDoor = distance(warrior.tile, home) <= 1;
    const route = isNextDoor ? [warrior.tile, home] : findRoute(warrior, (tile) => tile === home, 20);
    if (route) await followRoute(warrior, route);
  }
}

/** Ходять усі країни без людей, потім племена. `onTurn` отримує країну або 'tribes'. */
export async function playAllAi(onTurn: (who: CountryId | 'tribes') => Promise<void> = async () => {}) {
  for (const country of COUNTRY_IDS) {
    if (isHuman(country) || !isAlive(country)) continue;
    await onTurn(country);
    await playCountry(country);
  }
  await onTurn('tribes');
  for (const tribe of TRIBE_IDS) await playTribe(tribe);
}
