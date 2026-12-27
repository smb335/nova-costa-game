/** Екрани до початку гри з друзями: створити партію, увійти за кодом, розсісти гравців. */
import { COUNTRIES, COUNTRY_IDS } from '../game/plot';
import { newGame } from '../game/setup';
import { packState } from '../game/sharing';
import { state } from '../game/state';
import type { CountryId, GameState } from '../game/types';
import { updateVision } from '../game/vision';
import { registerActions } from '../ui/actions';
import { app } from '../ui/app';
import { button, buttonRow, confirmTwice, element, isPhone, showMessage } from '../ui/dom';
import { openMainMenu, setMenuTitle, showMenu } from '../ui/menu';
import { openScreen } from '../ui/screens';
import { readStored, writeStored } from '../ui/storage';
import { connect, MissingConfigError, type Seat } from './database';
import {
  changeRoom,
  cleanText,
  closeRoom,
  countryOf,
  forgetRoom,
  inviteLink,
  isHost,
  openRoom,
  playerName,
  recentRooms,
  rememberRoom,
  room,
  seatedCountries,
  showCodeInAddress,
  timing,
} from './room';
import { onRoomChanged, parseSharedState, updateTabTitle } from './turns';

const CODE_LENGTH = 6;
/** Без схожих знаків: O і 0, I і 1. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const savedName = () => cleanText(readStored('name', ''));

/* ---------- Вхід ---------- */

export function showFriendsMenu(inviteCode = '') {
  const isInvited = !!inviteCode;
  const newRoomSection = `
    <section>
      <h3>Нова партія</h3>
      <p>Ви отримаєте посилання для друзів. Вільні країни візьме комп’ютер.</p>
      ${button('createRoom', 'Створити партію', { primary: true })}
    </section>`;
  const recent = recentRooms().map((code) =>
    button('joinRoom', cleanText(code), { data: { code: cleanText(code) } }),
  );

  showMenu({
    title: 'Гра з друзями',
    content: `
      <label>
        Ваше ім’я
        <input id="player-name" maxlength="18" autocomplete="nickname" value="${savedName()}" placeholder="Як вас бачитимуть друзі">
      </label>
      ${isInvited ? '' : newRoomSection}
      <section>
        <h3>${isInvited ? 'Вас запросили в партію' : 'Є код від друга'}</h3>
        <div class="row">
          <input id="room-code" maxlength="${CODE_LENGTH}" autocapitalize="characters" autocomplete="off"
            aria-label="Код партії" placeholder="Код" value="${cleanText(inviteCode)}">
          ${button('joinRoom', 'Увійти', { primary: isInvited })}
        </div>
      </section>
      ${recent.length && !isInvited ? `<section><h3>Ваші партії</h3>${buttonRow(...recent)}</section>` : ''}`,
    footer: button('openMenu', 'Головне меню'),
  });
  const nameInput = element<HTMLInputElement>('player-name');
  if (!nameInput.value) nameInput.focus();
}

/** Запам'ятовує ім'я з поля. Повертає false, якщо його не написали. */
function rememberName(): boolean {
  const input = document.getElementById('player-name') as HTMLInputElement | null;
  const name = cleanText(input?.value || savedName());
  if (!name) {
    input?.focus();
    setMenuTitle('Спершу напишіть своє ім’я');
    return false;
  }
  writeStored('name', name);
  return true;
}

export function showConnectionError(error: unknown) {
  console.warn(error);
  leaveRoom();
  showMenu({
    title: describeError(error),
    footer:
      button('openFriends', 'Спробувати ще раз', { primary: true }) + button('openMenu', 'Головне меню'),
  });
}

function describeError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  if (error instanceof MissingConfigError) {
    return 'Гра з друзями працює лише на сайті гри. Тут її ще не налаштовано.';
  }
  if (code.includes('permission')) return 'База не дозволила цю дію. Оновіть сторінку й спробуйте ще раз.';
  if (code.includes('auth') && !code.includes('network'))
    return 'Не вдалося увійти. Можливо, на сайті ще не ввімкнено вхід без реєстрації.';
  return 'Немає зв’язку. Перевірте інтернет і спробуйте ще раз.';
}

function leaveRoom() {
  closeRoom();
  updateTabTitle();
}

function createCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return [...bytes].map((byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join('');
}

async function createRoom() {
  showMenu({ title: 'Створюємо партію…' });
  try {
    const database = await connect();
    const code = createCode();
    await database.create(code, {
      phase: 'lobby',
      host: database.userId,
      seats: { [app.chosenCountry]: { userId: database.userId, name: savedName() } },
      turn: null,
      round: 0,
      mode: 'ffa',
      standInEnabled: true,
      state: '',
      revision: 0,
    });
    await joinRoom(code);
  } catch (error) {
    showConnectionError(error);
  }
}

export async function joinRoom(code: string) {
  leaveRoom();
  showMenu({ title: 'З’єднуємося…' });
  try {
    const database = await connect();
    const data = await database.read(code);
    if (!data) {
      forgetRoom(code);
      showMenu({
        title: `Партії з кодом ${cleanText(code)} немає`,
        footer: button('openFriends', 'Назад', { primary: true }),
      });
      return;
    }
    const joined = openRoom(code, database, data);
    rememberRoom(code);
    showCodeInAddress(code);
    if (!countryOf(database.userId) && data.phase === 'lobby') {
      const freeCountry = COUNTRY_IDS.find((country) => !data.seats[country]);
      if (freeCountry) await takeSeat(freeCountry);
    }
    if (room === joined) {
      joined.stopWatching = database.watch(code, (next) => void onRoomChanged(next), showConnectionError);
    }
  } catch (error) {
    showConnectionError(error);
  }
}

/** Пересідає на вільну країну. Попереднє місце звільняється. */
function takeSeat(country: CountryId): Promise<boolean> {
  const { userId } = room!.database;
  return changeRoom(({ seats }) => {
    if (seats[country]) return null;
    const others = Object.entries(seats).filter(([, seat]) => seat.userId !== userId);
    const mine: Seat = { userId, name: savedName() || 'Гравець' };
    return { seats: { ...Object.fromEntries(others), [country]: mine } };
  });
}

/* ---------- Лобі ---------- */

/** Рядки з чотирма країнами. `controls` повертає кнопку або позначку праворуч. */
export function seatRows(
  controls: (country: CountryId, seat: Seat | undefined, isMe: boolean) => string,
): string {
  const { data, database } = room!;
  const rows = COUNTRY_IDS.map((country) => {
    const seat = data.seats[country];
    const isMe = seat?.userId === database.userId;
    const notes = seat
      ? [playerName(country), isMe && 'це ви', seat.userId === data.host && 'ведучий']
          .filter(Boolean)
          .join(', ')
      : 'Комп’ютер';
    return `
      <div class="seat">
        <i style="background: ${COUNTRIES[country].color}"></i>
        <span><b>${COUNTRIES[country].name}</b><br><small>${notes}</small></span>
        ${controls(country, seat, isMe)}
      </div>`;
  });
  return rows.join('');
}

export const inviteBox = () => `
  <div class="invite">
    <span>Код партії <b>${room!.code}</b></span>
    ${button('copyInvite', 'Скопіювати посилання', { primary: true })}
  </div>`;

export function standInSetting(): string {
  const { standInEnabled } = room!.data;
  const disabled = !isHost();
  return `
    <h3 class="spaced">Якщо гравець мовчить 3 хвилини</h3>
    ${buttonRow(
      button('setStandIn', 'За нього ходить ШІ', { data: { enabled: 1 }, pressed: standInEnabled, disabled }),
      button('setStandIn', 'Чекаємо на нього', { pressed: !standInEnabled, disabled }),
    )}`;
}

export function showLobby() {
  const { data } = room!;
  const host = isHost();
  const hostCountry = countryOf(data.host);
  const hostName = hostCountry ? playerName(hostCountry) : 'ведучий';
  const isCoop = data.mode === 'coop';
  const chooseButton = (country: CountryId, seat: Seat | undefined) =>
    seat ? '' : button('takeSeat', 'Обрати', { data: { country } });

  showMenu({
    title: host ? 'Надішліть друзям посилання' : `Чекаємо, доки ${hostName} почне гру`,
    content: `
      ${inviteBox()}
      <section><h3>Хто грає</h3>${seatRows(chooseButton)}</section>
      <section>
        <h3>Як граємо</h3>
        ${buttonRow(
          button('setMode', 'Кожен за себе', { data: { mode: 'ffa' }, pressed: !isCoop, disabled: !host }),
          button('setMode', 'Разом проти комп’ютера', {
            data: { mode: 'coop' },
            pressed: isCoop,
            disabled: !host,
          }),
        )}
        <p>${
          isCoop
            ? 'Друзі бачать відкриті землі одне одного, не можуть воювати між собою й перемагають разом.'
            : 'Перемагає остання країна. Між собою можна воювати й миритися.'
        }</p>
        ${standInSetting()}
      </section>`,
    footer:
      (host ? button('startOnlineGame', 'Почати гру', { primary: true }) : '') +
      button('quitRoom', host ? 'Закрити партію' : 'Вийти'),
  });
}

/** Партія вже йде: можна забрати країну в комп'ютера. */
export function showSeatChoice() {
  let eliminated: GameState['eliminated'] = {};
  try {
    ({ eliminated } = parseSharedState(room!.data.state));
  } catch {
    // у лобі стану ще немає
  }
  const isFree = (country: CountryId) => !room!.data.seats[country] && !eliminated[country];
  showMenu({
    title: COUNTRY_IDS.some(isFree)
      ? 'Партія вже йде. Оберіть країну, яку заберете в комп’ютера'
      : 'Партія вже йде, і вільних країн немає',
    content: `<section>${seatRows((country) => {
      if (isFree(country)) return button('takeSeat', 'Взяти', { data: { country }, primary: true });
      return eliminated[country] ? '<small>Вибула</small>' : '';
    })}</section>`,
    footer: button('openMenu', 'Головне меню'),
  });
}

async function startOnlineGame() {
  showMenu({ title: 'Починаємо…' });
  const { data, country } = room!;
  const humans = seatedCountries();
  newGame({ me: country!, seed: Math.floor(Math.random() * 1e6) });
  state.humans = humans;
  if (data.mode === 'coop') {
    state.coop = true;
    for (const human of humans) updateVision(human);
  }
  const packed = packState();
  try {
    await changeRoom((latest) =>
      latest.phase === 'lobby'
        ? { phase: 'play', state: packed, turn: humans[0], round: 1, revision: 1 }
        : null,
    );
  } catch (error) {
    showConnectionError(error);
  }
}

async function copyInvite() {
  const url = inviteLink();
  try {
    if (isPhone && navigator.share) {
      await navigator.share({ title: 'Nova Costa', text: 'Грай зі мною в Nova Costa', url });
      return;
    }
    await navigator.clipboard.writeText(url);
    showMessage('Посилання скопійовано');
  } catch (error) {
    const wasCancelled = (error as Error)?.name === 'AbortError';
    if (!wasCancelled) prompt('Скопіюйте посилання:', url);
  }
}

/** Назавжди звільняє місце. Якщо виходить ведучий, ним стає інший гравець. */
function quitRoom() {
  if (!app.isMenuOpen && !confirmTwice('quit', 'Натисніть ще раз, щоб покинути партію назавжди')) return;
  const { code, database } = room!;
  forgetRoom(code);
  database
    .change(code, (data) => {
      const others = Object.entries(data.seats).filter(([, seat]) => seat.userId !== database.userId);
      const seats = Object.fromEntries(others);
      if (data.host !== database.userId) return { seats };
      return { seats, host: others[0]?.[1].userId ?? data.host };
    })
    .catch(() => {});
  openMainMenu();
}

/* ---------- Дії ---------- */

const reportFailure = () => showMessage('Не вдалося. Спробуйте ще раз');

registerActions(
  {
    openFriends() {
      leaveRoom();
      showCodeInAddress(null);
      showFriendsMenu();
    },
    openPlayers: () => openScreen('players'),
    createRoom() {
      if (rememberName()) void createRoom();
    },
    joinRoom({ code }) {
      if (!rememberName()) return;
      const typed = code ?? element<HTMLInputElement>('room-code').value;
      const cleanCode = typed.toUpperCase().replace(/[^A-Z2-9]/g, '');
      if (cleanCode.length === CODE_LENGTH) void joinRoom(cleanCode);
      else setMenuTitle('У коді має бути 6 літер або цифр');
    },
    takeSeat({ country }) {
      takeSeat(country as CountryId).then((isTaken) => {
        if (!isTaken) setMenuTitle('Цю країну щойно зайняли');
      }, showConnectionError);
    },
    setStandIn: ({ enabled }) =>
      void changeRoom(() => ({ standInEnabled: !!enabled })).catch(showConnectionError),
    setMode: ({ mode }) =>
      void changeRoom(() => ({ mode: mode as 'ffa' | 'coop' })).catch(showConnectionError),
    startOnlineGame: () => void startOnlineGame(),
    copyInvite: () => void copyInvite(),
    giveToAi({ country }) {
      const id = country as CountryId;
      const question = `Натисніть ще раз: країною ${playerName(id)} керуватиме комп’ютер`;
      if (!confirmTwice(`kick-${id}`, question)) return;
      changeRoom(({ seats }) => {
        if (!seats[id]) return null;
        const { [id]: _removed, ...others } = seats;
        return { seats: others };
      }).catch(reportFailure);
    },
    becomeHost() {
      const { userId } = room!.database;
      changeRoom((data) =>
        Date.now() - data.updatedAt > timing.hostIsLateAfter ? { host: userId } : null,
      ).then(
        (isChanged) => showMessage(isChanged ? 'Тепер ви ведучий' : 'Ведучий уже повернувся'),
        reportFailure,
      );
    },
    quitRoom,
  },
  { whileWaiting: true },
);
