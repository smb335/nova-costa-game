/** Колонії та поселення племен. */
import * as THREE from 'three';
import { seededRandom } from '../../game/grid';
import type { Colony, Village } from '../../game/types';
import { createCloth, ModelBuilder } from './ModelBuilder';

/** Висота землі відносно центра моделі. */
export type GroundHeight = (x: number, z: number) => number;

const FULL_TURN = Math.PI * 2;
const QUARTER_TURN = Math.PI / 2;
const WALL_COLORS = ['#cbb891', '#b89a6b', '#d8ccb0', '#a88558'];
const ROOF_COLORS = ['#7a3b26', '#8a4a2c', '#6d4a33', '#59493d'];

/* ---------- Частини будинків ---------- */

function createGableRoof(width: number, height: number, depth: number, overhang: number) {
  const edge = depth / 2 + overhang;
  const profile = new THREE.Shape();
  profile.moveTo(-edge, 0);
  profile.lineTo(0, height);
  profile.lineTo(edge, 0);
  profile.lineTo(edge - 0.012, -0.012);
  profile.lineTo(0, height - 0.018);
  profile.lineTo(-edge + 0.012, -0.012);
  return new THREE.ExtrudeGeometry(profile, { depth: width + 2 * overhang, bevelEnabled: false })
    .translate(0, 0, -width / 2 - overhang)
    .rotateY(QUARTER_TURN);
}

function createGableWall(width: number, height: number) {
  const triangle = new THREE.Shape();
  triangle.moveTo(-width / 2, 0);
  triangle.lineTo(width / 2, 0);
  triangle.lineTo(0, height);
  return new THREE.ExtrudeGeometry(triangle, { depth: 0.012, bevelEnabled: false });
}

interface HouseSize {
  width?: number;
  depth?: number;
  height?: number;
  beamColor?: string;
}

function createHouse(wallColor: string, roofColor: string, size: HouseSize = {}) {
  const { width = 0.24, depth = 0.17, height = 0.11, beamColor = '#4a3524' } = size;
  const house = new ModelBuilder();
  house.box([width, height + 0.08, depth], wallColor, [0, height / 2 - 0.04, 0]);
  house.add(createGableRoof(width, 0.115, depth, 0.022), roofColor, { at: [0, height, 0] });
  for (const side of [-1, 1]) {
    const wallX = (side * width) / 2;
    house.add(createGableWall(depth, 0.1), wallColor, {
      at: [wallX - (side > 0 ? 0.012 : 0), height, 0],
      turn: [0, QUARTER_TURN, 0],
    });
    for (const end of [-1, 1])
      house.box([0.014, height, 0.014], beamColor, [wallX, height / 2, (end * depth) / 2]);
  }
  house.box([width + 0.004, 0.01, depth + 0.006], beamColor, [0, height * 0.96, 0]);
  house.box([0.036, 0.068, 0.006], '#3a281a', [0.03, 0.034, depth / 2]); // двері
  for (const windowX of [-0.065, 0.092])
    house.box([0.03, 0.034, 0.006], '#e8c67a', [windowX, 0.066, depth / 2]);
  house.box([0.035, 0.11, 0.035], '#7d6f63', [-width * 0.28, height + 0.075, -0.03]); // димар
  return house;
}

function createChurch() {
  const church = createHouse('#ddd3bd', '#5a4a42', { width: 0.34, depth: 0.19, height: 0.15 });
  church.box([0.115, 0.36, 0.115], '#d3c8b0', [-0.2, 0.14, 0]);
  church.cone(0.098, 0.2, 4, '#4b3d38', [-0.2, 0.42, 0], [0, Math.PI / 4, 0]);
  church.box([0.01, 0.07, 0.01], '#caa84e', [-0.2, 0.55, 0]);
  church.box([0.036, 0.01, 0.01], '#caa84e', [-0.2, 0.557, 0]);
  church.box([0.03, 0.05, 0.004], '#2c2620', [-0.2, 0.25, 0.058]);
  return church;
}

function createFlag(color: string, height: number) {
  return new ModelBuilder()
    .cylinder([0.006, 0.008], height, '#4b3526', [0, height / 2, 0], undefined, 5)
    .add(createCloth(0.15, 0.09, 0.014, 45), color, { at: [0.08, height - 0.05, 0] });
}

