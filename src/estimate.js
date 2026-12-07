import { straightTileGrid } from './tile-grid.js';
import { planLinearCuts } from './linear-cuts.js';

export const starterSource = 'Tantiya starter book v1 · illustrative allowances · December 2026';
export const starterPrices = [
  ['concrete', 'Ready-mix concrete', 'Concrete', 'm³', 5500],
  ['block4', '4-in concrete hollow block', 'Masonry', 'pc', 22],
  ['block6', '6-in concrete hollow block', 'Masonry', 'pc', 30],
  ['cement', 'Portland cement, 40 kg', 'Concrete', 'bag', 280],
  ['sand', 'Washed sand', 'Aggregates', 'm³', 1500],
  ['gravel', 'Crushed gravel', 'Aggregates', 'm³', 1750],
  ['rebar', 'Deformed reinforcing bar', 'Steel', 'kg', 54],
  ['tile', 'Ceramic floor tile', 'Finishes', 'pc', 98],
  ['adhesive', 'Tile adhesive, 25 kg', 'Finishes', 'bag', 410],
  ['tileGrout', 'Tile grout', 'Finishes', 'bag', 145],
  ['tieWire', 'Tie wire', 'Steel', 'kg', 80],
  ['ceilingBoard', 'Gypsum ceiling board', 'Ceilings', 'pc', 500],
  ['ceilingFiberCement', 'Fiber cement ceiling board', 'Ceilings', 'pc', 475],
  ['ceilingFurring', 'Ceiling metal furring', 'Ceilings', 'pc', 115],
  ['ceilingCarrying', 'Ceiling carrying channel', 'Ceilings', 'pc', 155],
  ['ceilingAngle', 'Ceiling perimeter angle', 'Ceilings', 'pc', 80],
  ['ceilingHanger', 'Ceiling hanger assembly', 'Ceilings', 'pc', 45],
  ['ceilingClip', 'Ceiling channel clip', 'Ceilings', 'pc', 6],
  ['ceilingScrews', 'Ceiling board screws, 100 pcs', 'Ceilings', 'pack', 160],
  ['ceilingJointing', 'Ceiling tape and filler set', 'Ceilings', 'set', 390],
  ['paint', 'Water-based finishing paint', 'Finishes', 'L', 205],
  ['paintTopcoat', 'Water-based topcoat', 'Finishes', 'can', 820],
  ['paintPrimer', 'Water-based primer', 'Finishes', 'can', 620],
  ['skimCoat', 'Skim coat powder', 'Finishes', 'bag', 420],
  ['roof', 'Long-span roofing sheet', 'Roofing', 'lm', 480],
  ['roofScrews', 'Roofing screws, 100 pcs', 'Roofing', 'pack', 280],
  ['roofSealant', 'Roof sealant', 'Roofing', 'tube', 235],
  ['roofFlashing', 'Roof flashing', 'Roofing', 'pc', 390],
  ['wire', 'THHN copper wire, 2.0 mm²', 'Electrical', 'm', 18],
  ['pipe', 'PVC pipe, 50 mm', 'Plumbing', 'length', 240],
].map(([id, name, trade, unit, rate]) => ({ id, name, trade, unit, rate }));

export const number = (value, digits = 3) => new Intl.NumberFormat('en-PH', {
  maximumFractionDigits: digits,
}).format(value);
export const php = value => '₱' + numberMoney.format(value);
const numberMoney = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fixed = (n, digits) => Number(n.toFixed(digits));
const adjusted = (quantity, waste) => quantity * (1 + waste / 100);
function up(value, increment) {
  const units = value / increment;
  const nearest = Math.round(units);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(units)) * 4;
  // Treat floating-point noise at a positive whole increment as an exact match.
  const order = nearest > 0 && Math.abs(units - nearest) <= tolerance ? nearest : Math.ceil(units);
  return fixed(order * increment, 4);
}
export function cents(line) {
  const quantity = BigInt(Math.round(line.qty * 10000));
  const rateInCents = BigInt(Math.round(line.rate * 100));
  return Number((quantity * rateInCents + 5000n) / 10000n);
}
export const total = lines => lines.reduce((sum, line) => sum + cents(line), 0) / 100;
export const date = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
export const uid = () => crypto.randomUUID();
export const priceFor = (id, prices) => {
  const item = starterPrices.find(material => material.id === id);
  return { ...item, rate: prices[id]?.rate ?? item.rate,
    source: prices[id] ? 'Local · ' + (prices[id].note || 'User-entered rate') + ' · ' + prices[id].date : starterSource };
};

