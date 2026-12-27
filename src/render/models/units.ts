/** Модель для кожного виду юнітів. */
import type * as THREE from 'three';
import type { NationId, UnitKind } from '../../game/types';
import { createBarrels } from './buildings';
import { ModelBuilder } from './ModelBuilder';
import { createCannon, createHorse, createPerson, createWagon } from './people';
import { createShip } from './ship';

/** Люди трохи більші за справжній масштаб, інакше їх не видно з висоти. */
const PEOPLE_SCALE = 1.36;

class Squad extends ModelBuilder {
  stand(model: ModelBuilder, x: number, z: number, turn = 0, scale = 1): this {
    return this.place(model, [x * PEOPLE_SCALE, 0, z * PEOPLE_SCALE], turn, scale * PEOPLE_SCALE);
  }

  ride(rider: ModelBuilder, x: number, z: number, saddleHeight: number): this {
    return this.place(rider, [x * PEOPLE_SCALE, saddleHeight * PEOPLE_SCALE, z], 0, PEOPLE_SCALE);
  }
}

function createSoldiers(color: string) {
  const soldier = createPerson({ coat: color, hat: 'tricorn', carries: ['musket'] });
  const squad = new Squad();
  for (const [x, z] of [
    [-0.12, 0.07],
    [0, 0.09],
    [0.12, 0.07],
    [-0.06, -0.05],
    [0.06, -0.05],
  ])
    squad.stand(soldier, x, z);
  return squad;
}

function createDragoons(color: string) {
  const rider = createPerson({ coat: color, hat: 'tricorn', carries: ['musket'], isRiding: true });
  const squad = new Squad();
  for (const { horse, x, z } of [
    { horse: '#5e3b24', x: -0.1, z: 0.05 },
    { horse: '#3f2a1d', x: 0.1, z: -0.02 },
  ]) {
    squad.stand(createHorse(horse), x, z, 0, 1.12).ride(rider, x, (z - 0.01) * PEOPLE_SCALE, 0.13);
  }
  return squad;
}

function createScouts() {
  const rider = createPerson({
    coat: '#6b7340',
    hat: 'wide',
    carries: ['musket'],
    isRiding: true,
    isCivilian: true,
  });
  const guide = createPerson({ coat: '#8a6b45', hat: 'wide', carries: ['backpack'], isCivilian: true });
  return new Squad()
    .stand(createHorse('#a77c4e'), 0, 0, 0, 1.15)
    .ride(rider, 0, -0.01, 0.135)
    .stand(guide, 0.15, -0.04, 0.2);
}

function createColonists() {
  const farmer = createPerson({
    coat: '#7a6a50',
    hat: 'wide',
    breeches: '#5d5040',
    carries: ['tool', 'backpack'],
    isCivilian: true,
  });
  const craftsman = createPerson({
    coat: '#5d7488',
    hat: 'wide',
    breeches: '#6b5a45',
    carries: ['tool'],
    isCivilian: true,
  });
  const woman = createPerson({ coat: '#8c4a3a', breeches: '#8c4a3a', hair: '#6b4425', isCivilian: true });
  return new Squad()
    .stand(farmer, -0.1, 0.05, 0.2)
    .stand(craftsman, 0.06, 0.09, -0.2)
    .stand(woman, 0.03, -0.07)
    .place(createBarrels(), [0.2, 0, -0.09], 0, 1.3);
}

function createGunners(color: string) {
  const gunner = createPerson({ coat: color, hat: 'tricorn' });
  return new Squad()
    .stand(createCannon(), 0, 0.05, 0, 1.15)
    .stand(gunner, -0.15, -0.05, 0.4)
    .stand(gunner, 0.15, -0.03, -0.4)
    .stand(gunner, -0.12, 0.13, 0.9);
}

function createWarriors(color: string, nation: NationId) {
  const coats: Partial<Record<NationId, string>> = { tup: '#a8653f', inc: '#c9b48a' };
  const warrior = createPerson({
    coat: coats[nation] ?? '#9a7347',
    hat: 'feathers',
    breeches: '#7a5232',
    skin: nation === 'inc' ? '#a5673f' : '#a8653f',
    hair: '#17110d',
    featherColor: color,
    carries: ['spear'],
    isCivilian: true,
  });
  const squad = new Squad();
  for (const [x, z] of [
    [-0.11, 0.05],
    [0.01, 0.09],
    [0.12, 0.03],
    [-0.03, -0.07],
  ])
    squad.stand(warrior, x, z, (x + z) * 2);
  return squad;
}

export function createUnitModel(kind: UnitKind, color: string, nation: NationId): THREE.Mesh {
  switch (kind) {
    case 'trader':
    case 'warship':
      return createShip(color, kind === 'warship');
    case 'soldier':
      return createSoldiers(color).toMesh();
    case 'dragoon':
      return createDragoons(color).toMesh();
    case 'scout':
      return createScouts().toMesh();
    case 'colonist':
      return createColonists().toMesh();
    case 'cannon':
      return createGunners(color).toMesh();
    case 'wagon':
      return new Squad().stand(createWagon(), 0, -0.13, 0, 0.92).toMesh();
    case 'warrior':
      return createWarriors(color, nation).toMesh();
  }
}
