/** 3D-світ: сцена, камера, світло, малювання кадрів і вибір клітинки під курсором. */
import * as THREE from 'three';
import { MAP_HEIGHT, MAP_WIDTH } from '../game/grid';
import type { TerrainId, Tile } from '../game/types';
import { element, prefersReducedMotion } from '../ui/dom';
import { HEX_WIDTH, ROW_HEIGHT, tileAtPoint, tileCenter } from './coords';
import {
  detectGpu,
  graphics,
  isProbeTooSlow,
  measureFrameTime,
  pixelRatio,
  reliefGridStep,
  saveGraphics,
  shadowMapSize,
  smoothness,
} from './graphicsQuality';
import { mapUniforms, type QualityLevel } from './materials';
import { TerrainView } from './terrainView';

const SUN_DIRECTION = new THREE.Vector3(-12.5, 15, -10).normalize();
const MIN_DISTANCE = 5;
const MAX_DISTANCE = 40;
/** Вище за це рельєф не піднімається. */
const HIGHEST_PEAK = 4;
/** Крок, з яким шукаємо землю під курсором. */
const PICKING_STEP = 0.05;
/** Між кадрами хвиль на воді: середній рівень малює рідше. */
const WAVE_INTERVAL: Record<QualityLevel, number> = { 0: Infinity, 1: 48, 2: 32 };

/** Чого сцена не знає про решту гри. */
export interface WorldHost {
  /** Карти зараз не видно. */
  isHidden(): boolean;
  /** Поверх карти відкрито екран: анімацію води можна зупинити. */
  isCovered(): boolean;
  /** Змінився рівень графіки: треба заново розставити рослини. */
  onQualityChanged(): void;
  onSlowdown(): void;
  onContextLost(): void;
  /** Після кожного кадру: переставити підписи. */
  onDrawn(): void;
}

