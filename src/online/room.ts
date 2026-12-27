/** Відкрита партія з друзями: хто грає й чий зараз хід. */
import { COUNTRIES, COUNTRY_IDS } from '../game/plot';
import { state } from '../game/state';
import type { CountryId } from '../game/types';
import { showMessage } from '../ui/dom';
import { readStored, writeStored } from '../ui/storage';
import type { RoomChanges, RoomData, RoomDatabase } from './database';

export interface Room {
  code: string;
  database: RoomDatabase;
  data: RoomData;
  /** За яку країну грає цей браузер. */
  country: CountryId | null;
  /** Номер стану, який зараз на екрані. */
  shownRevision: number | null;
  /** Коли в партії востаннє щось відбулося. */
  lastActivity: number;
  isLoading: boolean;
  outcomeSeen: boolean;
  stopWatching?: () => void;
}

export const timing = {
  /** Скільки гравець може мовчати, доки за нього не походить ШІ. Те саме число стоїть у firestore.rules. */
  standInAfter: 3 * 60_000,
  /** Після такої перерви можна замінити ведучого. Також є у firestore.rules. */
  hostIsLateAfter: 10 * 60_000,
};

/** null – звичайна гра на одного. */
export let room: Room | null = null;

export function openRoom(code: string, database: RoomDatabase, data: RoomData): Room {
  room = {
    code,
    database,
    data,
    country: null,
    shownRevision: null,
    lastActivity: Date.now(),
    isLoading: false,
    outcomeSeen: false,
  };
  return room;
}

export function closeRoom() {
  room?.stopWatching?.();
  room = null;
}

export const changeRoom = (edit: (data: RoomData) => RoomChanges | null) =>
  room!.database.change(room!.code, edit);

/* ---------- Гравці ---------- */

/** Імена вводять люди: прибираємо все, з чого можна зібрати HTML. */
export const cleanText = (text: unknown) =>
  String(text ?? '')
    .replace(/[<>&"'`\\]/g, '')
    .trim()
    .slice(0, 18);

export const seatedCountries = (): CountryId[] => COUNTRY_IDS.filter((country) => room!.data.seats[country]);
export const countryOf = (userId: string): CountryId | null =>
  COUNTRY_IDS.find((country) => room!.data.seats[country]?.userId === userId) ?? null;

/** Ім'я людини, що веде країну, або порожній рядок для комп'ютера. */
export function playerName(country: CountryId): string {
  const seat = room?.data.seats[country];
  return seat ? cleanText(seat.name) || 'Гравець' : '';
}

export const isHost = () => !!room && room.data.host === room.database.userId;

export function isMyTurn(): boolean {
  if (!room) return true;
  return !!room.country && room.data.turn === room.country && !state?.eliminated[room.country];
}

export function turnOwnerName(): string {
  const turn = room?.data.turn;
  return turn ? playerName(turn) || COUNTRIES[turn].name : 'ніхто';
}

export const showWhoseTurn = () => showMessage(`Зараз ходить ${turnOwnerName()}`);

/* ---------- Адреса й список партій ---------- */

export const inviteLink = () => `${location.origin}${location.pathname}?g=${room!.code}`;

export function showCodeInAddress(code: string | null) {
  try {
    history.replaceState(null, '', location.pathname + (code ? `?g=${code}` : ''));
  } catch {
    // усередині чужої сторінки адресу міняти не можна
  }
}

export const recentRooms = () => readStored<string[]>('rooms', []);
export const rememberRoom = (code: string) =>
  writeStored('rooms', [code, ...recentRooms().filter((other) => other !== code)].slice(0, 5));
export const forgetRoom = (code: string) =>
  writeStored(
    'rooms',
    recentRooms().filter((other) => other !== code),
  );