const field = (key, label, unit, value, min = 0.001, max = 1000) => ({ key, label, unit, value, min, max });
const waste = value => field('waste', 'Waste allowance', '%', value, 0, 100);
const length = (value = 5) => field('length', 'Length', 'm', value);
const width = (value = 4) => field('width', 'Width', 'm', value);
const panelArea = (lengthMm, widthMm) => lengthMm * widthMm / 1000000;
const wallFields = (wallWidth, height) => [
  field('length', 'Wall width', 'm', wallWidth),
  field('height', 'Wall height', 'm', height),
  { ...field('openings', 'Total opening area', 'm²', 0, 0, 1000000), hint: 'Add the areas of doors and windows.' },
];
const routeLength = value => field('length', 'Route length', 'm', value);
const orderQuantity = (id, base, increment = 1, allowance = 0, note = '', name) => ({ id, base, increment, allowance, note, name });
const detailField = (key, label, unit, value, min, max, step) => ({
  ...field(key, label, unit, value, min, max), step, scope: 'full', detailed: true,
});
const scopeField = (simple, detailed) => ({
  key: 'scope', label: 'Estimate scope', value: 'basic', options: [['basic', simple], ['full', detailed]],
});
const withQuantity = (field, quantityKey) => ({ ...field, quantityKey });
const laborField = (key, label, value) => detailField(key, label, 'PHP/m²', value, 0, 1e9, 0.01);
const usesTileGrid = values => values.tileLayout === 'grid';
const barWeight = diameter => diameter ** 2 / 162;
const inputError = (field, message) => Object.assign(new Error(message), { field });

export const maxCutRows = 12;

export function cutGroupFields(row, length = 2, count = 1) {
  const suffix = row === 1 ? '' : String(row);
  return [
    { ...field('cutLength' + suffix, 'Cut length', 'm', length, 0.001, 30), scope: 'stock', cutRow: row },
    { ...field('pieceCount' + suffix, 'Pieces', 'pc', count, 1, 100000), step: 1, scope: 'stock', cutRow: row },
  ];
}

const bladeField = { ...field('bladeWidth', 'Blade width', 'mm', 0, 0, 20), scope: 'stock',
  hint: 'Enter the material removed per saw cut. Use zero for a cut with no measurable loss.' };

function stockCutPlan(values, stockName, waste) {
  const requirements = Array.from({ length: values.cutRows }, (_, index) => {
    const [length, count] = cutGroupFields(index + 1);
    return { field: length.key, length: values[length.key], count: up(adjusted(values[count.key], waste), 1) };
  });
  const plan = planLinearCuts(values.stockLength, values.bladeWidth, requirements);
  if (plan.blocked) throw inputError(plan.blocked.field, `A cut and its blade allowance must fit within the ${stockName} length.`);
  const stockUnit = plan.stockCount === 1 ? stockName : stockName + 's';
  const basis = ` Order ${number(plan.stockCount)} ${stockUnit} at ${number(values.stockLength, 6)} m each for ${number(plan.cutCount)} pieces. Total blade loss ${number(plan.bladeLoss * 1000, 3)} mm. Leftovers total ${number(plan.leftover, 6)} m.`;
  return { plan, basis };
}

function netWallArea(values) {
  const gross = values.length * values.height;
  const area = gross - values.openings;
  if (area <= gross * Number.EPSILON * 2) {
    throw inputError('openings', 'Total opening area must be smaller than the gross wall area of ' + number(gross, 6) + ' m².');
  }
  return area;
}

function orderDetails({ base, increment, allowance, note = '' }) {
  const withAllowance = adjusted(base, allowance);
  return { base, withAllowance, allowance, increment, qty: up(withAllowance, increment), note };
}

function laborOrder(name, trade, area, rate) {
  return { ...orderQuantity(null, area, 0.0001), item: {
    name, trade, costType: 'Labor', unit: 'm²', rate, source: 'Labor rate entered for this estimate',
  } };
}

function masonryOrders(values, area, blocks) {
  const orders = [
    blocks,
    orderQuantity('cement', area * values.mortarCement, 1, values.waste, 'Laying mortar cement.', 'Mortar cement, 40 kg'),
    orderQuantity('sand', area * values.mortarSand, 0.01, values.waste, 'Laying mortar sand.', 'Mortar sand'),
  ];
  if (values.plasterFaces) {
    const faceArea = area * values.plasterFaces;
    const volume = faceArea * values.plasterDepth / 1000;
    orders.push(
      orderQuantity('cement', volume * values.plasterCement, 1, values.waste, 'Plaster cement for the selected wall faces.', 'Plaster cement, 40 kg'),
      orderQuantity('sand', volume * values.plasterSand, 0.01, values.waste, 'Plaster sand for the selected wall faces.', 'Plaster sand'),
      laborOrder('Wall plastering labor', 'Masonry', faceArea, values.plasterLaborRate),
    );
  }
  if (values.reinforcementLength) {
    orders.push(orderQuantity('rebar', values.reinforcementLength * barWeight(values.reinforcementDiameter), 0.01, values.waste,
      'Uses reinforcement cut length and diameter from the drawings.', `${number(values.reinforcementDiameter, 2)} mm wall reinforcement`));
  }
  if (values.wallTieWire) orders.push(orderQuantity('tieWire', values.wallTieWire, 0.01, values.waste));
  orders.push(laborOrder('Block laying labor', 'Masonry', area, values.masonryLaborRate));
  return orders;
}

