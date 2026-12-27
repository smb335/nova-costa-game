/** Перетворює збереження старого формату (версія 2, скорочені назви полів) на нинішній. */
import type { BuildingId, GameState, GoodId, UnitKind } from './types';

type OldState = Record<string, any>;

const GOOD_NAMES: Record<string, GoodId> = {
  tob: 'tobacco',
  cot: 'cotton',
  cane: 'sugarcane',
  cig: 'cigars',
  coat: 'coats',
  arms: 'weapons',
  build: 'materials',
};
const BUILDING_NAMES: Record<string, BuildingId> = {
  saw: 'sawmill',
  smith: 'smithy',
  arm: 'armory',
  cig: 'tobacconist',
  wea: 'weaver',
  dis: 'distillery',
  fur: 'furrier',
  store: 'warehouse',
};
const good = (id: string) => GOOD_NAMES[id] ?? (id as GoodId);
const building = (id: string) => BUILDING_NAMES[id] ?? (id as BuildingId);
const mapKeys = (record: Record<string, any> = {}, rename: (key: string) => string): any =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [rename(key), value]));
const mapValues = (record: Record<string, any> = {}, convert: (value: any) => any): any =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, convert(value)]));
/** Прибирає порожні необов'язкові поля. */
const compact = <Value extends object>(value: Value): Value =>
  Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as Value;

const upgradeUnit = (unit: OldState) =>
  compact({
    id: unit.id,
    kind: unit.k as UnitKind,
    nation: unit.n,
    tile: unit.t,
    hp: unit.hp,
    moves: unit.mv,
    experience: unit.xp,
    fortified: unit.fort,
    skipped: !!unit.skip,
    cargo: unit.cargo?.map(([item, amount]: [string, number]) => [good(item), amount]),
    voyage:
      unit.eu &&
      (unit.eu === 'in' ? 'port' : { to: unit.eu.to === 'eu' ? 'europe' : 'home', turns: unit.eu.d }),
    skill: unit.sp && good(unit.sp),
    training: unit.learn && { skill: good(unit.learn.g), turns: unit.learn.d },
  });

const upgradeColony = (colony: OldState) => ({
  name: colony.name,
  nation: colony.n,
  tile: colony.t,
  population: colony.pop,
  fields: mapValues(colony.work, good),
  workshops: mapKeys(colony.shop, building),
  buildings: colony.bld.map(building),
  stock: mapKeys(colony.st, good),
  food: colony.food,
  construction: colony.q ? building(colony.q) : null,
  specialists: mapKeys(colony.sp, good),
});

const upgradeInbox = (inbox: OldState) =>
  compact({ log: inbox.log ?? [], peaceOffer: inbox.offer, taxRaised: inbox.tax });

/** Повертає стан поточної версії або null, якщо це не збереження гри. */
export function upgradeState(saved: any): GameState | null {
  if (saved?.version === 3) return saved;
  if (saved?.v !== 2) return null;
  return compact({
    version: 3,
    seed: saved.seed,
    me: saved.me,
    turn: saved.turn,
    nextUnitId: saved.id,
    gold: saved.gold,
    units: saved.units.map(upgradeUnit),
    colonies: saved.col.map(upgradeColony),
    villages: saved.vil.map((village: OldState) => ({
      nation: village.n,
      tile: village.t,
      purse: village.purse,
      taught: village.taught,
    })),
    explored: saved.know,
    sold: mapKeys(saved.sold, good),
    attitudes: saved.att,
    attitudeReasons: saved.why,
    wars: saved.wars,
    contacts: saved.met,
    eliminated: mapValues(saved.out, (reason) => (reason === 'gave' ? 'surrendered' : 'destroyed')),
    weakRounds: saved.weak,
    taxRefusals: saved.ref,
    embargo: mapValues(saved.emb, (goods: string[]) => goods.map(good)),
    hired: saved.hired,
    landingSites: saved.home,
    foundedAny: mapValues(saved.had, Boolean),
    log: saved.log ?? [],
    outcome: saved.over ?? null,
    outcomeSeen: saved.seenEnd ? true : undefined,
    taxRaised: saved.taxUp,
    peaceOffer: saved.offer,
    humans: saved.hum,
    coop: saved.team ? true : undefined,
    inboxes: saved.box && mapValues(saved.box, upgradeInbox),
  }) as GameState;
}
