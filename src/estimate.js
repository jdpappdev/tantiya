import { straightTileGrid } from './tile-grid.js';
import { planLinearCuts } from './linear-cuts.js';
import { estimateProducts, productFamily, productLabel } from './product-rates.js';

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
  const family = productFamily(id);
  const item = starterPrices.find(material => material.id === (family ?? id));
  const local = prices[id];
  if (!item || (family && !local)) return null;
  return { ...item, ...(family ? { id, name: productLabel(id, local).slice(0, 160), family } : {}), rate: local?.rate ?? item.rate,
    source: local ? 'Local · ' + (local.note || 'User-entered rate') + ' · ' + local.date : starterSource };
};
export const priceCatalog = prices => [...starterPrices, ...Object.keys(prices).filter(productFamily).map(id => priceFor(id, prices))];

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
const maxMeasurementGroups = 6;
const measurementCount = (key, label) => ({ ...field(key, label, '', 1, 1, maxMeasurementGroups), step: 1 });
const roofGroup = [field('length', 'Eave length', 'm', 8), field('width', 'Sheet cut length', 'm', 4)];
const wireGroup = [routeLength(25), { ...field('count', 'Wires along route', '', 3, 1, 100), step: 1 },
  field('tails', 'Extra length per wire', 'm', 0, 0, 1000)];
const groupKey = (key, row) => row === 1 ? key : `${key}${row}`;
const measureGroups = (group, count, values) => Array.from({ length: count }, (_, index) =>
  Object.fromEntries(group.map(({ key }) => [key, values[groupKey(key, index + 1)]])));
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

function orderDetails({ base, increment, allowance, minimum = 0, note = '' }) {
  const withAllowance = adjusted(base, allowance);
  return { base, withAllowance, allowance, increment, ...(minimum ? { minimum } : {}), qty: up(Math.max(withAllowance, minimum), increment), note };
}

function laborOrder(name, trade, area, rate) {
  return { ...orderQuantity(null, area, 0.0001), item: {
    name, trade, costType: 'Labor', unit: 'm²', rate, source: 'Labor rate entered for this estimate',
  } };
}

const wallMaterialDefaults = { blockLength: 390, blockHeight: 190, blockJoint: 10, cementBagMass: 40, mortarCement: 0.15, mortarSand: 0.02 };
const blocksPerArea = v => 1 / panelArea(v.blockLength + v.blockJoint, v.blockHeight + v.blockJoint);
const cementBags = (equivalentBags, v) => equivalentBags * 40 / v.cementBagMass;
const groupedInput = (key, label, unit, value, min, max, group) => ({ ...field(key, label, unit, value, min, max), detailed: true, group });
const blockModuleFields = [
  groupedInput('blockLength', 'Block face length', 'mm', wallMaterialDefaults.blockLength, 1, 1000, 'Block module'),
  groupedInput('blockHeight', 'Block face height', 'mm', wallMaterialDefaults.blockHeight, 1, 1000, 'Block module'),
  groupedInput('blockJoint', 'Joint width', 'mm', wallMaterialDefaults.blockJoint, 0, 100, 'Block module'),
];

function packageOrder(v, id, base, pack, standard, unit, allowance, note, name) {
  const order = orderQuantity(id, base, 1, allowance, note, name);
  if (v.products[id] && name) return { ...order, name: undefined, role: name.startsWith('Mortar') ? 'Mortar' : name.startsWith('Plaster') ? 'Plaster' : undefined };
  if (v.products[id] || pack === standard) return order;
  return { ...order, name: name ?? `${starterPrices.find(item => item.id === id).name}, ${number(pack)} ${unit}`,
    rateFactor: pack / standard };
}

function mortarOrders(values, area, waste) {
  return [
    packageOrder(values, 'cement', cementBags(area * values.mortarCement, values), values.cementBagMass, 40, 'kg', waste,
      'Laying mortar uses 40 kg equivalents converted to the selected bag weight.', `Mortar cement, ${number(values.cementBagMass)} kg`),
    orderQuantity('sand', area * values.mortarSand, 0.01, waste, 'Laying mortar sand.', 'Mortar sand'),
  ];
}

