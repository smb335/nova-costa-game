/** База партій у Firestore. Права доступу описано у файлі firestore.rules. */
import { type FirebaseOptions, getApps, initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  doc,
  type DocumentData,
  type DocumentSnapshot,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  MissingConfigError,
  type RoomChanges,
  type RoomData,
  type RoomDatabase,
  type Seat,
} from './database';

/** Назви полів у базі коротші. Правила доступу перевіряють саме їх. */
const FIELD_NAMES = { standInEnabled: 'idle', revision: 'sr' } as const;
const DOCUMENT_VERSION = 1;

async function loadConfig(): Promise<FirebaseOptions> {
  const response = await fetch('firebase-config.json', { cache: 'no-cache' }).catch(() => null);
  const config = response?.ok ? await response.json().catch(() => null) : null;
  if (!config) throw new MissingConfigError();
  return config;
}

function toDocument({ seats, standInEnabled, revision, ...rest }: RoomChanges): DocumentData {
  const result: DocumentData = { ...rest, at: serverTimestamp() };
  if (standInEnabled !== undefined) result[FIELD_NAMES.standInEnabled] = standInEnabled;
  if (revision !== undefined) result[FIELD_NAMES.revision] = revision;
  if (seats) {
    const entries = Object.entries(seats) as [string, Seat][];
    result.seats = Object.fromEntries(
      entries.map(([country, seat]) => [country, { u: seat.userId, n: seat.name }]),
    );
  }
  return result;
}

function fromDocument(snapshot: DocumentSnapshot): RoomData | null {
  const data = snapshot.data();
  if (!data) return null;
  const seats = Object.entries(data.seats as Record<string, { u: string; n: string }>);
  return {
    phase: data.phase,
    host: data.host,
    seats: Object.fromEntries(seats.map(([country, seat]) => [country, { userId: seat.u, name: seat.n }])),
    turn: data.turn,
    round: data.round,
    mode: data.mode,
    standInEnabled: !!data[FIELD_NAMES.standInEnabled],
    state: data.state,
    revision: data[FIELD_NAMES.revision],
    updatedAt: data.at?.toMillis?.() || Date.now(),
  };
}

export async function connectToFirestore(): Promise<RoomDatabase> {
  const config = await loadConfig();
  const app = getApps()[0] ?? initializeApp(config);
  const auth = getAuth(app);
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  const firestore = getFirestore(app);
  const reference = (code: string) => doc(firestore, 'games', code);

  return {
    userId: user.uid,
    read: async (code) => fromDocument(await getDocFromServer(reference(code))),
    create: (code, room) =>
      // транзакція, а не звичайний запис: без інтернету вона одразу дає помилку, а не чекає
      runTransaction(firestore, async (transaction) => {
        const existing = await transaction.get(reference(code));
        if (existing.exists()) throw new Error('Партія з таким кодом уже є');
        transaction.set(reference(code), { v: DOCUMENT_VERSION, ...toDocument(room) });
      }),
    change: (code, edit) =>
      runTransaction(firestore, async (transaction) => {
        const room = fromDocument(await transaction.get(reference(code)));
        const changes = room && edit(room);
        if (changes) transaction.update(reference(code), toDocument(changes));
        return !!changes;
      }),
    watch: (code, onChange, onError) =>
      onSnapshot(
        reference(code),
        (snapshot) => {
          if (!snapshot.metadata.hasPendingWrites) onChange(fromDocument(snapshot));
        },
        onError,
      ),
  };
}
