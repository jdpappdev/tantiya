import assert from 'node:assert/strict';
import test from 'node:test';
import { measuredAreas, pointDistance, validateOpening, validateTrace } from '../src/plan-geometry.js';

const trace = points => points.map(([x, y]) => ({ x, y }));
const rectangle = (left, top, right, bottom) => trace([[left, top], [right, top], [right, bottom], [left, bottom]]);

test('a calibrated wall excludes a door along its bottom edge', () => {
  const wall = rectangle(100, 100, 400, 300);
  const door = rectangle(190, 200, 290, 300);
  validateTrace(wall);
  validateOpening(wall, [], door);
  const scale = 6 / pointDistance(wall[0], wall[1]);
  assert.deepEqual(measuredAreas(wall, [door], scale), { gross: 24, deductions: 4, net: 20 });
  assert.throws(() => validateOpening(wall, [door], rectangle(220, 150, 275, 240)), /once/);
  assert.doesNotThrow(() => validateOpening(wall, [door], rectangle(290, 200, 340, 300)));
});

test('traces reject self-crossing outlines and openings that cross a concave wall edge', () => {
  const wall = trace([[0, 0], [70, 0], [70, 70], [50, 70], [50, 25], [20, 25], [20, 70], [0, 70]]);
  assert.throws(() => validateOpening(wall, [], rectangle(10, 35, 60, 60)), /inside/);
  assert.throws(() => validateTrace(trace([[0, 0], [30, 40], [30, 0], [0, 30]])), /cross itself/);
  assert.throws(() => validateTrace(trace([[1, 1], [2, 2], [3, 3]])), /measurable area/);
});
