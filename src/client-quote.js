import { projectCosting } from './costing.js';
import { cents } from './estimate.js';

export const quoteLimits = { clientName: 120, quoteNumber: 60, scope: 1200, exclusions: 1200 };

export function validQuoteDetails(details) {
  if (!details) return false;
  const { validUntil } = details;
  const hasValidDate = typeof validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(validUntil) &&
    Number.isFinite(Date.parse(validUntil)) && new Date(validUntil).toISOString().slice(0, 10) === validUntil;
  return hasValidDate && Object.entries(quoteLimits).every(([field, limit]) => {
    const value = details[field];
    return typeof value === 'string' && value.length <= limit && (field === 'exclusions' || value.trim().length > 0);
  });
}

export function clientQuotePricing(estimate) {
  const items = estimate.sections.map(section => ({
    name: section.name,
    direct: section.lines.reduce((sum, line) => sum + BigInt(cents(line)), 0n),
  }));
  const direct = items.reduce((sum, item) => sum + item.direct, 0n);
  const total = projectCosting(estimate).rows.at(-1)[1];
  if (direct === 0n) return { lines: items.map(item => ({ name: item.name, amount: 0 })), total };

  // Round cumulative shares so work-item prices include overhead and markup and sum to the saved quote.
  let directSoFar = 0n;
  let pricedSoFar = 0n;
  const quoted = BigInt(total);
  const lines = items.map(item => {
    directSoFar += item.direct;
    const priced = (directSoFar * quoted + direct / 2n) / direct;
    const amount = Number(priced - pricedSoFar);
    pricedSoFar = priced;
    return { name: item.name, amount };
  });
  return { lines, total };
}
