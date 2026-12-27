/** Збирає модель із простих фігур. У світі одиниця – відстань від центра клітинки до кута. */
import * as THREE from 'three';
import { mergeGeometries, paintSolid } from '../geometry';
import { createSpeckledMaterial } from '../materials';

export type Vector = [x: number, y: number, z: number];

export interface Placement {
  at?: Vector;
  /** Поворот у радіанах навколо осей X, Y, Z. */
  turn?: Vector;
  scale?: Vector;
}

const matrixOf = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] }: Placement) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
    new THREE.Vector3(...scale),
  );

let sharedMaterial: THREE.Material | null = null;
const getMaterial = () =>
  (sharedMaterial ??= createSpeckledMaterial(0.28, { roughness: 0.85, side: THREE.DoubleSide }));

export class ModelBuilder {
  private parts: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, placement: Placement = {}): this {
    this.parts.push(paintSolid(shape.clone().applyMatrix4(matrixOf(placement)), color));
    return this;
  }

  /** Додає вже пофарбовану геометрію. */
  addPainted(shape: THREE.BufferGeometry): this {
    this.parts.push(shape);
    return this;
  }

  box(size: Vector, color: string, at: Vector, turn?: Vector): this {
    return this.add(new THREE.BoxGeometry(...size), color, { at, turn });
  }

  cylinder(
    radii: [top: number, bottom: number],
    height: number,
    color: string,
    at: Vector,
    turn?: Vector,
    sides = 8,
  ): this {
    return this.add(new THREE.CylinderGeometry(...radii, height, sides), color, { at, turn });
  }

  cone(radius: number, height: number, sides: number, color: string, at: Vector, turn?: Vector): this {
    return this.add(new THREE.ConeGeometry(radius, height, sides), color, { at, turn });
  }

  capsule(radius: number, length: number, color: string, at: Vector, turn?: Vector, scale?: Vector): this {
    return this.add(new THREE.CapsuleGeometry(radius, length, 3, 8), color, { at, turn, scale });
  }

  ball(radius: number, color: string, at: Vector, scale?: Vector): this {
    return this.add(new THREE.SphereGeometry(radius, 10, 8), color, { at, scale });
  }

  /** Вставляє копію іншої моделі. */
  place(model: ModelBuilder, at: Vector, turnY = 0, scale = 1): this {
    const matrix = matrixOf({ at, turn: [0, turnY, 0], scale: [scale, scale, scale] });
    for (const part of model.parts) this.parts.push(part.clone().applyMatrix4(matrix));
    return this;
  }

  toGeometry(): THREE.BufferGeometry {
    return mergeGeometries(this.parts);
  }

  toMesh(): THREE.Mesh {
    const mesh = new THREE.Mesh(this.toGeometry(), getMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** Прапор, що майорить: хвиляста площина. */
export function createCloth(width: number, height: number, wave: number, frequency: number) {
  const cloth = new THREE.PlaneGeometry(width, height, 6, 1);
  const { position } = cloth.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, wave * Math.sin(position.getX(i) * frequency));
  cloth.computeVertexNormals();
  return cloth;
}