function ceilingQuantities(values, area) {
  const boardArea = panelArea(values.boardLength, values.boardWidth);
  const board = orderQuantity(values.board, area / boardArea, 1, values.waste,
    `Each board covers ${number(boardArea, 6)} m² before cuts.`);
  if (values.scope === 'boards') return [board];

  const { length, width, furringSpacing, carryingSpacing, hangerSpacing, waste: allowance } = values;
  const furringRows = up(width * 1000 / furringSpacing, 1);
  const carryingRows = up(length * 1000 / carryingSpacing, 1);
  const hangersPerRow = up(width * 1000 / hangerSpacing, 1);
  const stock = (id, runs, runLength, stockLength) => orderQuantity(id, runs * runLength / stockLength, 1, allowance,
    `${number(runs)} runs × ${number(runLength, 4)} m, divided by ${number(stockLength, 4)} m per stock piece.`);
  const perimeter = 2 * (length + width);

  return [
    board,
    stock('ceilingFurring', furringRows, length, values.furringStock),
    stock('ceilingCarrying', carryingRows, width, values.carryingStock),
    orderQuantity('ceilingAngle', perimeter / values.angleStock, 1, allowance,
      `${number(perimeter, 4)} m perimeter, divided by ${number(values.angleStock, 4)} m per stock piece.`),
    orderQuantity('ceilingHanger', carryingRows * hangersPerRow, 1, allowance,
      `${number(carryingRows)} carrying channels × ${number(hangersPerRow)} hanger positions per channel.`),
    orderQuantity('ceilingClip', furringRows * carryingRows, 1, allowance,
      `${number(furringRows)} furring runs × ${number(carryingRows)} carrying runs at one clip per crossing.`),
    orderQuantity('ceilingScrews', area * values.screwDensity / 100, 1, allowance,
      `${number(values.screwDensity)} screws per m², ordered in packs of 100.`),
    orderQuantity('ceilingJointing', area / values.jointCoverage, 1, allowance,
      `One tape and filler set covers ${number(values.jointCoverage, 4)} m² for this estimate.`),
    laborOrder('Ceiling installation labor', 'Ceilings', area, values.laborRate),
  ];
}

