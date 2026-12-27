/** Підказка біля курсора: клітинка, чужі юніти, шанс перемоги. */
import { attackStrength, bestDefender, defenceStrength, winChance } from '../game/combat';
import { GOODS, NATIONS, TERRAINS, UNITS } from '../game/plot';
import { isWater, state, terrain, unitsAt } from '../game/state';
import type { GoodId, Tile, Unit } from '../game/types';
import { world } from '../render/world';
import { app, selectedUnit } from './app';
import { element } from './dom';

export const hideTooltip = () => (element('tooltip').style.display = 'none');

export function updateTooltip(event: PointerEvent) {
  const tooltip = element('tooltip');
  const tile = world.tileUnder(event.clientX, event.clientY);
  if (tile === null || !state.explored[state.me][tile]) {
    hideTooltip();
    return;
  }
  const strangers = app.visibleTiles.has(tile)
    ? unitsAt(tile).filter((unit) => unit.nation !== state.me)
    : [];
  tooltip.innerHTML = strangers.length ? describeStrangers(strangers, tile) : describeTerrain(tile);
  tooltip.style.display = 'block';
  tooltip.style.left = `${Math.min(innerWidth - tooltip.offsetWidth - 8, event.clientX + 16)}px`;
  tooltip.style.top = `${Math.min(innerHeight - tooltip.offsetHeight - 8, event.clientY + 16)}px`;
}

function describeTerrain(tile: Tile): string {
  const { name, yields, defence } = TERRAINS[terrain[tile]];
  const goods = (Object.entries(yields) as [GoodId, number][])
    .map(([good, amount]) => `${GOODS[good].name.toLowerCase()} ${amount}`)
    .join(', ');
  return `<strong>${name}</strong><br>Дає: ${goods}${defence ? `<br>Захист +${defence * 100}%` : ''}`;
}

function describeStrangers(strangers: Unit[], tile: Tile): string {
  const kinds = [...new Set(strangers.map((unit) => UNITS[unit.kind].name.toLowerCase()))];
  const title = `<strong>${NATIONS[strangers[0].nation].name}: ${kinds.join(', ')}</strong><br>${TERRAINS[terrain[tile]].name}`;
  const unit = selectedUnit();
  if (!unit || !couldAttack(unit, tile)) return title;

  const defender = bestDefender(unit, tile);
  if (!defender) return `${title}<br><b>Без охорони, можна захопити</b>`;
  const chance = Math.round(winChance(unit, defender) * 100);
  const own = attackStrength(unit, tile).toFixed(1);
  const enemy = defenceStrength(defender).toFixed(1);
  return `${title}<br><b>Шанс перемоги ${chance}%</b><br>Сили ${own} проти ${enemy}`;
}

function couldAttack(unit: Unit, tile: Tile): boolean {
  const { strength, civilian, naval } = UNITS[unit.kind];
  const isFighter = strength > 0 && !civilian && unit.kind !== 'scout' && unit.kind !== 'trader';
  return unit.nation === state.me && isFighter && !!naval === isWater(tile);
}
