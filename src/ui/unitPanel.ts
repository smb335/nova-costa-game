/** Панель вибраного юніта та його накази. */
import { atWar, attitude } from '../game/diplomacy';
import {
  CARGO_SLOTS,
  disarmTroop,
  foundColony,
  joinColony,
  loadGoods,
  MAX_POPULATION,
  usedCargoSlots,
  weaponsCarriedBy,
} from '../game/economy';
import { distance, neighbours } from '../game/grid';
import { GOODS, isGood, NATIONS, TERRAINS, TRIBES, UNITS } from '../game/plot';
import { canFoundColony, nearestLandDirection } from '../game/setup';
import { colonyAt, isNaval, removeUnit, state, terrain, unitsAt } from '../game/state';
import type { Unit, Village } from '../game/types';
import { isMyTurn } from '../online/room';
import { registerActions } from './actions';
import { app, ownGold, selectedUnit } from './app';
import { button, buttonRow, element, showMessage } from './dom';
import { updateHud } from './hud';
import { isLandingActive, landingPanel, landingTiles, passengersOf } from './landing';
import { drawModels, refreshMap } from './mapView';
import { selectNextUnit, selectUnit } from './orders';
import { closeAllScreens, openScreen } from './screens';

const TRAINING_ROUNDS = 3;
const TEACHING_PAUSE = 20;
const LAND_PRICE = 50;

const DIRECTIONS = [
  'на сході',
  'на північному сході',
  'на півночі',
  'на північному заході',
  'на заході',
  'на південному заході',
  'на півдні',
  'на південному сході',
];

function landHint(): string {
  const direction = nearestLandDirection(state.me);
  return direction === null ? '' : `Матроси бачили птахів ${DIRECTIONS[direction]}: там має бути суша.`;
}

function cargoText(ship: Unit): string {
  const items = (ship.cargo ?? []).map(([item, amount]) =>
    isGood(item) ? `${GOODS[item].name.toLowerCase()} ${amount}` : UNITS[item].name.toLowerCase(),
  );
  return items.join(', ') || 'порожній';
}

/** Поселення поруч, готове навчити колоніста. */
function findTeacher(unit: Unit): Village | undefined {
  if (unit.kind !== 'colonist' || unit.skill || unit.training || unit.moves <= 0) return undefined;
  return state.villages.find((village) => {
    const lastTaught = village.taught[state.me] ?? -Infinity;
    const isFriendly = !atWar(state.me, village.nation) && attitude(village.nation, state.me) >= 0;
    return (
      neighbours(unit.tile).includes(village.tile) && isFriendly && state.turn - lastTaught >= TEACHING_PAUSE
    );
  });
}

/* ---------- Вигляд ---------- */

export function updateUnitPanel() {
  const panel = element('unit-panel');
  const unit = selectedUnit();
  document.body.classList.toggle('landing', isLandingActive());
  if (!unit || unit.voyage) {
    panel.innerHTML = `
      <h2>Оберіть юніта</h2>
      <p>Клацніть по юніту, колонії або поселенню на карті.</p>
      ${button('nextUnit', 'Наступний юніт')}`;
  } else if (isLandingActive()) {
    panel.innerHTML = landingPanel();
  } else {
    panel.innerHTML = unitDetails(unit);
  }
}

function unitDetails(unit: Unit): string {
  const isMine = unit.nation === state.me;
  const companions = unitsAt(unit.tile).filter((other) => other.nation === unit.nation);
  const hint = isMine && isNaval(unit) ? landHint() : '';
  const stack =
    isMine && companions.length > 1
      ? companions.map((other) =>
          button('selectUnit', UNITS[other.kind].name, { data: { id: other.id }, disabled: other === unit }),
        )
      : [];
  const orders = isMine && !unit.training && isMyTurn() ? orderButtons(unit, companions) : [];
  return `
    <h2>${UNITS[unit.kind].name}${unit.skill ? ', фахівець' : ''}</h2>
    <p>${describe(unit, isMine)}</p>
    ${hint ? `<p class="hint">${hint}</p>` : ''}
    ${stack.length ? `<div class="row stack">${stack.join('')}</div>` : ''}
    ${buttonRow(...orders)}`;
}

function describe(unit: Unit, isMine: boolean): string {
  const { strength, moves } = UNITS[unit.kind];
  const parts = [NATIONS[unit.nation].name, TERRAINS[terrain[unit.tile]].name];
  if (unit.training) {
    parts.push(`Навчається, ще раундів: ${unit.training.turns}`);
  } else {
    parts.push(`Сила ${strength}, здоров'я ${Math.round(unit.hp)}, рух ${unit.moves} із ${moves}`);
  }
  if (unit.skill) parts.push(`Ремесло: ${GOODS[unit.skill].name.toLowerCase()}`);
  if (unit.experience) parts.push(`Досвід ${unit.experience}`);
  if (unit.fortified) parts.push(`Окопаний +${Math.min(25, unit.fortified * 5)}%`);
  if (isMine && isNaval(unit)) parts.push(`Трюм: ${cargoText(unit)}`);
  return parts.join('. ');
}

