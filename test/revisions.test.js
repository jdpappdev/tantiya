import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate, date, uid } from '../src/estimate.js';
import { compareRevisions, createRevision } from '../src/revisions.js';
import { readBackup } from '../src/storage.js';

function blockWallProject() {
  const quote = calculate('blockWall', { area: 20, laborRate: 900 }, {});
  const section = { id: uid(), name: 'Block wall', inputs: quote.inputs, method: quote.method,
    lines: quote.lines.map(line => ({ ...line, id: uid() })) };
  return { id: uid(), name: 'Project', location: '', date: date(), updated: date(), sections: [section] };
}

test('revisions preserve the original lines and report the block wall increase to the centavo', () => {
  const project = blockWallProject();
  const original = createRevision(project, 'Original rates', '');
  project.sections[0].lines[0].rate = 26;
  project.sections[0].lines[1].rate = 320;
  project.sections[0].lines[2].rate = 1900;
  const revised = createRevision(project, 'Supplier rates', 'Supplier update');
  project.revisions = [original, revised];
  const backup = readBackup(JSON.stringify({ format: 'tantiya-works', version: 1, projects: [project], prices: {} }));
  const [first, second] = backup.projects[0].revisions;
  const result = compareRevisions(first.estimate, second.estimate);
  assert.deepEqual(result.costs.at(-1), { label: 'Quoted total', before: 1172600, after: 1305800, amount: 133200 });
  assert.deepEqual(result.lines.map(line => line.amount), [105200, 12000, 16000]);
  assert.deepEqual(result.lines.map(line => line.changes), [['Unit rate'], ['Unit rate'], ['Unit rate']]);
  assert.equal(compareRevisions(second.estimate, first.estimate).costs.at(-1).amount, -133200);
});

test('revision comparison shows additions, removals and quantity changes independently of rates', () => {
  const project = blockWallProject();
  const original = createRevision(project, 'Baseline', '');
  const lines = project.sections[0].lines;
  lines[0].qty++;
  lines[1] = { ...lines[1], id: uid() };
  const other = createRevision(project, 'Scope update', '');
  assert.deepEqual(compareRevisions(original.estimate, other.estimate).lines.map(line => line.changes),
    [['Quantity'], ['Removed'], ['Added']]);
  project.revisions = [{ ...other, estimate: { ...other.estimate, sections: [] } }];
  assert.throws(() => readBackup(JSON.stringify({ format: 'tantiya-works', version: 1, projects: [project], prices: {} })),
    /valid Tantiya backup/);
});
