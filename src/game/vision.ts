/** Що бачить країна. */
import { tilesWithin } from './grid';
import { meet } from './diplomacy';
import { UNITS } from './plot';
import { isAlive, isHuman, state } from './state';
import type { CountryId, Tile } from './types';

const COLONY_VISION = 2;

/** Відкриває клітинки навколо юнітів і колоній, знайомить із зустрічними. Повертає те, що видно зараз. */
export function updateVision(country: CountryId, shareWithAllies = true): Set<Tile> {
  const explored = state.explored[country];
  const visible = new Set<Tile>();
  for (const unit of state.units) {
    if (unit.nation !== country || unit.voyage) continue;
    for (const tile of tilesWithin(unit.tile, UNITS[unit.kind].vision ?? 1)) visible.add(tile);
  }
  for (const colony of state.colonies) {
    if (colony.nation !== country) continue;
    for (const tile of tilesWithin(colony.tile, COLONY_VISION)) visible.add(tile);
  }
  for (const tile of visible) explored[tile] = 1;

  for (const unit of state.units) {
    if (!unit.voyage && unit.nation !== country && visible.has(unit.tile)) meet(country, unit.nation);
  }
  for (const place of [...state.colonies, ...state.villages]) {
    if (place.nation !== country && visible.has(place.tile)) meet(country, place.nation);
  }

  if (state.coop && shareWithAllies && isHuman(country)) {
    for (const ally of state.humans ?? []) {
      if (ally === country || !isAlive(ally)) continue;
      for (const tile of updateVision(ally, false)) visible.add(tile);
      state.explored[ally].forEach((seen, tile) => {
        if (seen) explored[tile] = 1;
      });
    }
  }
  return visible;
}