function orderButtons(unit: Unit, companions: Unit[]): string[] {
  const colony = colonyAt(unit.tile);
  const isInOwnColony = colony?.nation === state.me;
  const orders: string[] = [];

  if (unit.kind === 'colonist') {
    if (canFoundColony(unit.tile, state.me) && unit.moves > 0) {
      orders.push(button('foundColony', 'Заснувати колонію', { primary: true }));
    }
    if (isInOwnColony && colony.population < MAX_POPULATION)
      orders.push(button('joinColony', 'Оселити в колонії'));
    const teacher = findTeacher(unit);
    if (teacher) {
      const skill = GOODS[TRIBES[teacher.nation].teaches].name.toLowerCase();
      orders.push(button('learnSkill', `Навчитися: ${skill}`));
    }
  }

  if (!isNaval(unit)) {
    orders.push(button('fortify', 'Окопатися'));
    const weapons = weaponsCarriedBy(unit);
    if (isInOwnColony && weapons) {
      const isFull = colony.population >= MAX_POPULATION;
      orders.push(button('disarmTroop', `Скласти зброю, +${weapons}`, { disabled: isFull }));
    }
  } else {
    const canLand = passengersOf(unit).length > 0 && (colony || landingTiles(unit).length > 0);
    if (canLand) orders.push(button('startLanding', 'Висадити людей', { primary: true }));
    if (unit.kind === 'trader') {
      if (isInOwnColony) orders.push(button('loadGoods', 'Взяти товари'));
      const hasPeopleAshore = companions.some((other) => !isNaval(other));
      if (isInOwnColony && hasPeopleAshore) orders.push(button('boardPeople', 'Взяти людей'));
      orders.push(button('sailToEurope', 'До Європи'));
    }
  }
  if (isInOwnColony) {
    orders.push(
      button('openColony', 'Відкрити колонію', { data: { index: state.colonies.indexOf(colony) } }),
    );
  }
  orders.push(button('skipUnit', 'Пропустити'), button('nextUnit', 'Наступний'));
  return orders;
}

/* ---------- Накази ---------- */

function refreshAll() {
  refreshMap();
  updateUnitPanel();
  updateHud();
}

function settle(payForLand: boolean) {
  const colony = foundColony(selectedUnit()!, payForLand);
  app.selectedUnitId = null;
  closeAllScreens();
  refreshAll();
  openScreen('colony', state.colonies.indexOf(colony));
}

registerActions({
  foundColony() {
    const { tile } = selectedUnit()!;
    const isTribalLand = state.villages.some((village) => distance(village.tile, tile) <= 2);
    if (isTribalLand && ownGold() >= LAND_PRICE) openScreen('landPurchase');
    else settle(false);
  },
  payForLand: () => settle(true),
  takeLand: () => settle(false),
  joinColony() {
    const colony = joinColony(selectedUnit()!);
    app.selectedUnitId = null;
    refreshAll();
    if (colony) openScreen('colony', state.colonies.indexOf(colony));
  },
  disarmTroop() {
    const troop = selectedUnit()!;
    const { name } = UNITS[troop.kind];
    const colony = disarmTroop(troop);
    if (!colony) return;
    app.selectedUnitId = null;
    refreshAll();
    openScreen('colony', state.colonies.indexOf(colony));
    showMessage(`${name} склав зброю і став мешканцем`);
  },
  learnSkill() {
    const unit = selectedUnit()!;
    const teacher = findTeacher(unit)!;
    teacher.taught[state.me] = state.turn;
    unit.training = { skill: TRIBES[teacher.nation].teaches, turns: TRAINING_ROUNDS };
    unit.moves = 0;
    showMessage(`${NATIONS[teacher.nation].name} навчать колоніста за ${TRAINING_ROUNDS} раунди`);
    updateUnitPanel();
    updateHud();
  },
  fortify() {
    const unit = selectedUnit()!;
    unit.fortified ||= 1;
    unit.moves = 0;
    drawModels();
    selectNextUnit();
    updateHud();
  },
  skipUnit() {
    selectedUnit()!.skipped = true;
    selectNextUnit();
    updateHud();
  },
  loadGoods() {
    const ship = selectedUnit()!;
    loadGoods(ship, colonyAt(ship.tile)!);
    showMessage(`Трюм: ${cargoText(ship)}`);
    updateUnitPanel();
  },
  boardPeople() {
    const ship = selectedUnit()!;
    const cargo = (ship.cargo ??= []);
    const people = unitsAt(ship.tile).filter((unit) => unit.nation === state.me && !isNaval(unit));
    for (const person of people) {
      if (usedCargoSlots(ship) >= CARGO_SLOTS) break;
      cargo.push([person.kind, 1]);
      removeUnit(person);
    }
    refreshMap();
    updateUnitPanel();
    showMessage(`На борту: ${cargoText(ship)}`);
  },
  sailToEurope() {
    selectedUnit()!.voyage = { to: 'europe', turns: 2 };
    app.selectedUnitId = null;
    refreshAll();
    showMessage('Корабель вирушив, прибуде за 2 раунди');
  },
});

registerActions(
  { nextUnit: selectNextUnit, selectUnit: ({ id }) => selectUnit(Number(id)) },
  { whileWaiting: true },
);
