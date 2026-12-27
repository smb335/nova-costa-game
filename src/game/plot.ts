/**
 * Сюжет: назви, народи, юніти, товари, будівлі та їхні числа.
 * Щоб змінити світ гри, починайте з цього файлу. Правила лежать окремо.
 */
import type { BuildingId, CountryId, GoodId, NationId, TerrainId, TribeId, UnitKind } from './types';

export interface NationInfo {
  name: string;
  /** Назва в родовому відмінку: «солдат Англії». */
  genitive: string;
  color: string;
}

export interface CountryInfo extends NationInfo {
  bonus: string;
}

export interface TribeInfo extends NationInfo {
  /** Ремесло, якого навчають у поселеннях. */
  teaches: GoodId;
  /** За такого ставлення плем'я починає війну. */
  warThreshold: number;
  warriorsPerVillage: number;
}

export const COUNTRIES: Record<CountryId, CountryInfo> = {
  en: { name: 'Англія', genitive: 'Англії', color: '#d8432f', bonus: 'Колоністи в Європі на чверть дешевші' },
  fr: {
    name: 'Франція',
    genitive: 'Франції',
    color: '#3565c9',
    bonus: 'Племена від початку ставляться краще',
  },
  es: { name: 'Іспанія', genitive: 'Іспанії', color: '#e9b824', bonus: '+25% сили проти колоній і поселень' },
  nl: {
    name: 'Нідерланди',
    genitive: 'Нідерландів',
    color: '#ee7d22',
    bonus: 'Ціни в Європі падають повільніше',
  },
};

export const TRIBES: Record<TribeId, TribeInfo> = {
  iro: {
    name: 'Ірокези',
    genitive: 'ірокезів',
    color: '#7c4fa3',
    teaches: 'tobacco',
    warThreshold: -60,
    warriorsPerVillage: 3,
  },
  tup: {
    name: 'Тупі',
    genitive: 'тупі',
    color: '#2f8f58',
    teaches: 'fur',
    warThreshold: -60,
    warriorsPerVillage: 3,
  },
  inc: {
    name: 'Інки',
    genitive: 'інків',
    color: '#b5527c',
    teaches: 'silver',
    warThreshold: -60,
    warriorsPerVillage: 4,
  },
  apa: {
    name: 'Апачі',
    genitive: 'апачів',
    color: '#8a5a2b',
    teaches: 'fur',
    warThreshold: -40,
    warriorsPerVillage: 4,
  },
  che: {
    name: 'Черокі',
    genitive: 'черокі',
    color: '#3c8f96',
    teaches: 'cotton',
    warThreshold: -60,
    warriorsPerVillage: 3,
  },
  azt: {
    name: 'Ацтеки',
    genitive: 'ацтеків',
    color: '#a8324a',
    teaches: 'sugarcane',
    warThreshold: -40,
    warriorsPerVillage: 4,
  },
};

export const NATIONS: Record<NationId, NationInfo> = { ...COUNTRIES, ...TRIBES };
export const COUNTRY_IDS: readonly CountryId[] = ['en', 'fr', 'es', 'nl'];
export const TRIBE_IDS: readonly TribeId[] = ['iro', 'tup', 'inc', 'apa', 'che', 'azt'];

export const isTribe = (nation: NationId): nation is TribeId => nation in TRIBES;
export const isCountry = (nation: NationId): nation is CountryId => nation in COUNTRIES;

export interface UnitInfo {
  name: string;
  strength: number;
  moves: number;
  /** Не воює: колоніст, обоз. */
  civilian?: boolean;
  naval?: boolean;
  /** Радіус огляду, якщо він не 1. */
  vision?: number;
}

export const UNITS: Record<UnitKind, UnitInfo> = {
  colonist: { name: 'Колоніст', strength: 1, moves: 1, civilian: true },
  scout: { name: 'Розвідник', strength: 1, moves: 3, vision: 2 },
  wagon: { name: 'Обоз', strength: 0, moves: 2, civilian: true },
  soldier: { name: 'Солдат', strength: 3, moves: 1 },
  dragoon: { name: 'Драгун', strength: 4, moves: 2 },
  cannon: { name: 'Гармата', strength: 6, moves: 1 },
  trader: { name: 'Торговий корабель', strength: 1, moves: 4, naval: true },
  warship: { name: 'Військовий корабель', strength: 6, moves: 5, naval: true },
  warrior: { name: 'Воїн', strength: 2, moves: 1 },
};

export interface TerrainInfo {
  name: string;
  color: string;
  moveCost: number;
  /** Надбавка до захисту: 0.25 – це +25%. */
  defence: number;
  /** Скільки товару дає один працівник. */
  yields: Partial<Record<GoodId, number>>;
}

