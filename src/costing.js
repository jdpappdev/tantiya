import { cents } from './estimate.js';

export const costTypes = ['Materials', 'Labor', 'Equipment', 'Delivery', 'Other'];
export const costType = line => line.costType ?? (line.trade === 'Manual' ? 'Other' : 'Materials');

export function projectCosting(project) {
  const amounts = Object.fromEntries(costTypes.map(type => [type, 0]));
  for (const section of project.sections) {
    for (const line of section.lines) amounts[costType(line)] += cents(line);
  }
  const direct = Object.values(amounts).reduce((sum, value) => sum + value, 0);
  const overheadRate = project.overhead ?? 0;
  const markupRate = project.markup ?? 0;
  const percent = (base, rate) => Number((BigInt(base) * BigInt(Math.round(rate * 100)) + 5000n) / 10000n);
  const overhead = percent(direct, overheadRate);
  const markup = percent(direct + overhead, markupRate);
  const rows = [
    ...Object.entries(amounts),
    ['Direct cost', direct],
    [`Overhead (${overheadRate}% of direct cost)`, overhead],
    [`Markup (${markupRate}% of direct cost plus overhead)`, markup],
    ['Quoted total', direct + overhead + markup],
  ];
  return { rows, quoted: (direct + overhead + markup) / 100 };
}
