/** Екран колонії: поля, майстерні, будівництво, склад і військо. */
import {
  autoAssign,
  colonyOutput,
  idleCitizens,
  isFieldFree,
  leaveColony,
  MAX_POPULATION,
  stockOf,
  trainTroop,
  WEAPONS_NEEDED,
} from '../../game/economy';
import { neighbours } from '../../game/grid';
import { BUILDING_IDS, BUILDINGS, COUNTRIES, GOODS, TERRAINS, UNITS } from '../../game/plot';
import { coloniesOf, isCoast, state, terrain } from '../../game/state';
import type { BuildingId, Colony, GoodId, Tile } from '../../game/types';
import { tileCenter } from '../../render/coords';
import { registerActions } from '../actions';
import { button, buttonRow, listRow, showMessage, signed } from '../dom';
import { goodIcon } from '../icons';
import { refreshMap } from '../mapView';
import { refreshScreen } from './index';
import { closeButton, colored, columns, screenHeader } from './layout';

const FOOD_FOR_GROWTH = 20;
type TroopKind = keyof typeof WEAPONS_NEEDED;

export function colonyScreen(requestedIndex?: number): string {
  const own = coloniesOf(state.me);
  const requested = requestedIndex === undefined ? undefined : state.colonies[requestedIndex];
  const colony = requested?.nation === state.me ? requested : own[0];
  if (!colony) {
    return `${screenHeader('Колоній ще немає', closeButton())}
      <p class="large">Висадіть колоніста на берег і натисніть «Заснувати колонію».</p>`;
  }
  const next = own[(own.indexOf(colony) + 1) % own.length];
  const nextButton = button('openColony', 'Інша колонія', { data: { index: state.colonies.indexOf(next) } });
  return `
    ${screenHeader(colony.name, own.length > 1 ? nextButton : '', closeButton())}
    ${columns(landSection(colony), buildingSection(colony), supplySection(colony))}`;
}

const indexOf = (colony: Colony) => state.colonies.indexOf(colony);

/* ---------- Землі ---------- */

const HEX_SCALE = 58;
const HEX_RADIUS = 55;

function landSection(colony: Colony): string {
  const index = indexOf(colony);
  const idle = idleCitizens(colony);
  const hexes = [colony.tile, ...neighbours(colony.tile)].map((tile) => fieldHex(colony, tile));
  return `
    <h3>Землі навколо</h3>
    <svg id="fields" viewBox="30 20 310 300">${hexes.join('')}</svg>
    <p class="dim">
      Клацніть по клітинці, щоб змінити роботу.
      Вільних мешканців: <b class="${idle ? 'good' : ''}">${idle}</b> із ${colony.population}.
    </p>
    ${buttonRow(
      button('autoAssign', 'Розставити самостійно', { data: { index } }),
      button('leaveColony', 'Вивести колоніста', { data: { index }, disabled: colony.population < 2 }),
    )}`;
}

