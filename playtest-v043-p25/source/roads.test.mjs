import test from 'node:test';
import assert from 'node:assert/strict';
import { nodes, route, traffic } from './roads.ts';

const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
const yAtX = (points, x) => {
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1], [x2, y2] = points[i];
    if ((x1 <= x && x <= x2) || (x2 <= x && x <= x1)) {
      if (x1 === x2) continue;
      return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
    }
  }
  return undefined;
};

test('exports map nodes and keeps every point within the 1344 × 756 map', () => {
  assert.deepEqual(nodes.depot, [1086, 388]);
  assert.deepEqual(nodes.clinic, [199, 416]);
  for (const point of [...Object.values(nodes), ...traffic.flat()]) {
    assert.ok(point[0] >= 0 && point[0] <= 1344, `x out of bounds: ${point}`);
    assert.ok(point[1] >= 0 && point[1] <= 756, `y out of bounds: ${point}`);
  }
});

test('default depot-to-clinic route takes the central streets', () => {
  const points = route('depot', 'clinic');
  assert.ok(samePoint(points[0], nodes.depot));
  assert.ok(samePoint(points.at(-1), nodes.clinic));
  assert.ok(points.some(p => samePoint(p, nodes.west)));
  assert.ok(!points.some(p => samePoint(p, nodes.southEast)));
});

test('south route crosses the southern bridge before reaching clinic', () => {
  const points = route('depot', 'clinic', true);
  const east = points.findIndex(p => samePoint(p, nodes.southEast));
  const west = points.findIndex(p => samePoint(p, nodes.southWest));
  assert.ok(east >= 0 && west > east);
  assert.ok(samePoint(points[0], nodes.depot));
  assert.ok(samePoint(points.at(-1), nodes.clinic));
  const reverse = route('clinic', 'depot', true);
  assert.ok(samePoint(reverse[0], nodes.clinic));
  assert.ok(samePoint(reverse.at(-1), nodes.depot));
  assert.ok(reverse.findIndex(p => samePoint(p, nodes.southWest)) < reverse.findIndex(p => samePoint(p, nodes.southEast)));
});

test('central and southern alternatives cross the channel at their mapped bridge heights', () => {
  const centralY = yAtX(route('depot', 'clinic'), 800);
  const southernY = yAtX(route('depot', 'clinic', true), 800);
  assert.ok(centralY !== undefined && Math.abs(centralY - 360) <= 12, `central bridge y=${centralY}`);
  assert.ok(southernY !== undefined && Math.abs(southernY - 570) <= 12, `southern bridge y=${southernY}`);
});

test('routes work in both directions and reject unknown nodes', () => {
  assert.ok(samePoint(route('clinic', 'depot').at(-1), nodes.depot));
  assert.throws(() => route('missing', 'clinic'), /Unknown road node/);
  assert.deepEqual(route('plaza', 'plaza'), [nodes.plaza]);
});

test('background traffic follows closed north and south street loops without duplicate steps', () => {
  assert.ok(traffic.length >= 2);
  assert.ok(traffic.every(path => path.length >= 2));
  assert.ok(traffic.some(path => path.some(p => samePoint(p, nodes.northRing))));
  assert.ok(traffic.some(path => path.some(p => samePoint(p, nodes.southWest))));
  for (const path of traffic) {
    assert.ok(path.every(point => Array.isArray(point) && point.length === 2));
    assert.ok(samePoint(path[0], path.at(-1)), 'traffic loop must close');
    for (let i = 1; i < path.length; i++) assert.ok(!samePoint(path[i - 1], path[i]), 'consecutive duplicate point');
  }
});