export const calculators = {
  slab: {
    name: 'Concrete slab', trade: 'Concrete', desc: 'Estimate ready-mix or site-mix materials for one or more identical slabs.',
    sketch: 'slab', legacyDefaults: { count: 1 }, settings: 'Site-mix allowances per m³',
    fields: [
      scopeField('Ready-mix concrete', 'Mix on site'), length(6), width(), field('depth', 'Thickness', 'mm', 125, 1),
      { ...field('count', 'Number of identical slabs', '', 1, 1, 10000), step: 1 }, waste(5),
      detailField('mixCement', 'Cement bags per m³', 'bag', 8, 0.01, 100),
      detailField('mixSand', 'Sand per m³', 'm³', 0.5, 0.001, 10),
      detailField('mixGravel', 'Gravel per m³', 'm³', 0.8, 0.001, 10),
    ],
    settingsHint: 'Enter the material yield from your specified mix. Starter values are illustrative allowances.',
    method: 'Length × width × thickness × slab count gives concrete volume.',
    get(v) {
      const volume = v.length * v.width * v.depth / 1000 * v.count;
      if (v.scope === 'full') {
        return ['Net concrete volume', volume, 'm³', [
          orderQuantity('cement', volume * v.mixCement, 1, v.waste, 'Cement bags based on the entered site-mix yield.'),
          orderQuantity('sand', volume * v.mixSand, 0.01, v.waste),
          orderQuantity('gravel', volume * v.mixGravel, 0.01, v.waste),
        ], ' Site-mix material quantities use the entered yield per m³ and apply waste before order rounding.'];
      }
      return ['Net concrete volume', volume, 'm³', [orderQuantity('concrete', volume, 0.01, v.waste)],
        ' Ready-mix volume includes waste and rounds up to 0.01 m³.'];
    },
  },
  masonry: {
    name: 'Block wall', trade: 'Masonry', desc: 'Count hollow blocks or estimate the wall with mortar, optional plaster, and reinforcement.',
    sketch: 'wall', settings: 'Mortar, plaster, reinforcement, and labor',
    settingsHint: 'Use mortar and plaster yields for the specified mix. Enter reinforcement cut lengths from the drawings, including laps and hooks.',
    fields: [scopeField('Blocks only', 'Detailed wall estimate'), ...wallFields(10, 3),
      { key: 'block', label: 'Block thickness', value: 'block4', options: [['block4', '4 inches'], ['block6', '6 inches']] }, waste(5),
      detailField('mortarCement', 'Mortar cement per m²', 'bag', 0.15, 0.001, 10),
      detailField('mortarSand', 'Mortar sand per m²', 'm³', 0.02, 0.001, 1),
      detailField('plasterFaces', 'Faces to plaster (0 to omit)', '', 1, 0, 2, 1),
      withQuantity(detailField('plasterDepth', 'Plaster thickness per face', 'mm', 12, 1, 100), 'plasterFaces'),
      withQuantity(detailField('plasterCement', 'Plaster cement per m³', 'bag', 10, 0.01, 100), 'plasterFaces'),
      withQuantity(detailField('plasterSand', 'Plaster sand per m³', 'm³', 1, 0.001, 10), 'plasterFaces'),
      detailField('reinforcementLength', 'Total rebar cut length (0 to omit)', 'm', 0, 0, 100000),
      withQuantity(detailField('reinforcementDiameter', 'Rebar diameter', 'mm', 10, 6, 50), 'reinforcementLength'),
      detailField('wallTieWire', 'Tie wire allowance (0 to omit)', 'kg', 0, 0, 1000),
      laborField('masonryLaborRate', 'Block laying labor rate', 260),
      withQuantity(laborField('plasterLaborRate', 'Plastering labor rate per face', 130), 'plasterFaces'),
    ],
    method: 'Net wall area ÷ a nominal 400 × 200 mm block module. Block count includes waste and rounds up.',
    get(v) {
      const area = netWallArea(v);
      const blocks = orderQuantity(v.block, area / 0.08, 1, v.waste);
      if (v.scope === 'full') return ['Net wall area', area, 'm²', masonryOrders(v, area, blocks),
        ' Mortar scales by net wall area. Plaster uses net area × faces × thickness. Rebar uses entered cut length and diameter. Plastering labor applies to the combined face area.'];
      return ['Net wall area', area, 'm²', [blocks]];
    },
  },
  steel: {
    name: 'Rebar weight', trade: 'Steel', desc: 'Price rebar by total length or use a cut list to count stock bars.',
    sketch: 'run', cutList: true, legacyDefaults: { bladeWidth: 0, cutRows: 1 }, fields: [
      { key: 'scope', label: 'Quantity basis', value: 'basic', options: [['basic', 'Total cut length'], ['stock', 'Cut list from stock']] },
      field('diameter', 'Bar diameter', 'mm', 12, 6, 50),
      { ...field('length', 'Total cut length', 'm', 72, 0.001, 100000), scope: 'basic' },
      { ...field('stockLength', 'Length per stock bar', 'm', 6, 0.001, 30), scope: 'stock' },
      bladeField, { ...waste(5), hint: 'In the cut list, this adds spare pieces to each cut group. Set to zero for the exact list.' },
      ...cutGroupFields(1, 2.5, 16),
    ],
    method: 'Diameter² ÷ 162 estimates kilograms per metre. Include required laps and hooks in the entered length.',
    get(v) {
      const kgPerMetre = barWeight(v.diameter);
      if (v.scope === 'stock') {
        const { plan, basis } = stockCutPlan(v, 'stock bar', v.waste);
        const note = basis + ' Price uses the full weight of the stock bars.';
        return ['Stock bars to order', plan.stockCount, 'pc',
          [orderQuantity('rebar', plan.stockCount * v.stockLength * kgPerMetre, 0.01, 0, note.trim())], note, { cutPlan: plan }];
      }
      const weight = kgPerMetre * v.length;
      return ['Net bar weight', weight, 'kg', [orderQuantity('rebar', weight, 0.01, v.waste)],
        ' Include any cutting allowance in the total cut length. Weight includes waste and rounds up to 0.01 kg.'];
    },
  },
  tile: {
    name: 'Floor tiles', trade: 'Finishes', desc: 'Count tiles by area or lay out a straight grid. Add grout and labor for a detailed takeoff.',
    sketch: 'slab', settings: 'Grout and installation labor',
    legacyDefaults: { tileLayout: 'area' },
    settingsHint: 'Use the grout manufacturer’s mixed density and package weight. Match the Price book rate to the bag size.',
    fields: [scopeField('Tiles and adhesive', 'Include grout and labor'),
      { key: 'tileLayout', label: 'Tile quantity method', value: 'area', options: [['area', 'Estimate by area'], ['grid', 'Straight-grid layout']] },
      length(5), width(),
      field('tileLength', 'Tile length', 'mm', 600, 1), field('tileWidth', 'Tile width', 'mm', 600, 1),
      { ...field('jointWidth', 'Grout joint width', 'mm', 3, 0.1, 50), visible: v => usesTileGrid(v) || v.scope === 'full' },
      { ...field('bladeWidth', 'Blade width', 'mm', 2, 0, 20), visible: usesTileGrid },
      { ...field('extraTiles', 'Spare tiles', 'pc', 0, 0, 1000000), step: 1, visible: usesTileGrid },
      field('coverage', 'Adhesive coverage', 'm²/bag', 5, 0.01, 100),
      { ...waste(10), visible: v => !usesTileGrid(v) || v.scope === 'full', hint: 'With a straight grid, this allowance applies to grout only.' },
      detailField('jointDepth', 'Grout depth', 'mm', 8, 0.1, 100),
      detailField('groutDensity', 'Grout density', 'kg/L', 1.6, 0.01, 10),
      detailField('groutBag', 'Grout weight per bag', 'kg', 2, 0.01, 100),
      laborField('tileLaborRate', 'Tiling labor rate', 325),
    ],
    method: 'Adhesive is based on floor area and rounds up to whole bags. Match the per-piece price to your tile size.',
    get(v) {
      const area = v.length * v.width;
      const grid = usesTileGrid(v) ? straightTileGrid(v) : null;
      const tileCount = grid ? grid.fullTiles + grid.tilesToCut : area / panelArea(v.tileLength, v.tileWidth);
      let layoutNote = '';
      if (grid) {
        const count = (qty, singular) => `${number(qty)} ${singular}${qty === 1 ? '' : 's'}`;
        layoutNote = `Straight grid from one corner with ${count(grid.fullTiles, 'full tile')} and ${count(grid.cutPieces, 'cut piece')} from ${count(grid.tilesToCut, 'stock tile')}.`;
        if (grid.reusedCuts > 0) layoutNote += ` Offcuts supply ${count(grid.reusedCuts, 'cut piece')}.`;
        if (v.extraTiles > 0) layoutNote += ` Includes ${count(v.extraTiles, 'spare tile')}.`;
      }
      const tileOrder = grid ? orderQuantity('tile', tileCount + v.extraTiles, 1, 0, layoutNote) :
        orderQuantity('tile', tileCount, 1, v.waste);
      const orders = [tileOrder, orderQuantity('adhesive', area / v.coverage)];
      let basis = grid ? ' ' + layoutNote : ' Tile quantity uses floor area ÷ tile area, plus waste, rounded up.';
      if (v.scope === 'full') {
        const jointFraction = 1 - (v.tileLength * v.tileWidth) / ((v.tileLength + v.jointWidth) * (v.tileWidth + v.jointWidth));
        const groutKg = (grid?.jointArea ?? area * jointFraction) * v.jointDepth * v.groutDensity;
        if (groutKg > 0) orders.push(orderQuantity('tileGrout', groutKg / v.groutBag, 1, v.waste,
          `${number(groutKg, 4)} kg before waste, based on joint width, depth, and density. ${number(v.groutBag, 4)} kg per bag.`));
        orders.push(laborOrder('Tile installation labor', 'Finishes', area, v.tileLaborRate));
        basis += grid ? ' Grout uses the interior joints in the layout.' : ' Grout uses an estimated repeating tile grid.';
        basis += ' Labor uses the measured floor area.';
      }
      return ['Floor area', area, 'm²', orders, basis, grid ? { grid } : undefined];
    },
  },
  ceiling: {
    name: 'Ceiling estimate', trade: 'Ceilings', desc: 'Estimate boards, framing, fixings, and labor for a rectangular ceiling.',
    sketch: 'ceiling', settings: 'Framing, fixings, and labor settings',
    settingsHint: 'Use the spacing from your drawings or specified system. Match stock lengths to your supplier’s unit rates.',
    legacyDefaults: { scope: 'boards', board: 'ceilingBoard' }, fields: [
      { key: 'scope', label: 'Estimate scope', value: 'full', options: [['full', 'Boards, framing, and labor'], ['boards', 'Boards only']] },
      { key: 'board', label: 'Board type', value: 'ceilingBoard', options: [['ceilingBoard', 'Gypsum board'], ['ceilingFiberCement', 'Fiber cement board']] },
      field('length', 'Ceiling length', 'm', 5),
      field('width', 'Ceiling width', 'm', 4),
      field('boardLength', 'Board length', 'mm', 2400, 1, 10000),
      field('boardWidth', 'Board width', 'mm', 1200, 1, 10000),
      field('waste', 'Material waste', '%', 10, 0, 100),
      detailField('furringSpacing', 'Furring spacing', 'mm', 400, 1, 10000),
      detailField('carryingSpacing', 'Carrying channel spacing', 'mm', 1200, 1, 10000),
      detailField('hangerSpacing', 'Hanger spacing along channel', 'mm', 1200, 1, 10000),
      detailField('furringStock', 'Furring stock length', 'm', 4, 0.1, 20),
      detailField('carryingStock', 'Carrying channel stock length', 'm', 5, 0.1, 20),
      detailField('angleStock', 'Perimeter angle stock length', 'm', 3, 0.1, 20),
      detailField('screwDensity', 'Screws per m²', '', 20, 1, 1000, 1),
      detailField('jointCoverage', 'Tape and filler coverage per set', 'm²', 25, 0.01, 10000),
      laborField('laborRate', 'Installation labor rate', 350),
    ],
    method: 'Boards use ceiling area ÷ board area, plus waste, rounded up to whole sheets. Match the unit rate to the specified board.',
    get(v) {
      const area = v.length * v.width;
      const basis = v.scope === 'full' ? ' Furring runs along the room length and carrying channels across it. Runs and hanger positions round up by spacing. Stock quantities total lengths before waste and round up once per material. Fixings and finishing use editable allowances. Labor uses measured ceiling area.' : '';
      return ['Ceiling area', area, 'm²', ceilingQuantities(v, area), basis];
    },
  },
  paint: {
    name: 'Wall paint', trade: 'Finishes', desc: 'Estimate topcoat by the litre or price a complete wall paint package.',
    sketch: 'paint', settings: 'Paint packages, prep, and labor',
    settingsHint: 'Use each product’s coverage and match your Price book rate to the package size. Set primer coats or skim coat coverage to zero to omit that material.',
    fields: [scopeField('Topcoat by the litre', 'Paint packages and labor'), ...wallFields(8, 2.8),
      { ...field('coats', 'Topcoat coats', '', 2, 1, 10), step: 1 },
      field('coverage', 'Topcoat coverage per coat', 'm²/L', 10, 0.01, 100), waste(10),
      detailField('topcoatPack', 'Litres per topcoat can', 'L', 4, 0.1, 100),
      detailField('primerCoats', 'Primer coats (0 to omit)', '', 1, 0, 10, 1),
      withQuantity(detailField('primerCoverage', 'Primer coverage per coat', 'm²/L', 10, 0.01, 100), 'primerCoats'),
      withQuantity(detailField('primerPack', 'Litres per primer can', 'L', 4, 0.1, 100), 'primerCoats'),
      detailField('skimCoverage', 'Skim coat coverage (0 to omit)', 'm²/kg', 1, 0, 100),
      withQuantity(detailField('skimPack', 'Skim coat bag weight', 'kg', 20, 0.01, 100), 'skimCoverage'),
      laborField('paintLaborRate', 'Preparation and painting labor rate', 145),
    ],
    method: 'Paint volume uses net wall area × coats ÷ product coverage. Waste applies to materials.',
    get(v) {
      const area = netWallArea(v);
      const topcoat = area * v.coats / v.coverage;
      if (v.scope === 'basic') return ['Net paint area', area, 'm²', [orderQuantity('paint', topcoat, 1, v.waste)],
        ' Topcoat rounds up to the next litre.'];
      const orders = [orderQuantity('paintTopcoat', topcoat / v.topcoatPack, 1, v.waste,
        `${number(topcoat, 4)} L before waste, divided by ${number(v.topcoatPack, 4)} L per can.`)];
      if (v.primerCoats) {
        const litres = area * v.primerCoats / v.primerCoverage;
        orders.push(orderQuantity('paintPrimer', litres / v.primerPack, 1, v.waste,
          `${number(litres, 4)} L before waste, divided by ${number(v.primerPack, 4)} L per can.`));
      }
      if (v.skimCoverage > 0) orders.push(orderQuantity('skimCoat', area / v.skimCoverage / v.skimPack, 1, v.waste,
        `${number(v.skimPack, 4)} kg per bag at ${number(v.skimCoverage, 4)} m² per kg.`));
      orders.push(laborOrder('Surface preparation and painting labor', 'Finishes', area, v.paintLaborRate));
      return ['Net paint area', area, 'm²', orders, ' Topcoat, primer, and skim coat round up to whole packages. Labor uses net wall area.'];
    },
  },
  roof: {
    name: 'Roofing sheets', trade: 'Roofing', desc: 'Estimate sheets or a full takeoff for one rectangular roof slope.',
    sketch: 'slab', settings: 'Roofing accessories and labor',
    settingsHint: 'Use the specified fastening plan, measured sealant joints, and flashing runs. Use zero to omit an accessory.',
    fields: [scopeField('Sheets only', 'Sheets, accessories, and labor'), field('length', 'Eave length', 'm', 8), field('width', 'Sheet cut length', 'm', 4),
      { ...field('cover', 'Effective sheet cover', 'mm', 1000, 1, 3000), hint: 'Use the width each sheet covers after overlap.' }, waste(0),
      detailField('roofScrewDensity', 'Screws per m² (0 to omit)', '', 10, 0, 1000, 1),
      detailField('sealantLength', 'Sealant joint length (0 to omit)', 'm', 8, 0, 10000),
      withQuantity(detailField('sealantCoverage', 'Sealant coverage per tube', 'm', 6, 0.01, 100), 'sealantLength'),
      detailField('flashingLength', 'Flashing run (0 to omit)', 'm', 8, 0, 10000),
      withQuantity(detailField('flashingCover', 'Effective length per flashing piece', 'm', 2.4, 0.01, 20), 'flashingLength'),
      laborField('roofLaborRate', 'Roofing installation labor rate', 330),
    ],
    method: 'Eave length ÷ effective cover, plus waste, rounded up to whole sheets. Multiply the sheet count by the cut length to get the linear metres to order.',
    get(v) {
      const sheets = orderDetails(orderQuantity('roof', v.length / (v.cover / 1000), 1, v.waste));
      const note = `${number(sheets.base, 4)} sheets before waste. Add ${number(v.waste, 6)}% and round up to ${number(sheets.qty)} sheets, then multiply by the ${number(v.width, 6)} m cut length.`;
      const orders = [orderQuantity('roof', sheets.qty * v.width, 0.01, 0, note)];
      if (v.scope === 'full') {
        const area = v.length * v.width;
        if (v.roofScrewDensity) orders.push(orderQuantity('roofScrews', area * v.roofScrewDensity / 100, 1, v.waste, 'Fasteners ordered in packs of 100.'));
        if (v.sealantLength) orders.push(orderQuantity('roofSealant', v.sealantLength / v.sealantCoverage, 1, v.waste));
        if (v.flashingLength) orders.push(orderQuantity('roofFlashing', v.flashingLength / v.flashingCover, 1, v.waste));
        orders.push(laborOrder('Roofing installation labor', 'Roofing', area, v.roofLaborRate));
        return ['Sheets to order', sheets.qty, 'pc', orders,
          ' Fasteners and labor use the measured slope area. Sealant and flashing use the entered runs and effective coverage. Material orders include waste.'];
      }
      return ['Sheets to order', sheets.qty, 'pc', orders];
    },
  },
  wire: {
    name: 'Wire run', trade: 'Electrical', desc: 'Estimate wire length from route length and wire count.',
    sketch: 'run', fields: [routeLength(25), { ...field('count', 'Wires along route', '', 3, 1, 100), step: 1 }, waste(10)],
    method: 'Route length × wire count, plus allowance. Whole metres round up. Enter the measured route and specified conductor size.',
    get: v => ['Net wire length', v.length * v.count, 'm', [orderQuantity('wire', v.length * v.count, 1, v.waste)]],
  },
  pipe: {
    name: 'Pipe run', trade: 'Plumbing', desc: 'Estimate a measured route or plan individual cuts from stock pipe lengths.',
    sketch: 'run', cutList: true, legacyDefaults: { bladeWidth: 0, cutRows: 1 }, fields: [
      { key: 'scope', label: 'Quantity basis', value: 'basic', options: [['basic', 'Total route length'], ['stock', 'Cut list from stock']] },
      { ...routeLength(18), scope: 'basic' }, { ...field('stock', 'Length per pipe', 'm', 3, 0.1, 20), scope: 'basic' },
      { ...waste(5), scope: 'basic' }, { ...field('stockLength', 'Length per stock pipe', 'm', 3, 0.1, 20), scope: 'stock' },
      bladeField, ...cutGroupFields(1, 2, 9),
    ],
    method: 'Confirm your supplier’s stock length and unit price. Enter fittings separately.',
    get(v) {
      if (v.scope === 'stock') {
        const { plan, basis } = stockCutPlan(v, 'pipe length', 0);
        return ['Stock pipe lengths to order', plan.stockCount, 'pc',
          [orderQuantity('pipe', plan.stockCount, 1, 0, basis.trim())], basis, { cutPlan: plan }];
      }
      return ['Net pipe length', v.length, 'm', [orderQuantity('pipe', v.length / v.stock, 1, v.waste)],
        ' Route length with waste is divided by stock length and rounded up.'];
    },
  },
};

