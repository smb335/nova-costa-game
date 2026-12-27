/** Підписи поверх карти: назви колоній, значки юнітів, номери клітинок для висадки. */
import { COUNTRIES, NATIONS, UNITS } from '../game/plot';
import { isNaval } from '../game/state';
import type { Colony, Tile, Unit, Village } from '../game/types';
import { tileCenter } from '../render/coords';
import { world } from '../render/world';
import { app } from './app';
import { element } from './dom';
import { UNIT_ICONS } from './icons';

/** Юніт у колонії або поселенні стоїть збоку, щоб його було видно. */
export const GARRISON_OFFSET = { x: 0.2, z: 0.98 };

interface LabelOptions {
  tile: Tile;
  /** Наскільки вище за землю. */
  height: number;
  content: string;
  className?: string;
  style?: string;
  isGarrison?: boolean;
}

const createLabel = ({
  tile,
  height,
  content,
  className = '',
  style = '',
  isGarrison = false,
}: LabelOptions) =>
  `<div class="${className}" style="${style}" data-tile="${tile}" data-height="${height}" data-garrison="${isGarrison}">${content}</div>`;

/** На жовтому й помаранчевому тлі білий текст погано читається. */
const needsDarkText = (nation: Colony['nation']) => nation === 'es' || nation === 'nl';

export const colonyLabel = ({ tile, nation, population, name }: Colony) =>
  createLabel({
    tile,
    height: 1.05,
    content: `<b>${population}</b> ${name}`,
    style: `background: ${COUNTRIES[nation].color}; ${needsDarkText(nation) ? 'color: #1b1503' : ''}`,
  });

export const villageLabel = ({ tile, nation }: Village) =>
  createLabel({
    tile,
    height: 1,
    content: NATIONS[nation].name,
    style: `background: ${NATIONS[nation].color}`,
  });

export function unitBadge(unit: Unit, stackSize: number, isGarrison: boolean): string {
  const icon = `<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${UNIT_ICONS[unit.kind]}"/></svg>`;
  const count = stackSize > 1 ? `<b>${stackSize}</b>` : '';
  const health = unit.hp < 100 ? `<i style="width: ${unit.hp * 0.3}px"></i>` : '';
  return createLabel({
    tile: unit.tile,
    height: UNITS[unit.kind].naval ? 1 : 0.68,
    content: icon + count + health,
    className: `unit-badge ${unit.id === app.selectedUnitId ? 'selected' : ''}`,
    style: `--color: ${NATIONS[unit.nation].color}`,
    isGarrison,
  });
}

export const landingMark = (tile: Tile, text: string, className: string) =>
  createLabel({ tile, height: 0.45, content: text, className: `landing-mark ${className}` });

/** Ховає значок юніта, поки модель рухається. */
export function hideUnitBadge(tile: Tile) {
  element('labels')
    .querySelector<HTMLElement>(`.unit-badge[data-tile="${tile}"]`)
    ?.style.setProperty('display', 'none');
}

/** Переставляє підписи слідом за камерою. */
export function positionLabels() {
  for (const label of element('labels').children as HTMLCollectionOf<HTMLElement>) {
    let [x, z] = tileCenter(Number(label.dataset.tile));
    const ground = Number((label.dataset.ground ??= String(world.heightAt(x, z))));
    if (label.dataset.garrison === 'true') {
      x += GARRISON_OFFSET.x;
      z += GARRISON_OFFSET.z;
    }
    const screen = world.toScreen(x, ground + Number(label.dataset.height), z);
    const isOnScreen =
      screen.isVisible &&
      screen.x > -90 &&
      screen.x < innerWidth + 90 &&
      screen.y > 40 &&
      screen.y < innerHeight;
    label.style.visibility = isOnScreen ? 'visible' : 'hidden';
    label.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -50%)`;
  }
}

/** Клітинка підпису під курсором: значки висять над землею, тож клік по них рахуємо окремо. */
function labelTileAt(screenX: number, screenY: number): Tile | null {
  const labels = [...element('labels').children] as HTMLElement[];
  const label = labels.reverse().find((candidate) => {
    const { left, right, top, bottom } = candidate.getBoundingClientRect();
    const isInside = screenX >= left && screenX <= right && screenY >= top && screenY <= bottom;
    return isInside && candidate.style.visibility !== 'hidden';
  });
  return label ? Number(label.dataset.tile) : null;
}

export const tileAtPointer = (screenX: number, screenY: number): Tile | null =>
  labelTileAt(screenX, screenY) ?? world.tileUnder(screenX, screenY);

/** Скільки модель піднята над водою. */
export const modelHeight = (unit: Unit, x: number, z: number) =>
  isNaval(unit) ? 0.01 : world.heightAt(x, z);
