/** Екран початку раунду: новини, податок, пропозиції миру. */
import { refuseTax, taxRate } from '../../game/economy';
import { COUNTRIES, GOODS } from '../../game/plot';
import { state } from '../../game/state';
import { saveProgress } from '../../online/draft';
import { room } from '../../online/room';
import { registerActions } from '../actions';
import { button, card, listRow } from '../dom';
import { firstSteps } from './help';
import { refreshScreen } from './index';
import { screenHeader } from './layout';

export function reportScreen(): string {
  const toMap = button('closeScreen', 'До карти', { primary: true });
  return `
    ${screenHeader(`Раунд ${state.turn}`, toMap)}
    ${state.turn === 1 ? introduction() : news()}
    ${state.taxRaised ? taxDemand() : ''}
    ${state.peaceOffer ? peaceOffer() : ''}`;
}

const introduction = () => `
  <h3>Перші кроки</h3>
  <ol class="large">${firstSteps()}</ol>
  <p class="dim">${
    state.coop
      ? 'Мета: разом із друзями лишитися єдиними на континенті.'
      : 'Мета: лишитися єдиною європейською країною на континенті.'
  }</p>`;

function news(): string {
  const entries = state.log.length ? state.log : ['Нічого важливого не сталося'];
  return `
    <h3>${room ? 'Ваш хід. ' : ''}Поки ходили інші</h3>
    ${entries.map((entry) => listRow(`<span>${entry}</span>`)).join('')}`;
}

const taxDemand = () =>
  card(
    `<h3>Король хоче ${taxRate()}% з кожного продажу</h3>
    <p>Можна відмовити: податок лишиться попереднім, але король назавжди заборонить продавати один із ваших товарів.</p>`,
    button('refuseTax', 'Відмовити королю'),
  );

const peaceOffer = () =>
  card(
    `<h3>${COUNTRIES[state.peaceOffer!].name} пропонує мир</h3>
    <p>Війна припиниться одразу.</p>`,
    button('acceptPeace', 'Погодитися на мир', { primary: true }),
  );

registerActions({
  refuseTax() {
    const forbidden = refuseTax(state.me);
    state.taxRaised = false;
    state.log.push(`Король заборонив продавати: ${GOODS[forbidden].name.toLowerCase()}`);
    saveProgress();
    refreshScreen();
  },
});