export const assemblies = {
  blockWall: {
    name: 'Block wall assembly',
    trade: 'Masonry',
    desc: 'Estimate a 4-inch hollow-block wall from its area after subtracting openings.',
    fields: [
      { ...field('area', 'Net wall area', 'm²', 10, 0.01, 10000), step: 0.01 },
      { ...field('laborRate', 'Labor rate per person-day', 'PHP', 850, 0, 1e9), step: 0.01 },
    ],
    components: [
      { label: '4-inch hollow blocks', id: 'block4', quantity: 12.5, waste: 5, increment: 1 },
      { label: 'Mortar cement', id: 'cement', quantity: 0.15, increment: 1, mortar: true },
      { label: 'Mortar sand', id: 'sand', quantity: 0.02, mortar: true },
      { label: 'Block laying labor', costType: 'Labor', unit: 'person-day', quantity: 0.25 },
    ],
    method: 'Illustrative allowances per m². Scale by net wall area. Allow 5% block waste and round blocks and 40 kg cement bags up to whole units. The estimate covers laying mortar and labor. Add reinforcement, grout fill, and rendering separately.',
  },
};

export const takeoffTools = { ...calculators, ...assemblies };

export function calculatorFields(calc, values) {
  const fields = calc.fields.filter(field => (field.scope === undefined || field.scope === values.scope) &&
    (!field.visible || field.visible(values)));
  if (calc.cutList && values.scope === 'stock') {
    for (let row = 2; row <= values.cutRows; row += 1) fields.push(...cutGroupFields(row));
  }
  return fields;
}
export const isUsedField = (field, values) => !field.quantityKey || values[field.quantityKey] > 0;

