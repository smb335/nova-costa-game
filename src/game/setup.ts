/** Початок партії: місця для країн, племена, перші кораблі. */
import {
  ALL_TILES,
  columnOf,
  distance,
  neighbours,
  type RandomSource,
  rowOf,
  seededRandom,
  TILE_COUNT,
  tilesWithin,
} from './grid';
import { COUNTRY_IDS, TRIBE_IDS, TRIBES } from './plot';
import { addUnit, coloniesOf, isCoast, isNaval, isWater, setState, state, terrain, unitsAt } from './state';
import type { CountryId, GameState, NationId, Tile } from './types';
import { updateVision } from './vision';

const START_GOLD = 300;
const VILLAGE_COUNT = 13;
/** Скільки клітинок від старту корабля до найближчої суші. */
const START_DISTANCE_FROM_LAND = 5;
const START_VISION = 3;

const isBuildable = (tile: Tile) => terrain[tile] !== 'water' && terrain[tile] !== 'mountain';

/** Наскільки клітинка годиться для колонії. −99 – не годиться зовсім. */
export function siteScore(tile: Tile): number {
  if (!isBuildable(tile)) return -99;
  const around = neighbours(tile).map((next) => terrain[next]);
  const count = (wanted: string) => around.filter((id) => id === wanted).length;
  let score = count('plain') * 1.6 + new Set(around).size * 1.3;
  if (count('water')) score += 4;
  if (count('water') > 3) score -= 5;
  if (!count('jungle')) score -= 1;
  return score;
}

export function canFoundColony(tile: Tile, nation: NationId): boolean {
  if (!isBuildable(tile)) return false;
  if ([...state.colonies, ...state.villages].some((place) => distance(place.tile, tile) < 2)) return false;
  return !unitsAt(tile).some((unit) => unit.nation !== nation);
}

/** Заливка від початкових клітинок: відстань до кожної, −1 – недосяжна. */
function floodDistances(sources: Tile[], canPass: (tile: Tile) => boolean): number[] {
  const distances = Array<number>(TILE_COUNT).fill(-1);
  const queue = [...sources];
  for (const tile of sources) distances[tile] = 0;
  for (const tile of queue) {
    for (const next of neighbours(tile)) {
      if (distances[next] >= 0 || !canPass(next)) continue;
      distances[next] = distances[tile] + 1;
      queue.push(next);
    }
  }
  return distances;
}

/** Жадібно відбирає місця не ближче ніж `spacing` одне до одного. */
function pickSpaced(sites: Tile[], spacing: number): Tile[] {
  const picked: Tile[] = [];
  for (const site of sites) if (picked.every((other) => distance(other, site) >= spacing)) picked.push(site);
  return picked;
}

/** Чотири рівноцінні місця на узбережжі, якомога далі одне від одного. */
function chooseLandingSites(distanceToLand: number[]): Tile[] {
  const openSea = ALL_TILES.filter((tile) => distanceToLand[tile] >= START_DISTANCE_FROM_LAND);
  const wayToOpenSea = floodDistances(openSea, isWater);
  // місця на озерах і надто далекі від відкритого моря не підходять
  const isReachableWithin = (limit: number) => (tile: Tile) =>
    siteScore(tile) > -50 &&
    neighbours(tile).some((next) => wayToOpenSea[next] >= 0 && wayToOpenSea[next] <= limit);

  let sites = ALL_TILES.filter(isReachableWithin(8));
  if (pickSpaced(sites, 8).length < COUNTRY_IDS.length) sites = ALL_TILES.filter(isReachableWithin(Infinity));

  const best = sites
    .map((tile) => ({ tile, score: siteScore(tile) }))
    .sort((a, b) => b.score - a.score)
    .map(({ tile }) => tile);
  for (let spacing = 16; spacing > 3; spacing--) {
    const picked = pickSpaced(best, spacing);
    if (picked.length >= COUNTRY_IDS.length) return picked.slice(0, COUNTRY_IDS.length);
  }
  throw new Error('На карті замало місця для чотирьох країн');
}

/** Найближче до берега висадки місце у відкритому морі. */
function chooseShipStart(landingSite: Tile, distanceToLand: number[]): Tile {
  for (let away = START_DISTANCE_FROM_LAND; away > 0; away--) {
    const seen = new Set([landingSite]);
    for (const tile of seen) {
      const isFree = state.units.every((unit) => distance(unit.tile, tile) >= 4);
      if (distanceToLand[tile] >= away && isFree) return tile;
      for (const next of neighbours(tile)) if (distanceToLand[next]) seen.add(next);
    }
  }
  return neighbours(landingSite).find(isWater)!;
}

