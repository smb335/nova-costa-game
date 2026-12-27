/** Екран дипломатії: ставлення, війна, мир, подарунки. */
import {
  attitude,
  atWar,
  changeAttitude,
  declareWar,
  haveMet,
  makePeace,
  nationPower,
  warStart,
} from '../../game/diplomacy';
import { COUNTRY_IDS, GOODS, isTribe, NATIONS, TRIBE_IDS, TRIBES } from '../../game/plot';
import { areAllies, isHuman, notify, sendPeaceOffer, state } from '../../game/state';
import type { CountryId, NationId } from '../../game/types';
import { saveProgress } from '../../online/draft';
import { playerName } from '../../online/room';
import { registerActions } from '../actions';
import { ownGold } from '../app';
import { button, buttonRow, card, showMessage, signed } from '../dom';
import { refreshMap } from '../mapView';
import { closeScreen, refreshScreen } from './index';
import { closeButton, screenHeader } from './layout';

const GIFT = 50;
const TRIBE_PEACE_PRICE = 100;
/** Скільки раундів триває війна, перш ніж хтось погодиться на мир. */
const TRIBE_WAR_ROUNDS = 10;
const COUNTRY_WAR_ROUNDS = 8;

export function diplomacyScreen(): string {
  const countries = COUNTRY_IDS.filter((country) => country !== state.me);
  const tribes = TRIBE_IDS.filter((tribe) => state.villages.some((village) => village.nation === tribe));
  return `
    ${screenHeader('Дипломатія', closeButton())}
    <h3>Країни Європи</h3>
    <div class="columns cards">${countries.map(nationCard).join('')}</div>
    <h3 class="spaced">Племена</h3>
    <div class="columns cards">${tribes.map(nationCard).join('')}</div>`;
}

function nationCard(nation: NationId): string {
  const { name } = NATIONS[nation];
  const eliminated = isTribe(nation) ? undefined : state.eliminated[nation];
  if (eliminated) {
    return simpleCard(name, eliminated === 'destroyed' ? 'Вибула з боротьби' : 'Капітулювала');
  }
  // у партіях, початих раніше, війна могла початися ще до зустрічі
  if (!haveMet(state.me, nation) && !atWar(state.me, nation)) return simpleCard(name, 'Ви ще не зустрілися');
  if (!isTribe(nation) && playerName(nation)) return playerCard(nation);
  return computerCard(nation);
}

const simpleCard = (title: string, text: string) => card(`<h3>${title}</h3><p class="dim">${text}</p>`);

const statusLabel = (text: string, className: string) => `<span class="status ${className}">${text}</span>`;

function powerText(nation: NationId): string {
  const ratio = nationPower(nation) / nationPower(state.me);
  if (ratio > 1.4) return 'більша за вашу';
  return ratio < 0.7 ? 'менша за вашу' : 'приблизно рівна';
}

/** Країна, за яку грає інша людина. */
function playerCard(nation: CountryId): string {
  const title = `${NATIONS[nation].name}, ${playerName(nation)}`;
  const isWar = atWar(state.me, nation);
  const gift = button('sendGift', `Передати ${GIFT} золота`, {
    data: { nation },
    disabled: ownGold() < GIFT || isWar,
  });
  if (areAllies(state.me, nation)) {
    return card(
      `<h3>${title} ${statusLabel('Союзник', 'good')}</h3>
      <p class="dim">Ви граєте разом проти комп’ютера.</p>`,
      buttonRow(gift),
    );
  }
  return card(
    `<h3>${title} ${isWar ? statusLabel('Війна', 'bad') : statusLabel('Мир', 'good')}</h3>
    <p class="dim">Сила: ${powerText(nation)}.</p>`,
    buttonRow(gift, warOrPeaceButton(nation)),
  );
}

