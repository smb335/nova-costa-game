/** Бій у дусі Civilization IV: Colonization: атакує один юніт, захищається найкращий у клітинці, б'ються до загибелі. */
import { changeAttitude, haveMet } from './diplomacy';
import { autoAssign } from './economy';
import { canEnter } from './movement';
import { GOODS, isGood, isTribe, NATIONS, TERRAINS, TRIBE_IDS, UNITS } from './plot';
import { checkEliminated } from './round';
import { colonyAt, isWater, notify, random, removeUnit, state, terrain, unitsAt, villageAt } from './state';
import type {
  CargoItem,
  Colony,
  CountryId,
  GoodId,
  NationId,
  Tile,
  TribeId,
  Unit,
  UnitKind,
  Village,
} from './types';

const EXPERIENCE_LEVELS = [2, 5, 10, 17];
const FORTIFY_BONUS_PER_TURN = 0.05;
const MAX_FORTIFY_BONUS = 0.25;
const FORT_BONUS = 0.5;

const levelOf = (unit: Unit) => EXPERIENCE_LEVELS.filter((needed) => unit.experience >= needed).length;

export function attackStrength(unit: Unit, target?: Tile): number {
  const base = ((UNITS[unit.kind].strength * unit.hp) / 100) * (1 + 0.1 * levelOf(unit));
  const isSiege = target != null && (colonyAt(target) || villageAt(target));
  return base * (unit.nation === 'es' && isSiege ? 1.25 : 1); // перевага Іспанії
}

export function defenceStrength(unit: Unit): number {
  const colony = colonyAt(unit.tile);
  const village = villageAt(unit.tile);
  let bonus = TERRAINS[terrain[unit.tile]].defence;
  bonus += Math.min(MAX_FORTIFY_BONUS, unit.fortified * FORTIFY_BONUS_PER_TURN);
  bonus += colony?.buildings.includes('fort') ? FORT_BONUS : 0;
  if (village) bonus += village.nation === 'inc' ? 0.5 : 0.25;
  return attackStrength(unit) * (unit.kind === 'cannon' ? 0.5 : 1) * (1 + bonus);
}

interface Duel {
  /** Шанс атакувальника виграти одну сутичку. */
  hitChance: number;
  damageToDefender: number;
  damageToAttacker: number;
}

function duel(attacker: Unit, defender: Unit): Duel {
  const ratio = attackStrength(attacker, defender.tile) / Math.max(0.05, defenceStrength(defender));
  return {
    hitChance: ratio / (1 + ratio),
    damageToDefender: Math.max(1, Math.floor((20 * (3 * ratio + 1)) / (3 + ratio))),
    damageToAttacker: Math.max(1, Math.floor((20 * (3 + ratio)) / (3 * ratio + 1))),
  };
}

/** Точний шанс атакувальника перемогти, від 0 до 1. */
export function winChance(attacker: Unit, defender: Unit): number {
  const { hitChance, damageToDefender, damageToAttacker } = duel(attacker, defender);
  const hitsToWin = Math.ceil(defender.hp / damageToDefender);
  const hitsToLose = Math.ceil(attacker.hp / damageToAttacker);
  let chance = 0;
  let combinations = 1;
  for (let missed = 0; missed < hitsToLose; missed++) {
    chance += combinations * hitChance ** hitsToWin * (1 - hitChance) ** missed;
    combinations = (combinations * (hitsToWin + missed)) / (missed + 1);
  }
  return Math.min(1, chance);
}

/** Торговий корабель у порту колонії не захищає. */
const canDefend = (unit: Unit, tile: Tile) =>
  !UNITS[unit.kind].civilian && !(unit.kind === 'trader' && !isWater(tile));

/** Захисник, проти якого в атакувальника найменше шансів. */
export function bestDefender(attacker: Unit, tile: Tile): Unit | undefined {
  return unitsAt(tile)
    .filter((unit) => unit.nation !== attacker.nation && canDefend(unit, tile))
    .sort((a, b) => winChance(attacker, a) - winChance(attacker, b))[0];
}

export interface AttackResult {
  won: boolean;
  chance: number;
  enemy: NationId;
  tile: Tile;
  defenderKind?: UnitKind;
  capturedUnits?: UnitKind[];
  capturedColony?: string;
  destroyedVillage?: TribeId;
  gold?: number;
}

const unitName = (kind: UnitKind) => UNITS[kind].name.toLowerCase();

