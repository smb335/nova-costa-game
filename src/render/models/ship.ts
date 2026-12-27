/** Вітрильник: корпус із перерізів, вигнуті вітрила, такелаж. */
import * as THREE from 'three';
import { paint } from '../geometry';
import { createCloth, ModelBuilder } from './ModelBuilder';

const LENGTH = 0.95;
const QUARTER_TURN = Math.PI / 2;
const MAST = '#4a3524';
const SAIL = '#eee4cd';

/** Переріз корпусу: `along` від 0 (корма) до 1 (ніс). */
function hullSection(along: number) {
  const fullness = Math.sin(Math.PI * Math.min(1, 0.16 + along * 0.86)) ** 0.62;
  const bowTaper = along > 0.86 ? Math.max(0.04, (1 - along) / 0.14) : 1;
  return {
    halfWidth: 0.105 * fullness * bowTaper,
    deckHeight: 0.1 + 0.1 * (1 - along) ** 3 + 0.07 * along ** 4,
    keelHeight: -0.05 + 0.06 * along ** 6,
  };
}

function createHull(trimColor: string): THREE.BufferGeometry {
  const SECTIONS = 18;
  const POINTS = 10;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= SECTIONS; i++) {
    const along = i / SECTIONS;
    const { halfWidth, deckHeight, keelHeight } = hullSection(along);
    for (let j = 0; j <= POINTS; j++) {
      const angle = (j / POINTS) * Math.PI;
      const rise = 1 - Math.sin(angle) ** 0.7;
      positions.push(
        Math.cos(angle) * halfWidth * (1 - 0.12 * Math.max(0, rise)),
        keelHeight + (deckHeight - keelHeight) * rise,
        (along - 0.5) * LENGTH,
      );
    }
  }
  for (let i = 0; i < SECTIONS; i++) {
    for (let j = 0; j < POINTS; j++) {
      const here = i * (POINTS + 1) + j;
      const next = here + POINTS + 1;
      indices.push(here, next, here + 1, here + 1, next, next + 1);
    }
  }
  const smooth = new THREE.BufferGeometry();
  smooth.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  smooth.setIndex(indices);
  smooth.computeVertexNormals();

  const planks = new THREE.Color('#6b4426');
  const wetPlanks = new THREE.Color('#33231a');
  const trim = new THREE.Color(trimColor);
  return paint(smooth.toNonIndexed(), (color, _x, y, z) => {
    const { deckHeight } = hullSection(z / LENGTH + 0.5);
    const isTrim = y > deckHeight - 0.035 && y < deckHeight - 0.012;
    color.copy(y < 0.015 ? wetPlanks : isTrim ? trim : planks);
  });
}

function addDeck(ship: ModelBuilder) {
  const BOARDS = 18;
  for (let i = 0; i < BOARDS; i++) {
    const along = (i + 0.5) / BOARDS;
    const { halfWidth, deckHeight } = hullSection(along);
    const color = i % 2 ? '#a98556' : '#9c784b';
    ship.box([halfWidth * 1.86, 0.006, LENGTH / BOARDS + 0.001], color, [
      0,
      deckHeight - 0.022,
      (along - 0.5) * LENGTH,
    ]);
  }
  // кормова надбудова з вікнами
  ship.box([0.15, 0.075, 0.17], '#7a4f2d', [0, 0.215, -0.385]);
  ship.box([0.165, 0.01, 0.19], '#a98556', [0, 0.255, -0.385]);
  ship.box([0.13, 0.05, 0.006], '#e8c67a', [0, 0.2, -0.472]);
  for (const x of [-0.04, 0, 0.04]) ship.box([0.008, 0.055, 0.008], MAST, [x, 0.2, -0.475]);
}

