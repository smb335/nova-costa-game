/** Збереження в браузері. Префікс «newbank» лишився від першої назви гри: зміна загубила б партії гравців. */
import type { GameState } from '../game/types';
import { state } from '../game/state';
import { upgradeState } from '../game/upgrade';

const PREFIX = 'newbank.';

export function readStored<Value>(key: string, fallback: Value): Value {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

/** null видаляє запис. Якщо сховище недоступне, гра працює далі без збереження. */
export function writeStored(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // приватний режим або переповнене сховище
  }
}

export const loadSavedGame = (): GameState | null => upgradeState(readStored('save', null));
export const storeGame = () => writeStored('save', state);
