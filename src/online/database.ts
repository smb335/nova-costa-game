/**
 * Зв'язок між гравцями: одна партія – один документ Firestore `games/КОД`.
 * Решта гри знає лише інтерфейс RoomDatabase, тож базу можна замінити (так роблять тести).
 */
import type { CountryId } from '../game/types';

export interface Seat {
  userId: string;
  name: string;
}

export interface RoomData {
  phase: 'lobby' | 'play';
  /** userId ведучого. */
  host: string;
  /** Країни, за які грають люди. Решту веде комп'ютер. */
  seats: Partial<Record<CountryId, Seat>>;
  /** Чий зараз хід. */
  turn: CountryId | null;
  round: number;
  mode: 'ffa' | 'coop';
  /** Якщо гравець довго мовчить, за нього ходить ШІ. */
  standInEnabled: boolean;
  /** Стан партії в JSON (див. game/sharing.ts). */
  state: string;
  /** Номер стану. Хід записується лише поверх того номера, з якого почався. */
  revision: number;
  /** Час останньої зміни за годинником сервера. */
  updatedAt: number;
}

export type RoomChanges = Partial<Omit<RoomData, 'updatedAt'>>;

export interface RoomDatabase {
  /** Номер поточного гравця: анонімний вхід, без пошти й пароля. */
  userId: string;
  read(code: string): Promise<RoomData | null>;
  /** Відхиляється, якщо партія з таким кодом уже є. */
  create(code: string, room: Omit<RoomData, 'updatedAt'>): Promise<void>;
  /**
   * Змінює партію однією транзакцією. `edit` повертає зміни або null, якщо міняти вже не можна.
   * Результат каже, чи відбулася зміна.
   */
  change(code: string, edit: (room: RoomData) => RoomChanges | null): Promise<boolean>;
  watch(
    code: string,
    onChange: (room: RoomData | null) => void,
    onError: (error: unknown) => void,
  ): () => void;
}

export class MissingConfigError extends Error {}

let connection: Promise<RoomDatabase> | null = null;

export function useDatabase(database: RoomDatabase) {
  connection = Promise.resolve(database);
}

/** Firebase завантажується лише тоді, коли гравець обирає гру з друзями. */
export function connect(): Promise<RoomDatabase> {
  connection ??= import('./firestore').then(({ connectToFirestore }) => connectToFirestore());
  connection.catch(() => (connection = null)); // наступна спроба почнеться з нуля
  return connection;
}
