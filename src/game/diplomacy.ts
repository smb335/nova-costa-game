/** Знайомства, ставлення, війни та мир. */
import { isTribe, NATIONS, TRIBES, UNITS } from './plot';
import { areAllies, coloniesOf, isAlive, notify, notifyHumans, state } from './state';
import type { NationId } from './types';

const REASONS_SHOWN = 4;

/** Ключ пари не залежить від порядку народів. */
const pairKey = (first: NationId, second: NationId) => (first < second ? first + second : second + first);

export const atWar = (first: NationId, second: NationId) =>
  first !== second && !!state.wars[pairKey(first, second)];
export const warStart = (first: NationId, second: NationId) => state.wars[pairKey(first, second)];
export const haveMet = (first: NationId, second: NationId) => !!state.contacts[pairKey(first, second)];

/** Ставлення `nation` до `other`: від −100 до 100. */
export const attitude = (nation: NationId, other: NationId): number => state.attitudes[nation]?.[other] ?? 0;

export function changeAttitude(nation: NationId, other: NationId, change: number, reason?: string) {
  if (!state.attitudes[nation] || nation === other) return;
  // перевага Франції: племена швидше стають друзями
  if (change > 0 && other === 'fr' && isTribe(nation)) change = Math.round(change * 1.5);
  state.attitudes[nation][other] = Math.max(-100, Math.min(100, attitude(nation, other) + change));

  if (reason) {
    const reasons = (state.attitudeReasons[nation][other] ??= []);
    reasons.push(`${reason} ${change > 0 ? '+' : '−'}${Math.abs(change)}`);
    if (reasons.length > REASONS_SHOWN) reasons.shift();
  }
  if (isTribe(nation) && attitude(nation, other) <= TRIBES[nation].warThreshold && !atWar(nation, other)) {
    state.wars[pairKey(nation, other)] = state.turn;
    notify(other, `${NATIONS[nation].name}: війна! Терпець урвався`);
  }
}

export function meet(first: NationId, second: NationId) {
  if (first === second || haveMet(first, second)) return;
  state.contacts[pairKey(first, second)] = 1;
  changeAttitude(first, second, 10, 'Перша зустріч');
  changeAttitude(second, first, 10, 'Перша зустріч');
  notify(first, `Зустріч: ${NATIONS[second].name}`);
  notify(second, `Зустріч: ${NATIONS[first].name}`);
}

export function declareWar(attacker: NationId, defender: NationId) {
  if (areAllies(attacker, defender) || atWar(attacker, defender)) return;
  if (!isAlive(attacker) || !isAlive(defender)) return;
  meet(attacker, defender); // інакше той, на кого напали, не зможе попросити миру
  state.wars[pairKey(attacker, defender)] = state.turn;
  changeAttitude(defender, attacker, -40, 'Оголошення війни');
  changeAttitude(attacker, defender, -20, 'Війна');

  const isParticipant = (nation: NationId) => nation === attacker || nation === defender;
  notifyHumans(`${NATIONS[attacker].name} оголошує війну: ${NATIONS[defender].name}`, isParticipant);
  notifyHumans(
    `Чутки: ${NATIONS[attacker].name} воює з країною ${NATIONS[defender].name}`,
    (nation) => !isParticipant(nation) && (haveMet(nation, attacker) || haveMet(nation, defender)),
  );
}

export function makePeace(first: NationId, second: NationId) {
  delete state.wars[pairKey(first, second)];
  for (const [nation, other] of [
    [first, second],
    [second, first],
  ]) {
    if (!state.attitudes[nation]) continue;
    state.attitudes[nation][other] = isTribe(nation) ? -30 : -10;
    state.attitudeReasons[nation][other] = ['Мир після війни'];
  }
  notify(first, `Укладено мир: ${NATIONS[second].name}`);
  notify(second, `Укладено мир: ${NATIONS[first].name}`);
}

/** Загальна сила країни: військо, колонії та золото. */
export function nationPower(nation: NationId): number {
  const military = state.units
    .filter((unit) => unit.nation === nation && !UNITS[unit.kind].civilian && unit.kind !== 'trader')
    .reduce((sum, unit) => sum + (UNITS[unit.kind].strength * unit.hp) / 100, 0);
  return military + coloniesOf(nation).length * 5 + (state.gold[nation] || 0) / 100;
}
