import { cents, date, uid } from './estimate.js';
import { costType, projectCosting } from './costing.js';

export function createRevision(project, name, note) {
  const { name: projectName, location, updated, sections, overhead, markup } = project;
  return {
    id: uid(),
    name,
    note,
    date: date(),
    estimate: { name: projectName, location, updated, sections: structuredClone(sections), overhead, markup },
  };
}

export function revisionLabel(revision, number) {
  return 'V' + number + ' · ' + revision.name;
}

function linesById(estimate) {
  return new Map(estimate.sections.flatMap(section => section.lines.map(line =>
    [section.id + '/' + line.id, { section: section.name, line }])));
}

function lineChanges(before, after) {
  if (!before) return ['Added'];
  if (!after) return ['Removed'];
  const changes = [];
  if (before.section !== after.section) changes.push('Work item name');
  if (before.line.name !== after.line.name) changes.push('Description');
  if (before.line.qty !== after.line.qty) changes.push('Quantity');
  if (before.line.unit !== after.line.unit) changes.push('Unit');
  if (before.line.rate !== after.line.rate) changes.push('Unit rate');
  if (costType(before.line) !== costType(after.line)) changes.push('Cost type');
  if (before.line.source !== after.line.source) changes.push('Rate source');
  return changes;
}

export function compareRevisions(earlier, later) {
  const before = linesById(earlier);
  const after = linesById(later);
  const keys = new Set([...before.keys(), ...after.keys()]);
  const lines = [];
  for (const key of keys) {
    const oldLine = before.get(key);
    const newLine = after.get(key);
    const changes = lineChanges(oldLine, newLine);
    if (!changes.length) continue;
    const amount = (newLine ? cents(newLine.line) : 0) - (oldLine ? cents(oldLine.line) : 0);
    lines.push({ before: oldLine, after: newLine, changes, amount });
  }

  const beforeCosts = projectCosting(earlier).rows.slice(-4);
  const afterCosts = projectCosting(later).rows.slice(-4);
  const labels = ['Direct cost', 'Overhead', 'Markup', 'Quoted total'];
  const costs = labels.map((label, index) => {
    const oldAmount = beforeCosts[index][1];
    const newAmount = afterCosts[index][1];
    return { label, before: oldAmount, after: newAmount, amount: newAmount - oldAmount };
  });
  return { lines, costs };
}
