/** Кінець раунду, вибування та капітуляція. */
import { nationPower } from './diplomacy';
import { hireCost, produce, taxRate } from './economy';
import { distance, tilesWithin } from './grid';
import { COUNTRY_IDS, GOODS, isCountry, NATIONS, TRIBES, UNITS } from './plot';
import {
  addUnit,
  checkOutcome,
  coloniesOf,
  colonyAt,
  humanCountries,
  inboxOf,
  isAlive,
  isHuman,
  isNaval,
  isWater,
  notify,
  notifyHumans,
  state,
  unitsAt,
  villageAt,
} from './state';
import type { CountryId, GoodId, NationId, Unit, Village, Voyage } from './types';
import { updateVision } from './vision';

const HOPELESS_AFTER_ROUND = 60;
const HOPELESS_SHARE = 0.1; // менше 10% сили лідера
const HOPELESS_ROUNDS = 10;

/* ---------- Вибування ---------- */

/** Країна жива, поки має колонію або когось, хто може її заснувати. */
function canStillSettle(country: CountryId): boolean {
  if (coloniesOf(country).length) return true;
  return state.units.some((unit) => {
    if (unit.nation !== country) return false;
    if (unit.kind === 'colonist' || unit.cargo?.some(([item]) => item === 'colonist')) return true;
    const canHireFirstSettler =
      state.gold[country] >= hireCost('colonist', country) && !state.foundedAny[country];
    return unit.kind === 'trader' && canHireFirstSettler;
  });
}

export function checkEliminated(nation: NationId) {
  if (!isCountry(nation) || state.eliminated[nation] || canStillSettle(nation)) return;
  state.eliminated[nation] = 'destroyed';
  state.units = state.units.filter((unit) => unit.nation !== nation);
  notifyHumans(`${NATIONS[nation].name} вибула з боротьби за континент`);
  checkOutcome();
}

export function surrender(country: CountryId) {
  if (state.eliminated[country]) return;
  state.eliminated[country] = 'surrendered';
  for (const pair of Object.keys(state.wars)) if (pair.includes(country)) delete state.wars[pair];
  notifyHumans(`${NATIONS[country].name} капітулювала`);
  checkOutcome();
}

/* ---------- Новий раунд ---------- */

export function startNextRound() {
  const humans = humanCountries();
  const oldTaxes = humans.map((country) => taxRate(country));
  state.turn++;

  state.colonies.forEach(produce);
  recoverMarket();
  state.units.forEach(refreshUnit);
  state.villages.forEach(refreshVillage);
  if (state.turn % 4 === 0) fadeAttitudes();
  if (state.turn > HOPELESS_AFTER_ROUND) surrenderHopeless();
  for (const country of COUNTRY_IDS) {
    if (!isAlive(country)) continue;
    checkEliminated(country);
    updateVision(country);
  }

  state.taxRaised = false;
  humans.forEach((country, i) => {
    const raised = taxRate(country) > oldTaxes[i];
    if (country === state.me) state.taxRaised = raised;
    else inboxOf(country).taxRaised = raised;
    if (raised) notify(country, `Король підвищив податок до ${taxRate(country)}%`);
  });
  checkOutcome();
}

/** Ціни поволі повертаються до початкових. */
function recoverMarket() {
  for (const good of Object.keys(state.sold) as GoodId[]) {
    state.sold[good] = Math.max(0, state.sold[good]! - 10);
  }
}

function refreshUnit(unit: Unit) {
  const fullMoves = UNITS[unit.kind].moves;
  const rested = unit.moves === fullMoves && !unit.voyage;
  if (rested) {
    const isHome = colonyAt(unit.tile)?.nation === unit.nation || !!villageAt(unit.tile);
    unit.hp = Math.min(100, unit.hp + (isHome ? 20 : 10));
  }
  if (unit.fortified && !(rested && isNaval(unit))) unit.fortified = Math.min(5, unit.fortified + 1);
  unit.moves = fullMoves;
  unit.skipped = false;

  if (unit.training) continueTraining(unit, unit.training, fullMoves);
  if (unit.voyage && unit.voyage !== 'port') continueVoyage(unit, unit.voyage);
}

function continueTraining(unit: Unit, training: NonNullable<Unit['training']>, fullMoves: number) {
  unit.moves = 0;
  training.turns--;
  if (training.turns > 0) return;
  unit.skill = training.skill;
  delete unit.training;
  unit.moves = fullMoves;
  notify(unit.nation, `Колоніст навчився ремесла: ${GOODS[training.skill].name.toLowerCase()}`);
}

function continueVoyage(ship: Unit, voyage: Voyage) {
  voyage.turns--;
  if (voyage.turns > 0) return;
  if (voyage.to === 'europe') {
    ship.voyage = 'port';
    notify(ship.nation, 'Корабель прибув до Європи');
    return;
  }
  // місце повернення могли зайняти: шукаємо вільну воду поруч
  const isOccupied = isWater(ship.tile) && unitsAt(ship.tile).some((unit) => unit.nation !== ship.nation);
  if (isOccupied) {
    const freeWater = tilesWithin(ship.tile, 4).find((tile) => isWater(tile) && !unitsAt(tile).length);
    if (freeWater != null) ship.tile = freeWater;
  }
  delete ship.voyage;
  notify(ship.nation, 'Корабель повернувся з Європи');
}

function refreshVillage(village: Village) {
  const { nation: tribe, tile } = village;
  village.purse = Math.min(150, village.purse + 5);
  if (state.turn % 5 !== 0) return;
  const warriors = state.units.filter(
    (unit) => unit.nation === tribe && distance(unit.tile, tile) <= 4,
  ).length;
  const isBesieged = unitsAt(tile).some((unit) => unit.nation !== tribe);
  if (warriors < TRIBES[tribe].warriorsPerVillage && !isBesieged) addUnit('warrior', tribe, tile);
}

/** І образи, і вдячність із часом забуваються. */
function fadeAttitudes() {
  for (const attitudes of Object.values(state.attitudes)) {
    for (const other of Object.keys(attitudes) as NationId[])
      attitudes[other]! -= Math.sign(attitudes[other]!);
  }
}

function surrenderHopeless() {
  const powers = COUNTRY_IDS.filter(isAlive).map((country) => ({ country, power: nationPower(country) }));
  const strongest = Math.max(...powers.map(({ power }) => power));
  for (const { country, power } of powers) {
    state.weakRounds[country] = power < strongest * HOPELESS_SHARE ? state.weakRounds[country] + 1 : 0;
    if (state.weakRounds[country] >= HOPELESS_ROUNDS && !isHuman(country)) surrender(country);
  }
}
