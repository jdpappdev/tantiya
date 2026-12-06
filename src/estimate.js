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
  ['paint', 'Water-based finishing paint', 'Finishes', 'L', 205],
  ['roof', 'Long-span roofing sheet', 'Roofing', 'lm', 480],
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
const up = (value, increment = 1) => fixed(Math.ceil(Number((value / increment).toPrecision(13))) * increment, 4);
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
const opening = field('openings', 'Openings', 'm²', 0, 0, 1000000);

export const calculators = {
  slab: {
    name: 'Concrete slab', trade: 'Concrete', desc: 'Measure a slab and estimate the ready-mix order.',
    sketch: 'slab', fields: [length(6), width(), field('depth', 'Thickness', 'mm', 125, 1), waste(5)],
    method: 'Length × width × thickness, plus waste. Order quantity rounds up to 0.01 m³.',
    get: v => ['Net concrete volume', v.length * v.width * v.depth / 1000, 'm³',
      [['concrete', up(adjusted(v.length * v.width * v.depth / 1000, v.waste), 0.01)]]],
  },
  masonry: {
    name: 'Block wall', trade: 'Masonry', desc: 'Estimate hollow blocks from net wall area.',
    sketch: 'wall', fields: [length(10), field('height', 'Wall height', 'm', 3), opening,
      { key: 'block', label: 'Block thickness', value: 'block4', options: [['block4', '4 inches'], ['block6', '6 inches']] }, waste(5)],
    method: 'Net wall area ÷ a nominal 400 × 200 mm block module. Block count rounds up. Add mortar, reinforcement and rendering as separate lines.',
    get(v) {
      const area = v.length * v.height - v.openings;
      if (area <= 0) throw new Error('Openings must be smaller than the gross wall area.');
      return ['Net wall area', area, 'm²', [[v.block, up(adjusted(area / 0.08, v.waste))]]];
    },
  },
  steel: {
    name: 'Rebar weight', trade: 'Steel', desc: 'Convert the total cut length of one bar size to weight.',
    sketch: 'run', fields: [field('diameter', 'Bar diameter', 'mm', 12, 6, 50), field('length', 'Total cut length', 'm', 72, 0.001, 100000), waste(5)],
    method: 'Diameter² × total cut length ÷ 162 gives approximate kilograms. Include laps and hooks in the cut length. Weight rounds up to 0.01 kg.',
    get(v) {
      const weight = v.diameter ** 2 * v.length / 162;
      return ['Net bar weight', weight, 'kg', [['rebar', up(adjusted(weight, v.waste), 0.01)]]];
    },
  },
  tile: {
    name: 'Floor tiles', trade: 'Finishes', desc: 'Estimate whole tiles and bags of adhesive.',
    sketch: 'slab', fields: [length(5), width(), field('tileLength', 'Tile length', 'mm', 600, 1), field('tileWidth', 'Tile width', 'mm', 600, 1),
      field('coverage', 'Adhesive coverage', 'm²/bag', 5, 0.01, 100), waste(10)],
    method: 'Tile quantity uses floor area ÷ tile area, plus waste. Adhesive is based on installed area. Both round up. Match the per-piece price to your tile size.',
    get(v) {
      const area = v.length * v.width;
      return ['Floor area', area, 'm²', [
        ['tile', up(adjusted(area / (v.tileLength * v.tileWidth / 1000000), v.waste))],
        ['adhesive', up(area / v.coverage)],
      ]];
    },
  },
  paint: {
    name: 'Wall paint', trade: 'Finishes', desc: 'Estimate paint for a measured surface and coat count.',
    sketch: 'wall', fields: [length(8), field('height', 'Wall height', 'm', 2.8), opening, field('coats', 'Coats', '', 2, 1, 10),
      field('coverage', 'Coverage per coat', 'm²/L', 10, 0.01, 100), waste(10)],
    method: 'Net area × coats ÷ product coverage, plus waste. Quantity rounds up to the next litre. Enter primer separately.',
    get(v) {
      const area = v.length * v.height - v.openings;
      if (area <= 0) throw new Error('Openings must be smaller than the gross wall area.');
      return ['Net paint area', area, 'm²', [['paint', up(adjusted(area * v.coats / v.coverage, v.waste))]]];
    },
  },
  roof: {
    name: 'Roofing sheets', trade: 'Roofing', desc: 'Estimate sheets for one rectangular roof slope.',
    sketch: 'slab', fields: [field('length', 'Eave length', 'm', 8), field('width', 'Sheet cut length', 'm', 4),
      field('cover', 'Effective sheet cover', 'mm', 1000, 1, 3000), waste(0)],
    method: 'Eave length ÷ effective cover, plus waste, rounded up to whole sheets. The catalog rate is per linear metre of cut sheet.',
    get(v) {
      const pieces = up(adjusted(v.length / (v.cover / 1000), v.waste));
      return ['Sheets to order', pieces, 'pc', [['roof', up(pieces * v.width, 0.01)]]];
    },
  },
  wire: {
    name: 'Wire run', trade: 'Electrical', desc: 'Estimate wire length from route length and wire count.',
    sketch: 'run', fields: [length(25), field('count', 'Wires along route', '', 3, 1, 100), waste(10)],
    method: 'Route length × wire count, plus allowance. Whole metres round up. Enter the measured route and specified conductor size.',
    get: v => ['Net wire length', v.length * v.count, 'm', [['wire', up(adjusted(v.length * v.count, v.waste))]]],
  },
  pipe: {
    name: 'Pipe run', trade: 'Plumbing', desc: 'Convert a measured route into stock pipe lengths.',
    sketch: 'run', fields: [length(18), field('stock', 'Stock length', 'm', 3, 0.1, 20), waste(5)],
    method: 'Route length with waste ÷ stock length, rounded up. Confirm your supplier’s length and price. Enter fittings separately.',
    get: v => ['Net pipe length', v.length, 'm', [['pipe', up(adjusted(v.length, v.waste) / v.stock)]]],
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

export function assemblyAllowance(component) {
  const unit = component.id ? starterPrices.find(item => item.id === component.id).unit : component.unit;
  return number(component.quantity, 4) + ' ' + unit + (component.waste ? ` + ${component.waste}% waste` : '');
}

function assemblyLines(assembly, { area, laborRate }, prices) {
  if (!Number.isFinite(area) || area <= 0) throw new Error('Enter a positive net wall area.');
  if (!Number.isFinite(laborRate) || laborRate < 0) throw new Error('Enter a valid labor rate.');

  return assembly.components.map(component => {
    const scaled = adjusted(area * component.quantity, component.waste ?? 0);
    const qty = up(scaled, component.increment ?? 0.0001);
    if (!component.id) {
      return { name: component.label, trade: assembly.trade, costType: component.costType, qty,
        unit: component.unit, rate: laborRate, source: 'Assembly labor allowance' };
    }
    const item = priceFor(component.id, prices);
    return { ...item, name: component.mortar ? 'Mortar · ' + item.name : item.name, qty };
  });
}

export function calculate(key, values, prices) {
  const calc = takeoffTools[key];
  const [label, value, unit, quantities] = calc.components
    ? ['Net wall area', values.area, 'm²']
    : calc.get(values);
  const lines = calc.components ? assemblyLines(calc, values, prices)
    : quantities.map(([id, qty]) => ({ ...priceFor(id, prices), qty }));
  const inputs = calc.fields.map(f => f.label + ' ' +
    (f.options ? f.options.find(([id]) => id === values[f.key])[1] : String(values[f.key]) + (f.unit ? ' ' + f.unit : ''))).join(' · ');
  const method = calc.components
    ? 'Per m²: ' + calc.components.map(component => component.label + ' ' + assemblyAllowance(component)).join(' · ') + '. ' + calc.method
    : calc.method;
  return { label, value, unit, lines, inputs, method };
}
