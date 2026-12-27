/** Вибір юнітів, рух, атака та кінець ходу. */
import { observeAi, playAllAi } from '../game/ai';
import { attack } from '../game/combat';
import { atWar } from '../game/diplomacy';
import { attackTargets, moveUnit } from '../game/movement';
import { COUNTRIES, NATIONS, UNITS } from '../game/plot';
import { startNextRound } from '../game/round';
import { colonyAt, isNaval, isWater, state, unitsAt, villageAt } from '../game/state';
import type { Tile, Unit, UnitKind } from '../game/types';
import { isMyTurn, room, showWhoseTurn } from '../online/room';
import { endOnlineTurn } from '../online/turns';
import { world } from '../render/world';
import { registerActions } from './actions';
import { app, selectedUnit, unitsAwaitingOrders } from './app';
import { hideMessage, prefersReducedMotion, showMessage, wait } from './dom';
import { updateHud } from './hud';
import {
  cancelLanding,
  isLandingActive,
  landingTiles,
  passengersOf,
  startLanding,
  tryLandAt,
} from './landing';
import { animateMove, drawModels, isUnitShown, reachable, refreshMap, updateMarks } from './mapView';
import { updateMinimap } from './minimap';
import { openScreen } from './screens';
import { storeGame } from './storage';
import { updateUnitPanel } from './unitPanel';

/* ---------- Вибір ---------- */

export function selectUnit(id: number | null, moveCamera = false) {
  app.selectedUnitId = id;
  const unit = selectedUnit();
  if (unit && moveCamera) {
    world.lookAt(unit.tile);
    updateMinimap();
  }
  drawModels();
  updateUnitPanel();
  updateHud();
}

export function selectNextUnit() {
  const waiting = unitsAwaitingOrders();
  if (!waiting.length) {
    showMessage('Усі юніти мають накази. Можна завершувати хід');
    return;
  }
  const current = waiting.findIndex((unit) => unit.id === app.selectedUnitId);
  selectUnit(waiting[(current + 1) % waiting.length].id, true);
}

/** Ліва кнопка миші або дотик. */
export function clickTile(tile: Tile | null) {
  if (tile === null || !state.explored[state.me][tile]) return;
  if (isLandingActive()) {
    if (tryLandAt(tile)) return;
    cancelLanding();
  }
  const units = unitsAt(tile).filter((unit) => unit.nation === state.me || app.visibleTiles.has(tile));
  const own = units.filter((unit) => unit.nation === state.me);
  const colony = colonyAt(tile);

  if (own.length) {
    const current = own.findIndex((unit) => unit.id === app.selectedUnitId);
    const isSecondClick = colony && current >= 0 && own.length === 1;
    if (isSecondClick) openScreen('colony', state.colonies.indexOf(colony));
    else selectUnit(own[(current + 1) % own.length].id);
    return;
  }
  if (colony?.nation === state.me) {
    openScreen('colony', state.colonies.indexOf(colony));
    return;
  }
  const unit = selectedUnit();
  const canOrder = unit && (reachable.has(tile) || attackTargets(unit).includes(tile));
  if (app.isTouch && canOrder) void orderTo(tile);
  else if (colony || villageAt(tile)) openScreen('diplomacy');
  else selectUnit(units[0]?.id ?? null);
}

/* ---------- Накази ---------- */

/** Права кнопка миші: рух, атака або висадка. */
export async function orderTo(tile: Tile | null) {
  const unit = selectedUnit();
  if (!unit || unit.nation !== state.me || app.isBusy || tile === null) return;
  if (!isMyTurn()) {
    showWhoseTurn();
    return;
  }
  if (isLandingActive()) {
    if (tryLandAt(tile)) return;
    cancelLanding();
  }
  const targets = attackTargets(unit);
  if (targets.includes(tile)) {
    attackTile(unit, tile);
    return;
  }
  const isNearShoreWithPeople =
    isNaval(unit) &&
    passengersOf(unit).length > 0 &&
    !colonyAt(unit.tile) &&
    landingTiles(unit).includes(tile);
  if (isNearShoreWithPeople) startLanding();
  else if (reachable.has(tile) && tile !== unit.tile) await moveTo(unit, tile);
  else showMessage(whyCannotGo(unit, tile));
}