export function attack(attacker: Unit, tile: Tile): AttackResult {
  const colony = colonyAt(tile);
  const village = villageAt(tile);
  const defender = bestDefender(attacker, tile);
  const enemy = (defender ??
    colony ??
    village ??
    unitsAt(tile).find((unit) => unit.nation !== attacker.nation))!.nation;
  const result: AttackResult = { won: true, chance: 1, enemy, tile };
  attacker.moves = 0;
  attacker.fortified = 0;
  attacker.skipped = false;

  if (defender) {
    result.chance = winChance(attacker, defender);
    result.defenderKind = defender.kind;
    result.won = fightToDeath(attacker, defender);
    const attackerName = NATIONS[attacker.nation].name;
    if (!result.won) {
      notify(enemy, `${attackerName}: атаку відбито (${unitName(defender.kind)} вистояв)`);
      return result;
    }
    const place = colony ? ` у колонії ${colony.name}` : '';
    notify(enemy, `${attackerName}: знищено юніта ${unitName(defender.kind)}${place}`);
    if (isTribe(enemy)) changeAttitude(enemy, attacker.nation, -10, 'Загиблий воїн');
    if (attacker.kind === 'warship' && defender.cargo) result.gold = plunder(attacker, defender.cargo);
  }

  const isDefended = unitsAt(tile).some((unit) => unit.nation !== attacker.nation && canDefend(unit, tile));
  if (isDefended) return result;

  result.capturedUnits = captureUnits(attacker, tile);
  if (colony && colony.nation !== attacker.nation) {
    result.capturedColony = colony.name;
    result.gold = captureColony(attacker, colony);
    checkEliminated(enemy);
  }
  if (village) {
    result.destroyedVillage = village.nation;
    result.gold = destroyVillage(attacker, village);
  }
  if (canEnter(attacker, tile)) attacker.tile = tile;
  return result;
}

function fightToDeath(attacker: Unit, defender: Unit): boolean {
  const { hitChance, damageToDefender, damageToAttacker } = duel(attacker, defender);
  while (attacker.hp > 0 && defender.hp > 0) {
    if (random() < hitChance) defender.hp -= damageToDefender;
    else attacker.hp -= damageToAttacker;
  }
  const attackerWon = attacker.hp > 0;
  const [winner, loser] = attackerWon ? [attacker, defender] : [defender, attacker];
  removeUnit(loser);
  winner.hp = Math.max(1, winner.hp);
  winner.experience += 2;
  return attackerWon;
}

/** Військовий корабель забирає товари з потопленого за пів ціни. */
function plunder(attacker: Unit, cargo: CargoItem[]): number {
  const goods = cargo.filter((entry): entry is [GoodId, number] => isGood(entry[0]));
  const gold = goods.reduce((sum, [good, amount]) => sum + amount * Math.max(1, GOODS[good].price >> 1), 0);
  state.gold[attacker.nation] += gold;
  return gold;
}

/** Беззахисні юніти переходять до переможця. */
function captureUnits(attacker: Unit, tile: Tile): UnitKind[] {
  const captured = unitsAt(tile).filter((unit) => unit.nation !== attacker.nation);
  const previousOwner = captured[0]?.nation;
  for (const unit of captured) {
    unit.nation = attacker.nation;
    unit.moves = 0;
  }
  const kinds = captured.map((unit) => unit.kind);
  if (previousOwner)
    notify(previousOwner, `${NATIONS[attacker.nation].name}: захоплено ${kinds.map(unitName).join(', ')}`);
  return kinds;
}

function captureColony(attacker: Unit, colony: Colony): number {
  const loser = colony.nation;
  const gold = Math.min(state.gold[loser] || 0, 50 + colony.population * 25);
  state.gold[loser] -= gold;
  state.gold[attacker.nation] += gold;
  notify(loser, `${NATIONS[attacker.nation].name} захопила колонію ${colony.name}!`);
  colony.nation = attacker.nation as CountryId;
  colony.construction = null;
  colony.population = Math.max(1, colony.population - 1);
  autoAssign(colony);
  return gold;
}

function destroyVillage(attacker: Unit, village: Village): number {
  state.villages = state.villages.filter((other) => other !== village);
  const gold = Math.floor(100 + random() * 200) * (village.nation === 'inc' ? 2 : 1);
  state.gold[attacker.nation] = (state.gold[attacker.nation] || 0) + gold;
  changeAttitude(village.nation, attacker.nation, -60, 'Знищене поселення');
  for (const tribe of TRIBE_IDS) {
    if (tribe !== village.nation && haveMet(tribe, attacker.nation)) {
      changeAttitude(tribe, attacker.nation, -10, 'Знищене поселення сусідів');
    }
  }
  return gold;
}
