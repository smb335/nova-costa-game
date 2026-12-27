/** Спільне для перевірок у браузері: запускає гру на місцевому сервері та відкриває Chrome. */
import { mkdirSync } from 'node:fs';
import { type Browser, type BrowserContextOptions, chromium, type Page } from 'playwright-core';
import { createServer } from 'vite';

const SHOTS = 'tests/shots';
const TIMEOUT = 60_000;

/** Модулі гри, доступні перевіркам на сторінці через `game`. */
const MODULES = {
  app: '/src/ui/app.ts',
  database: '/src/online/database.ts',
  diplomacy: '/src/game/diplomacy.ts',
  economy: '/src/game/economy.ts',
  grid: '/src/game/grid.ts',
  landing: '/src/ui/landing.ts',
  lobby: '/src/online/lobby.ts',
  mapView: '/src/ui/mapView.ts',
  orders: '/src/ui/orders.ts',
  room: '/src/online/room.ts',
  screens: '/src/ui/screens/index.ts',
  state: '/src/game/state.ts',
};

declare global {
  var game: {
    app: typeof import('../src/ui/app');
    database: typeof import('../src/online/database');
    diplomacy: typeof import('../src/game/diplomacy');
    economy: typeof import('../src/game/economy');
    grid: typeof import('../src/game/grid');
    landing: typeof import('../src/ui/landing');
    lobby: typeof import('../src/online/lobby');
    mapView: typeof import('../src/ui/mapView');
    orders: typeof import('../src/ui/orders');
    room: typeof import('../src/online/room');
    screens: typeof import('../src/ui/screens');
    state: typeof import('../src/game/state');
  };
}

export const errors: string[] = [];
export const DESKTOP: BrowserContextOptions = { viewport: { width: 1280, height: 800 } };
export const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
};

let browser: Browser;
let address: string;

/** Запускає перевірку й завершує програму з помилкою, якщо гра хоч раз зламалася. */
export async function runInBrowser(check: () => Promise<void>) {
  mkdirSync(SHOTS, { recursive: true });
  const server = await createServer({ server: { port: 5199, hmr: false }, logLevel: 'error' });
  await server.listen();
  address = server.resolvedUrls!.local[0];
  // CHROME – шлях до браузера, якщо Chrome встановлено не там, де звичайно
  const executablePath = process.env.CHROME;
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  try {
    await check();
  } catch (error) {
    errors.push(error instanceof Error ? (error.stack ?? error.message) : String(error));
  }
  await browser.close();
  await server.close();
  if (errors.length) {
    console.error(`ПОМИЛКИ:\n${errors.join('\n')}`);
    process.exit(1);
  }
  console.log('Усе гаразд');
}

export async function openGame(options: BrowserContextOptions, prepare?: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  page.on('pageerror', (error) => errors.push(error.stack ?? String(error)));
  page.on('console', (message) => {
    const isOurs = message.type() === 'error' && !message.text().includes('Failed to load resource');
    if (isOurs) errors.push(message.text());
  });
  await page.route(
    (url) => !url.href.startsWith(address),
    (route) => route.abort(),
  );
  // tsx додає до функцій виклик __name, якого на сторінці немає
  await page.addInitScript('window.__name = (value) => value');
  await prepare?.(page);
  await loadGame(page);
  return page;
}

export async function loadGame(page: Page) {
  await page.goto(address);
  const imports = Object.entries(MODULES).map(([name, path]) => `import * as ${name} from '${path}';`);
  await page.addScriptTag({
    type: 'module',
    content: `${imports.join('\n')}\nwindow.game = { ${Object.keys(MODULES).join(', ')} };`,
  });
  await page.waitForFunction(() => !!window.game);
}

export const press = (page: Page, action: string, extra = '') =>
  page.click(`[data-action="${action}"]${extra}`);
export const takeShot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });
export const waitForScreen = (page: Page) => page.waitForSelector('#screen.open');
export const closeScreen = (page: Page) => page.evaluate(() => game.screens.closeScreen());

export async function startNewGame(page: Page) {
  await press(page, 'newGame');
  await waitForScreen(page);
  await closeScreen(page);
}

export async function endTurn(page: Page) {
  await closeScreen(page);
  await page.click('#end-turn');
}