function addSail(ship: ModelBuilder, width: number, height: number, y: number, z: number, belly: number) {
  const sail = new THREE.PlaneGeometry(width, height, 8, 6);
  const { position } = sail.attributes;
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i) / width;
    const up = position.getY(i) / height;
    position.setX(i, position.getX(i) * (1 - 0.12 * up));
    position.setZ(i, belly * (1 - 4 * across * across * 0.7) * (1 - 3.2 * up * up));
  }
  sail.computeVertexNormals();
  ship.add(sail, SAIL, { at: [0, y, z + 0.012] });
  ship.cylinder(
    [0.0055, 0.0055],
    width * 0.98,
    MAST,
    [0, y + height / 2, z + 0.008],
    [0, 0, QUARTER_TURN],
    5,
  );
}

function addMast(ship: ModelBuilder, z: number, size: number, hasTopSail: boolean) {
  ship.cylinder([0.006, 0.011], 0.72 * size, MAST, [0, 0.1 + 0.36 * size, z], undefined, 6);
  addSail(ship, 0.31 * size, 0.2 * size, 0.1 + 0.28 * size, z, 0.06);
  addSail(ship, 0.24 * size, 0.15 * size, 0.1 + 0.49 * size, z, 0.045);
  if (hasTopSail) addSail(ship, 0.16 * size, 0.09 * size, 0.1 + 0.635 * size, z, 0.03);
  for (const side of [-1, 1]) {
    for (const offset of [-0.05, 0.05]) {
      const at: [number, number, number] = [side * 0.052, 0.1 + 0.22 * size, z + offset * 0.5];
      ship.cylinder([0.0016, 0.0016], 0.5 * size, '#2f2620', at, [offset * 0.9, 0, side * 0.2], 3);
    }
  }
}

function addBowsprit(ship: ModelBuilder) {
  ship.cylinder([0.004, 0.008], 0.27, MAST, [0, 0.225, 0.56], [1.15, 0, 0], 5);
  const jib = new THREE.Shape();
  jib.moveTo(0, 0);
  jib.lineTo(0.3, 0);
  jib.lineTo(0.02, 0.38);
  ship.add(new THREE.ShapeGeometry(jib), SAIL, { at: [0, 0.21, 0.37], turn: [0, -QUARTER_TURN, 0] });
}

function addFlag(ship: ModelBuilder, color: string, y: number, z: number, size: number) {
  const cloth = createCloth(0.13 * size, 0.075 * size, 0.01, 50);
  ship.add(cloth, color, { at: [0, y, z + 0.065 * size], turn: [0, -QUARTER_TURN, 0] });
}

function addGuns(ship: ModelBuilder) {
  for (const side of [-1, 1]) {
    for (const z of [-0.2, -0.07, 0.06, 0.19]) {
      ship.box([0.004, 0.024, 0.026], '#241a13', [side * 0.107, 0.052, z]);
      ship.cylinder([0.005, 0.006], 0.035, '#2b2d2e', [side * 0.118, 0.052, z], [0, 0, QUARTER_TURN], 6);
    }
  }
}

export function createShip(flagColor: string, isWarship: boolean): THREE.Mesh {
  const ship = new ModelBuilder().addPainted(createHull(isWarship ? '#d8b45a' : '#a67b45'));
  addDeck(ship);
  const masts = isWarship
    ? [
        [-0.25, 0.78],
        [0.03, 1],
        [0.29, 0.86],
      ]
    : [
        [-0.2, 0.8],
        [0.16, 0.95],
      ];
  for (const [z, size] of masts) addMast(ship, z, size, isWarship);
  addBowsprit(ship);
  addFlag(ship, flagColor, isWarship ? 0.83 : 0.79, isWarship ? 0.03 : 0.16, 1);
  ship.cylinder([0.003, 0.003], 0.16, MAST, [0, 0.33, -0.47], [-0.2, 0, 0], 4);
  addFlag(ship, flagColor, 0.38, -0.49, 1.1);
  if (isWarship) addGuns(ship);
  return ship.toMesh();
}
