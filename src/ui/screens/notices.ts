/** Короткі екрани: чужа земля та кінець гри. */
import { distance } from '../../game/grid';
import { COUNTRIES, NATIONS } from '../../game/plot';
import { state } from '../../game/state';
import { room } from '../../online/room';
import { selectedUnit } from '../app';
import { button, buttonRow } from '../dom';
import { closeButton, screenHeader } from './layout';

export function landPurchaseScreen(): string {
  const { tile } = selectedUnit()!;
  const owner = state.villages.find((village) => distance(village.tile, tile) <= 2)!;
  return `
    ${screenHeader('Чужа земля', closeButton('Скасувати'))}
    <p class="large">Це землі народу «${NATIONS[owner.nation].name}». Якщо заснувати колонію без згоди, вони образяться.</p>
    ${buttonRow(
      button('payForLand', 'Заплатити 50 золота', { primary: true }),
      button('takeLand', 'Зайняти без оплати'),
    )}`;
}

export function outcomeScreen(): string {
  const isVictory = state.outcome === 'win';
  const stayText = isVictory ? 'Грати далі' : 'Спостерігати';
  return `
    ${screenHeader(isVictory ? 'Континент ваш!' : 'Поразка')}
    <p class="large">${outcomeText(isVictory)}</p>
    ${buttonRow(
      isVictory || room ? button('keepWatching', stayText) : '',
      button('openMenu', room ? 'Головне меню' : 'Нова партія', { primary: true }),
    )}`;
}

function outcomeText(isVictory: boolean): string {
  const { name } = COUNTRIES[state.me];
  if (!isVictory)
    return `${name} більше не має сил боротися за континент. Ви протрималися до раунду ${state.turn}.`;
  if (state.coop) return `Усі країни комп’ютера здолано. Ви з друзями перемогли в раунді ${state.turn}.`;
  return `${name} лишилася єдиною європейською країною на континенті. Це сталося в раунді ${state.turn}.`;
}
