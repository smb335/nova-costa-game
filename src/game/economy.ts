/** Податки, ринок Європи, робота колоній. */
import { changeAttitude } from './diplomacy';
import { distance, neighbours } from './grid';
import { BUILDINGS, COLONY_NAMES, GOOD_IDS, GOODS, HIRE_PRICES, isGood, TERRAINS } from './plot';
import { addUnit, colonyAt, notify, random, removeUnit, state, terrain, unitsAt, villageAt } from './state';
import type { BuildingId, Colony, CountryId, GoodId, Tile, Unit, UnitKind } from './types';

export const CARGO_SLOTS = 4;
export const MAX_POPULATION = 10;
const GOODS_PER_SLOT = 10;
const FOOD_FOR_GROWTH = 20;

/* ---------- Король і ринок ---------- */

/** Податок у відсотках: +5 кожні 8 раундів, до 90. Кожна відмова королю зменшує його на 5. */
export function taxRate(country: CountryId = state.me): number {
  const raises = Math.floor((state.turn - 1) / 8);
  const refusals = state.taxRefusals[country] || 0;
  return Math.max(5, Math.min(90, 5 + 5 * raises - 5 * refusals));
}

/** Ціна одиниці товару, якщо перед нею продати ще `soldBefore`. */
export function goodPrice(good: GoodId, soldBefore = 0): number {
  return Math.max(1, GOODS[good].price - Math.floor(((state.sold[good] || 0) + soldBefore) / 20));
}

/** Виторг до податку. */
export function saleValue(good: GoodId, amount: number): number {
  let total = 0;
  for (let i = 0; i < amount; i++) total += goodPrice(good, i);
  return total;
}

export function sellGoods(country: CountryId, good: GoodId, amount: number): number {
  if (state.embargo[country].includes(good)) return 0;
  const income = Math.round(saleValue(good, amount) * (1 - taxRate(country) / 100));
  const marketImpact = country === 'nl' ? 2 / 3 : 1; // перевага Нідерландів
  state.gold[country] += income;
  state.sold[good] = (state.sold[good] || 0) + amount * marketImpact;
  return income;
}

export function hireCost(kind: UnitKind, country: CountryId): number {
  const [, basePrice] = HIRE_PRICES.find(([hired]) => hired === kind)!;
  const discount = kind === 'colonist' && country === 'en' ? 0.75 : 1; // перевага Англії
  return Math.round(basePrice * discount * 1.1 ** (state.hired[country][kind] || 0));
}

/** Відмова королю: податок нижчий, але один товар більше не купують. */
export function refuseTax(country: CountryId): GoodId {
  const tradable = GOOD_IDS.filter((good) => GOODS[good].price && !state.embargo[country].includes(good));
  const produced = tradable.filter((good) =>
    state.colonies.some((colony) => colony.nation === country && (colony.stock[good] ?? 0) > 0),
  );
  const candidates = produced.length ? produced : tradable;
  const banned = candidates[Math.floor(random() * candidates.length)];
  state.taxRefusals[country]++;
  state.embargo[country].push(banned);
  return banned;
}

/* ---------- Виробництво ---------- */

export interface ColonyOutput {
  /** Зміна запасів за раунд. */
  goods: Partial<Record<GoodId, number>>;
  /** Надлишок їжі, якщо від'ємний – голод. */
  food: number;
}

/** Порядок важливий: майстерня може взяти те, що щойно зробила попередня. */
const WORKSHOP_ORDER: BuildingId[] = [
  'sawmill',
  'tobacconist',
  'weaver',
  'distillery',
  'furrier',
  'smithy',
  'armory',
];

export const stockOf = (colony: Colony, good: GoodId) => colony.stock[good] || 0;
const fieldsOf = (colony: Colony) =>
  Object.entries(colony.fields).map(([tile, good]) => ({ tile: Number(tile), good }));

