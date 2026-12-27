/** Країни Європи, за які грають люди та ШІ. */
export type CountryId = 'en' | 'fr' | 'es' | 'nl';
export type TribeId = 'iro' | 'tup' | 'inc' | 'apa' | 'che' | 'azt';
export type NationId = CountryId | TribeId;

export type UnitKind =
  'colonist' | 'scout' | 'wagon' | 'soldier' | 'dragoon' | 'cannon' | 'trader' | 'warship' | 'warrior';

export type TerrainId = 'water' | 'plain' | 'hill' | 'mountain' | 'swamp' | 'jungle';

export type GoodId =
  | 'food'
  | 'tobacco'
  | 'cotton'
  | 'sugarcane'
  | 'fur'
  | 'wood'
  | 'ore'
  | 'silver'
  | 'cigars'
  | 'cloth'
  | 'rum'
  | 'coats'
  | 'tools'
  | 'weapons'
  | 'materials';

export type BuildingId =
  | 'sawmill'
  | 'smithy'
  | 'armory'
  | 'tobacconist'
  | 'weaver'
  | 'distillery'
  | 'furrier'
  | 'warehouse'
  | 'dock'
  | 'fort';

/** Номер клітинки карти: рядок * MAP_WIDTH + стовпець. */
export type Tile = number;

/** Вміст трюму: товар або людина та кількість. */
export type CargoItem = [item: GoodId | UnitKind, amount: number];

/** Плавання через океан. `turns` – скільки раундів лишилося. */
export interface Voyage {
  to: 'europe' | 'home';
  turns: number;
}

export interface Unit {
  id: number;
  kind: UnitKind;
  nation: NationId;
  tile: Tile;
  hp: number;
  moves: number;
  experience: number;
  /** Скільки раундів окопується, від 0 до 5. */
  fortified: number;
  skipped?: boolean;
  cargo?: CargoItem[];
  /** Корабель у дорозі або вже в порту Європи. */
  voyage?: Voyage | 'port';
  /** Ремесло фахівця. */
  skill?: GoodId;
  training?: { skill: GoodId; turns: number };
}

export interface Colony {
  name: string;
  nation: CountryId;
  tile: Tile;
  population: number;
  /** Клітинка → що на ній добувають. */
  fields: Record<Tile, GoodId>;
  /** Будівля → скільки людей у ній працює. */
  workshops: Partial<Record<BuildingId, number>>;
  buildings: BuildingId[];
  stock: Partial<Record<GoodId, number>>;
  food: number;
  /** Що зараз будується. */
  construction: BuildingId | null;
  /** Ремесло → скільки фахівців. */
  specialists: Partial<Record<GoodId, number>>;
}

export interface Village {
  nation: TribeId;
  tile: Tile;
  purse: number;
  /** Країна → раунд, коли поселення востаннє навчало її колоніста. */
  taught: Partial<Record<CountryId, number>>;
}

/** Новини й пропозиції, що чекають на іншого гравця до його ходу. */
export interface Inbox {
  log: string[];
  peaceOffer?: CountryId | null;
  taxRaised?: boolean;
}

export type Outcome = 'win' | 'lose';
type PerCountry<Value> = Record<CountryId, Value>;
type PerNation<Value> = Record<NationId, Partial<Record<NationId, Value>>>;

/** Увесь стан партії. Це звичайний JSON: його зберігають і передають між гравцями. */
export interface GameState {
  version: 3;
  seed: number;
  /** Країна гравця, який дивиться на партію. */
  me: CountryId;
  turn: number;
  nextUnitId: number;
  gold: Record<string, number>;
  units: Unit[];
  colonies: Colony[];
  villages: Village[];
  /** Для кожної клітинки 1, якщо країна її бачила. */
  explored: PerCountry<number[]>;
  /** Скільки товару продано: від цього падає ціна. */
  sold: Partial<Record<GoodId, number>>;
  attitudes: PerNation<number>;
  attitudeReasons: PerNation<string[]>;
  /** Пара народів → раунд, коли почалася війна. */
  wars: Record<string, number>;
  contacts: Record<string, number>;
  eliminated: Partial<Record<CountryId, 'destroyed' | 'surrendered'>>;
  /** Скільки раундів поспіль країна безнадійно слабка. */
  weakRounds: PerCountry<number>;
  taxRefusals: PerCountry<number>;
  embargo: PerCountry<GoodId[]>;
  hired: PerCountry<Partial<Record<UnitKind, number>>>;
  landingSites: PerCountry<Tile>;
  foundedAny: Partial<Record<CountryId, boolean>>;
  log: string[];
  outcome: Outcome | null;
  outcomeSeen?: boolean;
  taxRaised?: boolean;
  peaceOffer?: CountryId | null;
  /** Країни людей у грі з друзями. Без цього поля людина одна – `me`. */
  humans?: CountryId[];
  /** Друзі грають разом проти комп'ютера. */
  coop?: boolean;
  inboxes?: Partial<Record<CountryId, Inbox>>;
}
