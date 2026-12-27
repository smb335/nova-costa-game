/** Миша, дотик і клавіатура. */
import { world } from '../render/world';
import { runAction } from './actions';
import { app } from './app';
import { element } from './dom';
import { cancelLanding, isLandingStarted } from './landing';
import { tileAtPointer } from './labels';
import { listenToMinimap, updateMinimap } from './minimap';
import { clickTile, endTurn, orderTo, selectNextUnit } from './orders';
import { closeScreen, currentScreen } from './screens';
import { hideTooltip, updateTooltip } from './tooltip';

const DRAG_THRESHOLD = 6;
const RIGHT_BUTTON = 2;

interface Press {
  startX: number;
  startY: number;
  button: number;
  /** Точка землі, яку «тримає» палець. */
  anchor: { x: number; z: number } | null;
  isDrag: boolean;
}

export function listenToMap() {
  const map = element('map');
  const pointers = new Map<number, { x: number; y: number }>();
  let press: Press | null = null;
  let pinchDistance = 0;

  const zoom = (factor: number) => {
    world.zoom(factor);
    updateMinimap();
  };

  const pinch = () => {
    const [first, second] = [...pointers.values()];
    const distance = Math.hypot(first.x - second.x, first.y - second.y);
    if (pinchDistance) zoom(pinchDistance / distance);
    pinchDistance = distance;
  };

  const drag = (anchor: NonNullable<Press['anchor']>, event: PointerEvent) => {
    const point = world.groundPoint(event.clientX, event.clientY);
    if (!point) return;
    world.view.x += anchor.x - point.x;
    world.view.z += anchor.z - point.z;
    world.placeCamera();
    world.redraw();
    updateMinimap();
  };

  map.addEventListener('contextmenu', (event) => event.preventDefault());

  map.addEventListener('pointerdown', (event) => {
    app.isTouch = event.pointerType === 'touch';
    map.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    press = {
      startX: event.clientX,
      startY: event.clientY,
      button: event.button,
      anchor: world.groundPoint(event.clientX, event.clientY),
      isDrag: pointers.size > 1,
    };
    pinchDistance = 0;
    hideTooltip();
  });

  map.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId) || !press) {
      if (event.pointerType === 'mouse') updateTooltip(event);
      return;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      press.isDrag = true;
      pinch();
      return;
    }
    press.isDrag ||= Math.hypot(event.clientX - press.startX, event.clientY - press.startY) > DRAG_THRESHOLD;
    if (press.isDrag && press.anchor) drag(press.anchor, event);
  });

  const release = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId) || pointers.size) return;
    const isClick = event.type === 'pointerup' && press && !press.isDrag && !app.isBusy;
    if (isClick) {
      const tile = tileAtPointer(event.clientX, event.clientY);
      if (press!.button === RIGHT_BUTTON) void orderTo(tile);
      else clickTile(tile);
    }
    press = null;
  };
  map.addEventListener('pointerup', release);
  map.addEventListener('pointercancel', release);
  map.addEventListener('pointerleave', hideTooltip);

  map.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoom(Math.exp(event.deltaY * 0.0012));
    },
    { passive: false },
  );
  listenToMinimap();
  addEventListener('resize', () => world.resize());
}

export function listenToButtonsAndKeys() {
  addEventListener('click', (event) => {
    const target = event.target as Element;
    const control = target.closest<HTMLButtonElement>('[data-action]');
    if (control) {
      if (!control.disabled) runAction(control.dataset.action!, control.dataset);
    } else if (target.id === 'screen') {
      closeScreen();
    }
  });
  addEventListener('keydown', onKeyDown);
}

function onKeyDown(event: KeyboardEvent) {
  const target = event.target as HTMLElement;
  const isPressKey = event.key === 'Enter' || event.key === ' ';
  if (app.isMenuOpen) {
    if (event.key === 'Enter' && target.id === 'room-code') runAction('joinRoom');
    return;
  }
  if (event.key === 'Escape') {
    if (currentScreen()) closeScreen();
    else if (isLandingStarted()) cancelLanding();
    return;
  }
  if (currentScreen()) {
    if (isPressKey && target.matches('g[data-action]')) {
      event.preventDefault();
      runAction(target.dataset.action!, target.dataset);
    } else if (event.key === 'Enter' && currentScreen() === 'report' && !target.matches('button')) {
      closeScreen();
    }
    return;
  }
  if (isPressKey && target.matches('button')) return; // кнопку натисне сам браузер

  switch (event.code) {
    case 'Space':
      event.preventDefault();
      if (!app.isBusy) selectNextUnit();
      break;
    case 'Enter':
      void endTurn();
      break;
    case 'KeyQ':
    case 'KeyE':
      world.view.yaw += event.code === 'KeyQ' ? 0.26 : -0.26;
      world.redraw();
      break;
  }
}
