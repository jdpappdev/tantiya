import assert from 'node:assert/strict';
import test from 'node:test';
import { clientQuotePricing, validQuoteDetails } from '../src/client-quote.js';

test('all-in quote prices allocate saved overhead and markup to work items in centavos', () => {
  const estimate = {
    overhead: 25,
    markup: 1,
    sections: [0.01, 0.01, 0, 0.01].map((rate, index) => ({
      name: 'Item ' + index, lines: [{ qty: 1, rate, trade: 'Material' }],
    })),
  };
  const quote = clientQuotePricing(estimate);
  assert.equal(quote.total, 4);
  assert.deepEqual(quote.lines.map(line => line.amount), [1, 2, 0, 1]);
  assert.equal(quote.lines.reduce((sum, line) => sum + line.amount, 0), quote.total);
  assert.equal(clientQuotePricing({ ...estimate, markup: 100 }).total, 8);
  const free = clientQuotePricing({ ...estimate, sections: [estimate.sections[2]] });
  assert.deepEqual(free, { lines: [{ name: 'Item 2', amount: 0 }], total: 0 });
});

test('quote details require a real validity date and allow an empty exclusions field', () => {
  const quote = { clientName: 'Test client', quoteNumber: 'Q-100', validUntil: '2028-02-29', scope: 'Lay a block wall.', exclusions: '' };
  assert.equal(validQuoteDetails(quote), true);
  assert.equal(validQuoteDetails({ ...quote, validUntil: '2026-02-29' }), false);
  assert.equal(validQuoteDetails({ ...quote, scope: ' ' }), false);
  assert.equal(validQuoteDetails({ ...quote, quoteNumber: 'Q'.repeat(61) }), false);
});