function computerCard(nation: NationId): string {
  const value = attitude(nation, state.me);
  const isWar = atWar(state.me, nation);
  const reasons = (state.attitudeReasons[nation]?.[state.me] ?? []).join('. ') || 'Подій ще не було';
  const extra = isTribe(nation)
    ? `Навчає ремесла: ${GOODS[TRIBES[nation].teaches].name.toLowerCase()}`
    : `Сила: ${powerText(nation)}`;
  const gift = button('sendGift', `Подарунок, ${GIFT} золота`, {
    data: { nation },
    disabled: ownGold() < GIFT || isWar,
  });
  return card(
    `<h3>${NATIONS[nation].name} ${moodLabel(value, isWar)}</h3>
    <div class="attitude"><i style="left: ${(value + 100) / 2}%"></i></div>
    <p class="dim">${reasons}. ${extra}.</p>`,
    buttonRow(gift, warOrPeaceButton(nation)),
  );
}

function moodLabel(value: number, isWar: boolean): string {
  const [text, className] = isWar
    ? ['Війна', 'bad']
    : value >= 30
      ? ['Дружба', 'good']
      : value >= -19
        ? ['Нейтралітет', '']
        : ['Недовіра', 'bad'];
  return statusLabel(`${text}, ${signed(value)}`, className);
}

function warOrPeaceButton(nation: NationId): string {
  if (!atWar(state.me, nation)) return button('declareWar', 'Оголосити війну', { data: { nation } });
  const text = isTribe(nation) ? `Мир за ${TRIBE_PEACE_PRICE} золота` : 'Запропонувати мир';
  return button('askForPeace', text, { data: { nation } });
}

/* ---------- Дії ---------- */

function askForPeace(nation: NationId) {
  if (!isTribe(nation) && isHuman(nation)) {
    sendPeaceOffer(nation, state.me);
    showMessage('Пропозицію миру передамо, коли настане хід цього гравця', 3500);
    return;
  }
  const refusal = isTribe(nation) ? buyPeace(nation) : negotiatePeace(nation);
  if (refusal) {
    showMessage(refusal);
    return;
  }
  makePeace(state.me, nation);
  if (!isTribe(nation)) showMessage('Мир укладено');
  refreshMap();
  refreshScreen();
}

const warDuration = (nation: NationId) => state.turn - warStart(state.me, nation);

/** Повертає причину відмови або null. */
function buyPeace(tribe: NationId): string | null {
  const roundsLeft = TRIBE_WAR_ROUNDS - warDuration(tribe);
  if (roundsLeft > 0) return `Ще надто рано. Мир можливий через раундів: ${roundsLeft}`;
  if (ownGold() < TRIBE_PEACE_PRICE) return `Потрібно ${TRIBE_PEACE_PRICE} золота`;
  state.gold[state.me] -= TRIBE_PEACE_PRICE;
  return null;
}

function negotiatePeace(country: NationId): string | null {
  const isWinning = nationPower(country) > nationPower(state.me) * 1.3;
  const isTooEarly = warDuration(country) < COUNTRY_WAR_ROUNDS;
  return isWinning || isTooEarly ? `${NATIONS[country].name} відмовляється` : null;
}

registerActions({
  sendGift(data) {
    const nation = data.nation as NationId;
    state.gold[state.me] -= GIFT;
    if (isHuman(nation)) {
      state.gold[nation] += GIFT;
      notify(nation, `${NATIONS[state.me].name} передала вам ${GIFT} золота`);
      showMessage('Золото передано');
    } else {
      changeAttitude(nation, state.me, 5, 'Подарунок');
    }
    refreshScreen();
  },
  declareWar(data) {
    declareWar(state.me, data.nation as NationId);
    refreshMap();
    refreshScreen();
  },
  askForPeace: (data) => askForPeace(data.nation as NationId),
  acceptPeace() {
    makePeace(state.peaceOffer!, state.me);
    state.peaceOffer = null;
    state.log = [];
    saveProgress();
    closeScreen();
    refreshMap();
    showMessage('Мир укладено');
  },
});
