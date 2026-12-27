/** Люди, коні, гармати та обози. */
import * as THREE from 'three';
import { ModelBuilder } from './ModelBuilder';

const QUARTER_TURN = Math.PI / 2;
const BOTH_SIDES = [-1, 1];

export interface PersonLook {
  coat: string;
  hat?: 'tricorn' | 'wide' | 'feathers';
  breeches?: string;
  skin?: string;
  hair?: string;
  featherColor?: string;
  /** Без перев'язі та пояса, як у солдатів. */
  isCivilian?: boolean;
  isRiding?: boolean;
  carries?: ('musket' | 'spear' | 'tool' | 'backpack')[];
}

export function createPerson(look: PersonLook): ModelBuilder {
  const {
    coat,
    isRiding = false,
    isCivilian = false,
    skin = '#c98f68',
    hair = '#3b2a1c',
    carries = [],
  } = look;
  const person = new ModelBuilder();
  const breeches = isRiding ? '#e6dcc4' : (look.breeches ?? '#d9cfb8');
  for (const side of BOTH_SIDES) {
    const legTurn: [number, number, number] = [isRiding ? -0.9 : 0, 0, isRiding ? side * 0.45 : 0];
    person.capsule(0.0125, 0.055, breeches, [side * 0.018, 0.045, isRiding ? 0.02 : side * 0.008], legTurn);
    person.box([0.022, 0.016, 0.036], '#241b15', [side * (isRiding ? 0.045 : 0.018), 0.008, 0.008]);
  }
  person.cylinder([0.026, 0.043], 0.085, coat, [0, 0.115, 0], undefined, 10);
  person.capsule(0.026, 0.03, coat, [0, 0.155, 0], undefined, [1.15, 1, 0.8]);
  if (!isCivilian) {
    person.box([0.008, 0.1, 0.056], '#f1ead9', [0, 0.145, 0], [0, 0, 0.62]);
    person.box([0.07, 0.008, 0.055], '#f1ead9', [0, 0.118, 0]);
  }
  for (const side of BOTH_SIDES)
    person.capsule(0.0105, 0.05, coat, [side * 0.041, 0.14, 0.012], [-0.5, 0, side * 0.22]);
  person.ball(0.0225, skin, [0, 0.212, 0]);
  person.ball(0.0235, hair, [0, 0.217, -0.006], [1, 0.9, 0.9]);
  addHat(person, look);
  for (const item of carries) addItem(person, item);
  return person;
}

function addHat(person: ModelBuilder, { hat, featherColor = '#b8402c' }: PersonLook) {
  if (hat === 'tricorn') {
    person.cone(0.052, 0.022, 3, '#1d1b1c', [0, 0.234, 0], [0, Math.PI, 0]);
    person.ball(0.021, '#1d1b1c', [0, 0.238, 0], [1, 0.75, 1]);
  } else if (hat === 'wide') {
    person.cylinder([0.046, 0.046], 0.005, '#5b4128', [0, 0.23, 0], undefined, 14);
    person.cylinder([0.018, 0.023], 0.026, '#5b4128', [0, 0.244, 0]);
  } else if (hat === 'feathers') {
    for (let i = -2; i <= 2; i++) {
      person.cone(
        0.006,
        0.055,
        4,
        i % 2 ? '#efe7d6' : featherColor,
        [i * 0.009, 0.253, -0.012],
        [-0.25, 0, -i * 0.28],
      );
    }
  }
}

function addItem(person: ModelBuilder, item: NonNullable<PersonLook['carries']>[number]) {
  switch (item) {
    case 'musket':
      person.cylinder([0.0035, 0.0045], 0.2, '#3d3f42', [0.05, 0.2, 0.03], [0.12, 0, -0.08], 5);
      person.box([0.009, 0.08, 0.014], '#5a3a22', [0.044, 0.115, 0.022], [0.12, 0, -0.08]);
      break;
    case 'spear':
      person.cylinder([0.0035, 0.0035], 0.27, '#6b4a2d', [0.052, 0.14, 0.03], undefined, 5);
      person.cone(0.008, 0.03, 4, '#b9b3a6', [0.052, 0.29, 0.03]);
      break;
    case 'tool':
      person.cylinder([0.004, 0.004], 0.16, '#6b4a2d', [0.05, 0.14, 0.035], [0.2, 0, -0.3], 5);
      person.box([0.045, 0.012, 0.01], '#5f666b', [0.074, 0.215, 0.05], [0.2, 0, -0.3]);
      break;
    case 'backpack':
      person.box([0.045, 0.05, 0.03], '#7a5a37', [0, 0.155, -0.035]);
      break;
  }
}

