import { ExtrudeGeometry, Shape } from 'three';
import type { Grey0CardDefinition } from '../ir/types';

export function createGrey0ExtrudedCardGeometry(definition: Grey0CardDefinition): ExtrudeGeometry {
  const width = Math.max(0.1, definition.width);
  const height = Math.max(0.1, definition.height);
  const radius = Math.min(Math.max(0, definition.cornerRadius), width / 2, height / 2);
  const left = -width / 2;
  const right = width / 2;
  const bottom = -height / 2;
  const top = height / 2;

  const shape = new Shape();
  shape.moveTo(left + radius, bottom);
  shape.lineTo(right - radius, bottom);
  shape.quadraticCurveTo(right, bottom, right, bottom + radius);
  shape.lineTo(right, top - radius);
  shape.quadraticCurveTo(right, top, right - radius, top);
  shape.lineTo(left + radius, top);
  shape.quadraticCurveTo(left, top, left, top - radius);
  shape.lineTo(left, bottom + radius);
  shape.quadraticCurveTo(left, bottom, left + radius, bottom);

  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.01, definition.depth),
    bevelEnabled: false,
    bevelSegments: 3,
    bevelSize: Math.min(0.025, radius / 3),
    bevelThickness: Math.min(0.025, definition.depth / 3),
    curveSegments: 8,
    steps: 1,
  });
  geometry.translate(0, 0, -Math.max(0.01, definition.depth) / 2);
  geometry.computeVertexNormals();
  return geometry;
}
