const spec = (key, label, unit, value, min, max) => ({ key, label, unit, value, min, max });
const packageMass = value => spec('bagMass', 'Package weight', 'kg', value, 0.01, 100);
const stock = value => spec('stock', 'Stock length', 'm', value, 0.1, 20);
const coverage = (unit, value, max) => spec('coverage', 'Product coverage', unit, value, 0.01, max);
const paintSpecs = [spec('pack', 'Container size', 'L', 4, 0.1, 100), coverage('m²/L', 10, 100)];
const panel = (length, width) => [spec('length', 'Panel length', 'mm', length, 1, 10000), spec('width', 'Panel width', 'mm', width, 1, 10000)];

export const productSpecs = {
  cement: [packageMass(40)],
  rebar: [spec('diameter', 'Bar diameter', 'mm', 12, 6, 50), spec('mass', 'Supplier weight', 'kg/m', 0.888, 0.01, 30)],
  roof: [spec('cover', 'Effective cover', 'mm', 1000, 1, 3000)],
  paintTopcoat: paintSpecs,
  paintPrimer: paintSpecs,
  skimCoat: [packageMass(20), coverage('m²/kg', 1, 100)],
  wire: [spec('size', 'Conductor size', 'mm²', 2, 0.01, 2000)],
  pipe: [spec('diameter', 'Nominal size', 'mm', 50, 1, 2000), stock(3)],
  tile: panel(600, 600),
  adhesive: [coverage('m²/bag', 5, 100)],
  tileGrout: [packageMass(2), spec('density', 'Mixed density', 'kg/L', 1.6, 0.01, 10)],
  ceilingBoard: panel(2400, 1200),
  ceilingFiberCement: panel(2400, 1200),
  ceilingFurring: [stock(4)],
  ceilingCarrying: [stock(5)],
  ceilingAngle: [stock(3)],
};

export function productFamily(id) {
  const [family, key, extra] = String(id).split(':');
  return extra === undefined && Object.hasOwn(productSpecs, family) && /^[a-f\d-]{36}$/i.test(key ?? '') ? family : undefined;
}

export function validProduct(id, entry) {
  const family = productFamily(id);
  return family && typeof entry.name === 'string' && entry.name.trim().length > 0 && entry.name.length <= 96 &&
    entry.specs && typeof entry.specs === 'object' && !Array.isArray(entry.specs) &&
    productSpecs[family].every(({ key, min, max }) => Number.isFinite(entry.specs[key]) && entry.specs[key] >= min && entry.specs[key] <= max);
}

export function productDescription(family, specs, format = String) {
  return productSpecs[family].map(({ key, label, unit }) => `${label} ${format(specs[key])} ${unit}`).join(' · ');
}

const cement = ['cement', 'Cement bag', { bagMass: ['cementBagMass'] }];
const bindings = {
  slab: values => values.scope === 'full' ? [cement] : [],
  masonry: values => values.scope === 'full' ? [cement] : [],
  blockWall: () => [cement],
  steel: () => [['rebar', 'Rebar product', { diameter: ['diameter'], mass: ['supplierMass'] }]],
  roof: () => [['roof', 'Roof sheet profile', { cover: ['cover'] }]],
  paint: values => values.scope === 'full' ? [
    ['paintTopcoat', 'Topcoat product', { pack: ['topcoatPack'], coverage: ['coverage'] }],
    ['paintPrimer', 'Primer product', { pack: ['primerPack'], coverage: ['primerCoverage'] }],
    ['skimCoat', 'Skim coat product', { bagMass: ['skimPack'], coverage: ['skimCoverage'] }],
  ] : [],
  tile: values => [
    ['tile', 'Tile product', { length: ['tileLength'], width: ['tileWidth'] }],
    ['adhesive', 'Adhesive product', { coverage: ['coverage'] }],
    ...(values.scope === 'full' ? [['tileGrout', 'Grout product', { bagMass: ['groutBag'], density: ['groutDensity'] }]] : []),
  ],
  ceiling: values => [
    [values.board ?? 'ceilingBoard', 'Ceiling board product', { length: ['boardLength'], width: ['boardWidth'] }],
    ...(values.scope === 'full' ? [
      ['ceilingFurring', 'Furring product', { stock: ['furringStock'] }],
      ['ceilingCarrying', 'Carrying channel product', { stock: ['carryingStock'] }],
      ['ceilingAngle', 'Perimeter angle product', { stock: ['angleStock'] }],
    ] : []),
  ],
  wire: () => [['wire', 'Wire product', {}]],
  pipe: () => [['pipe', 'Pipe product', { stock: ['stock', 'stockLength'] }]],
};

export function estimateProducts(tool, values, prices) {
  const groups = bindings[tool]?.(values) ?? [];
  const fields = [];
  const overrides = {};
  const selections = {};
  for (const [family, label, targets] of groups) {
    const options = Object.keys(prices).filter(id => productFamily(id) === family);
    if (!options.length) continue;
    const key = `${family}Product`;
    const id = options.includes(values[key]) ? values[key] : '';
    fields.push({ key, label, value: id, options: [['', 'Use calculator inputs'], ...options.map(id => [id, productLabel(id, prices[id])])] });
    if (!id) continue;
    selections[family] = id;
    for (const [specKey, inputs] of Object.entries(targets)) {
      for (const input of inputs) overrides[input] = prices[id].specs[specKey];
    }
  }
  return { fields, overrides, selections };
}

export function productLabel(id, entry) {
  const family = productFamily(id);
  if (!family) return '';
  return `${entry.name} (${productDescription(family, entry.specs)})`;
}