export function createHorse(color: string): ModelBuilder {
  const DARK = '#2a1c13';
  const horse = new ModelBuilder();
  horse.capsule(0.05, 0.11, color, [0, 0.15, 0], [QUARTER_TURN, 0, 0], [0.92, 1, 1.06]);
  horse.ball(0.052, color, [0, 0.158, -0.06], [1, 1.05, 1.1]);
  horse.capsule(0.024, 0.075, color, [0, 0.215, 0.1], [0.65, 0, 0], [0.9, 1, 1.2]); // шия
  horse.capsule(0.017, 0.045, color, [0, 0.258, 0.155], [1.75, 0, 0]); // голова
  horse.box([0.007, 0.09, 0.03], DARK, [0, 0.232, 0.083], [0.65, 0, 0]); // грива
  for (const side of BOTH_SIDES) {
    horse.cone(0.007, 0.02, 4, color, [side * 0.01, 0.285, 0.13]);
    for (const legZ of [-0.07, 0.075]) {
      horse.cylinder([0.014, 0.009], 0.075, color, [side * 0.03, 0.092, legZ], undefined, 6);
      horse.cylinder([0.008, 0.008], 0.06, color, [side * 0.03, 0.035, legZ], undefined, 6);
      horse.cylinder([0.011, 0.012], 0.014, DARK, [side * 0.03, 0.007, legZ], undefined, 6);
    }
  }
  horse.capsule(0.012, 0.075, DARK, [0, 0.12, -0.125], [0.25, 0, 0]); // хвіст
  return horse;
}

function createWheel(radius: number): ModelBuilder {
  const WOOD = '#5e4025';
  const wheel = new ModelBuilder();
  wheel.add(new THREE.TorusGeometry(radius, radius * 0.13, 5, 16), WOOD);
  for (let i = 0; i < 4; i++) {
    wheel.box([radius * 1.9, radius * 0.12, radius * 0.12], WOOD, [0, 0, 0], [0, 0, (i * Math.PI) / 4]);
  }
  return wheel.cylinder(
    [radius * 0.18, radius * 0.18],
    radius * 0.35,
    '#3a2817',
    [0, 0, 0],
    [QUARTER_TURN, 0, 0],
  );
}

export function createCannon(): ModelBuilder {
  const barrelTurn: [number, number, number] = [QUARTER_TURN - 0.12, 0, 0];
  const cannon = new ModelBuilder();
  cannon.cylinder([0.02, 0.03], 0.21, '#4a4f4c', [0, 0.085, 0.05], barrelTurn, 12);
  cannon.cylinder([0.024, 0.024], 0.012, '#5d6460', [0, 0.098, 0.15], barrelTurn, 12);
  cannon.ball(0.016, '#4a4f4c', [0, 0.07, -0.062]);
  cannon.box([0.045, 0.03, 0.2], '#6d4a2b', [0, 0.055, -0.05], [0.22, 0, 0]);
  for (const side of BOTH_SIDES) cannon.place(createWheel(0.062), [side * 0.06, 0.062, 0.03], QUARTER_TURN);
  return cannon;
}

export function createWagon(): ModelBuilder {
  const wagon = new ModelBuilder();
  wagon.box([0.13, 0.035, 0.26], '#7d5936', [0, 0.09, 0]);
  for (const side of BOTH_SIDES) {
    wagon.box([0.008, 0.045, 0.26], '#6b4a2d', [side * 0.065, 0.125, 0]);
    for (const wheelZ of [-0.085, 0.09])
      wagon.place(createWheel(0.05), [side * 0.083, 0.05, wheelZ], QUARTER_TURN);
  }
  const canopy = new THREE.CylinderGeometry(0.078, 0.078, 0.25, 14, 1, true, -QUARTER_TURN, Math.PI).rotateX(
    -QUARTER_TURN,
  );
  wagon.add(canopy, '#e3dac5', { at: [0, 0.14, 0] });
  for (let i = -1; i <= 1; i++) {
    wagon.add(new THREE.TorusGeometry(0.079, 0.004, 4, 12, Math.PI), '#cfc4aa', { at: [0, 0.14, i * 0.1] });
  }
  wagon.box([0.01, 0.01, 0.16], '#5a3f28', [0, 0.08, 0.2]);
  wagon.place(createHorse('#8a6240'), [-0.045, 0, 0.34], 0, 0.86);
  return wagon.place(createHorse('#5e4029'), [0.045, 0, 0.34], 0, 0.86);
}