class World {
  readonly view = { x: 0, z: 0, distance: 14, yaw: 0, pitch: 0.8 };
  /** Моделі юнітів, колоній і поселень. */
  readonly models = new THREE.Group();
  terrain!: TerrainView;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.5, 220);
  private sun = new THREE.DirectionalLight('#ffe9c4', 2.35);
  private host!: WorldHost;
  private needsRedraw = true;
  private needsShadows = true;
  private lastFrame = 0;
  /** Де була камера, коли востаннє рахували тіні. */
  private shadowView = { x: 0, z: 0, distance: 0, yaw: 0 };

  attach(host: WorldHost) {
    this.host = host;
  }

  /** Створює сцену для нової карти. */
  async build(terrain: TerrainId[], onProgress: (progress: number) => void) {
    if (!this.renderer) this.renderer = this.createRenderer();
    else this.clearScene();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#b89c69');
    this.sun = new THREE.DirectionalLight('#ffe9c4', 2.35);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(shadowMapSize());
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.012;
    const sky = new THREE.HemisphereLight('#cfe6f5', '#6b6248', 0.72);
    this.scene.add(sky, this.sun, this.sun.target, this.models);

    this.shadowView.distance = 0;
    this.terrain = await TerrainView.create({
      scene: this.scene,
      terrain,
      sun: SUN_DIRECTION,
      gridStep: reliefGridStep(),
      onProgress,
    });
    this.terrain.setQuality(graphics.level);
  }

  private createRenderer(): THREE.WebGLRenderer {
    THREE.ColorManagement.legacyMode = false;
    const antialias = graphics.level === 2 && devicePixelRatio < 2;
    const renderer = new THREE.WebGLRenderer({ antialias, powerPreference: 'high-performance' });
    detectGpu(renderer.getContext());
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setPixelRatio(pixelRatio());
    renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (graphics.level > 0) {
        graphics.level--;
        saveGraphics();
      }
      this.host.onContextLost();
    });
    element('map').append(renderer.domElement);
    requestAnimationFrame((time) => this.onFrame(time));
    return renderer;
  }

  private clearScene() {
    this.models.clear();
    this.scene.traverse((object) => (object as THREE.Mesh).geometry?.dispose());
    this.terrain?.dispose();
    this.sun.dispose();
  }

  /* ---------- Кадри ---------- */

  /** Просить намалювати новий кадр. `withShadows` – якщо змінилися моделі. */
  redraw(withShadows = false) {
    this.needsRedraw = true;
    this.needsShadows ||= withShadows;
  }

  private onFrame(time: number) {
    requestAnimationFrame((next) => this.onFrame(next));
    if (this.host.isHidden()) return;
    const gap = time - this.lastFrame;
    const isCovered = this.host.isCovered();
    const wavesDue = !prefersReducedMotion && !isCovered && gap > WAVE_INTERVAL[graphics.level];
    if (!this.needsRedraw && !wavesDue) {
      if (isCovered) smoothness.reset();
      return;
    }
    if (smoothness.isTooSlow(gap) && graphics.level > 0) {
      this.setQuality((graphics.level - 1) as QualityLevel);
      this.host.onSlowdown();
    }
    this.lastFrame = time;
    this.needsRedraw = false;
    mapUniforms.time.value = time / 1000;
    this.draw();
  }

  private draw() {
    this.placeCamera();
    if (this.needsShadows || this.hasCameraMovedFar()) this.updateShadows();
    this.renderer!.render(this.scene, this.camera);
    this.host.onDrawn();
  }

  private hasCameraMovedFar(): boolean {
    const { view, shadowView } = this;
    const moved = Math.hypot(view.x - shadowView.x, view.z - shadowView.z) > view.distance * 0.18;
    const zoomed = Math.abs(view.distance / shadowView.distance - 1) > 0.25;
    return moved || zoomed || view.yaw !== shadowView.yaw;
  }

  /** Тіні та набір рослин оновлюємо лише навколо того, що видно. */
  private updateShadows() {
    const { x, z, distance, yaw } = this.view;
    this.needsShadows = false;
    this.shadowView = { x, z, distance, yaw };
    this.terrain.cullPlants(this.camera, distance * 0.32 + 1.5);
    const reach = Math.max(12, Math.min(34, distance * 1.05));
    const shadowCamera = this.sun.shadow.camera;
    Object.assign(shadowCamera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 90 });
    shadowCamera.updateProjectionMatrix();
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x - 25, 30, z - 20);
    this.renderer!.shadowMap.needsUpdate = true;
  }

  resize() {
    this.renderer!.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.redraw();
  }

  /* ---------- Якість ---------- */

  setQuality(level: QualityLevel) {
    graphics.level = level;
    graphics.resolutionScale = 1;
    smoothness.reset();
    this.renderer!.setPixelRatio(pixelRatio());
    const { shadow } = this.sun;
    if (shadow.mapSize.x !== shadowMapSize()) {
      shadow.mapSize.setScalar(shadowMapSize());
      shadow.map?.dispose();
      shadow.map = null as never; // Three.js створить нову потрібного розміру
    }
    this.terrain.setQuality(level);
    this.resize();
    this.redraw(true);
    saveGraphics();
    this.host.onQualityChanged();
  }

  measure = () => measureFrameTime(this.renderer!, () => this.draw());

  /** Знижує якість, доки кадр не стане достатньо швидким. */
  async tuneQuality() {
    if (!graphics.isAuto) {
      this.measure();
      return;
    }
    while (isProbeTooSlow(this.measure())) {
      if (graphics.level > 0) {
        this.setQuality((graphics.level - 1) as QualityLevel);
      } else if (graphics.resolutionScale > 0.6) {
        graphics.resolutionScale = graphics.resolutionScale > 0.8 ? 0.75 : 0.55;
        this.renderer!.setPixelRatio(pixelRatio());
        this.resize();
      } else {
        return;
      }
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  /* ---------- Камера ---------- */

  placeCamera() {
    const { view, camera } = this;
    view.x = Math.max(1, Math.min(MAP_WIDTH * HEX_WIDTH - 1, view.x));
    view.z = Math.max(0, Math.min(MAP_HEIGHT * ROW_HEIGHT - 1, view.z));
    const height = Math.sin(view.pitch) * view.distance;
    const back = Math.cos(view.pitch) * view.distance;
    camera.position.set(view.x + Math.sin(view.yaw) * back, height, view.z + Math.cos(view.yaw) * back);
    camera.lookAt(view.x, 0.15, view.z);
    camera.updateMatrixWorld();
  }

  lookAt(tile: Tile) {
    [this.view.x, this.view.z] = tileCenter(tile);
    this.redraw();
  }

  zoom(factor: number) {
    this.view.distance = Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, this.view.distance * factor));
    this.redraw();
  }

  /** Точка на рівні моря під курсором: за неї тягнуть карту. */
  groundPoint(screenX: number, screenY: number): THREE.Vector3 | null {
    const seaLevel = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.12);
    return this.rayThrough(screenX, screenY).intersectPlane(seaLevel, new THREE.Vector3());
  }

  private rayThrough(screenX: number, screenY: number): THREE.Ray {
    const raycaster = new THREE.Raycaster();
    const pointer = { x: (screenX / innerWidth) * 2 - 1, y: 1 - (screenY / innerHeight) * 2 };
    raycaster.setFromCamera(pointer, this.camera);
    return raycaster.ray;
  }

  /** Клітинка, яку видно під курсором. Гори затуляють те, що за ними, тож ідемо вздовж променя до рельєфу. */
  tileUnder(screenX: number, screenY: number): Tile | null {
    const { origin, direction } = this.rayThrough(screenX, screenY);
    const point = origin.clone();
    if (direction.y >= 0) return null;
    point.addScaledVector(direction, Math.max(0, (origin.y - HIGHEST_PEAK) / -direction.y));
    while (point.y > Math.max(0, this.heightAt(point.x, point.z)))
      point.addScaledVector(direction, PICKING_STEP);
    return tileAtPoint(point.x, point.z)?.tile ?? null;
  }

  /** Точка світу → пікселі екрана. `isVisible` false, якщо вона за камерою. */
  toScreen(x: number, y: number, z: number) {
    const point = new THREE.Vector3(x, y, z).project(this.camera);
    return {
      x: ((point.x + 1) / 2) * innerWidth,
      y: ((1 - point.y) / 2) * innerHeight,
      isVisible: point.z < 1,
    };
  }

  heightAt(x: number, z: number): number {
    return this.terrain.heightAt(x, z);
  }
}

export const world = new World();
