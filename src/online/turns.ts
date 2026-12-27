/**
 * Передавання ходів у грі з друзями.
 *
 * Сервера немає. Правила виконує браузер того, хто ходить, і наприкінці записує весь стан партії.
 * Після останньої людини в раунді той самий браузер рахує ходи ШІ та новий раунд.
 */
import { playCountry } from '../game/ai';
import { COUNTRY_IDS } from '../game/plot';
import { startNextRound } from '../game/round';
import { openStateAs, packState } from '../game/sharing';
import { isAlive, notify, state } from '../game/state';
import type { CountryId, GameState } from '../game/types';
import { upgradeState } from '../game/upgrade';
import { app, selectedUnit } from '../ui/app';
import { button, showMessage, wait } from '../ui/dom';
import { updateHud } from '../ui/hud';
import { refreshMap, updateMarks } from '../ui/mapView';
import { showMenu } from '../ui/menu';
import { runAiTurns, showAiMoves } from '../ui/orders';
import { closeScreen, currentScreen, openScreen, refreshScreen } from '../ui/screens';
import { startSession } from '../ui/session';
import { updateUnitPanel } from '../ui/unitPanel';
import type { RoomData } from './database';
import { clearDraft, findDraft } from './draft';
import { showConnectionError, showLobby, showSeatChoice } from './lobby';
import {
  changeRoom,
  closeRoom,
  countryOf,
  forgetRoom,
  isHost,
  isMyTurn,
  playerName,
  room,
  type Room,
  seatedCountries,
  showWhoseTurn,
  timing,
  turnOwnerName,
} from './room';

function refreshAll() {
  refreshMap();
  updateHud();
  updateUnitPanel();
}

/* ---------- Отримати стан ---------- */