/** Поселення кожного племені тримаються купи, але не впритул до місць висадки. */
function placeVillages(landingSites: Tile[], tribes: typeof TRIBE_IDS, random: RandomSource) {
  const placed: Tile[] = [];
  for (let i = 0; i < VILLAGE_COUNT; i++) {
    const tribeIndex = i % tribes.length;
    const firstOfTribe = placed[tribeIndex];
    let best = -1;
    let bestScore = -Infinity;
    for (const tile of ALL_TILES) {
      if (!isBuildable(tile)) continue;
      if ([...landingSites, ...placed].some((other) => distance(other, tile) < 4)) continue;
      const clanDistance = firstOfTribe == null ? 0 : distance(firstOfTribe, tile);
      const score = -clanDistance * 0.9 + random() * 6 - (isCoast(tile) ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = tile;
      }
    }
    if (best < 0) return;
    placed.push(best);
    state.villages.push({ nation: tribes[tribeIndex], tile: best, purse: 150, taught: {} });
  }
}

const perCountry = <Value>(create: () => Value) =>
  Object.fromEntries(COUNTRY_IDS.map((country) => [country, create()])) as Record<CountryId, Value>;

export function newGame({ me = 'en', seed = 1 }: { me?: CountryId; seed?: number } = {}): GameState {
  setState({
    version: 3,
    seed,
    me,
    turn: 1,
    nextUnitId: 1,
    gold: perCountry(() => START_GOLD),
    units: [],
    colonies: [],
    villages: [],
    explored: perCountry(() => Array<number>(TILE_COUNT).fill(0)),
    sold: {},
    attitudes: {} as GameState['attitudes'],
    attitudeReasons: {} as GameState['attitudeReasons'],
    wars: {},
    contacts: {},
    eliminated: {},
    weakRounds: perCountry(() => 0),
    taxRefusals: perCountry(() => 0),
    embargo: perCountry(() => []),
    hired: perCountry(() => ({})),
    landingSites: perCountry(() => -1),
    foundedAny: {},
    log: [],
    outcome: null,
  });
  const random = seededRandom(seed * 31 + 5);
  const shuffled = <Item>(items: readonly Item[]) => items.slice().sort(() => random() - 0.5);

  const distanceToLand = floodDistances(
    ALL_TILES.filter((tile) => !isWater(tile)),
    isWater,
  );
  const landingSites = chooseLandingSites(distanceToLand);
  shuffled(COUNTRY_IDS).forEach((country, i) => {
    state.landingSites[country] = landingSites[i];
    addUnit('trader', country, chooseShipStart(landingSites[i], distanceToLand), {
      cargo: [
        ['colonist', 1],
        ['colonist', 1],
        ['soldier', 1],
      ],
    });
  });

  placeVillages(landingSites, shuffled(TRIBE_IDS), random);
  for (const { nation, tile } of state.villages) {
    for (let i = 0; i < TRIBES[nation].warriorsPerVillage; i++) addUnit('warrior', nation, tile);
  }

  for (const nation of [...TRIBE_IDS, ...COUNTRY_IDS]) {
    state.attitudes[nation] = {};
    state.attitudeReasons[nation] = {};
    for (const country of COUNTRY_IDS) {
      if (country === nation) continue;
      const likesFrance = country === 'fr' && TRIBE_IDS.includes(nation as never);
      state.attitudes[nation][country] = likesFrance ? 15 : 0;
      state.attitudeReasons[nation][country] = likesFrance ? ['Повага до Франції +15'] : [];
    }
  }
  for (const country of COUNTRY_IDS) {
    updateVision(country);
    const ship = state.units.find((unit) => unit.nation === country)!;
    for (const tile of tilesWithin(ship.tile, START_VISION)) state.explored[country][tile] = 1;
  }
  return state;
}

/**
 * У якому боці найближча суша, якщо країна ще жодної не бачила.
 * 0 – схід, далі проти годинникової стрілки з кроком 45°. null – підказка вже не потрібна.
 */
export function nearestLandDirection(country: CountryId): number | null {
  const ship = state.units.find((unit) => unit.nation === country && isNaval(unit) && !unit.voyage);
  if (!ship || coloniesOf(country).length) return null;
  const land = ALL_TILES.filter((tile) => !isWater(tile));
  if (land.some((tile) => state.explored[country][tile])) return null;

  const nearest = land.reduce((best, tile) =>
    distance(tile, ship.tile) < distance(best, ship.tile) ? tile : best,
  );
  const position = (tile: Tile) => [columnOf(tile) + 0.5 * (rowOf(tile) & 1), rowOf(tile) * 0.866];
  const [shipX, shipY] = position(ship.tile);
  const [landX, landY] = position(nearest);
  const eighths = Math.round((Math.atan2(shipY - landY, landX - shipX) / Math.PI) * 4);
  return (eighths + 8) % 8;
}
