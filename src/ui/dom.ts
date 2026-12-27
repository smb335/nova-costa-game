/** Дрібні помічники для роботи зі сторінкою. */

export function element<Type extends HTMLElement = HTMLElement>(id: string): Type {
  const found = document.getElementById(id);
  if (!found) throw new Error(`На сторінці немає елемента #${id}`);
  return found as Type;
}

export const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export const isPhone = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
export const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let messageTimer: ReturnType<typeof setTimeout> | undefined;

/** Коротке повідомлення вгорі екрана. */
export function showMessage(text: string, milliseconds = 2300) {
  const message = element('message');
  message.textContent = text;
  message.style.display = 'block';
  clearTimeout(messageTimer);
  messageTimer = setTimeout(hideMessage, milliseconds);
}

export function hideMessage() {
  element('message').style.display = 'none';
}

interface ButtonOptions {
  /** Дані для дії: { tile: 5 } стане атрибутом data-tile="5". */
  data?: Record<string, string | number>;
  primary?: boolean;
  disabled?: boolean;
  /** Для кнопок-перемикачів: чи вибрано. */
  pressed?: boolean;
  label?: string;
  className?: string;
}

/** Кнопка, що запускає дію з реєстру (див. actions.ts). */
export function button(action: string, text: string, options: ButtonOptions = {}): string {
  const { data = {}, primary, disabled, pressed, label, className = '' } = options;
  const attributes = [
    `data-action="${action}"`,
    ...Object.entries(data).map(([name, value]) => `data-${name}="${value}"`),
    `class="${primary ? 'primary' : ''} ${className}"`,
    pressed === undefined ? '' : `aria-pressed="${pressed}"`,
    label ? `aria-label="${label}"` : '',
    disabled ? 'disabled' : '',
  ];
  return `<button ${attributes.filter(Boolean).join(' ')}>${text}</button>`;
}

export const listRow = (...cells: string[]) => `<div class="list-row">${cells.join('')}</div>`;
export const card = (...content: string[]) => `<div class="card">${content.join('')}</div>`;
export const buttonRow = (...buttons: string[]) => `<div class="row">${buttons.join('')}</div>`;

/** Число зі знаком: +5, −3, 0. */
export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0');

let pendingConfirmation = '';

/** Важливу дію підтверджують другим натисканням. Перше показує запитання й повертає false. */
export function confirmTwice(key: string, question: string): boolean {
  if (pendingConfirmation === key) {
    pendingConfirmation = '';
    return true;
  }
  pendingConfirmation = key;
  setTimeout(() => (pendingConfirmation = ''), 4000);
  showMessage(question, 4000);
  return false;
}