/** Дані від інших гравців: без символів, з яких можна зібрати HTML. */
export function parseSharedState(json: string): GameState {
  const withoutQuotes = (_: string, value: unknown) =>
    typeof value === 'string' ? value.replace(/['&]/g, '') : value;
  const shared = upgradeState(JSON.parse(json.replace(/[<>`\\]/g, ''), withoutQuotes));
  if (!shared) throw new Error('Невідомий формат партії');
  return shared;
}

/** У базі з'явилася нова версія партії. */
export async function onRoomChanged(data: RoomData | null) {
  if (!room) return;
  if (data && data.updatedAt !== room.data.updatedAt) {
    room.lastActivity = Date.now();
    hasWarned = false;
  }
  if (!data) {
    forgetRoom(room.code);
    closeRoom();
    showMenu({
      title: 'Ведучий закрив цю партію',
      footer: button('openMenu', 'Головне меню', { primary: true }),
    });
    return;
  }

  room.data = data;
  const previousCountry = room.country;
  room.country = countryOf(room.database.userId);
  if (data.phase === 'lobby') {
    if (room.country) showLobby();
    else showSeatChoice();
    return;
  }
  if (!room.country) {
    room.shownRevision = null;
    if (previousCountry && !app.isMenuOpen) closeScreen();
    showSeatChoice();
    return;
  }
  if (app.isBusy || room.isLoading) return;

  if (room.shownRevision !== data.revision || previousCountry !== room.country) {
    const current = room;
    current.isLoading = true;
    try {
      await showSharedState(current);
    } finally {
      current.isLoading = false;
    }
    if (room !== current) return;
    if (room.data.revision !== room.shownRevision) {
      await onRoomChanged(room.data); // поки малювали, партія пішла далі
      return;
    }
  } else {
    state.humans = seatedCountries();
    updateHud();
    if (currentScreen() === 'players' || currentScreen() === 'diplomacy') refreshScreen();
  }
  await playForAbandonedCountry();
}

async function showSharedState(current: Room) {
  const isFirstTime = app.isMenuOpen;
  let shared: GameState;
  try {
    shared = parseSharedState(findDraft() ?? current.data.state);
  } catch (error) {
    showConnectionError(error);
    return;
  }
  current.shownRevision = current.data.revision;
  const open = () => {
    openStateAs(shared, current.country!);
    state.humans = seatedCountries();
  };

  if (isFirstTime) {
    await startSession(open);
    if (room !== current) return;
  } else {
    open();
    if (selectedUnit()?.voyage) app.selectedUnitId = null;
    if (currentScreen() === 'colony') closeScreen();
    else if (currentScreen() && currentScreen() !== 'report') refreshScreen();
    refreshAll();
  }
  announceTurn(isFirstTime);
}

function announceTurn(isFirstTime: boolean) {
  updateTabTitle();
  if (state.outcome && !room!.outcomeSeen) {
    openScreen('outcome');
  } else if (isMyTurn()) {
    if (document.hidden || !isFirstTime) playChime();
    openScreen('report');
  } else if (!state.eliminated[room!.country!]) {
    showWhoseTurn();
  }
}

export function updateTabTitle() {
  const isWaitingForMe = room && !app.isMenuOpen && isMyTurn();
  document.title = `${isWaitingForMe ? '● Ваш хід – ' : ''}Nova Costa`;
}

/** Дві ноти, коли настає хід гравця. */
function playChime() {
  try {
    const audio = new AudioContext();
    const volume = audio.createGain();
    volume.gain.value = 0.06;
    volume.connect(audio.destination);
    [523, 784].forEach((frequency, i) => {
      const note = audio.createOscillator();
      const start = audio.currentTime + i * 0.16;
      note.frequency.value = frequency;
      note.connect(volume);
      note.start(start);
      note.stop(start + 0.14);
    });
  } catch {
    // без звуку теж можна грати
  }
}

/* ---------- Передати хід ---------- */

/** Визначає, хто ходить після країни `from`. Якщо людей у раунді більше немає, ходить ШІ й починається новий раунд. */
async function advanceTurn(from: CountryId): Promise<CountryId | null> {
  state.humans = seatedCountries();
  const canPlay = (country: CountryId) => state.humans!.includes(country) && isAlive(country);
  const laterThisRound = COUNTRY_IDS.slice(COUNTRY_IDS.indexOf(from) + 1).find(canPlay);
  if (laterThisRound) return laterThisRound;

  app.isAiThinking = true;
  try {
    await runAiTurns();
  } finally {
    app.isAiThinking = false;
  }
  state.humans = seatedCountries();
  startNextRound();
  return COUNTRY_IDS.find(canPlay) ?? null;
}

const isPermissionError = (error: unknown) => /permission/.test((error as { code?: string })?.code ?? '');

/** Записує стан поверх того номера, з якого почався хід. Без інтернету пробує, доки не вийде. */
async function writeTurn(current: Room, from: CountryId, next: CountryId | null): Promise<boolean> {
  const packed = packState();
  const revision = current.shownRevision!;
  const { database, code } = current;
  for (;;) {
    try {
      return await database.change(code, (data) => {
        const isUnchanged = data.phase === 'play' && data.revision === revision && data.turn === from;
        return isUnchanged ? { state: packed, turn: next, round: state.turn, revision: revision + 1 } : null;
      });
    } catch (error) {
      if (room !== current || isPermissionError(error)) return false;
    }
    showMessage('Немає зв’язку. Пробую передати хід ще раз…', 4500);
    await wait(4000);
    if (room !== current) return false;
    // запис міг дійти, хоча відповідь загубилася
    const latest = await database.read(code).catch(() => null);
    if (latest?.revision === revision + 1 && latest.state === packed) return true;
  }
}

async function passTurn(from: CountryId, next: CountryId | null) {
  const current = room!;
  const wasWritten = await writeTurn(current, from, next);
  if (room !== current) return;
  clearDraft();
  app.isBusy = false;

  if (!wasWritten) {
    showMessage('Партія змінилася без вас, показую нову версію', 4000);
    const latest = await current.database.read(current.code).catch(() => null);
    current.shownRevision = null;
    if (latest) await onRoomChanged(latest);
    current.lastActivity = Date.now();
    return;
  }

  const revision = current.shownRevision! + 1;
  current.shownRevision = revision;
  if (current.data.revision < revision) {
    current.data = { ...current.data, turn: next, revision, round: state.turn };
  }
  const wasOvertaken = current.data.revision > revision;
  const hasLostSeat = current.country && !current.data.seats[current.country];
  if (wasOvertaken || hasLostSeat) {
    await onRoomChanged(current.data);
    return;
  }
  refreshAll();
  updateTabTitle();
  if (state.outcome && !current.outcomeSeen) openScreen('outcome');
  else if (next === current.country) openScreen('report');
  else if (next) showMessage(`Хід передано: ${turnOwnerName()}`);
  await playForAbandonedCountry();
}

/** Обчислює продовження після `from` і передає хід, якщо гравець за цей час не вийшов. */
async function advanceAndPass(from: CountryId) {
  const current = room;
  const next = await advanceTurn(from);
  if (room === current) await passTurn(from, next);
}

export async function endOnlineTurn() {
  state.taxRaised = false;
  await advanceAndPass(room!.country!);
}

/** Країну, що мала ходити, покинули: ведучий рухає гру далі. */
async function playForAbandonedCountry() {
  const turn = room?.data.turn;
  if (!room || !turn || !isHost() || app.isBusy || app.isMenuOpen) return;
  if (room.shownRevision !== room.data.revision) return;
  const isAbandoned = !room.data.seats[turn] || state.eliminated[turn];
  if (!isAbandoned) return;
  app.isBusy = true;
  updateHud();
  await advanceAndPass(turn);
}

/* ---------- Коли гравець мовчить ---------- */

/*
 * Той, хто ходить і щось робить, час від часу повідомляє базі «я тут».
 * Якщо він замовк, хід за нього робить ШІ в браузері когось із тих, хто чекає. Якщо не чекає ніхто, гра стоїть.
 */
let lastInput = Date.now();
let lastPresenceSent = 0;
let hasWarned = false;

export function watchForSilence() {
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel']) {
    addEventListener(event, () => (lastInput = Date.now()), { passive: true, capture: true });
  }
  setInterval(checkSilence, 1000);
}

function checkSilence() {
  if (!room || app.isMenuOpen || app.isBusy || room.isLoading) return;
  const { data, shownRevision } = room;
  if (data.phase !== 'play' || !data.standInEnabled || !data.turn || shownRevision !== data.revision) return;
  const silence = Date.now() - room.lastActivity;
  if (isMyTurn()) confirmPresence(silence);
  else if (data.seats[data.turn]) waitForStandIn(data.turn, silence);
}

function confirmPresence(silence: number) {
  const { country, shownRevision, lastActivity } = room!;
  const hasActedSince = lastInput > lastPresenceSent && lastInput > lastActivity;
  if (hasActedSince && silence > timing.standInAfter / 4) {
    lastPresenceSent = Date.now();
    hasWarned = false;
    // порожня зміна лише оновлює час
    changeRoom((data) => (data.turn === country && data.revision === shownRevision ? {} : null)).catch(
      () => {},
    );
  } else if (!hasWarned && silence > (timing.standInAfter * 2) / 3 && seatedCountries().length > 1) {
    hasWarned = true;
    playChime();
    showMessage('Ви ще тут? За хвилину хід зробить ШІ', 6000);
  }
}

function waitForStandIn(silent: CountryId, silence: number) {
  const timeLeft = timing.standInAfter - silence;
  showCountdown(timeLeft);
  // якщо чекають кілька людей, починає наступний за чергою, решта – трохи згодом
  const waiting = seatedCountries().filter((country) => country !== silent);
  const nextInLine = waiting.findIndex(
    (country) => COUNTRY_IDS.indexOf(country) > COUNTRY_IDS.indexOf(silent),
  );
  const queueLength = waiting.length;
  const place = (waiting.indexOf(room!.country!) - nextInLine + queueLength) % queueLength || 0;
  const isMyJob = -timeLeft > 1500 + (place * timing.standInAfter) / 30;
  const amIHere = Date.now() - lastInput < timing.standInAfter * 2;
  if (isMyJob && amIHere) void standInFor(silent);
}

function showCountdown(timeLeft: number) {
  const countdown = document.getElementById('stand-in-countdown');
  if (!countdown) return;
  const isClose = timeLeft > 0 && timeLeft < (timing.standInAfter * 2) / 3;
  const minutes = Math.floor(timeLeft / 60_000);
  const seconds = String(Math.ceil(timeLeft / 1000) % 60).padStart(2, '0');
  countdown.textContent = isClose ? `ШІ через ${minutes}:${seconds}` : '';
}

async function standInFor(silent: CountryId) {
  app.isBusy = true;
  app.isAiThinking = true;
  app.selectedUnitId = null;
  state.humans = seatedCountries();
  updateMarks();
  updateUnitPanel();
  updateHud();
  showMessage(`${playerName(silent)} мовчить, хід робить ШІ`, 3000);
  try {
    showAiMoves();
    await playCountry(silent, true);
    notify(silent, 'Ви не озивалися 3 хвилини, тож цей хід зробив ШІ');
  } finally {
    app.isAiThinking = false;
  }
  await advanceAndPass(silent);
}