export function createBarrels() {
  const barrels = new ModelBuilder();
  for (const [x, z] of [
    [0, 0],
    [0.05, 0.01],
    [0.02, 0.05],
  ])
    barrels.cylinder([0.02, 0.02], 0.045, '#77502e', [x, 0.022, z]);
  return barrels.box([0.05, 0.04, 0.05], '#9a7445', [-0.05, 0.02, 0.03], [0, 0.3, 0]);
}

/* ---------- Колонія ---------- */

/** `dockAngle` – напрямок до води або null, якщо колонія не на березі. */
export function createColony(
  colony: Colony,
  color: string,
  ground: GroundHeight,
  dockAngle: number | null,
): THREE.Mesh {
  const town = new ModelBuilder();
  const random = seededRandom(colony.tile * 31 + 7);
  town.place(createChurch(), [0, ground(0, 0), 0], random() * 6, 1.02);
  addHouses(town, Math.min(13, 3 + colony.population), ground, random);
  town.place(createFlag(color, 0.62), [0.16, ground(0.16, 0.08), 0.08]);
  if (colony.buildings.includes('fort')) addPalisade(town, ground);
  if (dockAngle !== null && colony.buildings.includes('dock')) addDock(town, ground, dockAngle);
  return town.toMesh();
}

/** Будинки розходяться спіраллю від церкви. */
function addHouses(town: ModelBuilder, count: number, ground: GroundHeight, random: () => number) {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399 + random() * 0.4;
    const radius = 0.27 + Math.sqrt((i + 0.5) / count) * 0.36;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = ground(x, z);
    if (y < 0.05) continue; // вода
    const house = createHouse(WALL_COLORS[i % 4], ROOF_COLORS[(i * 3 + 1) % 4]);
    town.place(house, [x, y, z], angle + QUARTER_TURN + (random() - 0.5) * 0.5, 0.8 + random() * 0.28);
    if (i % 4 === 1) town.place(createBarrels(), [x * 0.72, ground(x * 0.72, z * 0.72), z * 0.72], angle);
  }
}

function addPalisade(town: ModelBuilder, ground: GroundHeight) {
  const STAKES = 58;
  for (let i = 0; i < STAKES; i++) {
    const angle = (i / STAKES) * FULL_TURN;
    const x = Math.cos(angle) * 0.78;
    const z = Math.sin(angle) * 0.78;
    const y = ground(x, z);
    const isGate = i % 29 < 2;
    if (y < 0.03 || isGate) continue;
    town.cylinder([0.017, 0.02], 0.19, i % 3 ? '#6b4a2d' : '#7d5936', [x, y + 0.07, z], undefined, 5);
    town.cone(0.018, 0.035, 5, '#8b6a45', [x, y + 0.18, z]);
    if (i % 14 === 7) addWatchtower(town, x * 0.95, y, z * 0.95, angle);
  }
}

function addWatchtower(town: ModelBuilder, x: number, y: number, z: number, angle: number) {
  town.box([0.09, 0.012, 0.09], '#7d5936', [x, y + 0.2, z], [0, -angle, 0]);
  town.cone(0.075, 0.07, 4, '#6d4a33', [x, y + 0.33, z], [0, -angle + 0.78, 0]);
  for (const side of [-0.035, 0.035]) town.box([0.01, 0.3, 0.01], '#5a3f28', [x + side, y + 0.13, z]);
}

function addDock(town: ModelBuilder, ground: GroundHeight, angle: number) {
  const directionX = Math.cos(angle);
  const directionZ = Math.sin(angle);
  for (let i = 0; i < 9; i++) {
    const distance = 0.62 + i * 0.075;
    const x = directionX * distance;
    const z = directionZ * distance;
    town.box([0.066, 0.014, 0.14], i % 2 ? '#8d6c47' : '#7a5b3a', [x, 0.075, z], [0, -angle, 0]);
    if (i % 2 === 0) continue;
    for (const side of [-0.07, 0.07]) {
      town.cylinder(
        [0.01, 0.01],
        0.24,
        '#4b3827',
        [x - directionZ * side, 0, z + directionX * side],
        undefined,
        5,
      );
    }
  }
  const shedX = directionX * 0.62;
  const shedZ = directionZ * 0.62;
  town.place(createHouse('#a88558', '#59493d'), [shedX, Math.max(0.05, ground(shedX, shedZ)), shedZ], -angle);
}

/* ---------- Поселення племен ---------- */

