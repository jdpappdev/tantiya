import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeSupplierRows, parseSupplierCsv } from '../src/supplier-import.js';

test('supplier CSV handles quoted prices, comma-containing names and multiline notes', () => {
  const rows = parseSupplierCsv('Material,Unit,Unit rate (PHP),Note\r\n"Portland cement, 40 kg",bag,"₱1,200.50","first\n""quote"""\r\nsand,m3,1500');
  assert.equal(rows[1].cells[3], 'first\n"quote"');
  assert.equal(rows[2].number, 4);
  const [price] = analyzeSupplierRows(rows, {});
  assert.equal(price.item.id, 'cement');
  assert.equal(price.rate, 1200.5);
  assert.deepEqual(price.issues, []);
  assert.throws(() => parseSupplierCsv('Material,Unit,Rate\n"unclosed'), /Invalid CSV quoting/);
});

test('supplier preview detects mismatched units, unknown materials, invalid rates and duplicates', () => {
  const rows = parseSupplierCsv([
    'Material,Unit,Rate',
    'concrete,m3,5900',
    'block4,pallet,30',
    'tile,pcs,120',
    'Ceramic floor tile,pc,121',
    'unknown,pc,98',
    'paint,L,20.555',
  ].join('\n'));
  const result = analyzeSupplierRows(rows, { concrete: { rate: 5700, note: 'Previous quote', date: '2026-12-01' } });
  assert.equal(result[0].current.rate, 5700);
  assert.deepEqual(result.map(row => row.issues), [
    [], ['Unit mismatch'], ['Duplicate material'], ['Duplicate material'], ['Unknown material'], ['Invalid PHP rate'],
  ]);
  assert.throws(() => analyzeSupplierRows(parseSupplierCsv('Material,Unit,Rate,Unit price\nconcrete,m3,1,2'), {}), /one Material/);
});
