/** Верхній рядок і кнопка завершення ходу. */
import { taxRate } from '../game/economy';
import { COUNTRIES } from '../game/plot';
import { state } from '../game/state';
import { isMyTurn, room, turnOwnerName } from '../online/room';
import { app, ownGold, unitsAwaitingOrders } from './app';
import { element } from './dom';

export function updateHud() {
  const myTurn = isMyTurn();
  element('turn-number').textContent = String(state.turn);
  element('gold').textContent = String(ownGold());
  element('tax').textContent = `${taxRate()}%`;
  element('whose-turn').textContent = whoseTurnText(myTurn);

  const endTurn = element<HTMLButtonElement>('end-turn');
  endTurn.disabled = app.isBusy || !myTurn;
  endTurn.innerHTML = endTurnText(myTurn);
}

function whoseTurnText(myTurn: boolean): string {
  if (app.isBusy) return 'Ходять інші';
  return room && myTurn ? 'Ваш хід' : COUNTRIES[state.me].name;
}

function endTurnText(myTurn: boolean): string {
  if (app.isBusy) return 'Зачекайте';
  if (!myTurn) {
    if (state.eliminated[state.me]) return 'Ви спостерігаєте';
    return `Ходить ${turnOwnerName()}<br><small id="stand-in-countdown"></small>`;
  }
  const waiting = unitsAwaitingOrders().length;
  return `Завершити хід${waiting ? `<br><small>юнітів без наказу: ${waiting}</small>` : ''}`;
}
