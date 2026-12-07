import assert from 'node:assert/strict';
import test from 'node:test';
import { calculators, calculate, cents, total } from '../src/estimate.js';
import { projectCosting } from '../src/costing.js';
import { mergeBackup, readBackup } from '../src/storage.js';
import { analyzeSupplierRows, parseSupplierCsv } from '../src/supplier-import.js';

const samples = {
  slab: { quantities: [3.15], amount: 17325 },
  masonry: { quantities: [394], amount: 8668 },
  steel: { quantities: [67.2], amount: 3628.8 },
  tile: { quantities: [62, 4], amount: 7716 },
  ceiling: { quantities: [8, 14, 5, 7, 22, 55, 5, 1, 20], amount: 16455 },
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

test('decimal dimensions reject an opening that consumes the entire wall', () => {
  const dimensions = { length: 0.1, height: 0.2, openings: 0.02 };
  for (const id of ['masonry', 'paint']) {
    const estimate = { ...values(id), ...dimensions };
    assert.throws(() => calculate(id, estimate, {}), { field: 'openings', message: /gross wall area of 0.02 m²/ });
    assert(calculate(id, { ...estimate, openings: 0.019 }, {}).value > 0);
  }
});

test('invalid calculator inputs identify the field and accepted format', () => {
  assert.throws(() => calculate('wire', { ...values('wire'), length: NaN }), { field: 'length', message: /route length/ });
  assert.throws(() => calculate('paint', { ...values('paint'), coats: 1.5 }), { field: 'coats', message: /whole number/ });
  assert.throws(() => calculate('blockWall', { area: 10, laborRate: 850.001 }), { field: 'laborRate', message: /two decimal places/ });
  assert.throws(() => calculate('masonry', { ...values('masonry'), block: 'other' }), { field: 'block', message: /block thickness/ });
});

test('order rounding handles exact increments and real excess separately', () => {
  const wire = { ...values('wire'), count: 1, waste: 0, length: 10 };
  assert.equal(calculate('wire', wire).lines[0].qty, 10);
  assert.equal(calculate('wire', { ...wire, length: 10.0000000000001 }).lines[0].qty, 11);
  const slab = calculate('slab', values('slab')).lines[0].quantityBasis;
  assert.equal(slab.base, 3);
  assert.equal(slab.allowance, 5);
  assert.equal(slab.increment, 0.01);
  assert.equal(slab.qty, 3.15);
  const roof = calculate('roof', { ...values('roof'), waste: 10 });
  assert.equal(roof.value, 9);
  assert.equal(roof.lines[0].qty, 36);
  assert.match(roof.lines[0].quantityBasis.note, /8 sheets before waste.*9 sheets/);
});

test('ceiling boards use the selected sheet dimensions and round up after waste', () => {
  const inputs = { ...values('ceiling'), scope: 'boards', length: 4.8, width: 2.4, waste: 0 };
  const exact = calculate('ceiling', inputs);
  assert.equal(exact.value, 11.52);
  assert.equal(exact.lines[0].qty, 4);
  const repriced = calculate('ceiling', { ...inputs, boardLength: 1200, waste: 10 }, {
    ceilingBoard: { rate: 425, note: 'Ceiling supplier', date: '2026-12-06' },
  });
  const [line] = repriced.lines;
  assert.equal(line.quantityBasis.base, 8);
  assert.equal(line.quantityBasis.withAllowance, 8.8);
  assert.equal(line.qty, 9);
  assert.equal(total(repriced.lines), 3825);
  assert.match(line.source, /Ceiling supplier/);
  assert.throws(() => calculate('ceiling', { ...inputs, boardWidth: 0 }), { field: 'boardWidth' });
});

test('full ceiling separates materials from labor and recalculates the framing grid', () => {
  const inputs = { ...values('ceiling'), board: 'ceilingFiberCement', furringSpacing: 500, waste: 0, laborRate: 300 };
  const quote = calculate('ceiling', inputs);
  assert.deepEqual(quote.lines.map(line => line.qty), [7, 10, 4, 6, 20, 40, 4, 1, 20]);
  const costs = Object.fromEntries(projectCosting({ sections: [quote] }).rows);
  assert.equal(costs.Materials, 774500);
  assert.equal(costs.Labor, 600000);
  assert.match(quote.method, /Furring runs along the room length/);
  assert.throws(() => calculate('ceiling', { ...inputs, hangerSpacing: 0 }), { field: 'hangerSpacing' });
  const boards = calculate('ceiling', { ...inputs, scope: 'boards', hangerSpacing: 0 });
  assert.deepEqual(boards.lines.map(line => line.name), ['Fiber cement ceiling board']);
  assert.doesNotMatch(boards.inputs, /Hanger spacing|Installation labor/);
});

test('a 6 by 4 m ceiling with 100 mm edge offsets and 400 mm spacing has 11 furring runs', () => {
  const inputs = { ...values('ceiling'), length: 6, width: 4, framingLayout: 'offsets',
    furringFirstEdge: 100, furringLastEdge: 100, carryingFirstEdge: 100, carryingLastEdge: 100, waste: 0 };
  const quote = calculate('ceiling', inputs);
  assert.equal(quote.framing.furringRows, 11);
  assert.equal(quote.framing.carryingRows, 6);
  assert.equal(quote.lines.find(line => line.id === 'ceilingFurring').qty, 17);
  assert.equal(quote.lines.find(line => line.id === 'ceilingClip').qty, 66);
  assert.match(quote.method, /11 furring runs/);
  assert.match(quote.inputs, /First furring offset 100 mm/);
  assert.equal(calculate('ceiling', { ...inputs, framingLayout: 'spacing' }).framing.furringRows, 10);
  assert.equal(calculate('ceiling', { ...inputs, furringFirstEdge: 160, furringLastEdge: 240 }).framing.furringRows, 10);
  assert.equal(calculate('ceiling', { ...inputs, furringFirstEdge: 2000, furringLastEdge: 2000 }).framing.furringRows, 1);
  assert.throws(() => calculate('ceiling', { ...inputs, furringLastEdge: 4000 }), { field: 'furringLastEdge' });
});

test('ceiling splices add overlap and order enough stock lengths for the run cuts', () => {
  const inputs = { ...values('ceiling'), length: 6, width: 4, framingLayout: 'offsets',
    furringFirstEdge: 100, furringLastEdge: 100, carryingFirstEdge: 100, carryingLastEdge: 100,
    furringSplice: 200, carryingStock: 3, carryingSplice: 100, waste: 0 };
  const quote = calculate('ceiling', inputs);
  const furring = quote.lines.find(line => line.id === 'ceilingFurring');
  const carrying = quote.lines.find(line => line.id === 'ceilingCarrying');
  assert.equal(quote.framing.furringSplices, 11);
  assert.equal(quote.framing.furringSpliceLength, 2.2);
  assert.equal(furring.qty, 22);
  assert.match(furring.quantityBasis.note, /one 2.2 m end piece per run/);
  assert.equal(quote.framing.carryingSplices, 6);
  assert.equal(carrying.qty, 9);
  assert.equal(calculate('ceiling', { ...inputs, waste: 10 }).lines.find(line => line.id === 'ceilingFurring').qty, 25);
  const longer = calculate('ceiling', { ...inputs, length: 8 });
  assert.equal(longer.framing.furringSplices, 22);
  assert.equal(longer.lines.find(line => line.id === 'ceilingFurring').qty, 24);
  assert.equal(calculate('ceiling', { ...inputs, length: 4 }).framing.furringSplices, 0);
  assert.throws(() => calculate('ceiling', { ...inputs, furringSplice: 4000 }), { field: 'furringSplice' });
});

test('tiling detail converts joint volume to grout bags and prices labor by floor area', () => {
  const quote = calculate('tile', { ...values('tile'), scope: 'full' });
  assert.deepEqual(quote.lines.map(line => [line.name, line.qty]), [
    ['Ceramic floor tile', 62], ['Tile adhesive, 25 kg', 4], ['Tile grout', 2], ['Tile installation labor', 20],
  ]);
  assert.equal(total(quote.lines), 14506);
  assert.match(quote.lines[2].quantityBasis.note, /2 kg per bag/);
});

test('straight-grid corridor needs nine stock tiles and shows the cut dimensions', () => {
  const inputs = { ...values('tile'), tileLayout: 'grid', length: 5, width: 0.45 };
  const quote = calculate('tile', inputs);
  assert.deepEqual(quote.lines.map(line => line.qty), [9, 1]);
  assert.equal(total(quote.lines), 1292);
  assert.equal(quote.grid.fullTiles, 0);
  assert.equal(quote.grid.reusedCuts, 0);
  assert.deepEqual(quote.grid.cuts, [{ length: 600, width: 450, count: 8 }, { length: 176, width: 450, count: 1 }]);
  assert.deepEqual(quote.grid.offcuts, [
    { length: 600, width: 148, count: 8 }, { length: 422, width: 600, count: 1 }, { length: 176, width: 148, count: 1 },
  ]);
  assert.match(quote.method, /9 cut pieces from 9 stock tiles/);
  assert.equal(quote.grid.jointArea, 0.0108);
  const withSpare = calculate('tile', { ...inputs, scope: 'full', extraTiles: 1 });
  assert.deepEqual(withSpare.lines.map(line => line.qty), [10, 1, 1, 2.25]);
  assert.equal(calculate('tile', { ...inputs, tileLayout: 'area' }).lines[0].qty, 7);
});

test('the straight grid reuses strips and corners while accounting for the blade width', () => {
  const inputs = { ...values('tile'), tileLayout: 'grid' };
  const strip = calculate('tile', { ...inputs, length: 1.203, width: 0.25 });
  assert.equal(strip.lines[0].qty, 1);
  assert.equal(strip.grid.reusedCuts, 1);
  assert.deepEqual(strip.grid.offcuts, [{ length: 600, width: 96, count: 1 }]);

  const halfTile = { ...inputs, length: 1.203, width: 0.3 };
  assert.equal(calculate('tile', halfTile).lines[0].qty, 2);
  assert.equal(calculate('tile', { ...halfTile, bladeWidth: 0 }).lines[0].qty, 1);

  const corner = calculate('tile', { ...inputs, length: 0.803, width: 0.803 });
  assert.equal(corner.lines[0].qty, 3);
  assert.equal(corner.grid.fullTiles, 1);
  assert.equal(corner.grid.cutPieces, 3);
  assert.equal(corner.grid.reusedCuts, 1);
});

test('an exact straight-grid fit adds no edge cuts or grout outside the tile', () => {
  const grid = { ...values('tile'), tileLayout: 'grid', scope: 'full' };
  const exact = calculate('tile', { ...grid, length: 1.203, width: 0.6 });
  assert.equal(exact.grid.fullTiles, 2);
  assert.equal(exact.grid.cutPieces, 0);
  assert.deepEqual(exact.grid.offcuts, []);
  const single = calculate('tile', { ...grid, length: 0.6, width: 0.6 });
  assert.equal(single.grid.jointArea, 0);
  assert.deepEqual(single.lines.map(line => line.name), ['Ceramic floor tile', 'Tile adhesive, 25 kg', 'Tile installation labor']);
});

test('paint packages use their own coverage and omit optional materials when set to zero', () => {
  const inputs = { ...values('paint'), scope: 'full', length: 5, height: 4 };
  const full = calculate('paint', inputs);
  assert.deepEqual(full.lines.map(line => line.qty), [2, 1, 2, 20]);
  assert.equal(total(full.lines), 6000);
  const topcoat = calculate('paint', { ...inputs, primerCoats: 0, primerCoverage: NaN, skimCoverage: 0, skimPack: NaN, topcoatPack: 5 });
  assert.deepEqual(topcoat.lines.map(line => [line.name, line.qty]),
    [['Water-based topcoat, 5 L', 1], ['Surface preparation and painting labor', 20]]);
  assert.equal(topcoat.lines[0].rate, 1025);
  assert.match(topcoat.lines[0].source, /Estimated by package size/);
});

function product(name, rate, specs) {
  return { name, rate, specs, date: '2026-12-07', note: 'Supplier quote' };
}

test('paint package products apply their own coverage and rate and retain specs through backup and supplier preview', () => {
  const small = 'paintTopcoat:00000000-0000-4000-a000-000000000001';
  const big = 'paintTopcoat:00000000-0000-4000-a000-000000000002';
  const prices = {
    [small]: product('Acrylic finish', 525, { pack: 4, coverage: 8 }),
    [big]: product('Acrylic finish', 1600, { pack: 16, coverage: 8 }),
  };
  const restored = readBackup(JSON.stringify({ format: 'tantiya-works', version: 1, projects: [], prices }));
  const inputs = { ...values('paint'), scope: 'full', length: 5, height: 4, openings: 0, primerCoats: 0, skimCoverage: 0 };
  const order = id => calculate('paint', { ...inputs, paintTopcoatProduct: id }, restored.prices);
  assert.deepEqual([order(small).lines[0].qty, order(small).lines[0].rate], [2, 525]);
  const quote = order(big);
  assert.deepEqual([quote.lines[0].qty, quote.lines[0].rate], [1, 1600]);
  assert.match(quote.lines[0].name, /Container size 16 L/);
  assert.match(quote.inputs, /Litres per topcoat can 16 L/);
  const csv = parseSupplierCsv(`Material,Unit,Unit rate (PHP)\n${big},can,1625`);
  const [preview] = analyzeSupplierRows(csv, restored.prices);
  assert.equal(preview.current.rate, 1600);
  assert.equal(preview.rate, 1625);
  assert.deepEqual(preview.issues, []);
  restored.prices[big].rate = 1625;
  assert.equal(quote.lines[0].rate, 1600);
  assert.equal(order(big).lines[0].rate, 1625);
});

test('roof quantities use the priced profile cover and round each slope separately', () => {
  const id = 'roof:00000000-0000-4000-a000-000000000003';
  const prices = { [id]: product('Corrugated sheet', 515, { cover: 762 }) };
  const inputs = { ...values('roof'), length: 8.2, width: 4.1, cover: 1000 };
  assert.equal(calculate('roof', inputs).value, 9);
  const single = calculate('roof', { ...inputs, roofProduct: id }, prices);
  assert.equal(single.value, 11);
  assert.deepEqual([single.lines[0].qty, single.lines[0].rate], [45.1, 515]);
  const multi = calculate('roof', { ...inputs, roofProduct: id, slopeCount: 2, length2: 1.1, width2: 3 }, prices);
  assert.equal(multi.value, 13);
  assert.equal(multi.lines[0].qty, 51.1);
  assert.match(multi.method, /Slope 2 needs 2 sheets at 3 m/);
});

test('multiple wire routes and pipe fittings use matching stock and product rates', () => {
  const wire = 'wire:00000000-0000-4000-a000-000000000004';
  const pipe = 'pipe:00000000-0000-4000-a000-000000000005';
  const prices = { [wire]: product('THHN', 25, { size: 3.5 }), [pipe]: product('PVC stock', 450, { diameter: 75, stock: 6 }) };
  const takeoff = calculate('wire', { ...values('wire'), length: 24.5, routeCount: 2, length2: 10, count2: 2, tails2: 1, wireProduct: wire }, prices);
  assert.equal(takeoff.value, 95.5);
  assert.deepEqual([takeoff.lines[0].qty, takeoff.lines[0].rate], [106, 25]);
  assert.match(takeoff.lines[0].name, /3.5 mm²/);
  const route = calculate('pipe', { ...values('pipe'), pipeProduct: pipe, fittingCount: 2, fittingRate: 30 }, prices);
  assert.deepEqual(route.lines.map(line => [line.qty, line.rate]), [[4, 450], [2, 30]]);
  const cut = calculate('pipe', { ...values('pipe'), scope: 'stock', pipeProduct: pipe }, prices);
  assert.equal(cut.cutPlan.stockLength, 6);
  assert.equal(cut.value, 3);
});

test('ready-mix respects the supplier minimum and order increment after waste', () => {
  const quote = calculate('slab', { ...values('slab'), length: 4, width: 3, depth: 150, count: 2, concreteMinimum: 4.2, concreteIncrement: 0.25 });
  assert.equal(quote.value, 3.6);
  assert.equal(quote.lines[0].qty, 4.25);
  assert(Math.abs(quote.lines[0].quantityBasis.withAllowance - 3.78) < 1e-9);
  assert.match(quote.method, /4.2 m³ supplier minimum/);
});

test('wall and assembly share custom block modules and mortar yields with independently set waste', () => {
  const cement = 'cement:00000000-0000-4000-a000-000000000006';
  const rates = { [cement]: product('Portland cement', 380, { bagMass: 50 }) };
  const measured = { blockJoint: 0, cementProduct: cement, mortarWaste: 10 };
  const detailed = calculate('masonry', { ...values('masonry'), ...measured, scope: 'full', length: 6, height: 4, openings: 4, plasterFaces: 0, mortarWasteMode: 'separate' }, rates);
  const assembly = calculate('blockWall', { area: 20, laborRate: 900, ...measured }, rates);
  assert.deepEqual(detailed.lines.slice(0, 3).map(line => [line.qty, line.rate]), [[284, 22], [3, 380], [0.44, 1500]]);
  assert.deepEqual(assembly.lines.slice(0, 3).map(line => [line.qty, line.rate]), [[284, 22], [3, 380], [0.44, 1500]]);
  assert.match(assembly.lines[1].name, /Package weight 50 kg/);
});

test('roof accessories use the entered joint and flashing runs, with labor on the slope area', () => {
  const inputs = { ...values('roof'), scope: 'full' };
  const full = calculate('roof', inputs);
  assert.deepEqual(full.lines.map(line => line.qty), [32, 4, 2, 4, 32]);
  assert.equal(total(full.lines), 29070);
  const noAccessories = calculate('roof', { ...inputs, roofScrewDensity: 0, sealantLength: 0, sealantCoverage: NaN, flashingLength: 0 });
  assert.deepEqual(noAccessories.lines.map(line => line.qty), [32, 32]);
});

test('wall detail keeps mortar and plaster separate and buys reinforcement from cut lengths', () => {
  const inputs = { ...values('masonry'), scope: 'full', length: 6, height: 4, openings: 4,
    plasterFaces: 2, reinforcementLength: 12, wallTieWire: 1 };
  const quote = calculate('masonry', inputs);
  assert.deepEqual(quote.lines.map(line => line.qty), [263, 4, 0.42, 6, 0.51, 40, 7.78, 1.05, 20]);
  assert.equal(total(quote.lines), 20885.12);
  assert.deepEqual(quote.lines.filter(line => line.costType === 'Labor').map(line => line.qty), [40, 20]);
  const noAdditions = calculate('masonry', { ...inputs, plasterFaces: 0, reinforcementLength: 0, wallTieWire: 0 });
  assert.deepEqual(noAdditions.lines.map(line => line.qty), [263, 4, 0.42, 20]);
});

test('repeated slabs apply waste to the combined ready-mix volume or site-mix materials', () => {
  const inputs = { ...values('slab'), count: 2 };
  const readyMix = calculate('slab', inputs);
  assert.equal(readyMix.value, 6);
  assert.equal(readyMix.lines[0].qty, 6.3);
  const siteMix = calculate('slab', { ...inputs, scope: 'full' });
  assert.deepEqual(siteMix.lines.map(line => line.qty), [51, 3.15, 5.04]);
  assert.equal(total(siteMix.lines), 27825);
});

test('rebar stock mode counts whole cuts per bar and prices full stock weight', () => {
  const inputs = { ...values('steel'), scope: 'stock' };
  const quote = calculate('steel', inputs);
  assert.equal(quote.value, 9);
  assert.equal(quote.lines[0].qty, 48);
  assert.match(quote.method, /Order 9 stock bars/);
  const longCuts = calculate('steel', { ...inputs, pieceCount: 9, cutLength: 3.4, waste: 0 });
  assert.equal(longCuts.value, 9);
  assert.throws(() => calculate('steel', { ...inputs, cutLength: 6.1 }), { field: 'cutLength', message: /stock bar length/ });
});

test('nine unjoined 2 m pipe cuts use nine 3 m lengths and leave nine 1 m offcuts', () => {
  const inputs = { ...values('pipe'), scope: 'stock', stockLength: 3, cutLength: 2, pieceCount: 9 };
  const quote = calculate('pipe', inputs);
  assert.equal(quote.lines[0].qty, 9);
  assert.equal(quote.cutPlan.bladeLoss, 0);
  assert.equal(quote.cutPlan.leftover, 9);
  assert.deepEqual(quote.cutPlan.patterns, [{ count: 9, leftover: 1, bladeLoss: 0, cuts: [{ length: 2, count: 1 }] }]);
  assert.match(quote.method, /Order 9 pipe lengths/);
});

test('six 2 m rebar cuts with a 3 mm blade use three 6 m stock bars', () => {
  const inputs = { ...values('steel'), scope: 'stock', cutLength: 2, pieceCount: 6, stockLength: 6, bladeWidth: 3, waste: 0 };
  const quote = calculate('steel', inputs);
  assert.equal(quote.value, 3);
  assert.equal(quote.lines[0].qty, 16);
  assert.equal(quote.cutPlan.bladeLoss, 0.018);
  assert.equal(quote.cutPlan.leftover, 5.982);
  assert.deepEqual(quote.cutPlan.patterns, [{ count: 3, leftover: 1.994, bladeLoss: 0.006, cuts: [{ length: 2, count: 2 }] }]);
  assert.equal(calculate('steel', { ...inputs, bladeWidth: 0 }).value, 2);
});

test('mixed cut groups use the leftover stock, including an exact final piece', () => {
  const inputs = { ...values('pipe'), scope: 'stock', cutRows: 2, cutLength: 2, pieceCount: 9,
    cutLength2: 0.997, pieceCount2: 7, bladeWidth: 3 };
  const quote = calculate('pipe', inputs);
  assert.equal(quote.value, 9);
  assert.equal(quote.cutPlan.bladeLoss, 0.027);
  assert.equal(quote.cutPlan.leftover, 1.994);
  assert.deepEqual(quote.cutPlan.patterns, [
    { count: 7, leftover: 0, bladeLoss: 0.003, cuts: [{ length: 2, count: 1 }, { length: 0.997, count: 1 }] },
    { count: 2, leftover: 0.997, bladeLoss: 0.003, cuts: [{ length: 2, count: 1 }] },
  ]);
  assert.match(quote.inputs, /Group 2 Cut length 0.997 m/);
  assert.throws(() => calculate('pipe', { ...inputs, cutLength2: 2.999 }), { field: 'cutLength2' });
  assert.throws(() => calculate('pipe', { ...inputs, cutRows: 13 }), /Use 1 to 12 cut groups/);
});

test('large repeated cuts are grouped and a full stock length requires no saw cut', () => {
  const inputs = { ...values('steel'), scope: 'stock', cutLength: 6, pieceCount: 100000, bladeWidth: 3, waste: 0 };
  const quote = calculate('steel', inputs);
  assert.equal(quote.value, 100000);
  assert.deepEqual(quote.cutPlan.patterns, [{ count: 100000, leftover: 0, bladeLoss: 0, cuts: [{ length: 6, count: 1 }] }]);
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
  assert.throws(() => calculate('blockWall', { area: 0, laborRate: 850 }, {}), { field: 'area', message: /0.01 to 10,000 m²/ });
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