export function colonyOutput(colony: Colony): ColonyOutput {
  const goods: Partial<Record<GoodId, number>> = {};
  const specialistsLeft = { ...colony.specialists };
  const add = (good: GoodId, amount: number) => {
    goods[good] = (goods[good] || 0) + amount;
  };

  for (const { tile, good } of fieldsOf(colony)) {
    let amount = TERRAINS[terrain[tile]].yields[good] ?? 0;
    if (specialistsLeft[good]) {
      specialistsLeft[good]--;
      amount *= 2;
    }
    add(good, amount);
  }
  const food = (goods.food || 0) + 3 - 2 * colony.population;
  delete goods.food;

  for (const id of WORKSHOP_ORDER) {
    const capacity = 2 * (colony.workshops[id] || 0);
    if (!capacity) continue;
    const { input, output } = BUILDINGS[id] as { input: GoodId; output: GoodId };
    const available = stockOf(colony, input) + (goods[input] || 0);
    const processed = Math.max(0, Math.min(capacity, available));
    add(input, -processed);
    add(output, processed);
  }
  return { goods, food };
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const idleCitizens = (colony: Colony) =>
  colony.population - Object.keys(colony.fields).length - sum(Object.values(colony.workshops));

/** Чи можна поставити сюди працівника колонії. */
export function isFieldFree(colony: Colony, tile: Tile): boolean {
  if (tile in colony.fields || colonyAt(tile) || villageAt(tile)) return false;
  if (state.colonies.some((other) => other !== colony && tile in other.fields)) return false;
  return !unitsAt(tile).some((unit) => unit.nation !== colony.nation);
}

/** Ставить одного вільного мешканця на найкориснішу роботу. */
export function assignWorker(colony: Colony, wartime = false): boolean {
  const { goods, food } = colonyOutput(colony);
  const isHungry = food < (colony.population < 8 ? 2 : 0);
  const tradeIsPoor = taxRate(colony.nation) >= 55;
  const needsArms = wartime || tradeIsPoor;
  const materials = stockOf(colony, 'materials');
  const materialsGoal = colony.construction ? BUILDINGS[colony.construction].materialsCost : 0;

  let assign: (() => void) | null = null;
  let bestValue = 0;
  const consider = (value: number, action: () => void) => {
    if (value <= bestValue) return;
    bestValue = value;
    assign = action;
  };

  /** Цінність одиниці товару, крім їжі. */
  const goodValue = (good: GoodId): number => {
    if (good === 'wood') {
      const needsMaterials = materials < materialsGoal || materials < 20;
      return needsMaterials && stockOf(colony, 'wood') + (goods.wood || 0) < 10 ? 6.5 : 0.2;
    }
    if (good === 'ore') {
      if (!colony.buildings.includes('smithy')) return 0.6;
      return needsArms ? 7 : 3;
    }
    const canProcess = colony.buildings.some((id) => BUILDINGS[id].input === good);
    const price = canProcess ? GOODS[good].price * 1.7 : GOODS[good].price;
    return price * (tradeIsPoor ? 0.4 : 1) * (stockOf(colony, good) > 40 ? 0.2 : 1);
  };

  for (const tile of neighbours(colony.tile)) {
    if (!isFieldFree(colony, tile)) continue;
    const yields = TERRAINS[terrain[tile]].yields;
    for (const good of Object.keys(yields) as GoodId[]) {
      const amount = yields[good]! * (colony.specialists[good] ? 2 : 1);
      let value: number;
      if (good === 'food') value = isHungry ? amount * 20 : amount * 0.6;
      else if (isHungry) value = amount * 0.1 * amount;
      else value = goodValue(good) * amount;
      consider(value, () => (colony.fields[tile] = good));
    }
  }

  const workshopValue = (output: GoodId): number => {
    if (output === 'materials') return materials < (colony.construction ? materialsGoal : 20) ? 26 : 1;
    if (output === 'weapons') return needsArms ? 26 : 8;
    if (output === 'tools') return needsArms ? 22 : 9;
    return GOODS[output].price * 2 * (tradeIsPoor ? 0.4 : 1);
  };

  for (const id of colony.buildings) {
    const { input, output } = BUILDINGS[id];
    if (!input || !output) continue;
    if (stockOf(colony, input) + (goods[input] || 0) < 2) continue;
    let value = workshopValue(output);
    if (stockOf(colony, output) > 42) value *= 0.1;
    if (isHungry) value *= 0.2;
    consider(value, () => (colony.workshops[id] = (colony.workshops[id] || 0) + 1));
  }

  (assign as (() => void) | null)?.();
  return !!assign;
}

/** Розставляє всіх мешканців наново. */
export function autoAssign(colony: Colony, wartime = false) {
  colony.fields = {};
  colony.workshops = {};
  while (idleCitizens(colony) > 0 && assignWorker(colony, wartime));
}

/** Звільняє одного мешканця: спершу того, хто нічого не робить, їжу лишає наостанок. */
function freeOneWorker(colony: Colony) {
  if (idleCitizens(colony) > 0) return;
  const workshop = (Object.keys(colony.workshops) as BuildingId[]).find(
    (id) => (colony.workshops[id] ?? 0) > 0,
  );
  if (workshop) {
    colony.workshops[workshop]!--;
    return;
  }
  const [field] = fieldsOf(colony).sort((a, b) => Number(a.good === 'food') - Number(b.good === 'food'));
  if (field) delete colony.fields[field.tile];
}

/** Кінець раунду для колонії: запаси, ріст або голод, будівництво. */
export function produce(colony: Colony) {
  const { goods, food } = colonyOutput(colony);
  const capacity = colony.buildings.includes('warehouse') ? 100 : 50;
  for (const good of Object.keys(goods) as GoodId[]) {
    colony.stock[good] = Math.max(0, Math.min(capacity, stockOf(colony, good) + goods[good]!));
  }

  colony.food += food;
  if (colony.food >= FOOD_FOR_GROWTH && colony.population < MAX_POPULATION) {
    colony.food -= FOOD_FOR_GROWTH;
    colony.population++;
    assignWorker(colony);
    notify(colony.nation, `${colony.name}: новий колоніст, тепер мешканців ${colony.population}`);
  }
  if (colony.food < 0) {
    colony.food = 0;
    if (colony.population > 1) {
      freeOneWorker(colony);
      colony.population--;
      notify(colony.nation, `${colony.name}: голод, один мешканець пішов`);
    }
  }

  if (!colony.construction) return;
  const { name, materialsCost, toolsCost = 0 } = BUILDINGS[colony.construction];
  if (stockOf(colony, 'materials') < materialsCost || stockOf(colony, 'tools') < toolsCost) return;
  colony.stock.materials = stockOf(colony, 'materials') - materialsCost;
  if (toolsCost) colony.stock.tools = stockOf(colony, 'tools') - toolsCost;
  colony.buildings.push(colony.construction);
  colony.construction = null;
  notify(colony.nation, `${colony.name}: збудовано «${name}»`);
}

/* ---------- Люди колонії ---------- */

export function foundColony(settler: Unit, payForLand = false): Colony {
  const { tile, skill } = settler;
  const nation = settler.nation as CountryId;
  const landlord = state.villages.find((village) => distance(village.tile, tile) <= 2);
  if (landlord) {
    if (payForLand && state.gold[nation] >= 50) state.gold[nation] -= 50;
    else changeAttitude(landlord.nation, nation, -15, 'Зайнята земля');
  }
  const isNameFree = (name: string) => !state.colonies.some((colony) => colony.name === name);
  removeUnit(settler);
  const colony: Colony = {
    name: COLONY_NAMES[nation].find(isNameFree) ?? 'Нова колонія',
    nation,
    tile,
    population: 1,
    fields: {},
    workshops: {},
    buildings: ['sawmill'],
    stock: { materials: 20, tools: 5 },
    food: 0,
    construction: null,
    specialists: skill ? { [skill]: 1 } : {},
  };
  state.colonies.push(colony);
  state.foundedAny[nation] = true;
  autoAssign(colony);
  return colony;
}

export function joinColony(settler: Unit): Colony | null {
  const colony = colonyAt(settler.tile);
  if (!colony || colony.nation !== settler.nation || colony.population >= MAX_POPULATION) return null;
  removeUnit(settler);
  colony.population++;
  if (settler.skill) colony.specialists[settler.skill] = (colony.specialists[settler.skill] || 0) + 1;
  assignWorker(colony);
  return colony;
}

export function leaveColony(colony: Colony): Unit | null {
  if (colony.population < 2) return null;
  freeOneWorker(colony);
  colony.population--;
  return addUnit('colonist', colony.nation, colony.tile, { moves: 0 });
}

export const WEAPONS_NEEDED = { soldier: 10, dragoon: 20, cannon: 30 } as const;

/** Озброює мешканця або робить гармату зі складської зброї. */
export function trainTroop(colony: Colony, kind: keyof typeof WEAPONS_NEEDED = 'soldier'): Unit | null {
  const needsPerson = kind !== 'cannon';
  if (stockOf(colony, 'weapons') < WEAPONS_NEEDED[kind] || (needsPerson && colony.population < 2))
    return null;
  colony.stock.weapons = stockOf(colony, 'weapons') - WEAPONS_NEEDED[kind];
  if (needsPerson) {
    freeOneWorker(colony);
    colony.population--;
  }
  return addUnit(kind, colony.nation, colony.tile, { moves: 0 });
}

/** Скільки зброї поверне на склад цей юніт, або 0, якщо роззброїти його не можна. */
export const weaponsCarriedBy = ({ kind }: Unit): number =>
  kind === 'soldier' || kind === 'dragoon' ? WEAPONS_NEEDED[kind] : 0;

/** Солдат або драгун складає зброю і стає мешканцем колонії. Бойовий досвід зникає. */
export function disarmTroop(troop: Unit): Colony | null {
  const weapons = weaponsCarriedBy(troop);
  const colony = weapons ? joinColony(troop) : null;
  if (colony) colony.stock.weapons = stockOf(colony, 'weapons') + weapons;
  return colony;
}

/* ---------- Трюм ---------- */

export const usedCargoSlots = (ship: Unit) =>
  sum((ship.cargo ?? []).map(([item, amount]) => (isGood(item) ? Math.ceil(amount / GOODS_PER_SLOT) : 1)));

/** Від найдорожчого до найдешевшого. */
const LOADING_ORDER: GoodId[] = [
  'silver',
  'coats',
  'cigars',
  'cloth',
  'rum',
  'fur',
  'tobacco',
  'cotton',
  'sugarcane',
  'weapons',
  'tools',
];

/** Вантажить товари, яких у колонії щонайменше `minimum`. Гравцеві (minimum = 1) зброю й інструменти не бере. */
export function loadGoods(ship: Unit, colony: Colony, minimum = 1) {
  const cargo = (ship.cargo ??= []);
  for (const good of LOADING_ORDER) {
    if ((good === 'weapons' || good === 'tools') && minimum < 2) continue;
    while (stockOf(colony, good) >= minimum && usedCargoSlots(ship) < CARGO_SLOTS) {
      const amount = Math.min(GOODS_PER_SLOT, stockOf(colony, good));
      const existing = cargo.find(([item]) => item === good);
      if (existing) existing[1] += amount;
      else cargo.push([good, amount]);
      colony.stock[good] = stockOf(colony, good) - amount;
    }
  }
}