export const TERRAINS: Record<TerrainId, TerrainInfo> = {
  water: { name: 'Вода', color: '#2fa3a6', moveCost: 1, defence: 0, yields: { food: 3 } },
  plain: {
    name: 'Рівнина',
    color: '#a9c95a',
    moveCost: 1,
    defence: 0,
    yields: { food: 5, tobacco: 2, cotton: 2, wood: 1 },
  },
  hill: { name: 'Холми', color: '#c2a45c', moveCost: 2, defence: 0.25, yields: { ore: 2, food: 2, wood: 2 } },
  mountain: { name: 'Гори', color: '#9a948c', moveCost: 3, defence: 0.5, yields: { ore: 3, silver: 1 } },
  swamp: { name: 'Болото', color: '#6f8f63', moveCost: 2, defence: 0, yields: { sugarcane: 3 } },
  jungle: { name: 'Джунглі', color: '#4f9a4d', moveCost: 2, defence: 0.25, yields: { wood: 4, fur: 2 } },
};

export interface GoodInfo {
  name: string;
  color: string;
  /** Початкова ціна в Європі. 0 – товар там не купують. */
  price: number;
}

export const GOODS: Record<GoodId, GoodInfo> = {
  food: { name: 'Їжа', color: '#ecc94b', price: 0 },
  tobacco: { name: 'Тютюн', color: '#93b04a', price: 3 },
  cotton: { name: 'Бавовна', color: '#f4f4ee', price: 3 },
  sugarcane: { name: 'Тростина', color: '#b5d36a', price: 3 },
  fur: { name: 'Хутро', color: '#b07a4a', price: 4 },
  wood: { name: 'Деревина', color: '#a4703c', price: 0 },
  ore: { name: 'Руда', color: '#9fa8b3', price: 0 },
  silver: { name: 'Срібло', color: '#dfe7ee', price: 12 },
  cigars: { name: 'Сигари', color: '#9c5b34', price: 9 },
  cloth: { name: 'Тканина', color: '#7fb2e5', price: 9 },
  rum: { name: 'Ром', color: '#d98a3a', price: 9 },
  coats: { name: 'Одяг', color: '#c98fb0', price: 11 },
  tools: { name: 'Інструменти', color: '#c4ccd4', price: 5 },
  weapons: { name: 'Зброя', color: '#e37463', price: 8 },
  materials: { name: 'Будматеріали', color: '#d8b27a', price: 0 },
};

export const GOOD_IDS = Object.keys(GOODS) as GoodId[];
export const isGood = (item: GoodId | UnitKind): item is GoodId => item in GOODS;
export const isPerson = (item: GoodId | UnitKind): item is UnitKind => item in UNITS;

export interface BuildingInfo {
  name: string;
  /** Майстерня перетворює `input` на `output`. */
  input?: GoodId;
  output?: GoodId;
  materialsCost: number;
  toolsCost?: number;
}

export const BUILDINGS: Record<BuildingId, BuildingInfo> = {
  sawmill: { name: 'Лісопилка', input: 'wood', output: 'materials', materialsCost: 0 },
  smithy: { name: 'Кузня', input: 'ore', output: 'tools', materialsCost: 20 },
  armory: { name: 'Збройня', input: 'tools', output: 'weapons', materialsCost: 30, toolsCost: 10 },
  tobacconist: { name: 'Майстерня тютюнника', input: 'tobacco', output: 'cigars', materialsCost: 20 },
  weaver: { name: 'Ткацька майстерня', input: 'cotton', output: 'cloth', materialsCost: 20 },
  distillery: { name: 'Винокурня', input: 'sugarcane', output: 'rum', materialsCost: 20 },
  furrier: { name: 'Кушнірня', input: 'fur', output: 'coats', materialsCost: 20 },
  warehouse: { name: 'Склад', materialsCost: 20 },
  dock: { name: 'Порт', materialsCost: 30 },
  fort: { name: 'Укріплення', materialsCost: 40, toolsCost: 10 },
};

export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

/** Кого можна найняти в Європі та початкова ціна. */
export const HIRE_PRICES: readonly [kind: UnitKind, price: number][] = [
  ['colonist', 100],
  ['scout', 120],
  ['soldier', 200],
  ['cannon', 400],
  ['trader', 500],
  ['warship', 1000],
];

export const COLONY_NAMES: Record<CountryId, string[]> = {
  en: ['Джеймстаун', 'Плімут', 'Бостон', 'Провіденс', 'Чарлстон', 'Саванна', 'Балтимор', 'Норфолк'],
  fr: ['Квебек', 'Монреаль', 'Порт-Руаяль', 'Луїсбург', 'Мобіл', 'Білоксі', 'Детройт', 'Труа-Рив’єр'],
  es: ['Ісабела', 'Санто-Домінго', 'Веракрус', 'Картахена', 'Сан-Хуан', 'Гавана', 'Пуебла', 'Кальяо'],
  nl: [
    'Новий Амстердам',
    'Форт-Оранж',
    'Бревкелен',
    'Віллемстад',
    'Ресіфі',
    'Форт-Нассау',
    'Гарлем',
    'Флашинг',
  ],
};
