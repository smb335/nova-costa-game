/** Реєстр дій: кнопка з data-action="name" запускає дію з цим ім'ям. */
import { isMyTurn, room, showWhoseTurn } from '../online/room';
import { app } from './app';

export type ActionHandler = (data: DOMStringMap) => void;

const handlers: Record<string, ActionHandler> = {};
/** Дії, дозволені під час чужого ходу: лише перегляд. */
const viewOnly = new Set<string>();

export function registerActions(actions: Record<string, ActionHandler>, { whileWaiting = false } = {}) {
  Object.assign(handlers, actions);
  if (whileWaiting) Object.keys(actions).forEach((name) => viewOnly.add(name));
}

export function runAction(name: string, data: DOMStringMap = {}) {
  if (room && !app.isMenuOpen && !isMyTurn() && !viewOnly.has(name)) {
    showWhoseTurn();
    return;
  }
  const canLeaveRoom = name === 'openMenu' && !!room && !app.isAiThinking;
  if (app.isBusy && name !== 'closeScreen' && !canLeaveRoom) return;
  handlers[name](data);
}
