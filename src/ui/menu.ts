/** Головне меню та інші екрани до початку гри. */
import { COUNTRIES, COUNTRY_IDS } from '../game/plot';
import type { CountryId } from '../game/types';
import { newGame } from '../game/setup';
import { setState, state } from '../game/state';
import { saveDraft } from '../online/draft';
import { closeRoom, showCodeInAddress } from '../online/room';
import { updateTabTitle } from '../online/turns';
import { registerActions } from './actions';
import { app } from './app';
import { button, element } from './dom';
import { closeAllScreens, openScreen } from './screens';
import { startSession } from './session';
import { loadSavedGame, storeGame } from './storage';

interface MenuContent {
  title: string;
  content?: string;
  footer?: string;
  /** Плитки країн замість звичайного стовпця. */
  isCountryChoice?: boolean;
}

export function showMenu({ title, content = '', footer = '', isCountryChoice = false }: MenuContent) {
  app.isMenuOpen = true;
  element('menu').style.display = '';
  setMenuTitle(title);
  element('menu-content').className = isCountryChoice ? 'countries' : 'form';
  element('menu-content').innerHTML = content;
  element('menu-footer').innerHTML = footer;
}

export function setMenuTitle(title: string) {
  element('menu-title').textContent = title;
}

export function showMainMenu() {
  app.isBusy = false;
  const saved = loadSavedGame();
  const canContinue = saved && !saved.outcome;
  const countries = COUNTRY_IDS.map((id) => {
    const { name, color, bonus } = COUNTRIES[id];
    const isChosen = id === app.chosenCountry;
    return `
      <button data-action="chooseCountry" data-country="${id}" aria-pressed="${isChosen}" style="--color: ${color}">
        <i></i><b>${name}</b><span>${bonus}</span>
      </button>`;
  });
  const continueButton = canContinue
    ? button('continueGame', `Продовжити: ${COUNTRIES[saved.me].name}, раунд ${saved.turn}`, {
        primary: true,
      })
    : '';
  showMenu({
    title: 'Оберіть країну, яку поведете на новий континент',
    content: countries.join(''),
    footer:
      continueButton +
      button('newGame', 'Нова партія', { primary: !canContinue }) +
      button('openFriends', 'Грати з друзями'),
    isCountryChoice: true,
  });
}

/** Виходить із партії. Місце в грі з друзями лишається за гравцем. */
export function openMainMenu() {
  saveDraft();
  closeRoom();
  updateTabTitle();
  showCodeInAddress(null);
  closeAllScreens();
  showMainMenu();
}

async function startNewGame() {
  const seed = Math.floor(Math.random() * 1e6);
  const isReady = await startSession(() => newGame({ me: app.chosenCountry, seed }));
  if (!isReady) return;
  storeGame();
  openScreen('report');
}

async function continueGame() {
  const isReady = await startSession(() => setState(loadSavedGame()!));
  if (isReady && state.outcome && !state.outcomeSeen) openScreen('outcome');
}

registerActions({
  chooseCountry({ country }) {
    app.chosenCountry = country as CountryId;
    showMainMenu();
  },
  newGame: () => void startNewGame(),
  continueGame: () => void continueGame(),
});
registerActions({ openMenu: openMainMenu }, { whileWaiting: true });
