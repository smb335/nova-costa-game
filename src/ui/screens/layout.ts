/** Спільні частини екранів. */
import { button } from '../dom';

export const closeButton = (text = 'Закрити') => button('closeScreen', text);

export const screenHeader = (title: string, ...controls: string[]) =>
  `<header><h2>${title}</h2>${controls.join('')}</header>`;

export const columns = (...sections: string[]) =>
  `<div class="columns">${sections.map((section) => `<section>${section}</section>`).join('')}</div>`;

export const colored = (text: string | number, isBad: boolean) =>
  `<span class="${isBad ? 'bad' : 'good'}">${text}</span>`;
