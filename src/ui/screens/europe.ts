/** Екран Європи: продаж товарів, найм людей, кораблі в дорозі. */
import {
  CARGO_SLOTS,
  goodPrice,
  hireCost,
  saleValue,
  sellGoods,
  taxRate,
  usedCargoSlots,
} from '../../game/economy';
import { COUNTRIES, GOOD_IDS, GOODS, HIRE_PRICES, isGood, UNITS } from '../../game/plot';
import { addUnit, isNaval, state } from '../../game/state';
import type { CargoItem, GoodId, Unit, UnitKind } from '../../game/types';
import { registerActions } from '../actions';
import { ownGold, ownUnits } from '../app';
import { button, listRow, showMessage } from '../dom';
import { goodIcon } from '../icons';
import { refreshScreen } from './index';
import { closeButton, columns, screenHeader } from './layout';
import { portPicture } from './portPicture';

const VOYAGE_HOME = 2;

const shipsInPort = () => ownUnits().filter((unit) => unit.voyage === 'port');
const traderInPort = () => shipsInPort().find((ship) => ship.kind === 'trader');
const isForbidden = (good: GoodId) => state.embargo[state.me].includes(good);

export function europeScreen(): string {
  const summary = `
    <span class="dim">Золото <b class="ink">${ownGold()}</b>, податок <b class="bad">${taxRate()}%</b></span>`;
  return `
    ${screenHeader('Європа', summary, closeButton())}
    ${portPicture(shipsInPort().length, COUNTRIES[state.me].color)}
    ${columns(shipSection(), priceSection(), hireSection())}`;
}

function shipSection(): string {
  const trader = traderInPort();
  const atSea = ownUnits().flatMap((unit) => {
    if (!unit.voyage || unit.voyage === 'port') return [];
    const direction = unit.voyage.to === 'europe' ? 'пливе до Європи' : 'пливе додому';
    return listRow(
      `<span>${UNITS[unit.kind].name} ${direction}</span>`,
      `<b>раундів: ${unit.voyage.turns}</b>`,
    );
  });
  return `
    <h3>Кораблі</h3>
    ${
      trader
        ? traderCargo(trader)
        : '<p class="dim">У порту немає кораблів. Оберіть торговий корабель на карті та натисніть «До Європи».</p>'
    }
    ${atSea.join('')}`;
}

const traderCargo = (trader: Unit) => `
  <p class="tight">У порту торговий корабель, місць зайнято ${usedCargoSlots(trader)} із ${CARGO_SLOTS}</p>
  ${(trader.cargo ?? []).map(cargoRow).join('') || '<p class="dim">Трюм порожній.</p>'}
  <p>${button('sailHome', 'Відплисти додому, 2 раунди')}</p>`;

function cargoRow([item, amount]: CargoItem, slot: number): string {
  if (!isGood(item)) return listRow(`<span>${UNITS[item].name} на борту</span>`);
  const title = `${goodIcon(item)} ${GOODS[item].name} ${amount}`;
  if (isForbidden(item)) {
    return listRow(`<span>${title}<br><small class="bad">Король заборонив цей товар</small></span>`);
  }
  const value = saleValue(item, amount);
  const income = Math.round(value * (1 - taxRate() / 100));
  return listRow(
    `<span>${title}<br><small class="dim">${value} мінус податок ${value - income}</small></span>`,
    button('sellCargo', `Продати за ${income}`, { data: { slot }, primary: true }),
  );
}

function priceSection(): string {
  const rows = GOOD_IDS.filter((good) => GOODS[good].price).map((good) => {
    const { name, price: basePrice } = GOODS[good];
    const price = goodPrice(good);
    const hasFallen = price < basePrice;
    const note = isForbidden(good) ? 'заборона' : hasFallen ? `було ${basePrice}` : 'базова';
    return listRow(
      `<span>${goodIcon(good)} ${name}</span>`,
      `<b>${price}</b>`,
      `<span class="price-note ${isForbidden(good) || hasFallen ? 'bad' : 'dim'}">${note}</span>`,
    );
  });
  return `<h3>Ціни на ринку</h3>${rows.join('')}`;
}

function hireSection(): string {
  const trader = traderInPort();
  const hasRoom = !!trader && usedCargoSlots(trader) < CARGO_SLOTS;
  const rows = HIRE_PRICES.map(([kind]) => {
    const cost = hireCost(kind, state.me);
    const canArrive = UNITS[kind].naval ? shipsInPort().length > 0 : hasRoom;
    return listRow(
      `<span>${UNITS[kind].name}</span>`,
      button('hireUnit', `${cost} золота`, { data: { kind }, disabled: ownGold() < cost || !canArrive }),
    );
  });
  return `
    <h3>Найм і купівля</h3>
    ${rows.join('')}
    <p class="dim">Люди сідають на корабель у порту. Кожен найм здорожчує наступний на 10%.</p>`;
}

registerActions({
  sellCargo({ slot }) {
    const cargo = traderInPort()!.cargo!;
    const [good, amount] = cargo[Number(slot)];
    sellGoods(state.me, good as GoodId, amount);
    cargo.splice(Number(slot), 1);
    refreshScreen();
  },
  hireUnit(data) {
    const kind = data.kind as UnitKind;
    const cost = hireCost(kind, state.me);
    if (ownGold() < cost) return;
    const hired = state.hired[state.me];
    state.gold[state.me] -= cost;
    hired[kind] = (hired[kind] ?? 0) + 1;
    if (UNITS[kind].naval) {
      const { tile } = shipsInPort()[0];
      addUnit(kind, state.me, tile, { voyage: { to: 'home', turns: VOYAGE_HOME }, cargo: [] });
      showMessage('Корабель відплив до ваших берегів');
    } else {
      const ship = traderInPort() ?? shipsInPort().find(isNaval)!;
      (ship.cargo ??= []).push([kind, 1]);
    }
    refreshScreen();
  },
  sailHome() {
    traderInPort()!.voyage = { to: 'home', turns: VOYAGE_HOME };
    refreshScreen();
  },
});
