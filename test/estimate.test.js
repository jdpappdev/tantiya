import assert from 'node:assert/strict';
import test from 'node:test';
import { calculators, calculate, cents, total } from '../src/estimate.js';
import { projectCosting } from '../src/costing.js';
import { mergeBackup, readBackup } from '../src/storage.js';

const samples = {
  slab: { quantities: [3.15], amount: 17325 },
  masonry: { quantities: [394], amount: 8668 },
  steel: { quantities: [67.2], amount: 3628.8 },
  tile: { quantities: [62, 4], amount: 7716 },
  paint: { quantities: [5], amount: 1025 },
  roof: { quantities: [32], amount: 15360 },
  wire: { quantities: [83], amount: 1494 },
  pipe: { quantities: [7], amount: 1680 },
};

function values(id) {
  return Object.fromEntries(calculators[id].fields.map(field => [field.key, field.value]));
}

for (const [id, sample] of Object.entries(samples)) {
  test(calculators[id].name + ' default takeoff', () => {
    const quote = calculate(id, values(id), {});
    assert.deepEqual(quote.lines.map(line => line.qty), sample.quantities);
    assert.equal(total(quote.lines), sample.amount);
  });
}

test('openings cannot consume the entire gross wall area', () => {
  for (const id of ['masonry', 'paint']) {
    const inputs = values(id);
    inputs.openings = inputs.length * inputs.height;
    assert.throws(() => calculate(id, inputs, {}), /gross wall area/);
  }
});

test('new quotes use the local rate while previous lines keep their saved rate', () => {
  const prices = {};
  const inputs = values('masonry');
  const original = calculate('masonry', inputs, prices);
  prices.block4 = { rate: 25, note: 'Supplier quote', date: '2026-12-05' };
  const repriced = calculate('masonry', inputs, prices);
  assert.equal(total(original.lines), 8668);
  assert.equal(total(repriced.lines), 9850);
  assert.equal(repriced.lines[0].source, 'Local · Supplier quote · 2026-12-05');
});

test('block wall assembly scales its material and labor quantities and records its basis', () => {
  const quote = calculate('blockWall', { area: 4.5, laborRate: 850 }, {});
  assert.deepEqual(quote.lines.map(line => line.qty), [60, 1, 0.09, 1.125]);
  const costing = Object.fromEntries(projectCosting({ sections: [quote] }).rows);
  assert.equal(costing.Materials, 173500);
  assert.equal(costing.Labor, 95625);
  assert.equal(total(quote.lines), 2691.25);
  assert.match(quote.method, /Mortar sand 0.02 m³/);
  assert.throws(() => calculate('blockWall', { area: 0, laborRate: 850 }, {}), /positive net wall area/);
});

test('a new block wall assembly uses current material rates and leaves the saved takeoff intact', () => {
  const values = { area: 20, laborRate: 900 };
  const original = calculate('blockWall', values, {});
  const newRates = {
    block4: { rate: 26, note: 'Block supplier', date: '2026-12-06' },
    cement: { rate: 320, note: 'Mortar supplier', date: '2026-12-06' },
    sand: { rate: 1900, note: 'Mortar supplier', date: '2026-12-06' },
  };
  const revised = calculate('blockWall', values, newRates);
  assert.deepEqual(original.lines.map(line => line.rate), [22, 280, 1500, 900]);
  assert.deepEqual(revised.lines.map(line => line.rate), [26, 320, 1900, 900]);
  assert.equal(total(original.lines), 11726);
  assert.equal(total(revised.lines), 13058);
});

test('BOQ rounds each amount to centavos before adding the lines', () => {
  const line = { qty: 1.005, rate: 1 };
  assert.equal(cents(line), 101);
  assert.equal(total([line, line]), 2.02);
});

test('pre-rename backups are accepted and local overrides take precedence', () => {
  const json = '{"format":"tantiya-works","version":1,"projects":[],"prices":{"block4":{"rate":25,"note":"Saved quote","date":"2026-12-05"}}}';
  const backup = readBackup(json);
  const workspace = readBackup(json);
  workspace.prices.block4.rate = 30;
  mergeBackup(workspace, backup);
  assert.equal(workspace.prices.block4.rate, 30);
  assert.throws(() => readBackup(json.replace('"rate":25', '"rate":25.123')), /valid Tantiya backup/);
});
