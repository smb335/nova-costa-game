/** Дрібні інструменти для побудови моделей із кольором у вершинах. */
import * as THREE from 'three';
import { noise } from './noise';

type Paint = (color: THREE.Color, x: number, y: number, z: number) => void;
type Bend = (x: number, y: number, z: number) => [x: number, y: number, z: number];

/** Зсуває кожну вершину. Нормалі перераховує сама. */
export function bend<Geometry extends THREE.BufferGeometry>(geometry: Geometry, move: Bend): Geometry {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, ...move(position.getX(i), position.getY(i), position.getZ(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Фарбує кожну вершину. */
export function paint<Geometry extends THREE.BufferGeometry>(geometry: Geometry, choose: Paint): Geometry {
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    choose(color, position.getX(i), position.getY(i), position.getZ(i));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function paintSolid<Geometry extends THREE.BufferGeometry>(
  geometry: Geometry,
  color: THREE.ColorRepresentation,
) {
  const solid = new THREE.Color(color);
  return paint(geometry, (vertex) => vertex.copy(solid));
}

/** Склеює частини в одну геометрію: відеокарта малює її за один раз. */
export function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arrays = flat.map((part) => part.attributes[name].array as Float32Array);
    const joined = new Float32Array(arrays.reduce((length, array) => length + array.length, 0));
    let offset = 0;
    for (const array of arrays) {
      joined.set(array, offset);
      offset += array.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(joined, 3));
  }
  return merged;
}

/** Об'єднує однакові вершини, щоб поверхня освітлювалася плавно. */
function weldVertices(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position } = geometry.attributes;
  const known = new Map<string, number>();
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const point = [position.getX(i), position.getY(i), position.getZ(i)];
    const key = point.map((value) => Math.round(value * 1e4)).join();
    if (!known.has(key)) {
      known.set(key, vertices.length / 3);
      vertices.push(...point);
    }
    indices.push(known.get(key)!);
  }
  const welded = new THREE.BufferGeometry();
  welded.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  welded.setIndex(indices);
  return welded;
}

export interface BlobOptions {
  radius: number;
  at: [x: number, y: number, z: number];
  /** Наскільки сплюснута по висоті. */
  flatten: number;
  seed: number;
  bottomColor: string;
  topColor: string;
  detail?: number;
}

/** Нерівна кулька: крона дерева або камінь. */
export function createBlob({ radius, at, flatten, seed, bottomColor, topColor, detail = 1 }: BlobOptions) {
  const geometry = weldVertices(new THREE.IcosahedronGeometry(radius, detail));
  bend(geometry, (x, y, z) => {
    const scale = 1 + 0.42 * noise((x / radius) * 1.9 + seed, (y / radius) * 1.9 + (z / radius) * 1.3);
    return [x * scale, y * scale * flatten, z * scale];
  });
  const bottom = new THREE.Color(bottomColor);
  const top = new THREE.Color(topColor);
  paint(geometry, (color, _x, y) => {
    const height = 0.45 + (y / radius / flatten) * 0.6;
    color.copy(bottom).lerp(top, Math.max(0, Math.min(1, height)));
  });
  return geometry.translate(...at);
}