export function assemblyAllowance(component) {
  const unit = component.id ? starterPrices.find(item => item.id === component.id).unit : component.unit;
  return number(component.quantity, 4) + ' ' + unit + (component.waste ? ` + ${component.waste}% waste` : '');
}

function assemblyLines(assembly, { area, laborRate }, prices) {
  return assembly.components.map(component => {
    const quantityBasis = orderDetails({
      base: area * component.quantity, allowance: component.waste ?? 0, increment: component.increment ?? 0.0001,
    });
    const { qty } = quantityBasis;
    if (!component.id) {
      return { name: component.label, trade: assembly.trade, costType: component.costType, qty,
        unit: component.unit, rate: laborRate, source: 'Assembly labor allowance', quantityBasis };
    }
    const item = priceFor(component.id, prices);
    return { ...item, name: component.mortar ? 'Mortar · ' + item.name : item.name, qty, quantityBasis };
  });
}

function validateInputs(fields, values) {
  for (const field of fields) {
    const value = values[field.key];
    const label = field.label.toLowerCase();
    if (field.options) {
      if (!field.options.some(([id]) => id === value)) throw inputError(field.key, 'Choose a ' + label + '.');
      continue;
    }
    if (!Number.isFinite(value)) throw inputError(field.key, 'Enter a number for ' + label + '.');
    if (value < field.min || value > field.max) {
      const unit = field.unit ? ' ' + field.unit : '';
      throw inputError(field.key, 'Use a value from ' + number(field.min, 6) + ' to ' + number(field.max, 6) + unit + '.');
    }
    if (field.step === 1 && !Number.isInteger(value)) throw inputError(field.key, 'Use a whole number.');
    if (field.step === 0.01 && fixed(value, 2) !== value) throw inputError(field.key, 'Use up to two decimal places.');
  }
}