function whyCannotGo(unit: Unit, tile: Tile): string {
  const owner =
    unitsAt(tile).find((other) => other.nation !== state.me)?.nation ??
    colonyAt(tile)?.nation ??
    villageAt(tile)?.nation;
  if (owner && owner !== state.me && !atWar(state.me, owner)) {
    return `${NATIONS[owner].name}: зараз мир. Війну оголошують на екрані дипломатії`;
  }
  if (!unit.moves) return 'У юніта не лишилося руху';
  if (isNaval(unit) && !isWater(tile))
    return 'Корабель не йде на суходіл. Натисніть «Висадити людей» біля берега';
  return 'Сюди цього ходу не дійти';
}

async function moveTo(unit: Unit, tile: Tile) {
  const { movesLeft } = reachable.get(tile)!;
  const path = [tile];
  for (let step = reachable.get(tile)!; step.previous !== null; step = reachable.get(step.previous)!) {
    path.unshift(step.previous);
  }
  app.isBusy = true;
  world.terrain.mark([], [], null);
  await animateMove(unit, path);
  moveUnit(unit, tile, movesLeft);
  app.isBusy = false;

  const newsBefore = state.log.length;
  refreshMap();
  const news = state.log.slice(newsBefore);
  if (news.length) showMessage(news.join('. '));
  updateUnitPanel();
  updateHud();
}

function attackTile(unit: Unit, tile: Tile) {
  const result = attack(unit, tile);
  const kindNames = (kinds: UnitKind[]) => kinds.map((kind) => UNITS[kind].name.toLowerCase()).join(', ');
  let message = 'Готово';
  if (!result.won) {
    app.selectedUnitId = null;
    message = `${UNITS[unit.kind].name} загинув. Шанс був ${Math.round(result.chance * 100)}%`;
  } else if (result.capturedColony) {
    message = `Колонію ${result.capturedColony} захоплено! Здобич: ${result.gold} золота`;
  } else if (result.destroyedVillage) {
    message = `Поселення взято. Здобич: ${result.gold} золота`;
  } else {
    const parts: string[] = [];
    if (result.defenderKind) {
      parts.push(`Перемога! ${UNITS[result.defenderKind].name} ${NATIONS[result.enemy].genitive} знищений.`);
    }
    if (result.capturedUnits?.length) parts.push(`Захоплено: ${kindNames(result.capturedUnits)}.`);
    message = parts.join(' ') || message;
  }
  showMessage(message, result.capturedColony ? 3500 : 2500);
  refreshMap();
  updateUnitPanel();
  updateHud();
  if (state.outcome && !state.outcomeSeen) openScreen('outcome');
}

/* ---------- Кінець ходу ---------- */

/** Показує рухи суперників, які гравець може бачити. */
export function showAiMoves() {
  observeAi({
    async onMove(unit, path) {
      const startsInSight = app.visibleTiles.has(path[0]);
      const crossesSight = path.some((tile) => app.visibleTiles.has(tile)) && isUnitShown(unit);
      if (startsInSight || crossesSight) await animateMove(unit, path, 170);
    },
    async onAttack(unit, result) {
      if (result.enemy !== state.me && !app.visibleTiles.has(result.tile)) return;
      showMessage(`${NATIONS[unit.nation].name} атакує: ${result.won ? 'успішно' : 'атаку відбито'}`, 1300);
      drawModels();
      if (!prefersReducedMotion) await wait(700);
    },
  });
}

export async function runAiTurns() {
  showAiMoves();
  await playAllAi(async (who) => {
    showMessage(who === 'tribes' ? 'Ходять племена' : `Хід ${COUNTRIES[who].genitive}`, 1100);
    drawModels();
    await wait(prefersReducedMotion ? 0 : 180);
  });
  hideMessage();
}

export async function endTurn() {
  if (app.isBusy || app.isMenuOpen || !isMyTurn()) return;
  app.isBusy = true;
  app.selectedUnitId = null;
  updateMarks();
  updateUnitPanel();
  updateHud();
  state.log = [];
  state.peaceOffer = null;
  if (room) {
    await endOnlineTurn();
    return;
  }
  await runAiTurns();
  startNextRound();
  app.isBusy = false;
  storeGame();
  refreshMap();
  updateHud();
  updateUnitPanel();
  openScreen(state.outcome && !state.outcomeSeen ? 'outcome' : 'report');
}

registerActions({ endTurn: () => void endTurn() });
