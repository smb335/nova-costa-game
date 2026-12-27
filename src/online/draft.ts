/** Чернетка ходу: якщо сторінку закрили посеред ходу, зроблене не зникне. */
import { packState } from '../game/sharing';
import { state } from '../game/state';
import { app } from '../ui/app';
import { readStored, storeGame, writeStored } from '../ui/storage';
import { isMyTurn, room } from './room';

interface Draft {
  code: string;
  revision: number;
  state: string;
}

const SAVE_INTERVAL = 3000;

export function saveDraft() {
  if (!room || app.isMenuOpen || app.isBusy || !state || !isMyTurn()) return;
  writeStored('draft', { code: room.code, revision: room.shownRevision, state: packState() });
}

export const clearDraft = () => writeStored('draft', null);

/** Чернетка саме цього ходу або null. */
export function findDraft(): string | null {
  const draft = readStored<Draft | null>('draft', null);
  const { code, data, country } = room!;
  const isCurrent = draft?.code === code && draft.revision === data.revision && data.turn === country;
  return isCurrent ? draft.state : null;
}

export function keepDrafts() {
  setInterval(saveDraft, SAVE_INTERVAL);
  addEventListener('pagehide', saveDraft);
}

/** Зберігає партію посеред ходу: у грі з друзями – чернеткою, самому – як звичайно. */
export function saveProgress() {
  if (room) saveDraft();
  else storeGame();
}