function masonryOrders(values, area, blocks) {
  const orders = [blocks, ...mortarOrders(values, area, values.mortarWasteMode === 'separate' ? values.mortarWaste : values.waste)];
  if (values.plasterFaces) {
    const faceArea = area * values.plasterFaces;
    const volume = faceArea * values.plasterDepth / 1000;
    orders.push(
      packageOrder(values, 'cement', cementBags(volume * values.plasterCement, values), values.cementBagMass, 40, 'kg', values.waste,
        'Plaster cement for the selected wall faces, converted to the selected bag weight.', `Plaster cement, ${number(values.cementBagMass)} kg`),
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

const ceilingFramingDefaults = {
  framingLayout: 'spacing', furringFirstEdge: 0, furringLastEdge: 0,
  carryingFirstEdge: 0, carryingLastEdge: 0, furringSplice: 0, carryingSplice: 0,
};

function ceilingFramingField(key, label, group, max, offset = false) {
  return { ...detailField(key, label, 'mm', ceilingFramingDefaults[key], 0, max), group,
    ...(offset ? { visible: values => values.framingLayout === 'offsets' } : {}) };
}

function ceilingRunCount(values, span, spacing, firstEdge, lastEdge) {
  if (values.framingLayout !== 'offsets') return up(span * 1000 / spacing, 1);
  const spanMm = span * 1000;
  const between = spanMm - values[firstEdge] - values[lastEdge];
  const tolerance = Number.EPSILON * spanMm * 4;
  if (between < -tolerance) {
    throw inputError(values[firstEdge] > spanMm ? firstEdge : lastEdge, 'The two edge offsets must fit within the ceiling span.');
  }
  return 1 + up((between > tolerance ? between : 0) / spacing, 1);
}

function ceilingStock(values, id, runs, runLength, stockLength, spliceField) {
  const overlap = values[spliceField] / 1000;
  if (overlap >= stockLength) throw inputError(spliceField, 'Splice overlap must be shorter than the stock length.');
  const perRun = overlap > 0 ? up(Math.max(0, runLength - stockLength) / (stockLength - overlap), 1) : 0;
  const splices = runs * perRun;
  const spliceLength = splices * overlap;
  let base = runs * runLength / stockLength;
  let note = `${number(runs)} runs × ${number(runLength, 6)} m, divided by ${number(stockLength, 6)} m per stock piece.`;
  if (splices) {
    // Use full stock pieces up to the last segment, then cut the end pieces from shared stock.
    const endLength = Math.min(stockLength, runLength - perRun * (stockLength - overlap));
    const ratio = stockLength / endLength;
    const endsPerStock = Math.floor(ratio + Number.EPSILON * ratio * 4);
    base = splices + up(runs / endsPerStock, 1);
    note = `${number(runs)} runs × ${number(runLength, 6)} m. ${number(splices)} splices at ${number(values[spliceField], 6)} mm add ${number(spliceLength, 6)} m of material. Order ${number(base)} stock lengths before waste using ${number(perRun)} full lengths and one ${number(endLength, 6)} m end piece per run.`;
  }
  return { splices, spliceLength, order: orderQuantity(id, base, 1, values.waste, note) };
}

function ceilingTakeoff(values) {
  const { length, width, furringSpacing, carryingSpacing, hangerSpacing, waste: allowance } = values;
  const area = length * width;
  const boardArea = panelArea(values.boardLength, values.boardWidth);
  const board = orderQuantity(values.board, area / boardArea, 1, values.waste,
    `Each board covers ${number(boardArea, 6)} m² before cuts.`);
  if (values.scope === 'boards') return ['Ceiling area', area, 'm²', [board]];

  const furringRows = ceilingRunCount(values, width, furringSpacing, 'furringFirstEdge', 'furringLastEdge');
  const carryingRows = ceilingRunCount(values, length, carryingSpacing, 'carryingFirstEdge', 'carryingLastEdge');
  const hangersPerRow = up(width * 1000 / hangerSpacing, 1);
  const furring = ceilingStock(values, 'ceilingFurring', furringRows, length, values.furringStock, 'furringSplice');
  const carrying = ceilingStock(values, 'ceilingCarrying', carryingRows, width, values.carryingStock, 'carryingSplice');
  const perimeter = 2 * (length + width);

  const orders = [
    board,
    furring.order,
    carrying.order,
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
  let basis = ` Furring runs along the room length and carrying channels across it. ${number(furringRows)} furring runs and ${number(carryingRows)} carrying runs.`;
  basis += values.framingLayout === 'offsets' ? ' The offsets place the first and last runs with gaps no greater than the entered spacing.' : ' Run counts round up by spacing.';
  if (furring.splices) basis += ` Furring needs ${number(furring.splices)} splices adding ${number(furring.spliceLength, 6)} m.`;
  if (carrying.splices) basis += ` Carrying channels need ${number(carrying.splices)} splices adding ${number(carrying.spliceLength, 6)} m.`;
  if (furring.splices || carrying.splices) basis += ' Spliced stock counts use full lengths before the final cut. Confirm splice locations from the specified framing layout.';
  basis += ' Hanger counts round up by spacing. Fixings and labor use the entered allowances.';
  return ['Ceiling area', area, 'm²', orders, basis, {
    framing: { furringRows, carryingRows, hangersPerRow, furringSplices: furring.splices,
      carryingSplices: carrying.splices, furringSpliceLength: furring.spliceLength, carryingSpliceLength: carrying.spliceLength },
  }];
}

export const calculators = {
  slab: {
    name: 'Concrete slab', trade: 'Concrete', desc: 'Estimate ready-mix or site-mix materials for one or more identical slabs.',
    sketch: 'slab', legacyDefaults: { count: 1, concreteMinimum: 0, concreteIncrement: 0.01, cementBagMass: 40 }, settings: 'Mix and supplier settings',
    fields: [
      scopeField('Ready-mix concrete', 'Mix on site'), length(6), width(), field('depth', 'Thickness', 'mm', 125, 1),
      { ...field('count', 'Number of identical slabs', '', 1, 1, 10000), step: 1 }, waste(5),
      { ...groupedInput('concreteMinimum', 'Supplier minimum order', 'm³', 0, 0, 100000, 'Ready-mix order'), scope: 'basic' },
      { ...groupedInput('concreteIncrement', 'Supplier order increment', 'm³', 0.01, 0.0001, 1000, 'Ready-mix order'), scope: 'basic', step: 0.0001 },
      detailField('mixCement', 'Cement per m³ (40 kg equivalents)', 'bag', 8, 0.01, 100),
      detailField('cementBagMass', 'Cement bag weight', 'kg', 40, 0.01, 100),
      detailField('mixSand', 'Sand per m³', 'm³', 0.5, 0.001, 10),
      detailField('mixGravel', 'Gravel per m³', 'm³', 0.8, 0.001, 10),
    ],
    settingsHint: 'Enter the supplier’s delivery terms or the material yield from the specified mix.',
    method: 'Length × width × thickness × slab count gives concrete volume.',
    get(v) {
      const volume = v.length * v.width * v.depth / 1000 * v.count;
      if (v.scope === 'full') {
        return ['Net concrete volume', volume, 'm³', [
          packageOrder(v, 'cement', cementBags(volume * v.mixCement, v), v.cementBagMass, 40, 'kg', v.waste,
            'Cement uses the entered yield in 40 kg equivalents, converted to the selected bag weight.',
            v.cementBagMass === 40 ? undefined : `Portland cement, ${number(v.cementBagMass)} kg`),
          orderQuantity('sand', volume * v.mixSand, 0.01, v.waste),
          orderQuantity('gravel', volume * v.mixGravel, 0.01, v.waste),
        ], ' Site-mix material quantities use the entered yield per m³ and apply waste before order rounding.'];
      }
      return ['Net concrete volume', volume, 'm³', [
        { ...orderQuantity('concrete', volume, v.concreteIncrement, v.waste), minimum: v.concreteMinimum },
      ], ` Ready-mix includes waste and rounds up in ${number(v.concreteIncrement, 4)} m³ increments${v.concreteMinimum ? ` after applying the ${number(v.concreteMinimum, 4)} m³ supplier minimum` : ''}.`];
    },
  },
  masonry: {
    name: 'Block wall', trade: 'Masonry', desc: 'Count hollow blocks or estimate the wall with mortar, optional plaster, and reinforcement.',
    sketch: 'wall', settings: 'Block module, mortar, and installation',
    legacyDefaults: { ...wallMaterialDefaults, mortarWasteMode: 'wall', mortarWaste: 0 },
    settingsHint: 'Use mortar and plaster yields for the specified mix. Enter reinforcement cut lengths from the drawings, including laps and hooks.',
    fields: [scopeField('Blocks only', 'Detailed wall estimate'), ...wallFields(10, 3),
      { key: 'block', label: 'Block thickness', value: 'block4', options: [['block4', '4 inches'], ['block6', '6 inches']] }, waste(5),
      ...blockModuleFields,
      detailField('mortarCement', 'Mortar cement per m² (40 kg equivalents)', 'bag', wallMaterialDefaults.mortarCement, 0.001, 10),
      detailField('mortarSand', 'Mortar sand per m²', 'm³', wallMaterialDefaults.mortarSand, 0.001, 1),
      detailField('cementBagMass', 'Cement bag weight', 'kg', 40, 0.01, 100),
      { ...detailField('mortarWasteMode', 'Mortar waste basis', '', 'wall'), options: [['wall', 'Use wall waste'], ['separate', 'Set mortar waste']] },
      { ...detailField('mortarWaste', 'Mortar waste allowance', '%', 0, 0, 100), visible: v => v.mortarWasteMode === 'separate' },
      detailField('plasterFaces', 'Faces to plaster (0 to omit)', '', 1, 0, 2, 1),
      withQuantity(detailField('plasterDepth', 'Plaster thickness per face', 'mm', 12, 1, 100), 'plasterFaces'),
      withQuantity(detailField('plasterCement', 'Plaster cement per m³ (40 kg equivalents)', 'bag', 10, 0.01, 100), 'plasterFaces'),
      withQuantity(detailField('plasterSand', 'Plaster sand per m³', 'm³', 1, 0.001, 10), 'plasterFaces'),
      detailField('reinforcementLength', 'Total rebar cut length (0 to omit)', 'm', 0, 0, 100000),
      withQuantity(detailField('reinforcementDiameter', 'Rebar diameter', 'mm', 10, 6, 50), 'reinforcementLength'),
      detailField('wallTieWire', 'Tie wire allowance (0 to omit)', 'kg', 0, 0, 1000),
      laborField('masonryLaborRate', 'Block laying labor rate', 260),
      withQuantity(laborField('plasterLaborRate', 'Plastering labor rate per face', 130), 'plasterFaces'),
    ],
    method: 'Each block module uses the face dimensions plus the joint width. Block count includes waste and rounds up.',
    get(v) {
      const area = netWallArea(v);
      const blocks = orderQuantity(v.block, area * blocksPerArea(v), 1, v.waste);
      if (v.scope === 'full') return ['Net wall area', area, 'm²', masonryOrders(v, area, blocks),
        ' Mortar scales by net wall area. Plaster uses net area × faces × thickness. Rebar uses entered cut length and diameter. Plastering labor applies to the combined face area.'];
      return ['Net wall area', area, 'm²', [blocks]];
    },
  },
  steel: {
    name: 'Rebar weight', trade: 'Steel', desc: 'Price rebar by total length or use a cut list to count stock bars.',
    sketch: 'rebar', cutList: true, legacyDefaults: { bladeWidth: 0, cutRows: 1, supplierMass: 0 }, fields: [
      { key: 'scope', label: 'Quantity basis', value: 'basic', options: [['basic', 'Total cut length'], ['stock', 'Cut list from stock']] },
      field('diameter', 'Bar diameter', 'mm', 12, 6, 50),
      { ...field('supplierMass', 'Supplier weight (0 uses diameter)', 'kg/m', 0, 0, 30), hint: 'Use the published kg per metre for the selected bar if available.' },
      { ...field('length', 'Total cut length', 'm', 72, 0.001, 100000), scope: 'basic' },
      { ...field('stockLength', 'Length per stock bar', 'm', 6, 0.001, 30), scope: 'stock' },
      bladeField, { ...waste(5), hint: 'In the cut list, this adds spare pieces to each cut group. Set to zero for the exact list.' },
      ...cutGroupFields(1, 2.5, 16),
    ],
    method: 'Diameter² ÷ 162 estimates kilograms per metre. Include required laps and hooks in the entered length.',
    get(v) {
      const kgPerMetre = v.supplierMass || barWeight(v.diameter);
      const weightBasis = v.supplierMass ? ` Uses supplier weight of ${number(kgPerMetre, 6)} kg/m.` : '';
      if (v.scope === 'stock') {
        const { plan, basis } = stockCutPlan(v, 'stock bar', v.waste);
        const note = basis + weightBasis + ' Price uses the full weight of the stock bars.';
        return ['Stock bars to order', plan.stockCount, 'pc',
          [orderQuantity('rebar', plan.stockCount * v.stockLength * kgPerMetre, 0.01, 0, note.trim())], note, { cutPlan: plan }];
      }
      const weight = kgPerMetre * v.length;
      return ['Net bar weight', weight, 'kg', [orderQuantity('rebar', weight, 0.01, v.waste)],
        weightBasis + ' Include any cutting allowance in the total cut length. Weight includes waste and rounds up to 0.01 kg.'];
    },
  },
  tile: {
    name: 'Floor tiles', trade: 'Finishes', desc: 'Count tiles by area or lay out a straight grid. Add grout and labor for a detailed takeoff.',
    sketch: 'tile', settings: 'Grout and installation labor',
    legacyDefaults: { tileLayout: 'area' },
    settingsHint: 'Use the grout manufacturer’s mixed density and package weight. Match the Price book rate to the bag size.',
    fields: [scopeField('Tiles and adhesive', 'Include grout and labor'),
      { key: 'tileLayout', label: 'Tile quantity method', value: 'area', options: [['area', 'Estimate by area'], ['grid', 'Straight-grid layout']] },
      length(5), width(),
      field('tileLength', 'Tile length', 'mm', 600, 1, 10000), field('tileWidth', 'Tile width', 'mm', 600, 1, 10000),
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
    settingsHint: 'Use the spacing and splice overlap from your drawings or specified system. Match stock lengths to your supplier’s unit rates.',
    legacyDefaults: { scope: 'boards', board: 'ceilingBoard', ...ceilingFramingDefaults }, fields: [
      { key: 'scope', label: 'Estimate scope', value: 'full', options: [['full', 'Boards, framing, and labor'], ['boards', 'Boards only']] },
      { key: 'board', label: 'Board type', value: 'ceilingBoard', options: [['ceilingBoard', 'Gypsum board'], ['ceilingFiberCement', 'Fiber cement board']] },
      field('length', 'Ceiling length', 'm', 5),
      field('width', 'Ceiling width', 'm', 4),
      field('boardLength', 'Board length', 'mm', 2400, 1, 10000),
      field('boardWidth', 'Board width', 'mm', 1200, 1, 10000),
      field('waste', 'Material waste', '%', 10, 0, 100),
      { ...detailField('framingLayout', 'Framing layout', '', ceilingFramingDefaults.framingLayout),
        options: [['spacing', 'Estimate by spacing'], ['offsets', 'Set edge offsets']],
        hint: 'Edge offsets set the first and last runs from opposite walls. Spacing sets the maximum gap.' },
      { ...detailField('furringSpacing', 'Maximum furring spacing', 'mm', 400, 1, 10000), group: 'Furring' },
      { ...detailField('furringStock', 'Furring stock length', 'm', 4, 0.1, 20), group: 'Furring' },
      ceilingFramingField('furringFirstEdge', 'First furring offset', 'Furring', 1e6, true),
      ceilingFramingField('furringLastEdge', 'Last furring offset', 'Furring', 1e6, true),
      ceilingFramingField('furringSplice', 'Furring splice overlap', 'Furring', 20000),
      { ...detailField('carryingSpacing', 'Maximum channel spacing', 'mm', 1200, 1, 10000), group: 'Carrying channels' },
      { ...detailField('carryingStock', 'Channel stock length', 'm', 5, 0.1, 20), group: 'Carrying channels' },
      ceilingFramingField('carryingFirstEdge', 'First channel offset', 'Carrying channels', 1e6, true),
      ceilingFramingField('carryingLastEdge', 'Last channel offset', 'Carrying channels', 1e6, true),
      ceilingFramingField('carryingSplice', 'Channel splice overlap', 'Carrying channels', 20000),
      { ...detailField('hangerSpacing', 'Hanger spacing along channel', 'mm', 1200, 1, 10000), group: 'Fixings and labor' },
      { ...detailField('angleStock', 'Perimeter angle stock length', 'm', 3, 0.1, 20), group: 'Fixings and labor' },
      { ...detailField('screwDensity', 'Screws per m²', '', 20, 1, 1000, 1), group: 'Fixings and labor' },
      { ...detailField('jointCoverage', 'Tape and filler coverage per set', 'm²', 25, 0.01, 10000), group: 'Fixings and labor' },
      { ...laborField('laborRate', 'Installation labor rate', 350), group: 'Fixings and labor' },
    ],
    method: 'Boards use ceiling area ÷ board area, plus waste, rounded up to whole sheets. Match the unit rate to the specified board.',
    get: ceilingTakeoff,
  },
  paint: {
    name: 'Wall paint', trade: 'Finishes', desc: 'Estimate topcoat by the litre or price a complete wall paint package.',
    sketch: 'paint', settings: 'Paint packages, prep, and labor',
    settingsHint: 'Choose a Price book product for its quoted package rate. Manual package sizes scale the reference rate. Set primer coats or skim coat coverage to zero to omit that material.',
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
      const orders = [packageOrder(v, 'paintTopcoat', topcoat / v.topcoatPack, v.topcoatPack, 4, 'L', v.waste,
        `${number(topcoat, 4)} L before waste, divided by ${number(v.topcoatPack, 4)} L per can.`)];
      if (v.primerCoats) {
        const litres = area * v.primerCoats / v.primerCoverage;
        orders.push(packageOrder(v, 'paintPrimer', litres / v.primerPack, v.primerPack, 4, 'L', v.waste,
          `${number(litres, 4)} L before waste, divided by ${number(v.primerPack, 4)} L per can.`));
      }
      if (v.skimCoverage > 0) orders.push(packageOrder(v, 'skimCoat', area / v.skimCoverage / v.skimPack, v.skimPack, 20, 'kg', v.waste,
        `${number(v.skimPack, 4)} kg per bag at ${number(v.skimCoverage, 4)} m² per kg.`));
      orders.push(laborOrder('Surface preparation and painting labor', 'Finishes', area, v.paintLaborRate));
      return ['Net paint area', area, 'm²', orders, ' Topcoat, primer, and skim coat round up to whole packages. Labor uses net wall area.'];
    },
  },
  roof: {
    name: 'Roofing sheets', trade: 'Roofing', desc: 'Estimate sheets for one or more rectangular slopes using the same sheet profile.',
    sketch: 'roof', settings: 'Roofing accessories and labor',
    legacyDefaults: { slopeCount: 1 }, repeat: { key: 'slopeCount', label: 'Slope', fields: roofGroup },
    settingsHint: 'Use the specified fastening plan, measured sealant joints, and flashing runs. Use zero to omit an accessory.',
    fields: [scopeField('Sheets only', 'Sheets, accessories, and labor'), measurementCount('slopeCount', 'Number of slopes'), ...roofGroup,
      { ...field('cover', 'Effective sheet cover', 'mm', 1000, 1, 3000), hint: 'Use the width each sheet covers after overlap.' }, waste(0),
      detailField('roofScrewDensity', 'Screws per m² (0 to omit)', '', 10, 0, 1000, 1),
      detailField('sealantLength', 'Sealant joint length (0 to omit)', 'm', 8, 0, 10000),
      withQuantity(detailField('sealantCoverage', 'Sealant coverage per tube', 'm', 6, 0.01, 100), 'sealantLength'),
      detailField('flashingLength', 'Flashing run (0 to omit)', 'm', 8, 0, 10000),
      withQuantity(detailField('flashingCover', 'Effective length per flashing piece', 'm', 2.4, 0.01, 20), 'flashingLength'),
      laborField('roofLaborRate', 'Roofing installation labor rate', 330),
    ],
    method: 'For each slope, divide the eave by effective cover, add waste, and round up to whole sheets. Sheet count × cut length gives the linear metres to order.',
    get(v) {
      const slopes = measureGroups(roofGroup, v.slopeCount, v).map(({ length, width }) => ({
        area: length * width, width, sheets: orderDetails(orderQuantity('roof', length / (v.cover / 1000), 1, v.waste)),
      }));
      const sheetCount = slopes.reduce((sum, slope) => sum + slope.sheets.qty, 0);
      const metres = slopes.reduce((sum, slope) => sum + slope.sheets.qty * slope.width, 0);
      const notes = slopes.map(({ sheets, width }, index) => `${slopes.length > 1 ? `Slope ${index + 1}. ` : ''}${number(sheets.base, 4)} sheets before waste. Add ${number(v.waste, 6)}% and round up to ${number(sheets.qty)} sheets, then multiply by the ${number(width, 6)} m cut length.`);
      const orders = [orderQuantity('roof', metres, 0.01, 0, notes.join(' '))];
      const basis = slopes.length > 1 ? ' ' + slopes.map(({ sheets, width }, index) =>
        `Slope ${index + 1} needs ${number(sheets.qty)} sheets at ${number(width, 6)} m.`).join(' ') : '';
      if (v.scope === 'full') {
        const area = slopes.reduce((sum, slope) => sum + slope.area, 0);
        if (v.roofScrewDensity) orders.push(orderQuantity('roofScrews', area * v.roofScrewDensity / 100, 1, v.waste, 'Fasteners ordered in packs of 100.'));
        if (v.sealantLength) orders.push(orderQuantity('roofSealant', v.sealantLength / v.sealantCoverage, 1, v.waste));
        if (v.flashingLength) orders.push(orderQuantity('roofFlashing', v.flashingLength / v.flashingCover, 1, v.waste));
        orders.push(laborOrder('Roofing installation labor', 'Roofing', area, v.roofLaborRate));
        return ['Sheets to order', sheetCount, 'pc', orders, basis +
          ' Fasteners and labor use the measured slope area. Sealant and flashing use the entered runs and effective coverage. Material orders include waste.'];
      }
      return ['Sheets to order', sheetCount, 'pc', orders, basis];
    },
  },
  wire: {
    name: 'Wire run', trade: 'Electrical', desc: 'Combine measured wire routes of the same conductor size, including drops and terminations.',
    sketch: 'wire', legacyDefaults: { routeCount: 1, tails: 0 }, repeat: { key: 'routeCount', label: 'Route', fields: wireGroup },
    fields: [measurementCount('routeCount', 'Number of routes'), ...wireGroup, waste(10)],
    method: 'For each route, add extra length per wire to the measured route and multiply by wire count. Add waste to the total and round up to whole metres.',
    get(v) {
      const routes = measureGroups(wireGroup, v.routeCount, v).map(({ length, count, tails }) => (length + tails) * count);
      const net = routes.reduce((sum, item) => sum + item, 0);
      const note = routes.length > 1 ? routes.map((item, index) => `Route ${index + 1} uses ${number(item, 6)} m.`).join(' ') : '';
      return ['Net wire length', net, 'm', [orderQuantity('wire', net, 1, v.waste, note)], note ? ` ${note}` : ''];
    },
  },
  pipe: {
    name: 'Pipe run', trade: 'Plumbing', desc: 'Estimate a measured route or plan individual cuts from stock pipe lengths.',
    sketch: 'pipe', cutList: true, legacyDefaults: { bladeWidth: 0, cutRows: 1, fittingCount: 0, fittingRate: 0 },
    settings: 'Fittings', settingsHint: 'Enter a count and quoted rate for fittings with the same unit price.', fields: [
      { key: 'scope', label: 'Quantity basis', value: 'basic', options: [['basic', 'Total route length'], ['stock', 'Cut list from stock']] },
      { ...routeLength(18), scope: 'basic' }, { ...field('stock', 'Length per pipe', 'm', 3, 0.1, 20), scope: 'basic' },
      { ...waste(5), scope: 'basic' }, { ...field('stockLength', 'Length per stock pipe', 'm', 3, 0.1, 20), scope: 'stock' },
      bladeField, ...cutGroupFields(1, 2, 9),
      { ...groupedInput('fittingCount', 'Fittings to order', 'pc', 0, 0, 100000, 'Fittings allowance'), step: 1 },
      withQuantity({ ...groupedInput('fittingRate', 'Rate per fitting', 'PHP', 0, 0, 1e9, 'Fittings allowance'), step: 0.01 }, 'fittingCount'),
    ],
    method: 'Confirm your supplier’s stock length and unit price. Fittings use the entered count and rate.',
    get(v) {
      const fittings = v.fittingCount ? [{ ...orderQuantity(null, v.fittingCount), item: {
        name: 'Pipe fittings', trade: 'Plumbing', unit: 'pc', rate: v.fittingRate, source: 'Fitting rate entered for this estimate',
      } }] : [];
      if (v.scope === 'stock') {
        const { plan, basis } = stockCutPlan(v, 'pipe length', 0);
        return ['Stock pipe lengths to order', plan.stockCount, 'pc',
          [orderQuantity('pipe', plan.stockCount, 1, 0, basis.trim()), ...fittings], basis, { cutPlan: plan }];
      }
      return ['Net pipe length', v.length, 'm', [orderQuantity('pipe', v.length / v.stock, 1, v.waste), ...fittings],
        ' Route length with waste is divided by stock length and rounded up.'];
    },
  },
};

export const assemblies = {
  blockWall: {
    name: 'Block wall assembly',
    trade: 'Masonry',
    desc: 'Estimate hollow blocks, laying mortar, and labor from net wall area.',
    settings: 'Block module and mortar allowances',
    settingsHint: 'The block module and mortar yields share the same starting values as the Block wall calculator.',
    legacyDefaults: { ...wallMaterialDefaults, blockWaste: 5, mortarWaste: 0, assemblyLabor: 0.25 },
    fields: [
      { ...field('area', 'Net wall area', 'm²', 10, 0.01, 10000), step: 0.01 },
      { ...field('laborRate', 'Labor rate per person-day', 'PHP', 850, 0, 1e9), step: 0.01 },
      ...blockModuleFields,
      groupedInput('blockWaste', 'Block waste allowance', '%', 5, 0, 100, 'Block module'),
      groupedInput('mortarCement', 'Mortar cement per m² (40 kg equivalents)', 'bag', wallMaterialDefaults.mortarCement, 0.001, 10, 'Mortar and labor'),
      groupedInput('mortarSand', 'Mortar sand per m²', 'm³', wallMaterialDefaults.mortarSand, 0.001, 1, 'Mortar and labor'),
      groupedInput('cementBagMass', 'Cement bag weight', 'kg', 40, 0.01, 100, 'Mortar and labor'),
      groupedInput('mortarWaste', 'Mortar waste allowance', '%', 0, 0, 100, 'Mortar and labor'),
      groupedInput('assemblyLabor', 'Labor per m²', 'person-day', 0.25, 0.0001, 10, 'Mortar and labor'),
    ],
    components: v => [
      { label: '4-inch hollow blocks', id: 'block4', quantity: blocksPerArea(v), waste: v.blockWaste, increment: 1 },
      { label: 'Mortar cement', id: 'cement', quantity: cementBags(v.mortarCement, v), waste: v.mortarWaste, increment: 1, mortar: true },
      { label: 'Mortar sand', id: 'sand', quantity: v.mortarSand, waste: v.mortarWaste, mortar: true },
      { label: 'Block laying labor', costType: 'Labor', unit: 'person-day', quantity: v.assemblyLabor },
    ],
    method: 'Allowances scale by net wall area. Blocks and cement bags round up to whole units. Use the detailed Block wall estimate for optional plaster and reinforcement.',
  },
};

export const takeoffTools = { ...calculators, ...assemblies };

export function calculatorFields(calc, values) {
  const fields = calc.fields.filter(field => (field.scope === undefined || field.scope === values.scope) &&
    (!field.visible || field.visible(values)));
  if (calc.cutList && values.scope === 'stock') {
    for (let row = 2; row <= values.cutRows; row += 1) fields.push(...cutGroupFields(row));
  }
  const groupCount = calc.repeat ? Number(values[calc.repeat.key]) : 1;
  if (Number.isInteger(groupCount) && groupCount > 1 && groupCount <= maxMeasurementGroups) {
    const repeated = new Set(calc.repeat.fields.map(field => field.key));
    const extra = Array.from({ length: groupCount }, (_, index) => calc.repeat.fields.map(field => ({
      ...field, key: groupKey(field.key, index + 1), repeatRow: index + 1,
      value: index > 0 && (field.key === 'length' || field.key === 'width') ? '' : field.value,
    }))).flat();
    return [...fields.filter(field => !repeated.has(field.key)), ...extra];
  }
  return fields;
}
export const isUsedField = (field, values) => !field.quantityKey || values[field.quantityKey] > 0;

export function assemblyAllowance(component) {
  const unit = component.id ? starterPrices.find(item => item.id === component.id).unit : component.unit;
  return number(component.quantity, 4) + ' ' + unit + (component.waste ? ` + ${component.waste}% waste` : '');
}

function assemblyLines(assembly, components, values, prices) {
  const { area, laborRate, products, cementBagMass } = values;
  return components.map(component => {
    const quantityBasis = orderDetails({
      base: area * component.quantity, allowance: component.waste ?? 0, increment: component.increment ?? 0.0001,
    });
    const { qty } = quantityBasis;
    if (!component.id) {
      return { name: component.label, trade: assembly.trade, costType: component.costType, qty,
        unit: component.unit, rate: laborRate, source: 'Assembly labor allowance', quantityBasis };
    }
    const item = priceFor(products[component.id] ?? component.id, prices);
    if (component.id === 'cement' && !products.cement && cementBagMass !== 40) {
      item.name = `Portland cement, ${number(cementBagMass)} kg`;
      item.rate = fixed(item.rate * cementBagMass / 40, 2);
      item.source += ' · Estimated by package weight';
    }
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
    if (field.step === 0.0001 && fixed(value, 4) !== value) throw inputError(field.key, 'Use up to four decimal places.');
  }
}

export function calculate(key, values, prices = {}) {
  const calc = takeoffTools[key];
  const scope = calc.fields.find(field => field.key === 'scope')?.value;
  values = { scope, ...calc.legacyDefaults, ...values };
  const products = estimateProducts(key, values, prices);
  values = { ...values, ...products.overrides, products: products.selections };
  if (calc.cutList && values.scope === 'stock' &&
      (!Number.isInteger(values.cutRows) || values.cutRows < 1 || values.cutRows > maxCutRows)) {
    throw new Error(`Use 1 to ${maxCutRows} cut groups.`);
  }
  const fields = calculatorFields(calc, values).filter(field => isUsedField(field, values));
  validateInputs(fields, values);
  const components = calc.components?.(values);
  const [label, value, unit, quantities, extraMethod = '', details] = components
    ? ['Net wall area', values.area, 'm²']
    : calc.get(values);
  const lines = components ? assemblyLines(calc, components, values, prices)
    : quantities.map(order => {
      const quantityBasis = orderDetails(order);
      const item = order.item ?? priceFor(products.selections[order.id] ?? order.id, prices);
      const name = order.role ? `${order.role} · ${item.name}` : order.name ?? item.name;
      const rate = order.rateFactor ? fixed(item.rate * order.rateFactor, 2) : item.rate;
      const source = order.rateFactor ? `${item.source} · Estimated by package size` : item.source;
      return { ...item, name: name.slice(0, 160), rate, source, qty: quantityBasis.qty, quantityBasis };
    });
  const inputs = [...fields, ...products.fields.filter(f => f.value)].map(f => (f.cutRow ? `Group ${f.cutRow} ` : f.repeatRow ? `${calc.repeat.label} ${f.repeatRow} ` : '') + f.label + ' ' +
    (f.options ? f.options.find(([id]) => id === values[f.key])[1] :
      (f.cutRow ? number(values[f.key], 6) : String(values[f.key])) + (f.unit ? ' ' + f.unit : ''))).join(' · ');
  const method = components
    ? 'Per m²: ' + components.map(component => component.label + ' ' + assemblyAllowance(component)).join(' · ') + '. ' + calc.method
    : calc.method + extraMethod;
  return { label, value, unit, lines, inputs, method, ...details, ...(components ? { components } : {}) };
}
