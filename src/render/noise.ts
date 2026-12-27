/** Шум Перліна для рельєфу та форми рослин. */
import { seededRandom } from '../game/grid';

const FULL_TURN = Math.PI * 2;

const permutation = Array.from({ length: 256 }, (_, i) => i);
const shuffle = seededRandom(7);
for (let i = 255; i > 0; i--) {
  const j = Math.floor(shuffle() * (i + 1));
  [permutation[i], permutation[j]] = [permutation[j], permutation[i]];
}
const gradientX = permutation.map((value) => Math.cos((value / 256) * FULL_TURN));
const gradientY = permutation.map((value) => Math.sin((value / 256) * FULL_TURN));

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Плавне випадкове значення приблизно від −1 до 1. */
export function noise(x: number, y: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const fx = x - left;
  const fy = y - top;
  const u = fade(fx);
  const v = fade(fy);
  const a = permutation[left & 255] + top;
  const b = permutation[(left + 1) & 255] + top;
  const topLeft = a & 255;
  const topRight = b & 255;
  const bottomLeft = (a + 1) & 255;
  const bottomRight = (b + 1) & 255;
  const n00 = gradientX[topLeft] * fx + gradientY[topLeft] * fy;
  const n10 = gradientX[topRight] * (fx - 1) + gradientY[topRight] * fy;
  const n01 = gradientX[bottomLeft] * fx + gradientY[bottomLeft] * (fy - 1);
  const n11 = gradientX[bottomRight] * (fx - 1) + gradientY[bottomRight] * (fy - 1);
  return 1.5 * (n00 + (n10 - n00) * u + (n01 - n00) * v + (n00 - n10 - n01 + n11) * u * v);
}

/** Повертає й збільшує координати, щоб шари шуму не збігалися. */
const nextOctave = (x: number, y: number): [number, number] => [x * 1.62 - y * 1.18, x * 1.18 + y * 1.62];

/** Сума кількох шарів шуму: великі форми з дрібними деталями. */
export function layeredNoise(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * noise(x, y);
    [x, y] = nextOctave(x, y);
    amplitude *= 0.5;
  }
  return sum;
}

/** Гострі гребені для гір. */
export function ridgedNoise(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.55;
  let previous = 1;
  for (let i = 0; i < octaves; i++) {
    const ridge = (1 - Math.abs(noise(x, y) * 1.25)) ** 2;
    sum += amplitude * ridge * previous;
    previous = Math.min(1, ridge * 1.4);
    [x, y] = nextOctave(x, y);
    amplitude *= 0.5;
  }
  return sum;
}