export function calculate(key, values, prices = {}) {
  const calc = takeoffTools[key];
  const scope = calc.fields.find(field => field.key === 'scope')?.value;
  values = { scope, ...calc.legacyDefaults, ...values };
  if (calc.cutList && values.scope === 'stock' &&
      (!Number.isInteger(values.cutRows) || values.cutRows < 1 || values.cutRows > maxCutRows)) {
    throw new Error(`Use 1 to ${maxCutRows} cut groups.`);
  }
  const fields = calculatorFields(calc, values).filter(field => isUsedField(field, values));
  validateInputs(fields, values);
  const [label, value, unit, quantities, extraMethod = '', details] = calc.components
    ? ['Net wall area', values.area, 'm²']
    : calc.get(values);
  const lines = calc.components ? assemblyLines(calc, values, prices)
    : quantities.map(order => {
      const quantityBasis = orderDetails(order);
      const item = order.item ?? priceFor(order.id, prices);
      return { ...item, name: order.name ?? item.name, qty: quantityBasis.qty, quantityBasis };
    });
  const inputs = fields.map(f => (f.cutRow ? `Group ${f.cutRow} ` : '') + f.label + ' ' +
    (f.options ? f.options.find(([id]) => id === values[f.key])[1] :
      (f.cutRow ? number(values[f.key], 6) : String(values[f.key])) + (f.unit ? ' ' + f.unit : ''))).join(' · ');
  const method = calc.components
    ? 'Per m²: ' + calc.components.map(component => component.label + ' ' + assemblyAllowance(component)).join(' · ') + '. ' + calc.method
    : calc.method + extraMethod;
  return { label, value, unit, lines, inputs, method, ...details };
}
