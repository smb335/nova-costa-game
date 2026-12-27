/** Налаштування: графіка та вихід із партії. */
import { surrender } from '../../game/round';
import { state } from '../../game/state';
import { isMyTurn, room } from '../../online/room';
import { endOnlineTurn } from '../../online/turns';
import { defaultLevel, graphics } from '../../render/graphicsQuality';
import type { QualityLevel } from '../../render/materials';
import { world } from '../../render/world';
import { registerActions } from '../actions';
import { app } from '../app';
import { button, buttonRow, confirmTwice } from '../dom';
import { updateHud } from '../hud';
import { storeGame } from '../storage';
import { openScreen, refreshScreen } from './index';
import { closeButton, columns, screenHeader } from './layout';

const LEVEL_NAMES: Record<QualityLevel, string> = { 2: 'Висока', 1: 'Середня', 0: 'Проста' };
const LEVELS: QualityLevel[] = [2, 1, 0];

export function settingsScreen(): string {
  return `${screenHeader('Налаштування', closeButton())}${columns(graphicsSection(), gameSection())}`;
}

function graphicsSection(): string {
  const { isAuto, level, frameTime, gpuName, isSoftwareRendered } = graphics;
  const levelButtons = LEVELS.map((option) =>
    button('setGraphics', LEVEL_NAMES[option], {
      data: { level: option },
      pressed: !isAuto && level === option,
    }),
  );
  return `
    <h3>Графіка</h3>
    ${buttonRow(button('setGraphics', 'Авто', { data: { level: 'auto' }, pressed: isAuto }), ...levelButtons)}
    <p>«Авто» саме добирає якість під ваш пристрій. Якщо гра гальмує, виберіть «Проста».</p>
    <p class="dim">
      Зараз: ${LEVEL_NAMES[level].toLowerCase()}, кадр ${Math.round(frameTime)} мс.<br>
      Відеокарта: ${gpuName.replace(/[<>&]/g, '')}
    </p>
    ${
      isSoftwareRendered
        ? `<p><b>Браузер малює без відеокарти, тому гра йде повільно.</b>
          Увімкніть апаратне прискорення: налаштування браузера, розділ «Система».</p>`
        : ''
    }`;
}

function gameSection(): string {
  const canSurrender = !state.outcome && isMyTurn();
  const onlineButtons = [button('openPlayers', 'Гравці й запрошення'), button('openHelp', 'Довідка')];
  return `
    <h3>Партія</h3>
    <p>${
      room
        ? 'Партію з друзями збережено в інтернеті. До неї можна повернутися за тим самим посиланням.'
        : 'Гра сама зберігається в цьому браузері після кожного ходу.'
    }</p>
    ${buttonRow(
      ...(room ? onlineButtons : []),
      button('openMenu', 'Головне меню'),
      canSurrender ? button('surrender', 'Здатися') : '',
    )}`;
}

registerActions(
  {
    setGraphics({ level }) {
      graphics.isAuto = level === 'auto';
      world.setQuality(graphics.isAuto ? defaultLevel : (Number(level) as QualityLevel));
      void world.tuneQuality().then(refreshSettings);
      refreshScreen();
    },
  },
  { whileWaiting: true },
);

function refreshSettings() {
  if (document.querySelector('[data-action="setGraphics"]')) refreshScreen();
}

registerActions({
  surrender() {
    if (!confirmTwice('surrender', 'Натисніть ще раз, щоб здатися. Скасувати це не можна')) return;
    surrender(state.me);
    if (room) {
      room.outcomeSeen = false;
      app.isBusy = true;
      updateHud();
      void endOnlineTurn();
    } else {
      storeGame();
      openScreen('outcome');
    }
  },
});