export function createVillage(village: Village, color: string, ground: GroundHeight): THREE.Mesh {
  const camp = new ModelBuilder();
  const random = seededRandom(village.tile * 17);
  if (village.nation === 'iro' || village.nation === 'che') addLonghouses(camp, ground, random);
  else if (village.nation === 'tup' || village.nation === 'apa') addRoundHuts(camp, ground, random);
  else addPyramid(camp, ground, color);
  camp.place(createFlag(color, 0.5), [0.08, ground(0.08, 0.12), 0.12]);
  camp.place(createCampfire(), [0.12, ground(0.12, 0.22), 0.22]);
  return camp.toMesh();
}

const createCampfire = () =>
  new ModelBuilder()
    .cylinder([0.03, 0.035], 0.02, '#3a332c', [0, 0.01, 0])
    .cone(0.018, 0.05, 6, '#f08a2c', [0, 0.04, 0]);

function addLonghouses(camp: ModelBuilder, ground: GroundHeight, random: () => number) {
  const longhouse = new ModelBuilder();
  const roof = new THREE.CylinderGeometry(0.085, 0.085, 0.42, 12, 1, false, 0, Math.PI)
    .rotateZ(QUARTER_TURN)
    .rotateX(-QUARTER_TURN);
  longhouse.add(roof, '#8a6a43', { at: [0, 0.05, 0] });
  longhouse.box([0.42, 0.09, 0.17], '#7a5a37', [0, 0.02, 0]);
  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.TorusGeometry(0.087, 0.006, 4, 10, Math.PI);
    longhouse.add(rib, '#4d3823', { at: [i * 0.065, 0.05, 0], turn: [0, QUARTER_TURN, 0] });
  }
  longhouse.box([0.006, 0.09, 0.05], '#2a1d12', [0.212, 0.05, 0]);

  for (let i = 0; i < 6; i++) {
    const angle = i * 1.05 + 0.4;
    const x = Math.cos(angle) * (0.4 + random() * 0.14);
    const z = Math.sin(angle) * (0.4 + random() * 0.14);
    camp.place(longhouse, [x, ground(x, z), z], -angle + 0.7 + random() * 1.1, 0.95 + random() * 0.2);
  }
}

function addRoundHuts(camp: ModelBuilder, ground: GroundHeight, random: () => number) {
  const hut = new ModelBuilder()
    .cylinder([0.13, 0.135], 0.09, '#a08055', [0, 0.03, 0], undefined, 12)
    .cone(0.19, 0.17, 14, '#b79a5b', [0, 0.155, 0])
    .cone(0.12, 0.115, 14, '#a2854a', [0, 0.2, 0])
    .box([0.05, 0.075, 0.02], '#2a1d12', [0, 0.035, 0.127]);
  for (let i = 0; i < 7; i++) {
    const radius = i ? 0.47 : 0;
    const x = Math.cos(i * 1.047) * radius;
    const z = Math.sin(i * 1.047) * radius;
    camp.place(hut, [x, ground(x, z), z], random() * 6, 0.85 + random() * 0.3);
  }
}

function addPyramid(camp: ModelBuilder, ground: GroundHeight, color: string) {
  const base = ground(-0.12, -0.1);
  for (let level = 0; level < 5; level++) {
    const side = 0.62 - level * 0.11;
    camp.box([side, 0.13, side], level % 2 ? '#a89a80' : '#96886f', [
      -0.12,
      base - 0.02 + level * 0.11,
      -0.1,
    ]);
  }
  camp.box([0.14, 0.1, 0.14], '#b9ac90', [-0.12, base + 0.52, -0.1]);
  camp.box([0.16, 0.02, 0.16], color, [-0.12, base + 0.575, -0.1]);
  for (let step = 0; step < 6; step++) {
    camp.box([0.1, 0.02, 0.03], '#c3b698', [-0.12, base + 0.03 + step * 0.075, 0.225 - step * 0.05]);
  }
  const house = createHouse('#9d8f76', '#b39a5a', {
    width: 0.2,
    depth: 0.14,
    height: 0.09,
    beamColor: '#7d705b',
  });
  for (const [x, z, turn] of [
    [0.38, 0.1, 1.4],
    [0.34, -0.32, 0.7],
    [0.1, 0.46, 0],
    [-0.35, 0.44, -0.4],
  ]) {
    camp.place(house, [x, ground(x, z), z], turn);
  }
}
