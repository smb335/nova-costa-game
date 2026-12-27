/**
 * Поточна партія та прості запити до неї.
 * `state` і `terrain` змінюються лише тут, через `setState`.
 */
import { neighbours, type RandomSource } from './grid';
import { generateMap } from './map';
import { COUNTRY_IDS, isCountry, UNITS } from './plot';
import type {
  Colony,
  CountryId,
  GameState,
  Inbox,
  NationId,
  TerrainId,
  Tile,
  Unit,
  UnitKind,
  Village,
} from './types';

export let state: GameState;
export let terrain: TerrainId[];
export let random: RandomSource = Math.random;

export function setState(next: GameState): GameState {
  state = next;
  terrain = generateMap(next.seed);
  return state;
}

/** У тестах випадковість підміняють на повторювану. */
export function setRandom(source: RandomSource) {
  random = source;
}

/* ---------- Юніти, колонії, поселення ---------- */

export function addUnit(kind: UnitKind, nation: NationId, tile: Tile, extra: Partial<Unit> = {}): Unit {
  const unit: Unit = {
    id: state.nextUnitId++,
    kind,
    nation,
    tile,
    hp: 100,
    moves: UNITS[kind].moves,
    experience: 0,
    fortified: 0,
    ...extra,
  };
  state.units.push(unit);
  return unit;
}

export function removeUnit(unit: Unit) {
  state.units = state.units.filter((other) => other !== unit);
}

export const unitsAt = (tile: Tile): Unit[] =>
  state.units.filter((unit) => unit.tile === tile && !unit.voyage);
export const colonyAt = (tile: Tile): Colony | undefined =>
  state.colonies.find((colony) => colony.tile === tile);
export const villageAt = (tile: Tile): Village | undefined =>
  state.villages.find((village) => village.tile === tile);
export const coloniesOf = (nation: NationId): Colony[] =>
  state.colonies.filter((colony) => colony.nation === nation);

export const isNaval = (unit: Unit) => !!UNITS[unit.kind].naval;
export const isLandTroop = (unit: Unit) => !UNITS[unit.kind].civilian && !isNaval(unit);
export const armyOf = (nation: NationId): Unit[] =>
  state.units.filter((unit) => unit.nation === nation && isLandTroop(unit));

export const isWater = (tile: Tile) => terrain[tile] === 'water';
export const isCoast = (tile: Tile) => neighbours(tile).some(isWater);

/* ---------- Гравці ---------- */

export const isAlive = (nation: NationId) => !(isCountry(nation) && state.eliminated[nation]);

export function isHuman(nation: NationId): boolean {
  return state.humans ? state.humans.includes(nation as CountryId) : nation === state.me;
}

export const humanCountries = (): CountryId[] => state.humans ?? [state.me];

export const areAllies = (first: NationId, second: NationId) =>
  !!state.coop && first !== second && isHuman(first) && isHuman(second);

/* ---------- Новини ---------- */

const INBOX_LIMIT = 40;

export function inboxOf(country: CountryId): Inbox {
  const inboxes = (state.inboxes ??= {});
  const inbox = (inboxes[country] ??= { log: [] });
  inbox.log ??= [];
  return inbox;
}

/** Новина для одного народу. Якщо це інший гравець, вона чекатиме в його скриньці. */
export function notify(nation: NationId, text: string) {
  if (nation === state.me) {
    state.log.push(text);
  } else if (state.humans && isHuman(nation)) {
    const { log } = inboxOf(nation as CountryId);
    log.push(text);
    if (log.length > INBOX_LIMIT) log.shift();
  }
}

/** Новина для всіх людей, яких вона стосується. */
export function notifyHumans(text: string, concerns: (country: CountryId) => boolean = () => true) {
  const readers = new Set([...humanCountries(), state.me]);
  for (const country of readers) if (country && concerns(country)) notify(country, text);
}

export function sendPeaceOffer(to: CountryId, from: CountryId) {
  if (to === state.me) state.peaceOffer = from;
  else if (isHuman(to)) inboxOf(to).peaceOffer = from;
}

/* ---------- Кінець партії ---------- */

export function checkOutcome() {
  if (state.outcome || !state.me) return;
  const isOut = (country: CountryId) => !!state.eliminated[country];
  const alliesWon =
    state.coop &&
    COUNTRY_IDS.every((country) => isHuman(country) || isOut(country)) &&
    COUNTRY_IDS.some((country) => isHuman(country) && !isOut(country));
  if (alliesWon) state.outcome = 'win';
  else if (isOut(state.me)) state.outcome = 'lose';
  else if (COUNTRY_IDS.every((country) => country === state.me || isOut(country))) state.outcome = 'win';
}
