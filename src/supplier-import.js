import { priceCatalog, priceFor } from './estimate.js';

export const supplierHeaders = ['Material', 'Unit', 'Unit rate (PHP)'];
const maxRows = 500;
const normalize = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

function unitKey(value) {
  const unit = normalize(value);
  if (['pc', 'pcs', 'piece', 'pieces'].includes(unit)) return 'pc';
  if (['l', 'liter', 'liters', 'litre', 'litres'].includes(unit)) return 'l';
  return unit;
}

// Quoted CSV fields may contain line breaks, commas, and escaped double quotes.
export function parseSupplierCsv(text) {
  const rows = [];
  let fields = [];
  let value = '';
  let quoted = false;
  let closed = false;
  let rowNumber = 1;
  let lineNumber = 1;
  const malformed = () => new Error('Invalid CSV quoting on row ' + rowNumber + '.');
  const field = () => {
    fields.push(value);
    value = '';
    closed = false;
  };
  const row = () => {
    field();
    if (fields.some(cell => cell.trim())) {
      rows.push({ number: rowNumber, cells: fields });
      if (rows.length > maxRows + 1) throw new Error('Import up to 500 price rows at a time.');
    }
    fields = [];
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') {
        value += char;
        if (char === '\n' || (char === '\r' && text[index + 1] !== '\n')) lineNumber++;
      }
      else if (text[index + 1] === '"') { value += '"'; index++; }
      else { quoted = false; closed = true; }
    } else if (char === ',') field();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row();
      rowNumber = ++lineNumber;
    } else if (closed) throw malformed();
    else if (char === '"') {
      if (value) throw malformed();
      quoted = true;
    } else value += char;
  }
  if (quoted) throw malformed();
  row();
  return rows;
}

export async function readSupplierFile(file) {
  if (!file?.size) throw new Error('Choose a CSV or Excel workbook with supplier prices.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a file no larger than 5 MB.');
  if (/\.csv$/i.test(file.name)) return parseSupplierCsv((await file.text()).replace(/^\uFEFF/, ''));
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an .xlsx workbook or .csv file.');

  const { default: ExcelJS } = await import('exceljs/dist/exceljs.min.js');
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(await file.arrayBuffer()); }
  catch { throw new Error('This Excel workbook could not be opened. Save it as .xlsx or CSV and try again.'); }
  const rows = [];
  workbook.worksheets[0]?.eachRow((row, number) => {
    rows.push({ number, cells: row.values.slice(1) });
    if (rows.length > maxRows + 1) throw new Error('Import up to 500 price rows at a time.');
  });
  return rows;
}

function cellValue(cell) {
  if (typeof cell === 'string' || typeof cell === 'number') return cell;
  if (cell?.richText) return cell.richText.map(part => part.text).join('');
  if (cell?.hyperlink) return cell.text;
  return cell?.result;
}

function rateValue(cell) {
  let value = cellValue(cell);
  if (typeof value === 'string') {
    const text = value.trim().replace(/^(?:₱|PHP)\s*/i, '');
    if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null;
    value = Number(text.replaceAll(',', ''));
  }
  return Number.isFinite(value) && value >= 0 && value <= 1e9 && value === Number(value.toFixed(2)) ? value : null;
}

export function analyzeSupplierRows(rows, prices) {
  const catalog = new Map();
  for (const item of priceCatalog(prices)) {
    const name = normalize(item.name);
    const id = normalize(item.id);
    catalog.set(name, catalog.has(name) && catalog.get(name)?.id !== item.id ? null : item);
    catalog.set(id, item);
  }
  const [header, ...data] = rows;
  const names = header?.cells.map(cell => normalize(String(cellValue(cell) ?? ''))) ?? [];
  const column = aliases => {
    const index = names.findIndex(name => aliases.includes(name));
    if (index !== names.findLastIndex(name => aliases.includes(name))) {
      throw new Error('Keep only one Material, Unit, and Unit rate column in the price file.');
    }
    return index;
  };
  const materialColumn = column(['material', 'material id', 'material name']);
  const unitColumn = column(['unit']);
  const rateColumn = column(['unit rate (php)', 'unit rate', 'unit price (php)', 'unit price', 'rate', 'price']);
  if ([materialColumn, unitColumn, rateColumn].includes(-1)) {
    throw new Error('Use Material, Unit, and Unit rate (PHP) as column headers on the first populated row.');
  }
  const preview = data.flatMap(({ number, cells }) => {
    const material = String(cellValue(cells[materialColumn]) ?? '').trim();
    const unit = String(cellValue(cells[unitColumn]) ?? '').trim();
    const rateCell = cells[rateColumn];
    if (!material && !unit && (rateCell == null || rateCell === '')) return [];
    const item = catalog.get(normalize(material));
    const rate = rateValue(rateCell);
    const issues = [];
    if (!item) issues.push(item === null ? 'Ambiguous product name. Use the template ID.' : material ? 'Unknown material' : 'Missing material');
    if (!unit) issues.push('Missing unit');
    else if (item && unitKey(unit) !== unitKey(item.unit)) issues.push('Unit mismatch');
    if (rate === null) issues.push(rateCell == null || rateCell === '' ? 'Missing rate' : 'Invalid PHP rate');
    return [{ number, material, unit, rate, item, current: item ? priceFor(item.id, prices) : null, issues }];
  });
  if (!preview.length) throw new Error('The file has headers but no supplier price rows.');
  const counts = new Map();
  for (const row of preview) {
    if (row.item) counts.set(row.item.id, (counts.get(row.item.id) ?? 0) + 1);
  }
  for (const row of preview) {
    if (counts.get(row.item?.id) > 1) row.issues.push('Duplicate material');
  }
  return preview;
}
