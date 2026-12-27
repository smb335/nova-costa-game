/**
 * Перевіряє гру з друзями: npm run test:friends
 * Три браузери грають через підставну базу в пам'яті, яка дотримується правил із firestore.rules.
 */
import type { Page } from 'playwright-core';
import type { RoomChanges, RoomData } from '../src/online/database';
import {
  closeScreen,
  DESKTOP,
  endTurn,
  errors,
  loadGame,
  openGame,
  PHONE,
  press,
  runInBrowser,
  startNewGame,
  takeShot,
  waitForScreen,
} from './support';

const rooms = new Map<string, RoomData>();
const offline = new Set<string>();
/** Для перевірки мовчання чекаємо секунди, а не хвилини. */
let standInAfter = 1e9;

/* ---------- Підставна база ---------- */

type WriteResult = 'ok' | 'retry' | 'permission-denied' | 'unavailable';
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function isAllowed(userId: string, before: RoomData, after: RoomData): boolean {
  if (before.host === userId) return true;
  const keys = Object.keys(after) as (keyof RoomData)[];
  const changed = keys.filter((key) => key !== 'updatedAt' && !isSame(before[key], after[key]));
  const changesOnly = (...allowed: (keyof RoomData)[]) => changed.every((key) => allowed.includes(key));
  const silence = Date.now() - before.updatedAt;
  const isSeated = Object.values(before.seats).some((seat) => seat.userId === userId);
  const isMyTurn = !!before.turn && before.seats[before.turn]?.userId === userId;

  if (before.phase === 'play' && after.revision === before.revision + 1) {
    const mayStandIn = before.standInEnabled && isSeated && silence > standInAfter;
    return changesOnly('state', 'turn', 'round', 'revision') && (isMyTurn || mayStandIn);
  }
  if (changesOnly('seats')) {
    const countries = ['en', 'fr', 'es', 'nl'] as const;
    return countries.every((country) => {
      const [old, next] = [before.seats[country], after.seats[country]];
      return isSame(old, next) || ((!old || old.userId === userId) && (!next || next.userId === userId));
    });
  }
  return false;
}

async function connectFakeDatabase(page: Page, userId: string) {
  await page.exposeFunction('readRoom', (code: string) => {
    const data = rooms.get(code);
    return data ? JSON.stringify(data) : null;
  });
  await page.exposeFunction(
    'writeRoom',
    (code: string, changesJson: string, previous: string | null): WriteResult => {
      if (offline.has(userId)) return 'unavailable';
      const changes: RoomChanges = JSON.parse(changesJson);
      const before = rooms.get(code);
      if (before && JSON.stringify(before) !== previous) return 'retry';
      const after = { ...before, ...changes, updatedAt: Date.now() } as RoomData;
      if (before && !isAllowed(userId, before, after)) {
        errors.push(`${userId}: база заборонила ${Object.keys(changes).join(', ')}`);
        return 'permission-denied';
      }
      rooms.set(code, after);
      return 'ok';
    },
  );
}

async function useFakeDatabase(page: Page, userId: string) {
  await page.evaluate((id) => {
    const { readRoom, writeRoom } = window as unknown as {
      readRoom(code: string): Promise<string | null>;
      writeRoom(code: string, changes: string, previous: string | null): Promise<string>;
    };
    game.database.useDatabase({
      userId: id,
      read: async (code) => JSON.parse((await readRoom(code)) ?? 'null'),
      create: async (code, room) => void (await writeRoom(code, JSON.stringify(room), null)),
      change: async (code, edit) => {
        for (;;) {
          const previous = await readRoom(code);
          const changes = previous && edit(JSON.parse(previous));
          if (!changes) return false;
          const result = await writeRoom(code, JSON.stringify(changes), previous);
          if (result === 'ok') return true;
          if (result !== 'retry') throw Object.assign(new Error(result), { code: result });
        }
      },
      watch: (code, onChange) => {
        let last: string | null | undefined;
        const timer = setInterval(async () => {
          const next = await readRoom(code);
          if (next === last) return;
          last = next;
          onChange(JSON.parse(next ?? 'null'));
        }, 60);
        return () => clearInterval(timer);
      },
    });
  }, userId);
}

/* ---------- Кроки гравців ---------- */

async function openPlayer(userId: string, options = DESKTOP) {
  const page = await openGame(options, (next) => connectFakeDatabase(next, userId));
  await useFakeDatabase(page, userId);
  return page;
}

/** Чекає, доки в цього гравця настане його хід у потрібному раунді. */
const waitForTurn = (page: Page, round = 0) =>
  page.waitForFunction(
    (wanted) =>
      game.room.room &&
      game.room.isMyTurn() &&
      !game.app.app.isBusy &&
      !game.app.app.isMenuOpen &&
      game.room.room.shownRevision === game.room.room.data.revision &&
      game.state.state.turn >= wanted &&
      game.screens.currentScreen() === 'report',
    round,
  );

const waitForMap = (page: Page) => page.waitForFunction(() => !!game.room.room && !game.app.app.isMenuOpen);
const onlyRoom = () => [...rooms.values()][0];

function expect(isTrue: boolean, problem: string) {
  if (!isTrue) errors.push(problem);
}

