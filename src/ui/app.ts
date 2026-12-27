/** Стан інтерфейсу, який не належить до самої партії. */
import type { CountryId, Tile, Unit } from '../game/types';
import { state } from '../game/state';

export const app = {
  /** Відкрито головне меню або лобі, карти не видно. */
  isMenuOpen: true,
  /** Триває рух або ходять суперники: накази не приймаємо. */
  isBusy: false,
  /** Саме зараз рахує ШІ: виходити з партії не можна. */
  isAiThinking: false,
  selectedUnitId: null as number | null,
  /** Що видно країні гравця просто зараз. */
  visibleTiles: new Set<Tile>(),
  /** Останній дотик був пальцем, а не мишкою. */
  isTouch: false,
  /** Країна, обрана в головному меню. */
  chosenCountry: 'en' as CountryId,
};

export const selectedUnit = (): Unit | undefined =>
  state.units.find((unit) => unit.id === app.selectedUnitId);
export const ownUnits = (): Unit[] => state.units.filter((unit) => unit.nation === state.me);
export const ownGold = () => state.gold[state.me];

/** Юніти, які ще чекають на наказ цього ходу. */
export const unitsAwaitingOrders = () =>
  ownUnits().filter(
    (unit) => !unit.voyage && unit.moves > 0 && !unit.fortified && !unit.skipped && !unit.training,
  );
