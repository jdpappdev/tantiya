const inch = 0.0254;
const foot = 0.3048;
const yard = 0.9144;
const pound = 0.45359237;

// Factors relative to SI units, with U.S. liquid gallons and the international foot.
export const unitCategories = {
  length: {
    label: 'Length', pairs: [['ft', 'm'], ['ft', 'mm'], ['in', 'mm']],
    units: {
      mm: ['Millimetres', 0.001], cm: ['Centimetres', 0.01], m: ['Metres', 1], km: ['Kilometres', 1000],
      in: ['Inches', inch], ft: ['Feet', foot], yd: ['Yards', yard],
    },
  },
  area: {
    label: 'Area', pairs: [['ft²', 'm²'], ['m²', 'ft²'], ['ha', 'm²']],
    units: {
      'cm²': ['Square centimetres', 0.0001], 'm²': ['Square metres', 1], ha: ['Hectares', 10000],
      'in²': ['Square inches', inch ** 2], 'ft²': ['Square feet', foot ** 2],
      'yd²': ['Square yards', yard ** 2], ac: ['Acres', 43560 * foot ** 2],
    },
  },
  volume: {
    label: 'Volume', pairs: [['m³', 'L'], ['yd³', 'm³'], ['US gal', 'L']],
    units: {
      mL: ['Millilitres', 0.000001], L: ['Litres', 0.001], 'm³': ['Cubic metres', 1],
      'ft³': ['Cubic feet', foot ** 3], 'yd³': ['Cubic yards', yard ** 3], 'US gal': ['U.S. liquid gallons', 231 * inch ** 3],
    },
  },
  mass: {
    label: 'Mass', pairs: [['lb', 'kg'], ['t', 'kg'], ['kg', 'lb']],
    units: {
      g: ['Grams', 0.001], kg: ['Kilograms', 1], t: ['Metric tonnes', 1000],
      oz: ['Ounces', pound / 16], lb: ['Pounds', pound], 'US ton': ['U.S. short tons', 2000 * pound],
    },
  },
  pressure: {
    label: 'Pressure', pairs: [['psi', 'MPa'], ['MPa', 'psi'], ['bar', 'kPa']],
    units: {
      Pa: ['Pascals', 1], kPa: ['Kilopascals', 1000], MPa: ['Megapascals', 1000000],
      bar: ['Bar', 100000], psi: ['Pounds per square inch', pound * 9.80665 / inch ** 2],
    },
  },
  temperature: {
    label: 'Temperature', pairs: [['°C', '°F'], ['°F', '°C'], ['°C', 'K']],
    units: {
      '°C': ['Celsius', 1, 0], '°F': ['Fahrenheit', 5 / 9, 32], K: ['Kelvin', 1, 273.15],
    },
  },
};

const decimalPattern = /^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const footMark = /\s*(?:ft|['′’])$/i;
const inchMark = /\s*(?:in|["″”])$/i;
const fractions = { '¼': '1/4', '½': '1/2', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

function readDecimal(text) {
  return decimalPattern.test(text) ? Number(text.replaceAll(',', '')) : NaN;
}

function readFraction(text) {
  const input = text.replace(/[¼½¾⅛⅜⅝⅞]/g, glyph => ' ' + fractions[glyph]).trim().replace(/^([+-])\s+/, '$1');
  const match = /^([+-]?)(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(input);
  if (!match) return readDecimal(input);
  const [, sign, whole = '0', numerator, denominator] = match;
  return (sign === '-' ? -1 : 1) * (Number(whole) + Number(numerator) / Number(denominator));
}

function readImperialLength(input) {
  const tape = /^([+-]?)(\d+)\s*(?:ft|['′’])\s*(.+?)\s*(?:in|["″”])$/i.exec(input);
  if (tape) {
    const [, sign, feet, inches] = tape;
    const amount = /^[+-]/.test(inches) ? NaN : (sign === '-' ? -1 : 1) * (Number(feet) * 12 + readFraction(inches));
    return { unit: 'in', amount };
  }
  if (footMark.test(input)) return { unit: 'ft', amount: readFraction(input.replace(footMark, '')) };
  if (inchMark.test(input)) return { unit: 'in', amount: readFraction(input.replace(inchMark, '')) };
  return null;
}

export function readConversionAmount(text, fromUnit) {
  const input = text.trim().replaceAll('−', '-');
  if (fromUnit !== 'ft' && fromUnit !== 'in') return readDecimal(input);
  const imperial = readImperialLength(input);
  return imperial ? convertUnits(imperial.amount, 'length', imperial.unit, fromUnit) : readFraction(input);
}

export function readCalculatorLength(text, metricUnit) {
  const input = text.trim().replaceAll('−', '-');
  const imperial = readImperialLength(input);
  if (!imperial) return { value: readDecimal(input), converted: false };
  const value = convertUnits(imperial.amount, 'length', imperial.unit, metricUnit);
  return { value: Number(value.toPrecision(15)), converted: true };
}

export function convertUnits(amount, category, from, to) {
  const units = unitCategories[category]?.units;
  if (!units || !Object.hasOwn(units, from) || !Object.hasOwn(units, to) || !Number.isFinite(amount)) return NaN;
  if (from === to) return amount;
  const [, fromScale, fromZero = 0] = units[from];
  const [, toScale, toZero = 0] = units[to];
  const result = (amount - fromZero) * (fromScale / toScale) + toZero;
  return Number.isFinite(result) ? result : NaN;
}
