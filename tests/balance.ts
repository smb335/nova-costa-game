/**
 * Партії «ШІ проти ШІ» без графіки: npm run balance
 * Аргументи: кількість партій і найбільша кількість раундів.
 */
import { playAllAi } from '../src/game/ai';
import { idleCitizens } from '../src/game/economy';
import { seededRandom, TILE_COUNT } from '../src/game/grid';
import { COUNTRIES, COUNTRY_IDS } from '../src/game/plot';
import { startNextRound } from '../src/game/round';
import { newGame } from '../src/game/setup';
import { armyOf, coloniesOf, isNaval, isWater, setRandom, state } from '../src/game/state';
import type { CountryId } from '../src/game/types';

const games = Number(process.argv[2]) || 5;
const maxRounds = Number(process.argv[3]) || 300;
const REPORT_ROUNDS = [20, 40, 80, 120, 160, 220];

/** Жодна країна не належить людині. */
const NOBODY = 'nobody' as CountryId;

function checkState() {
  for (const unit of state.units) {
    const isOutside = unit.tile < 0 || unit.tile >= TILE_COUNT;
    const isDrowning = !unit.voyage && !isNaval(unit) && isWater(unit.tile);
    if (isOutside || isDrowning || !(unit.hp > 0))
      throw new Error(`Зіпсований юніт: ${JSON.stringify(unit)}`);
  }
  for (const colony of state.colonies) {
    const hasDebt = Object.values(colony.stock).some((amount) => !(amount >= 0));
    if (idleCitizens(colony) < 0 || colony.population < 1 || hasDebt) {
      throw new Error(`Зіпсована колонія: ${JSON.stringify(colony)}`);
    }
  }
  for (const country of COUNTRY_IDS) {
    if (!(state.gold[country] >= 0)) throw new Error(`Від'ємне золото: ${country} ${state.gold[country]}`);
  }
}

function describe(country: CountryId): string {
  const { name } = COUNTRIES[country];
  if (state.eliminated[country]) return `${name} вибула`;
  const colonies = coloniesOf(country);
  const population = colonies.reduce((sum, colony) => sum + colony.population, 0);
  return `${name}: колоній ${colonies.length}, людей ${population}, військо ${armyOf(country).length}, золото ${state.gold[country]}`;
}

const victories: Partial<Record<CountryId, number>> = {};
const start = Date.now();
for (let number = 1; number <= games; number++) {
  setRandom(seededRandom(number * 77));
  newGame({ me: NOBODY, seed: number * 131 + 7 });
  console.log(`Партія ${number}`);
  let winner: CountryId | undefined;
  while (!winner && state.turn <= maxRounds) {
    await playAllAi();
    startNextRound();
    checkState();
    if (REPORT_ROUNDS.includes(state.turn)) {
      console.log(`  раунд ${state.turn}: ${COUNTRY_IDS.map(describe).join(' | ')}`);
    }
    const alive = COUNTRY_IDS.filter((country) => !state.eliminated[country]);
    if (alive.length === 1) [winner] = alive;
  }
  if (winner) victories[winner] = (victories[winner] ?? 0) + 1;
  console.log(winner ? `  перемогла ${COUNTRIES[winner].name}, раунд ${state.turn}` : '  без переможця');
}
console.log('Перемоги:', victories, `${Date.now() - start} мс`);
