/** Рівень графіки: ручний або автоматичний за швидкістю малювання. */
import type * as THREE from 'three';
import { isPhone } from '../ui/dom';
import { readStored, writeStored } from '../ui/storage';
import type { QualityLevel } from './materials';

const MAX_PIXEL_RATIO = [1, 1.25, 1.75];
const SHADOW_MAP_SIZE = [1024, 2048, isPhone ? 2048 : 4096];
/** Крок сітки рельєфу: чим менший, тим докладніша земля. */
const GRID_STEP = [0.15, isPhone ? 0.13 : 0.11, 0.09];
/** Час кадру в мілісекундах, за якого рівень треба знизити: під час перевірки та під час гри. */
const PROBE_LIMIT = [45, 30, 24];
const PLAY_LIMIT = [Infinity, 85, 62];
const FRAMES_TO_JUDGE = 40;

const saved = readStored<{ auto?: boolean; l?: QualityLevel }>('gfx', {});

export const graphics = {
  isAuto: saved.auto !== false,
  level: saved.l ?? ((isPhone ? 1 : 2) as QualityLevel),
  /** Додаткове зменшення роздільності, коли бракує навіть простого рівня. */
  resolutionScale: 1,
  frameTime: 0,
  gpuName: '',
  /** Браузер малює процесором, без відеокарти. */
  isSoftwareRendered: false,
};

export const defaultLevel: QualityLevel = isPhone ? 1 : 2;
export const shadowMapSize = () => SHADOW_MAP_SIZE[graphics.level];
export const reliefGridStep = () => GRID_STEP[graphics.level];
export const saveGraphics = () => writeStored('gfx', { auto: graphics.isAuto, l: graphics.level });

export function pixelRatio(): number {
  const lowLevelScale = graphics.level === 0 ? 0.85 : 1;
  return (
    Math.min(devicePixelRatio, MAX_PIXEL_RATIO[graphics.level]) * graphics.resolutionScale * lowLevelScale
  );
}

export function detectGpu(context: WebGLRenderingContext | WebGL2RenderingContext) {
  const info = context.getExtension('WEBGL_debug_renderer_info');
  graphics.gpuName = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
  graphics.isSoftwareRendered = /swiftshader|llvmpipe|basic render|software/i.test(graphics.gpuName);
  if (graphics.isSoftwareRendered && graphics.isAuto) graphics.level = 0;
}

/** Малює кілька кадрів і міряє час, змушуючи відеокарту дочекатися кінця роботи. */
export function measureFrameTime(renderer: THREE.WebGLRenderer, draw: () => void): number {
  const context = renderer.getContext();
  const pixel = new Uint8Array(4);
  const times: number[] = [];
  for (let i = 0; i < 4; i++) {
    const start = performance.now();
    draw();
    context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
    const time = performance.now() - start;
    if (i > 0) times.push(time); // перший кадр готує шейдери
    if (i === 1 && time > 250) break;
  }
  times.sort((a, b) => a - b);
  graphics.frameTime = times[times.length >> 1];
  return graphics.frameTime;
}

export const isProbeTooSlow = (frameTime: number) => frameTime > PROBE_LIMIT[graphics.level];

/** Стежить за плавністю під час гри. */
export const smoothness = {
  totalGap: 0,
  frames: 0,
  reset() {
    this.totalGap = this.frames = 0;
  },
  /** Повертає true, якщо останні кадри були надто повільними. */
  isTooSlow(gap: number): boolean {
    if (!graphics.isAuto || gap >= 900) return false; // вкладка могла бути прихована
    this.totalGap += gap;
    this.frames++;
    if (this.frames < FRAMES_TO_JUDGE) return false;
    const average = this.totalGap / this.frames;
    this.reset();
    return average > PLAY_LIMIT[graphics.level];
  },
};
