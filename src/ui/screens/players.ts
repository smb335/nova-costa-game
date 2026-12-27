/** Екран гравців у грі з друзями. */
import { state } from '../../game/state';
import type { CountryId } from '../../game/types';
import type { Seat } from '../../online/database';
import { inviteBox, seatRows, standInSetting } from '../../online/lobby';
import { isHost, room, timing } from '../../online/room';
import { button, buttonRow } from '../dom';
import { closeButton, columns, screenHeader } from './layout';

export function playersScreen(): string {
  const isHostLate = Date.now() - room!.data.updatedAt > timing.hostIsLateAfter;
  const canReplaceHost = !isHost() && isHostLate;
  return `
    ${screenHeader('Гравці', closeButton())}
    ${columns(
      inviteBox() + seatRows(seatStatus),
      `<h3>Якщо хтось зник</h3>
      <p>${absenceText(isHostLate)}</p>
      ${canReplaceHost ? button('becomeHost', 'Стати ведучим', { primary: true }) : ''}
      ${standInSetting()}
      <h3 class="spaced">Вихід</h3>
      <p>Головне меню лишає місце за вами. «Покинути» назавжди віддає країну комп’ютеру.</p>
      ${buttonRow(button('openMenu', 'Головне меню'), button('quitRoom', 'Покинути партію'))}`,
    )}`;
}

function seatStatus(country: CountryId, seat: Seat | undefined, isMe: boolean): string {
  if (state.eliminated[country]) return '<small>Вибула</small>';
  const turnMark = country === room!.data.turn ? '<small class="good"><b>Ходить</b></small>' : '';
  const canGiveAway = isHost() && seat && !isMe;
  return turnMark + (canGiveAway ? button('giveToAi', 'Передати ШІ', { data: { country } }) : '');
}

function absenceText(isHostLate: boolean): string {
  if (isHost()) {
    return 'Передайте його країну комп’ютеру, і гра піде далі. Друг зможе повернутися за тим самим посиланням і забрати її назад.';
  }
  const hostHint = isHostLate
    ? 'Ведучий довго не відповідає, тож ви можете замінити його.'
    : 'Якщо ведучий мовчить понад 10 хвилин, тут з’явиться кнопка, щоб його замінити.';
  return `Ведучий може передати країну комп’ютеру. ${hostHint}`;
}
