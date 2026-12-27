/** Запуск партії: рельєф, камера, якість графіки. */
import { TILE_COUNT } from '../game/grid';
import { coloniesOf, state, terrain } from '../game/state';
import { room } from '../online/room';
import { tileCenter } from '../render/coords';
import { world } from '../render/world';
import { app, ownUnits, unitsAwaitingOrders } from './app';
import { element, showMessage, wait } from './dom';
import { listenToMap } from './input';
import { updateHud } from './hud';
import { positionLabels } from './labels';
import { forgetModels, refreshMap } from './mapView';
import { setMenuTitle, showMenu } from './menu';
import { currentScreen } from './screens';
import { updateUnitPanel } from './unitPanel';

let isListening = false;

world.attach({
  isHidden: () => !state || app.isMenuOpen,
  isCovered: () => currentScreen() !== null,
  onDrawn: () => positionLabels(),
  onQualityChanged: () => refreshMap(),
  onSlowdown: () => showMessage('Графіку спрощено, щоб гра йшла плавно'),
  onContextLost: () =>
    showMenu({
      title: 'Відеокарта перервала роботу. Оновіть сторінку: партія збережена з початку ходу.',
      footer: '<button class="primary" onclick="location.reload()">Оновити сторінку</button>',
    }),
});

/** `prepare` робить потрібну партію поточною. Повертає false, якщо 3D не запустилося. */
export async function startSession(prepare: () => void): Promise<boolean> {
  showMenu({ title: 'Будуємо рельєф…' });
  await wait(30); // даємо сторінці показати напис
  try {
    prepare();
    app.chosenCountry = state.me;
    forgetModels();
    await world.build(terrain, (progress) => setMenuTitle(`Будуємо рельєф: ${Math.round(progress * 100)}%`));
  } catch (error) {
    console.error(error);
    setMenuTitle(
      'Не вдалося запустити 3D. Увімкніть апаратне прискорення в браузері або відкрийте гру в іншому.',
    );
    return false;
  }

  const firstUnit = unitsAwaitingOrders()[0] ?? ownUnits()[0];
  const isOnMap = firstUnit && !firstUnit.voyage;
  const [x, z] = tileCenter(isOnMap ? firstUnit.tile : (coloniesOf(state.me)[0]?.tile ?? TILE_COUNT >> 1));
  Object.assign(world.view, { x, z, distance: innerWidth < 700 ? 18 : 15, yaw: 0 });
  world.resize();
  if (!isListening) {
    isListening = true;
    listenToMap();
  }

  app.selectedUnitId = isOnMap ? firstUnit.id : null;
  app.isMenuOpen = false;
  refreshMap();
  updateUnitPanel();
  updateHud();
  setMenuTitle('Добираємо якість графіки…');
  await wait(20);
  await world.tuneQuality();
  element('menu').style.display = 'none';
  world.redraw(true);
  document.body.classList.toggle('online', !!room);
  return true;
}
