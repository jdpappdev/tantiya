import polygonClipping from 'polygon-clipping';

export const pointDistance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

export function polygonArea(points) {
  const origin = points[0];
  let twiceArea = 0;
  for (let index = 1; index + 1 < points.length; index++) {
    const a = points[index];
    const b = points[index + 1];
    twiceArea += (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);
  }
  return Math.abs(twiceArea) / 2;
}

const epsilon = 1e-7;
const between = (value, a, b) => value >= Math.min(a, b) - epsilon && value <= Math.max(a, b) + epsilon;
const turn = (a, b, c) => {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return Math.abs(cross) <= epsilon ? 0 : Math.sign(cross);
};

function edgesMeet(a, b, c, d) {
  const on = (p, q, point) => turn(p, q, point) === 0 &&
    between(point.x, p.x, q.x) && between(point.y, p.y, q.y);
  return (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) ||
    on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}

export function validateTrace(points) {
  if (points.length < 3) throw new Error('Mark at least three corners.');
  if (polygonArea(points) <= epsilon) throw new Error('Trace an outline with a measurable area.');
  for (let index = 0; index < points.length; index++) {
    const next = (index + 1) % points.length;
    if (pointDistance(points[index], points[next]) <= epsilon) throw new Error('Mark a different point for each corner.');
    for (let other = index + 2; other < points.length; other++) {
      const end = (other + 1) % points.length;
      if (end !== index && edgesMeet(points[index], points[next], points[other], points[end])) {
        throw new Error('Trace the corners in order so the outline does not cross itself.');
      }
    }
  }
}

function intersectionArea(first, second) {
  const polygon = points => [points.map(({ x, y }) => [x, y])];
  const area = ring => polygonArea(ring.map(([x, y]) => ({ x, y })));
  return polygonClipping.intersection(polygon(first), polygon(second)).reduce((sum, [outer, ...holes]) =>
    sum + area(outer) - holes.reduce((holeArea, hole) => holeArea + area(hole), 0), 0);
}

export function validateOpening(wall, openings, outline) {
  validateTrace(outline);
  const area = polygonArea(outline);
  const tolerance = Math.max(epsilon, area * 1e-9);
  if (area - intersectionArea(wall, outline) > tolerance) throw new Error('Trace the opening inside the wall outline.');
  if (openings.some(opening => intersectionArea(opening, outline) > tolerance)) {
    throw new Error('Trace each opening once. Openings can share an edge.');
  }
}

export function measuredAreas(wall, openings, metresPerPoint) {
  const squareMetres = metresPerPoint ** 2;
  const gross = polygonArea(wall) * squareMetres;
  const deductions = openings.reduce((sum, outline) => sum + polygonArea(outline), 0) * squareMetres;
  return { gross, deductions, net: Math.max(0, gross - deductions) };
}

export function measureWalls(walls, metresPerPoint) {
  const rows = walls.map(wall => {
    const dimensions = measuredAreas(wall.outline, wall.openings, metresPerPoint);
    return { wall, ...dimensions, area: Number(dimensions.net.toFixed(2)) };
  });
  const totalArea = items => items.reduce((total, row) => total + Math.round(row.area * 100), 0) / 100;
  const selected = rows.filter(row => row.wall.included);
  return {
    rows,
    gross: rows.reduce((total, row) => total + row.gross, 0),
    deductions: rows.reduce((total, row) => total + row.deductions, 0),
    net: totalArea(rows),
    selected,
    selectedArea: totalArea(selected),
  };
}
