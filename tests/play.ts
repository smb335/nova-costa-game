/**
 * Грає на самоті в справжньому браузері й ловить помилки: npm test
 * Знімки екрана лягають у tests/shots.
 */
import type { Page } from 'playwright-core';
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

const ROUNDS = 12;
const SCREENS = ['help', 'europe', 'diplomacy', 'settings'] as const;

await runInBrowser(async () => {
  const page = await openGame(DESKTOP);
  await takeShot(page, 'menu');
  await startNewGame(page);
  await takeShot(page, 'start');

  for (let round = 0; round < ROUNDS; round++) {
    await endTurn(page);
    await waitForScreen(page);
  }
  const turn = await page.evaluate(() => game.state.state.turn);
  for (const screen of SCREENS) {
    await page.evaluate((name) => game.screens.openScreen(name), screen);
    await takeShot(page, screen);
    await closeScreen(page);
  }

  // після перезавантаження партія має продовжитися
  await loadGame(page);
  await press(page, 'continueGame');
  await page.waitForSelector('#menu', { state: 'hidden' });
  const restored = await page.evaluate(() => game.state.state.turn);
  if (restored !== turn) errors.push(`Після перезавантаження раунд ${restored}, а був ${turn}`);

  const phone = await openGame(PHONE);
  await startNewGame(phone);
  await takeShot(phone, 'phone');

  for (const [name, options] of Object.entries({ desktop: DESKTOP, phone: PHONE })) {
    const player = await openGame(options);
    await startNewGame(player);
    await checkLanding(player, name);
  }
  console.log(`Зіграно раундів: ${turn - 1}`);
});

/** Підводить корабель до берега, висаджує солдата й засновує колонію. */
async function checkLanding(page: Page, name: string) {
  await page.evaluate(() => {
    const { state, isWater } = game.state;
    const { ALL_TILES, distance } = game.grid;
    const ship = state.units.find((unit) => unit.nation === state.me)!;
    const start = ship.tile;
    const shoreLength = (tile: number) => game.landing.landingTiles({ ...ship, tile }).length;
    const nearby = ALL_TILES.filter((tile) => isWater(tile) && distance(tile, start) < 12);
    ship.tile = nearby.sort((a, b) => shoreLength(b) - shoreLength(a))[0];
    game.mapView.refreshMap();
  });
  await page.evaluate(() => game.mapView.updateMarks());
  await page.keyboard.press('Space');
  await press(page, 'startLanding');
  await page.waitForTimeout(500);
  await takeShot(page, `landing-${name}`);

  const passengers = await page.evaluate(() => game.app.selectedUnit()!.cargo!.length);
  await press(page, 'choosePassenger', '[data-index="0"]');
  const mark = page.locator('.landing-mark').nth(1);
  const tile = Number(await mark.getAttribute('data-tile'));
  const box = (await mark.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  if (name === 'phone') await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  const landed = await page.evaluate((target) => game.state.unitsAt(target).length, tile);
  if (landed !== 1) errors.push(`${name}: на клітинці ${landed} юнітів замість одного`);

  await page.locator('[data-action="landAt"].primary, [data-action="landAt"]').first().click();
  const left = await page.evaluate(() => game.app.selectedUnit()?.cargo?.length);
  if (left !== 0) errors.push(`${name}: із ${passengers} людей на борту лишилося ${left}`);

  await endTurn(page);
  await waitForScreen(page);
  await closeScreen(page);
  const hasSettler = await page.evaluate(() => {
    const { state } = game.state;
    const settler = state.units.find((unit) => unit.nation === state.me && unit.kind === 'colonist');
    game.app.app.selectedUnitId = settler?.id ?? null;
    game.mapView.refreshMap();
    return !!settler;
  });
  if (!hasSettler) {
    errors.push(`${name}: немає колоніста на березі`);
    return;
  }
  await checkDisarming(page, name);
}

/** Солдат у своїй колонії складає зброю і стає мешканцем. */
async function checkDisarming(page: Page, name: string) {
  await page.evaluate(() => {
    const { state } = game.state;
    const own = state.units.filter((unit) => unit.nation === state.me);
    const settler = own.find((unit) => unit.kind === 'colonist')!;
    const soldier = own.find((unit) => unit.kind === 'soldier')!;
    soldier.tile = settler.tile;
    game.economy.foundColony(settler);
    game.orders.selectUnit(soldier.id);
  });
  await takeShot(page, `soldier-${name}`);
  await press(page, 'disarmTroop');
  await waitForScreen(page);
  await takeShot(page, `disarmed-${name}`);
  const { population, weapons, soldiers } = await page.evaluate(() => {
    const { state, coloniesOf } = game.state;
    const [colony] = coloniesOf(state.me);
    const soldiers = state.units.filter((unit) => unit.nation === state.me && unit.kind === 'soldier').length;
    return { population: colony.population, weapons: colony.stock.weapons, soldiers };
  });
  if (population !== 2 || weapons !== 10 || soldiers !== 0) {
    errors.push(`${name}: після роззброєння мешканців ${population}, зброї ${weapons}, солдатів ${soldiers}`);
  }
}