await runInBrowser(async () => {
  // створити партію та запросити друга
  const host = await openPlayer('host');
  await press(host, 'openFriends');
  await host.fill('#player-name', 'Олег<img src=x onerror=1>');
  await takeShot(host, 'friends');
  await press(host, 'createRoom');
  await host.waitForSelector('[data-action="startOnlineGame"]');
  const [code] = rooms.keys();

  const friend = await openPlayer('friend', PHONE);
  await friend.evaluate((invite) => game.lobby.showFriendsMenu(invite), code);
  await friend.fill('#player-name', 'Марічка');
  await press(friend, 'joinRoom');
  await host.waitForFunction(() => document.querySelector('#menu-content')!.textContent!.includes('Марічка'));
  await takeShot(host, 'lobby');
  await press(host, 'startOnlineGame');
  await waitForTurn(host);
  await waitForMap(friend);

  // чужий хід завершити не можна
  await endTurnForced(friend);
  expect(onlyRoom().revision === 1, 'Хід завершив не той гравець');

  // кілька раундів по черзі
  await host.evaluate(() => (game.state.state.gold.en = 293));
  for (let round = 1; round <= 5; round++) {
    await endTurn(host);
    await waitForTurn(friend, round);
    if (round === 1) {
      expect(
        (await friend.evaluate(() => game.state.state.gold.en)) === 293,
        'Друг бачить інший стан партії',
      );
      await takeShot(friend, 'friend-turn');
    }
    await endTurn(friend);
    await waitForTurn(host, round + 1);
  }

  // війна та мир між людьми
  await host.evaluate(() => {
    game.diplomacy.meet('en', 'fr');
    game.diplomacy.declareWar('en', 'fr');
  });
  await endTurn(host);
  await waitForTurn(friend);
  await friend.evaluate(() => game.screens.openScreen('diplomacy'));
  await press(friend, 'askForPeace', '[data-nation="en"]');
  await endTurn(friend);
  await waitForTurn(host);
  await press(host, 'acceptPeace');
  expect(!(await host.evaluate(() => game.diplomacy.atWar('en', 'fr'))), 'Мир не укладено');

  // сторінку перезавантажили посеред ходу
  await host.evaluate(() => (game.state.state.gold.en = 777));
  await host.waitForTimeout(3500);
  await loadGame(host);
  await useFakeDatabase(host, 'host');
  await host.evaluate((id) => game.lobby.joinRoom(id), code);
  await waitForTurn(host);
  expect((await host.evaluate(() => game.state.state.gold.en)) === 777, 'Чернетка ходу загубилася');

  // зник і повернувся інтернет
  offline.add('host');
  await endTurn(host);
  await host.waitForTimeout(1500);
  expect(onlyRoom().turn === 'en', 'Хід передано без інтернету');
  offline.clear();
  await waitForTurn(friend);

  // третій гравець забирає країну в комп'ютера, а ведучий потім віддає її назад
  const third = await openPlayer('third');
  await third.evaluate((invite) => game.lobby.showFriendsMenu(invite), code);
  await third.fill('#player-name', 'Тарас');
  await press(third, 'joinRoom');
  await press(third, 'takeSeat', '[data-country="es"]');
  await waitForMap(third);
  await endTurn(friend);
  await waitForTurn(third);
  await press(host, 'openPlayers');
  await takeShot(host, 'players');
  await press(host, 'giveToAi', '[data-country="es"]');
  await press(host, 'giveToAi', '[data-country="es"]');
  await waitForTurn(host);
  expect(!onlyRoom().seats.es, 'Країна не повернулася до комп’ютера');

  await checkStandIn(host, friend);

  // ведучий виходить назавжди: ведучим стає друг
  await closeScreen(host);
  await press(host, 'openSettings');
  await press(host, 'openPlayers', ':visible >> nth=-1');
  await press(host, 'quitRoom');
  await press(host, 'quitRoom');
  await host.waitForSelector('[data-action="newGame"]');
  expect(onlyRoom().host === 'friend', 'Ведучим не став друг');
  const { round } = onlyRoom();
  await endTurn(friend);
  await waitForTurn(friend, round + 1); // людей більше немає, тож одразу настає новий раунд

  // після гри з друзями звичайна партія працює як завжди
  await startNewGame(host);
  await endTurn(host);
  await waitForScreen(host);
  console.log(`Раундів разом: ${onlyRoom().round}`);
});

/** Обходить вимкнену кнопку, щоб перевірити сам захист. */
async function endTurnForced(page: Page) {
  await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('#end-turn')!;
    button.disabled = false;
    button.click();
  });
  await page.waitForTimeout(300);
}

/** Ведучий замовк, друг активний: хід за ведучого робить ШІ. */
async function checkStandIn(silent: Page, active: Page) {
  standInAfter = 6000;
  for (const page of [silent, active]) {
    await page.evaluate((limit) => (game.room.timing.standInAfter = limit), standInAfter);
  }
  const { revision } = onlyRoom();
  const start = Date.now();
  while (onlyRoom().revision === revision && Date.now() - start < 40_000) {
    await active.touchscreen.tap(200, 300);
    await active.waitForTimeout(400);
  }
  expect(onlyRoom().revision > revision, 'ШІ не походив за того, хто мовчить');
  standInAfter = 1e9;
  for (const page of [silent, active]) {
    await page.evaluate((limit) => (game.room.timing.standInAfter = limit), standInAfter);
  }
  await waitForTurn(active);
  await closeScreen(active);
}
