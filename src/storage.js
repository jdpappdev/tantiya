import { costTypes } from './costing.js';
import { validQuoteDetails } from './client-quote.js';
import { cents, starterPrices, uid } from './estimate.js';
import { validProduct } from './product-rates.js';

// The persisted key and file format predate the shorter brand name.
const key = 'tantiya-works.workspace.v1';
const empty = () => ({ format: 'tantiya-works', version: 1, prices: {}, projects: [] });
const isText = (value, max, min = 1) => typeof value === 'string' && value.length <= max && value.trim().length >= min;
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isId = value => typeof value === 'string' && /^[a-f\d-]{36}$/i.test(value);
const isNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const hasPrecision = (value, digits) => value === Number(value.toFixed(digits));
const validLine = line => line && isId(line.id) && isText(line.name, 160) &&
  (line.costType === undefined || costTypes.includes(line.costType)) && isText(line.unit, 20) && isText(line.trade, 60) && isText(line.source, 280) &&
  isNumber(line.qty, 0.0001, 1e9) && hasPrecision(line.qty, 4) &&
  isNumber(line.rate, 0, 1e9) && hasPrecision(line.rate, 2) && cents(line) <= 1e12;
const validSection = section => section && isId(section.id) && isText(section.name, 120) &&
  isText(section.inputs, 3000, 0) && isText(section.method, 1000, 0) &&
  Array.isArray(section.lines) && section.lines.length > 0 && section.lines.every(validLine) &&
  new Set(section.lines.map(line => line.id)).size === section.lines.length;
const validEstimate = estimate => estimate && isText(estimate.name, 120) &&
  isText(estimate.location, 120, 0) && isDate(estimate.updated) &&
  [estimate.overhead, estimate.markup].every(rate => rate === undefined || (isNumber(rate, 0, 1000) && hasPrecision(rate, 2))) &&
  Array.isArray(estimate.sections) && estimate.sections.every(validSection) &&
  new Set(estimate.sections.map(section => section.id)).size === estimate.sections.length;
const validRevision = revision => revision && isId(revision.id) && isText(revision.name, 60) &&
  isText(revision.note, 240, 0) && isDate(revision.date) && validEstimate(revision.estimate) && revision.estimate.sections.length > 0 &&
  (revision.clientQuote === undefined || validQuoteDetails(revision.clientQuote));
const validProject = project => validEstimate(project) && isId(project.id) && isDate(project.date) &&
  (project.revisions === undefined || (Array.isArray(project.revisions) && project.revisions.every(validRevision) &&
    new Set(project.revisions.map(revision => revision.id)).size === project.revisions.length));

export function readBackup(json) {
  const backup = JSON.parse(json);
  if (!backup || backup.format !== 'tantiya-works' || backup.version !== 1 ||
    !Array.isArray(backup.projects) || !backup.projects.every(validProject) ||
    new Set(backup.projects.map(project => project.id)).size !== backup.projects.length ||
    !backup.prices || typeof backup.prices !== 'object' || Array.isArray(backup.prices) ||
    !Object.entries(backup.prices).every(([id, price]) => price && (starterPrices.some(item => item.id === id) || validProduct(id, price)) &&
      isNumber(price.rate, 0, 1e9) && hasPrecision(price.rate, 2) && isText(price.note, 160, 0) && isDate(price.date))) {
    throw new Error('Choose a valid Tantiya backup file.');
  }
  return backup;
}

export function load() {
  const json = localStorage.getItem(key);
  return json === null ? empty() : readBackup(json);
}

export function save(change) {
  const next = load();
  change(next);
  const json = JSON.stringify(next);
  readBackup(json);
  localStorage.setItem(key, json);
  return next;
}

export function mergeBackup(state, backup) {
  for (const project of backup.projects) {
    const existing = state.projects.find(item => item.id === project.id);
    if (!existing) state.projects.push(project);
    else if (JSON.stringify(existing) !== JSON.stringify(project)) {
      const restored = { ...project, name: project.name.slice(0, 109) + ' (restored)' };
      const duplicate = state.projects.some(item => JSON.stringify({ ...item, id: project.id }) === JSON.stringify(restored));
      if (!duplicate) state.projects.push({ ...restored, id: uid() });
    }
  }
  state.prices = { ...backup.prices, ...state.prices };
}