function fieldHex(colony: Colony, tile: Tile): string {
  const [colonyX, colonyZ] = tileCenter(colony.tile);
  const [tileX, tileZ] = tileCenter(tile);
  const x = 185 + (tileX - colonyX) * HEX_SCALE;
  const y = 170 + (tileZ - colonyZ) * HEX_SCALE;
  const corners = Array.from({ length: 6 }, (_, i) => {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    return `${(x + Math.cos(angle) * HEX_RADIUS).toFixed(1)},${(y + Math.sin(angle) * HEX_RADIUS).toFixed(1)}`;
  }).join(' ');
  const text = (dy: number, content: string, attributes = '') =>
    `<text x="${x}" y="${y + dy}" ${attributes}>${content}</text>`;

  if (tile === colony.tile) {
    const white = 'style="fill: #fff"';
    return `
      <g>
        <polygon points="${corners}" fill="${COUNTRIES[colony.nation].color}"/>
        ${text(-3, 'Колонія', white)}${text(15, '+3 їжі', white)}
      </g>`;
  }

  const { name, color, yields } = TERRAINS[terrain[tile]];
  const good = colony.fields[tile];
  const isTaken = !good && !isFieldFree(colony, tile);
  let work = '';
  if (good) {
    const amount = (yields[good] ?? 0) * (colony.specialists[good] ? 2 : 1);
    work = `${goodIcon(good, `x="${x - 12}" y="${y - 8}" width="24" height="24"`)}${text(32, `+${amount}`)}`;
  }
  return `
    <g data-action="changeField" data-index="${indexOf(colony)}" data-tile="${tile}" role="button" tabindex="0"
      ${isTaken ? 'opacity="0.45"' : ''}>
      <polygon points="${corners}" fill="${color}" stroke="${good ? '#14272b' : 'none'}" stroke-width="3"/>
      ${text(good ? -12 : 4, name)}
      ${isTaken ? text(20, 'зайнято') : ''}
      ${work}
    </g>`;
}

/* ---------- Будівлі ---------- */

function buildingSection(colony: Colony): string {
  const index = indexOf(colony);
  const workshops = colony.buildings.filter((id) => BUILDINGS[id].input);
  const others = colony.buildings
    .filter((id) => !BUILDINGS[id].input)
    .map((id) => BUILDINGS[id].name.toLowerCase());
  const available = BUILDING_IDS.filter(
    (id) =>
      !colony.buildings.includes(id) && id !== colony.construction && (id !== 'dock' || isCoast(colony.tile)),
  );
  const options = available.map((building) => {
    const { name, materialsCost, toolsCost } = BUILDINGS[building];
    const cost = `${materialsCost}${toolsCost ? `+${toolsCost}` : ''}`;
    return button('startConstruction', `${name} <small>${cost}</small>`, { data: { index, building } });
  });
  return `
    <h3>Будівлі</h3>
    ${workshops.map((id) => workshopRow(colony, id)).join('')}
    <p class="dim">Також є: ${others.join(', ') || 'поки нічого'}.</p>
    <h3>Будівництво</h3>
    <p class="tight">${constructionText(colony)}</p>
    ${buttonRow(...options)}`;
}

function workshopRow(colony: Colony, building: BuildingId): string {
  const { name, input, output } = BUILDINGS[building];
  const workers = colony.workshops[building] ?? 0;
  const changeButton = (change: 1 | -1, disabled: boolean) =>
    button('changeWorkers', change > 0 ? '+' : '−', {
      data: { index: indexOf(colony), building, change },
      label: change > 0 ? 'Додати працівника' : 'Забрати працівника',
      disabled,
    });
  return listRow(
    `<span>${goodIcon(output!)} ${name}<br><small class="dim">${GOODS[input!].name} → ${GOODS[output!].name}</small></span>`,
    changeButton(-1, workers === 0),
    `<b>${workers}</b>`,
    changeButton(1, idleCitizens(colony) === 0),
  );
}

function constructionText(colony: Colony): string {
  if (!colony.construction) return 'Нічого не будується. Оберіть будівлю:';
  const { name, materialsCost, toolsCost } = BUILDINGS[colony.construction];
  const progress = (good: GoodId, cost: number) =>
    `${GOODS[good].name.toLowerCase()} ${Math.min(stockOf(colony, good), cost)} із ${cost}`;
  const parts = [progress('materials', materialsCost)];
  if (toolsCost) parts.push(progress('tools', toolsCost));
  return `${name}: ${parts.join(', ')}`;
}

/* ---------- Склад і військо ---------- */

