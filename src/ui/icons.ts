/** Піктограми 24×24: товари та юніти. */
import { GOODS } from '../game/plot';
import type { GoodId, UnitKind } from '../game/types';

const GOOD_ICONS: Record<GoodId, string> = {
  food: 'M12 22V9M12 9c-4 0-5-3-5-5 3 0 5 2 5 5Zm0 0c4 0 5-3 5-5-3 0-5 2-5 5Zm0 6c-4 0-5-3-5-5 3 0 5 2 5 5Zm0 0c4 0 5-3 5-5-3 0-5 2-5 5Z',
  tobacco: 'M4 20C4 9 11 4 20 4c0 10-6 16-16 16ZM4 20 14 10',
  cotton: 'M8 16a4 4 0 1 1 0-8 4.500 4.500 0 0 1 8 0 4 4 0 1 1 0 8ZM12 16v6',
  sugarcane: 'M4 3h4v19H4ZM10 6h4v16h-4ZM16 2h4v20h-4ZM4 11h4M10 14h4M16 10h4',
  fur: 'M8 3h8l1 4 4 1-2 5 1 8-5-3h-6l-5 3 1-8-2-5 4-1Z',
  wood: 'M3 9h15a4 4 0 0 1 0 8H3ZM18 9a4 4 0 0 0 0 8',
  ore: 'm3 17 3-9 7-4 7 5 1 8-6 4H7Z',
  silver: 'm6 8h12l4 10H2Z',
  cigars: 'M2 10h16v5H2ZM18 10h4v5h-4M6 10v5',
  cloth: 'M5 5h14v12a3 3 0 0 1-6 0V8M5 5v12a3 3 0 0 0 3 3h8',
  rum: 'M10 2h4v6l3 4v10H7V12l3-4ZM7 15h10',
  coats: 'M8 3 3 7l2 5 2-1v11h10V11l2 1 2-5-5-4-4 4Z',
  tools: 'M5 4h11l3 4h-6v3H9V8H5ZM10 11h3v11h-3Z',
  weapons: 'm3 19 13-13 5-3-3 5L7 21ZM3 14l7 7',
  materials: 'M3 6h18v4H3ZM3 14h18v4H3ZM8 6v4M15 14v4',
};

export const UNIT_ICONS: Record<UnitKind, string> = {
  colonist: 'M9 4a3 3 0 1 1 6 0 3 3 0 0 1-6 0ZM7 21V11q0-3 5-3t5 3v10h-4v-6h-2v6Z',
  scout: 'M3 12q9-12 18 0-9 12-18 0Zm9-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  wagon: 'M3 6h15l3 5v5h-2a3 3 0 0 1-6 0h-3a3 3 0 0 1-6 0H3Z',
  soldier: 'm3 19 13-13 5-3-3 5L7 21ZM3 3l5 3 4 4-2 2-4-4Zm11 11 2-2 5 7-2 2Z',
  dragoon: 'M6 21q0-6 3-9l-4 1-2-3 7-6 1-3 3 3q7 3 7 17Z',
  cannon: 'M2 9 17 5l2 6-10 3a4 4 0 1 1-7-3Zm12 8h7v3h-7Z',
  trader: 'M11 2v11H4Zm2 3 7 8h-7ZM2 15h20l-4 6H6Z',
  warship: 'M11 2v11H4Zm2 3 7 8h-7ZM2 15h20l-4 6H6Zm5 2h2v2H7Zm4 0h2v2h-2Zm4 0h2v2h-2Z',
  warrior: 'M12 2l4 6-2 2v12h-4V10L8 8Z',
};

export const goodIcon = (good: GoodId, attributes = 'class="icon"') =>
  `<svg ${attributes} viewBox="0 0 24 24" fill="${GOODS[good].color}" stroke="#0b2225" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="${GOOD_ICONS[good]}"/></svg>`;
