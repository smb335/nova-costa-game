/** Екрани поверх карти. */
import { saveProgress } from '../../online/draft';
import { room } from '../../online/room';
import { world } from '../../render/world';
import { registerActions } from '../actions';
import { element } from '../dom';
import { updateHud } from '../hud';
import { hideTooltip } from '../tooltip';
import { updateUnitPanel } from '../unitPanel';
import { state } from '../../game/state';
import { colonyScreen } from './colony';
import { diplomacyScreen } from './diplomacy';
import { europeScreen } from './europe';
import { helpScreen } from './help';
import { landPurchaseScreen, outcomeScreen } from './notices';
import { playersScreen } from './players';
import { reportScreen } from './report';
import { settingsScreen } from './settings';

export type ScreenName =
  'colony' | 'diplomacy' | 'europe' | 'help' | 'landPurchase' | 'outcome' | 'players' | 'report' | 'settings';

let current: { name: ScreenName; colonyIndex?: number } | null = null;

export function currentScreen(): ScreenName | null {
  return current?.name ?? null;
}

function render(name: ScreenName, colonyIndex?: number): string {
  switch (name) {
    case 'colony':
      return colonyScreen(colonyIndex);
    case 'diplomacy':
      return diplomacyScreen();
    case 'europe':
      return europeScreen();
    case 'help':
      return helpScreen();
    case 'landPurchase':
      return landPurchaseScreen();
    case 'outcome':
      return outcomeScreen();
    case 'players':
      return playersScreen();
    case 'report':
      return reportScreen();
    case 'settings':
      return settingsScreen();
  }
}

/** `colonyIndex` потрібен лише екрану колонії. Без нього відкриється перша. */
export function openScreen(name: ScreenName, colonyIndex?: number) {
  current = { name, colonyIndex };
  const content = element('screen-content');
  content.innerHTML = render(name, colonyIndex);
  element('screen').classList.add('open');
  hideTooltip();
  content.focus({ preventScroll: true });
  content.scrollTop = 0;
}

/** Перемальовує відкритий екран, не збиваючи прокрутку. */
export function refreshScreen() {
  const content = element('screen-content');
  const { scrollTop } = content;
  openScreen(current!.name, current!.colonyIndex);
  content.scrollTop = scrollTop;
  updateHud();
}

export function closeScreen() {
  if (current?.name === 'outcome') return; // тут треба обрати, що далі
  closeAllScreens();
  updateHud();
  updateUnitPanel();
  world.redraw();
  element('map').focus({ preventScroll: true });
}

export function closeAllScreens() {
  current = null;
  element('screen').classList.remove('open');
}

registerActions(
  {
    closeScreen,
    openHelp: () => openScreen('help'),
    openSettings: () => openScreen('settings'),
    openEurope: () => openScreen('europe'),
    openDiplomacy: () => openScreen('diplomacy'),
    openColony: ({ index }) => openScreen('colony', index === undefined ? undefined : Number(index)),
    /** Після перемоги чи поразки: лишитися на карті. */
    keepWatching() {
      if (room) room.outcomeSeen = true;
      else state.outcomeSeen = true;
      saveProgress();
      closeAllScreens();
      updateHud();
    },
  },
  { whileWaiting: true },
);