function supplySection(colony: Colony): string {
  const { goods, food } = colonyOutput(colony);
  const stored = (Object.keys(colony.stock) as GoodId[]).filter((good) => colony.stock[good]);
  const shown = [...new Set([...stored, ...(Object.keys(goods) as GoodId[])])];
  const stock = shown.map((good) => {
    const change = goods[good] ?? 0;
    return `
      <div>
        ${goodIcon(good)}
        <span>${GOODS[good].name}<br><b>${Math.round(stockOf(colony, good))}</b>
          ${change ? colored(signed(change), change < 0) : ''}</span>
      </div>`;
  });
  return `
    <h3>Їжа та зростання</h3>
    ${growthText(colony, food)}
    <h3>Склад</h3>
    <div class="goods">${stock.join('') || '<span class="dim">Порожньо</span>'}</div>
    <h3 class="spaced">Військо</h3>
    <p class="dim tight">Зброї: ${stockOf(colony, 'weapons')}. Солдат і драгун забирають одного мешканця.</p>
    ${buttonRow(...(Object.keys(WEAPONS_NEEDED) as TroopKind[]).map((kind) => troopButton(colony, kind)))}`;
}

function growthText(colony: Colony, food: number): string {
  const change = colored(`${food < 0 ? '−' : '+'}${Math.abs(food)} за раунд`, food < 0);
  if (colony.population >= MAX_POPULATION) {
    return `
      <p class="tight">Колонія повна: ${colony.population} із ${MAX_POPULATION}. Їжа: ${change}.<br>
        <span class="dim">Щоб вона знову росла, виведіть колоніста або озбройте солдата.</span></p>`;
  }
  return `
    <span>${colony.food} із ${FOOD_FOR_GROWTH} до нового колоніста, ${change}</span>
    <div class="progress"><i style="width: ${Math.min(100, (colony.food / FOOD_FOR_GROWTH) * 100)}%"></i></div>`;
}

function troopButton(colony: Colony, kind: TroopKind): string {
  const hasWeapons = stockOf(colony, 'weapons') >= WEAPONS_NEEDED[kind];
  const hasPeople = kind === 'cannon' || colony.population > 1;
  return button('trainTroop', `${UNITS[kind].name}, ${WEAPONS_NEEDED[kind]}`, {
    data: { index: indexOf(colony), kind },
    primary: kind === 'soldier',
    disabled: !hasWeapons || !hasPeople,
  });
}

/* ---------- Дії ---------- */

const colonyFrom = ({ index }: DOMStringMap) => state.colonies[Number(index)];

registerActions({
  /** Клацання перебирає роботи на клітинці по колу: нічого → перший товар → … → нічого. */
  changeField(data) {
    const colony = colonyFrom(data);
    const tile = Number(data.tile);
    const current = colony.fields[tile];
    const options = Object.keys(TERRAINS[terrain[tile]].yields) as GoodId[];
    if (!current && !isFieldFree(colony, tile)) {
      showMessage('Клітинку вже зайнято');
      return;
    }
    if (!current && !idleCitizens(colony)) {
      showMessage('Немає вільних мешканців');
      return;
    }
    const next = options[current ? options.indexOf(current) + 1 : 0];
    if (next) colony.fields[tile] = next;
    else delete colony.fields[tile];
    refreshScreen();
  },
  changeWorkers(data) {
    const { workshops } = colonyFrom(data);
    const building = data.building as BuildingId;
    workshops[building] = Math.max(0, (workshops[building] ?? 0) + Number(data.change));
    refreshScreen();
  },
  startConstruction(data) {
    colonyFrom(data).construction = data.building as BuildingId;
    refreshScreen();
  },
  autoAssign(data) {
    autoAssign(colonyFrom(data));
    refreshScreen();
  },
  leaveColony(data) {
    leaveColony(colonyFrom(data));
    showMessage('Колоніст вийшов із колонії. Рухатиметься наступного ходу');
    refreshMap();
    refreshScreen();
  },
  trainTroop(data) {
    const kind = data.kind as TroopKind;
    if (trainTroop(colonyFrom(data), kind)) showMessage(`${UNITS[kind].name} готовий`);
    refreshMap();
    refreshScreen();
  },
});
