/** Висадка людей з корабля: гравець обирає клітинку й кого висадити. */
import { neighbours, rowOf } from '../game/grid';
import { canEnter } from '../game/movement';
import { isPerson, TERRAINS, UNITS } from '../game/plot';
import { canFoundColony, siteScore } from '../game/setup';
import { addUnit, colonyAt, state, terrain } from '../game/state';
import type { CargoItem, Tile, Unit, UnitKind } from '../game/types';
import { isMyTurn } from '../online/room';
import { world } from '../render/world';
import { registerActions } from './actions';
import { app, selectedUnit } from './app';
import { button, element, showMessage } from './dom';
import { landingMark } from './labels';
import { refreshMap, updateMarks } from './mapView';
import { updateHud } from './hud';
import { updateUnitPanel } from './unitPanel';

/** `passenger` – номер у списку людей на борту або null, якщо висаджуємо всіх. */
let landing: { shipId: number; passenger: number | null } | null = null;

export const passengersOf = (ship: Unit): CargoItem[] =>
  (ship.cargo ?? []).filter(([item]) => isPerson(item));

/** Клітинки берега, з півночі на південь. */
export const landingTiles = (ship: Unit): Tile[] =>
  neighbours(ship.tile)
    .filter((tile) => canEnter({ kind: 'soldier', nation: state.me }, tile))
    .sort((a, b) => rowOf(a) - rowOf(b) || a - b);

export function isLandingActive(): boolean {
  const ship = selectedUnit();
  if (!landing || !ship || ship.id !== landing.shipId || ship.voyage) return false;
  return !app.isBusy && isMyTurn() && landingTiles(ship).length > 0;
}

const canSettle = (tile: Tile) => canFoundColony(tile, state.me);
const bestForColony = (tiles: Tile[]): Tile | undefined =>
  tiles.filter(canSettle).sort((a, b) => siteScore(b) - siteScore(a))[0];

export function startLanding() {
  const ship = selectedUnit()!;
  if (colonyAt(ship.tile)) {
    landing = null;
    landAt(ship.tile);
    return;
  }
  const tiles = landingTiles(ship);
  if (!tiles.length) {
    showMessage('Підпливіть до берега');
    return;
  }
  landing = { shipId: ship.id, passenger: null };
  if (tiles.length === 1) {
    landAt(tiles[0]);
    return;
  }
  // зсуваємо карту, щоб панель не закривала берег
  world.lookAt(ship.tile);
  if (innerWidth < 700) world.view.z += world.view.distance * 0.13;
  else if (innerWidth < 1300) world.view.x -= world.view.distance * 0.12;
  updateMarks();
  updateUnitPanel();
}

export function cancelLanding() {
  landing = null;
  updateMarks();
  updateUnitPanel();
}

export const isLandingStarted = () => landing !== null;

/** Повертає true, якщо клітинка годиться й людей висаджено. */
export function tryLandAt(tile: Tile): boolean {
  if (!landingTiles(selectedUnit()!).includes(tile)) return false;
  landAt(tile);
  return true;
}

function landAt(tile: Tile) {
  const ship = selectedUnit()!;
  const passengers = passengersOf(ship);
  const chosen = landing?.passenger;
  const leaving = chosen == null ? passengers : [passengers[chosen]];
  for (const passenger of leaving) {
    addUnit(passenger[0] as UnitKind, state.me, tile, { moves: 0 });
    ship.cargo!.splice(ship.cargo!.indexOf(passenger), 1);
  }
  landing = passengersOf(ship).length ? { shipId: ship.id, passenger: null } : null;
  showMessage(
    landing
      ? 'Висаджено. Оберіть місце для решти або натисніть «Готово»'
      : 'Люди на березі. Рухатимуться наступного ходу',
  );
  refreshMap();
  updateUnitPanel();
  updateHud();
}

/* ---------- Вигляд ---------- */

const numberOf = (index: number, isBest: boolean) => `${index + 1}${isBest ? ' ★' : ''}`;

export function showLandingMarks() {
  const ship = selectedUnit()!;
  const tiles = landingTiles(ship);
  const best = bestForColony(tiles);
  world.terrain.mark(tiles, [], ship.tile);
  const marks = tiles.map((tile, i) =>
    landingMark(
      tile,
      numberOf(i, tile === best),
      tile === best ? 'best' : canSettle(tile) ? '' : 'unsuitable',
    ),
  );
  element('labels').insertAdjacentHTML('beforeend', marks.join(''));
  world.redraw();
}

export function landingPanel(): string {
  const ship = selectedUnit()!;
  const tiles = landingTiles(ship);
  const best = bestForColony(tiles);
  const passengers = passengersOf(ship).map(([item]) => UNITS[item as UnitKind].name);

  const hints = ['Натисніть клітинку на карті або її номер.'];
  if (best !== undefined) hints.push('★ найкраще місце для колонії.');
  if (!tiles.every(canSettle)) hints.push('На сірих колонію не заснувати.');

  const choices = [
    button('choosePassenger', 'Усіх', { pressed: landing?.passenger === null }),
    ...passengers.map((name, i) =>
      button('choosePassenger', name, { data: { index: i }, pressed: landing?.passenger === i }),
    ),
  ];
  const tileButtons = tiles.map((tile, i) =>
    button('landAt', numberOf(i, tile === best), {
      data: { tile },
      primary: tile === best,
      className: canSettle(tile) ? '' : 'unsuitable',
      label: `${i + 1}, ${TERRAINS[terrain[tile]].name}`,
    }),
  );
  return `
    <h2>Куди висадити?</h2>
    <p>${hints.join(' ')}</p>
    ${passengers.length > 1 ? `<div class="row passengers">${choices.join('')}</div>` : ''}
    <div class="row landing-tiles">${tileButtons.join('')}${button('cancelLanding', 'Готово')}</div>`;
}

registerActions({
  startLanding,
  cancelLanding,
  landAt: ({ tile }) => {
    if (isLandingActive()) tryLandAt(Number(tile));
  },
  choosePassenger: ({ index }) => {
    landing!.passenger = index === undefined ? null : Number(index);
    updateUnitPanel();
  },
});
