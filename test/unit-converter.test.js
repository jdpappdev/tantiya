import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertUnits, readCalculatorLength, readConversionAmount } from '../src/unit-converter.js';

const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * 1e-12,
  `Expected ${expected}, received ${actual}`);

test('construction conversions use squared and cubed units and the specified gallon and ton', () => {
  closeTo(convertUnits(1, 'length', 'in', 'mm'), 25.4);
  closeTo(convertUnits(100, 'area', 'ft²', 'm²'), 9.290304);
  closeTo(convertUnits(1, 'area', 'ac', 'm²'), 4046.8564224);
  closeTo(convertUnits(1, 'volume', 'yd³', 'm³'), 0.764554857984);
  closeTo(convertUnits(1, 'volume', 'US gal', 'L'), 3.785411784);
  closeTo(convertUnits(1, 'mass', 'US ton', 'kg'), 907.18474);
  closeTo(convertUnits(3000, 'pressure', 'psi', 'MPa'), 20.684271879505085);
  closeTo(convertUnits(5, 'pressure', 'bar', 'kPa'), 500);
});

test('temperature handles offsets and reverses conversions', () => {
  assert.equal(convertUnits(0, 'temperature', '°C', '°F'), 32);
  assert.equal(convertUnits(32, 'temperature', '°F', '°C'), 0);
  assert.equal(convertUnits(-40, 'temperature', '°C', '°F'), -40);
  closeTo(convertUnits(68, 'temperature', '°F', 'K'), 293.15);
  closeTo(convertUnits(293.15, 'temperature', 'K', '°F'), 68);
});

test('accepts tape readings, fractions, and correctly grouped decimals', () => {
  const metric = value => convertUnits(readConversionAmount(value, 'ft'), 'length', 'ft', 'mm');
  closeTo(metric('5 ft 8 1/2 in'), 1739.9);
  closeTo(metric('5′ 8 1/2″'), 1739.9);
  closeTo(metric('-5\' 8 1/2"'), -1739.9);
  closeTo(metric('5\''), 1524);
  assert.equal(readConversionAmount('3/8', 'in'), 0.375);
  assert.equal(readConversionAmount('-1 1/2', 'in'), -1.5);
  assert.equal(readConversionAmount('1,204.25', 'm'), 1204.25);
  assert.equal(readConversionAmount('−.25e3', 'Pa'), -250);
});

test('calculator lengths use the displayed metric unit for bare values and convert tape readings', () => {
  assert.deepEqual(readCalculatorLength('1.7399', 'm'), { value: 1.7399, converted: false });
  assert.deepEqual(readCalculatorLength('125', 'mm'), { value: 125, converted: false });
  assert.deepEqual(readCalculatorLength('5 ft 8 1/2 in', 'm'), { value: 1.7399, converted: true });
  assert.deepEqual(readCalculatorLength('5’8½”', 'mm'), { value: 1739.9, converted: true });
  assert.deepEqual(readCalculatorLength('5ft8.5in', 'mm'), { value: 1739.9, converted: true });
  assert.deepEqual(readCalculatorLength('3/8 in', 'mm'), { value: 9.525, converted: true });
  assert.deepEqual(readCalculatorLength('2.5 ft', 'm'), { value: 0.762, converted: true });
  for (const value of ['', '4 feet and 3', '1/0 in', '5 ft -2 in', 'five in']) {
    assert.ok(Number.isNaN(readCalculatorLength(value, 'm').value), value);
  }
});

test('rejects invalid input, mismatched units, and results outside the number range', () => {
  for (const [value, unit] of [['', 'm'], ['12,3', 'mm'], ['1/0', 'ft'], ['5 ft -2 in', 'ft'], ['5 ft 2 in', 'm'], ['0xFF', 'm']]) {
    assert.ok(!Number.isFinite(readConversionAmount(value, unit)), value);
  }
  assert.ok(Number.isNaN(convertUnits(1, 'area', 'ft', 'm²')));
  assert.ok(Number.isNaN(convertUnits(1, 'length', 'm', '__proto__')));
  assert.ok(Number.isNaN(convertUnits(Infinity, 'length', 'm', 'm')));
  assert.ok(Number.isNaN(convertUnits(1e308, 'length', 'km', 'mm')));
  assert.equal(convertUnits(1e-15, 'length', 'm', 'm'), 1e-15);
});
