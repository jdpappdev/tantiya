import { costType, costTypes, projectCosting } from './costing.js';
import { calculators, calculate, cents, date, number, php, priceFor, starterPrices, starterSource, total, uid } from './estimate.js';
import { load, save, readBackup, mergeBackup } from './storage.js';
import { download, exportExcel, exportPdf } from './exports.js';
import { drawSketch } from './sketch.js';
import logo from './logo.svg';
import { wordmarkForTheme, wordmarkWidth, wordmarkHeight } from './brand.js';
import calculatorIcon from './icons/calculator.svg';
import projectsIcon from './icons/folder-open.svg';
import pricesIcon from './icons/book-open-text.svg';
import backupIcon from './icons/archive.svg';

const app = document.querySelector('#app');
const themeKey = 'tantiya.theme';
const themeRoot = document.documentElement;
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const isDark = () => themeRoot.dataset.theme === 'dark' || (!themeRoot.dataset.theme && systemDark.matches);
const logoUrl = 'data:image/svg+xml,' + encodeURIComponent(logo);
const favicon = document.createElement('link');
favicon.rel = 'icon';
favicon.href = logoUrl;
document.head.append(favicon);
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const pages = {
  calculator: [calculatorIcon, 'Calculators'],
  projects: [projectsIcon, 'Projects'],
  prices: [pricesIcon, 'Price book'],
  data: [backupIcon, 'Backup & restore'],
};
const drafts = Object.fromEntries(Object.entries(calculators).map(([id, calc]) => [
  id, Object.fromEntries(calc.fields.map(field => [field.key, field.value])),
]));
let state;
let storageError = '';
try { state = load(); } catch {
  storageError = 'Local storage is unavailable or unreadable. Open this file in a regular browser window with storage enabled.';
  state = { projects: [], prices: {} };
}
let page = 'calculator';
let tool = 'slab';
let currentProject = null;
const sampleProjectId = 'eb35484c-6c25-4236-ba2e-272c125aa154';
let quote;
let messageTimer;

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const button = (label, action, value = '', style = 'secondary') =>
  `<button type="button" class="${style}" data-action="${action}" data-value="${escape(value)}">${label}</button>`;
const tableRegion = (label, html) => `<div class="table-scroll" tabindex="0" role="region" aria-label="${label}">${html}</div>`;
const column = text => `<th scope="col">${text}</th>`;
const selectedProject = () => state.projects.find(project => project.id === currentProject);
const itemLines = project => project.sections.flatMap(section => section.lines);

function announce(message) {
  clearTimeout(messageTimer);
  const status = dialog.open ? dialog.querySelector('.dialog-status') : toast;
  status.textContent = message;
  messageTimer = setTimeout(() => { status.textContent = ''; }, 6000);
}

function change(update) {
  try {
    state = save(update);
    storageError = '';
    return true;
  } catch (error) {
    announce(error.message || 'The workspace could not be saved.');
    return false;
  }
}

function go(next, project = null) {
  page = next;
  currentProject = project;
  render();
  document.querySelector('#workspace h1').focus();
  window.scrollTo(0, 0);
}

function header(title, description, actions = '') {
  return `<header class="page-head"><div><h1 tabindex="-1">${escape(title)}</h1>
    <p>${description}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</header>`;
}

function render() {
  const content = { calculator, projects, prices, data }[page]();
  app.innerHTML = `<aside class="sidebar"><div class="brand">
    <img class="brand-mark" width="${wordmarkWidth}" height="${wordmarkHeight}" alt="Tantiya">
    </div><nav aria-label="Workspace"><span class="nav-title">WORKSPACE</span>
    ${Object.entries(pages).map(([id, [icon, label]]) =>
      `<button type="button" data-action="page" data-value="${id}" ${id === page ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`).join('')}
    </nav><div class="local-foot"><span class="local-dot"></span><div>Local workspace<small>Philippines · PHP</small></div></div></aside>
    <div class="body"><div class="topbar"><span><span class="workspace-prefix">Workspace <b aria-hidden="true">/</b> </span><strong>${pages[page][1]}</strong></span>
    <div class="topbar-tools">
      <label class="theme-switch"><input id="dark-mode" type="checkbox" role="switch" ${isDark() ? 'checked' : ''}>Dark mode</label>
      <span class="offline"><span class="local-dot"></span>Offline ready</span>
    </div></div>
    <main id="workspace">${storageError ? `<p class="notice" role="alert">${escape(storageError)}</p>` : ''}${content}</main></div>`;
  app.querySelector('.brand-mark').src = wordmarkForTheme(isDark());
  if (page === 'calculator') refreshQuote();
}

function numeric(id, label, value, { key = id, unit = '', min = 0, max = 1e9, step = 'any' } = {}) {
  return `<label class="field" for="${id}"><span>${label}</span><span class="input-wrap">
    <input id="${id}" name="${key}" type="number" inputmode="${step === 1 ? 'numeric' : 'decimal'}"
      value="${escape(value)}" required min="${min}" max="${max}" step="${step}">
    ${unit ? `<span class="unit">${unit}</span>` : ''}</span></label>`;
}

function fieldHtml(field, value) {
  const id = 'dimension-' + field.key;
  if (field.options) {
    return `<label class="field" for="${id}"><span>${field.label}</span><select name="${field.key}" id="${id}">
      ${field.options.map(([key, label]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`;
  }
  return numeric(id, field.label, value, { ...field, step: ['coats', 'count'].includes(field.key) ? 1 : 'any' });
}

function calculator() {
  const calc = calculators[tool];
  return header('Material calculators', 'Measure the work, price the materials, and build your bill of quantities.') +
    `<section class="tool-picker" aria-label="Select a calculator">
      ${Object.entries(calculators).map(([id, item]) =>
        `<button type="button" data-action="tool" data-value="${id}" aria-pressed="${id === tool}">${item.name}</button>`).join('')}
    </section>
    <div class="worksheet">
      <section class="panel measure" aria-labelledby="measure-title">
        <div class="panel-heading"><div><p class="eyebrow">${calc.trade}</p><h2 id="measure-title">${calc.name}</h2><p>${calc.desc}</p></div>
          <span class="tag">Metric</span></div>
        <div class="blueprint"><canvas width="560" height="245" aria-hidden="true"></canvas><span>QUANTITY SKETCH</span></div>
        <form id="measure-form" aria-labelledby="measure-title"><div class="form-grid">
          ${calc.fields.map(field => fieldHtml(field, drafts[tool][field.key])).join('')}
        </div><div class="measure-actions">${button('Reset inputs', 'reset', '', 'text-button')}</div></form>
      </section>
      <section class="panel result" aria-labelledby="result-title">
        <div class="panel-heading"><div><p class="eyebrow">MATERIAL TAKEOFF</p><h2 id="result-title">Estimate</h2></div></div>
        <div id="estimate-result"></div><span id="estimate-status" class="sr-only" role="status"></span>
        ${button('＋ Add to project', 'add', '', 'primary wide')}
        <p class="rate-link">Review unit rates in the ${button('price book', 'page', 'prices', 'inline-button')}.</p>
      </section>
    </div>
    <div class="method"><strong>Estimate basis</strong><span>${calc.method}</span></div>`;
}

function refreshQuote() {
  const form = document.querySelector('#measure-form');
  const values = Object.fromEntries(Array.from(form.elements)
    .filter(input => input.name)
    .map(input => [input.name, input.type === 'number' ? input.valueAsNumber : input.value]));
  drawSketch(document.querySelector('canvas'), calculators[tool].sketch, values, isDark());
  const output = document.querySelector('#estimate-result');
  const add = document.querySelector('[data-action="add"]');
  try {
    if (!form.matches(':valid')) throw new Error('Enter values within the allowed ranges to see an estimate.');
    quote = calculate(tool, values, state.prices);
    if (quote.lines.some(line => !validAmount(line))) throw new Error('Use smaller dimensions or divide the takeoff into separate work items.');
    output.innerHTML = `<div class="estimate-total"><span>ESTIMATED MATERIAL COST</span><strong>${php(total(quote.lines))}</strong>
      <span class="net">${quote.label} <b>${number(quote.value, 4)} ${quote.unit}</b></span></div>
      ${tableRegion('Material takeoff', `<table><thead><tr>${['Material', 'Order qty', 'Amount'].map(column).join('')}</tr></thead>
        <tbody>${quote.lines.map(line => `<tr><th scope="row">${escape(line.name)}<small>${php(line.rate)} / ${line.unit} · ${line.source.startsWith('Local') ? 'Local rate' : 'Starter rate'}</small></th>
          <td>${number(line.qty, 4)} ${line.unit}</td><td>${php(cents(line) / 100)}</td></tr>`).join('')}</tbody></table>`)}`;
    add.disabled = false;
  } catch (error) {
    quote = undefined;
    add.disabled = true;
    output.innerHTML = `<p class="notice" role="status">${escape(error.message)}</p>`;
  }
}

function refreshTheme() {
  const dark = isDark();
  document.querySelector('#dark-mode').checked = dark;
  app.querySelector('.brand-mark').src = wordmarkForTheme(dark);
  if (page === 'calculator') refreshQuote();
}

app.addEventListener('change', event => {
  if (event.target.id === 'dark-mode') {
    const preference = event.target.checked ? 'dark' : 'light';
    themeRoot.dataset.theme = preference;
    try { localStorage.setItem(themeKey, preference); } catch {
      // The switch still applies for this session when local storage is unavailable.
    }
    refreshTheme();
    return;
  }
  if (event.target.form?.id === 'measure-form' && quote) {
    document.querySelector('#estimate-status').textContent = 'Estimated materials ' + php(total(quote.lines));
  }
});

function projects() {
  const project = selectedProject();
  if (project) return projectDetail(project);
  const sampleLabel = state.projects.some(item => item.id === sampleProjectId) ? 'Open sample project' : 'Load sample project';
  const actions = button(sampleLabel, 'sample-project') + button('＋ New project', 'new-project', '', 'primary');
  return header('Projects', 'Open a saved estimate or start a new bill of quantities.', actions) +
    (state.projects.length ? `<div class="project-list">${[...state.projects].reverse().map(item => `<article class="panel project-card">
      <p class="eyebrow">${item.sections.length} work item${item.sections.length === 1 ? '' : 's'}</p><h2>${escape(item.name)}</h2>
      <p>${escape(item.location || 'Local project')} · ${item.updated}</p><strong>${php(projectCosting(item).quoted)}</strong>
      ${button('Open project', 'open-project', item.id, 'secondary')}</article>`).join('')}</div>` :
      `<div class="panel empty"><h2>No saved projects yet</h2><p>Create a project here or add a takeoff from a calculator.</p>
      ${button('Open calculators', 'page', 'calculator')}</div>`);
}

function projectDetail(project) {
  const lines = itemLines(project);
  const actions = button('Edit project', 'edit-project') + button('＋ Manual item', 'manual', '', 'primary');
  return button('All projects', 'page', 'projects', 'text-button back') +
    header(project.name, [project.location, 'Updated ' + project.updated].filter(Boolean).map(escape).join(' · '), actions) +
    `<div class="project-summary"><div><span>QUOTED TOTAL</span><strong>${php(projectCosting(project).quoted)}</strong></div>
      ${lines.length ? `<div class="actions">${button('Download PDF', 'pdf')}${button('Download Excel', 'xlsx')}</div>` : ''}</div>` +
    `<section class="panel boq-section"><div class="panel-heading"><h2>Project costing</h2>${button("Edit overhead and markup", "cost-settings")}</div><dl class="cost-breakdown">${projectCosting(project).rows.map(([label, amount]) => `<div><dt>${label}</dt><dd>${php(amount / 100)}</dd></div>`).join("")}</dl></section>` +
    (lines.length ? project.sections.map((section, index) => `<section class="panel boq-section">
      <div class="panel-heading"><div><p class="eyebrow">WORK ITEM ${String(index + 1).padStart(2, '0')}</p><h2>${escape(section.name)}</h2>
      ${section.inputs ? `<p>${escape(section.inputs)}</p>` : ''}</div>${button('Remove item', 'remove', section.id, 'text-button')}</div>
      ${tableRegion('BOQ material lines', `<table class="boq"><thead><tr>${['Description', 'Quantity', 'Unit rate', 'Amount', 'Action'].map(column).join('')}</tr></thead>
      <tbody>${section.lines.map(line => `<tr><th scope="row">${escape(line.name)}<small>${costType(line)} · ${escape(line.source)}</small></th>
        <td>${number(line.qty, 4)} ${escape(line.unit)}</td><td>${php(line.rate)}</td><td>${php(cents(line) / 100)}</td>
        <td>${button('<span>Edit<span class="sr-only"> ' + escape(line.name) + '</span></span>', 'edit-line', section.id + '/' + line.id, 'text-button')}</td></tr>`).join('')}</tbody></table>`)}
      ${section.method ? `<p class="basis">${escape(section.method)}</p>` : ''}</section>`).join('') :
    `<div class="panel empty"><h2>Your bill of quantities is empty</h2><p>Add a calculator result or create a manual line for labor, delivery, equipment, or other costs.</p>
      ${button('Open calculators', 'page', 'calculator')}</div>`) +
    button('Delete project', 'delete-project', '', 'text-button danger');
}

function prices() {
  return header('Price book', 'Set the unit rates used for new estimates. Saved BOQ rates stay with their projects.') +
    `<div class="notice"><strong>${starterSource}</strong><br>These sample rates are placeholders in Philippine pesos. Replace them with supplier quotes for your location, including any delivery or taxes you want reflected in the estimate.</div>
    <section class="panel price-panel">${tableRegion('Philippine peso price book', `<table class="price-table">
      <thead><tr>${['Material', 'Trade', 'Unit', 'Unit rate', 'Source', 'Action'].map(column).join('')}</tr></thead>
      <tbody>${starterPrices.map(item => {
        const local = state.prices[item.id];
        const price = priceFor(item.id, state.prices);
        return `<tr><th scope="row">${item.name}</th><td>${item.trade}</td><td>${item.unit}</td><td>${php(price.rate)}</td>
          <td>${local ? escape(local.note || 'User-entered rate') + ' · ' + local.date : 'Starter allowance'}</td>
          <td>${button('Edit<span class="sr-only"> ' + item.name + '</span>', 'edit-price', item.id, 'text-button')}</td></tr>`;
      }).join('')}</tbody></table>`)}</section>`;
}

function data() {
  return header('Backup & restore', 'Keep a portable copy of your projects and edited prices.') +
    `<div class="data-grid"><section class="panel empty"><h2>Download backup</h2>
    <p>Save a JSON file with all local projects and price overrides. Keep a copy before moving the app file or clearing browser data.</p>
    ${button('Download workspace backup', 'backup', '', 'primary')}</section>
    <section class="panel empty"><h2>Restore from backup</h2>
    <p>Projects are added to this workspace. Changed versions are restored as copies, and your current price overrides take precedence.</p>
    <form id="restore-form" aria-label="Restore backup"><label class="field">Backup file<input type="file" required name="backup" accept=".json,application/json"></label>
    <button class="secondary" type="submit">Restore backup</button></form></section></div>`;
}

function textField(key, label, value = '', max = 120, required = true) {
  return `<label class="field">${label}<input type="text" name="${key}" maxlength="${max}" ${required ? 'required' : ''} value="${escape(value)}"></label>`;
}

let dialogSubmit;
function modal(title, body, submitLabel, submit, extra = '') {
  dialogSubmit = submit;
  toast.textContent = '';
  dialog.innerHTML = `<form id="dialog-form" aria-labelledby="dialog-title"><div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    ${button('Close', 'close-dialog', '', 'text-button')}</div><div class="dialog-body">${body}</div>
    <p class="dialog-status" role="status"></p>
    <div class="dialog-actions">${extra}<button class="primary" type="submit">${submitLabel}</button></div></form>`;
  dialog.showModal();
  dialog.querySelector('input, select')?.focus();
}

function projectFields(project = {}) {
  return textField('name', 'Project name', project.name) + textField('location', 'Location (optional)', project.location, 120, false);
}

function newProject(fields) {
  return { id: uid(), name: fields.name.trim(), location: fields.location.trim(), date: date(), updated: date(), sections: [] };
}

function takeoffSection(name, quote) {
  return { id: uid(), name, inputs: quote.inputs, method: quote.method,
    lines: quote.lines.map(line => ({ ...line, id: uid() })) };
}

function openSampleProject() {
  if (change(next => {
    if (next.projects.some(project => project.id === sampleProjectId)) return;
    const project = newProject({ name: 'Sample · Backyard workshop', location: 'Illustrative estimate · Laguna' });
    project.id = sampleProjectId;
    project.sections = ['slab', 'masonry', 'tile', 'paint'].map(id => {
      const calc = calculators[id];
      const inputs = Object.fromEntries(calc.fields.map(field => [field.key, field.value]));
      return takeoffSection(calc.name, calculate(id, inputs, {}));
    });
    project.overhead = 8;
    project.markup = 10;
    project.sections.push({
      id: uid(), name: 'Workshop site costs', inputs: '', method: 'Illustrative allowances for this sample project.',
      lines: [
        ['Labor', 'Installation crew', 6, 'person-day', 850],
        ['Equipment', 'Plate compactor rental', 2, 'day', 1200],
        ['Delivery', 'Material delivery', 1, 'trip', 1800],
      ].map(([costType, name, qty, unit, rate]) => ({
        id: uid(), costType, name, qty, unit, rate, trade: 'Manual', source: 'Backyard Workshop · illustrative allowance',
      })),
    });
    next.projects.push(project);
  })) go('projects', sampleProjectId);
}

function saveProject(id, update) {
  return change(next => {
    const project = next.projects.find(item => item.id === id);
    if (!project) throw new Error('This project is no longer in the workspace.');
    update(project);
    project.updated = date();
  });
}

function addQuote() {
  if (!quote) return;
  const value = quote;
  const choices = state.projects.map(project => `<option value="${project.id}">${escape(project.name)}</option>`).join('');
  modal('Add takeoff to project', textField('section', 'Work item name', calculators[tool].name) +
    (choices ? `<label class="field">Save to<select name="project"><option value="">New project</option>${choices}</select></label>` : '') +
    `<div id="new-project-fields">${projectFields()}</div>`, 'Save takeoff', fields => {
      const section = takeoffSection(fields.section.trim(), value);
      if (!fields.project && !fields.name.trim()) return announce('Enter a project name.');
      if (!section.name) return announce('Enter a work item name.');
      let id = fields.project;
      const saved = id ? saveProject(id, project => project.sections.push(section)) : change(next => {
        const project = newProject(fields);
        id = project.id;
        project.sections.push(section);
        next.projects.push(project);
      });
      if (saved) { dialog.close(); go('projects', id); announce('Takeoff saved to the project.'); }
    });
  dialog.querySelector('[name=project]')?.addEventListener('change', event => {
    const group = dialog.querySelector('#new-project-fields');
    group.hidden = Boolean(event.target.value);
    group.querySelectorAll('input').forEach(input => { input.disabled = group.hidden; });
  });
}

const validAmount = line => line.qty >= 0.0001 && line.qty <= 1e9 && cents(line) <= 1e12;
function lineForm(section, line) {
  const existing = Boolean(line);
  const catalog = '<label class="field">Use price book (optional)<select name="material">' +
    '<option value="">Enter a custom line</option>' +
    starterPrices.map(item => `<option value="${item.id}">${escape(item.name)}</option>`).join('') + '</select></label>';
  modal(existing ? 'Edit BOQ line' : 'Add manual item',
    (existing ? '' : textField('section', 'Work item name') + catalog) +
    `<label class="field">Cost type<select name="costType">${costTypes.map(type => `<option${type === (line ? costType(line) : "Other") ? " selected" : ""}>${type}</option>`).join("")}</select></label>` +
    textField('name', 'Description', line?.name, 160) +
    `<div class="form-grid">${textField('unit', 'Unit', line?.unit || 'lot', 20)}
      ${numeric('qty', 'Quantity', line?.qty ?? 1, { min: 0.0001, max: 1e9, step: 0.0001 })}
      ${numeric('rate', 'Unit rate', line?.rate ?? 0, { unit: 'PHP', step: 0.01 })}</div>` +
    textField('source', 'Rate source (optional)', line?.source, 280, false),
    existing ? 'Save line' : 'Add item', fields => {
      const item = { id: line?.id ?? uid(), name: fields.name.trim(), unit: fields.unit.trim(),
        costType: fields.costType, qty: Number(fields.qty), rate: Number(fields.rate), trade: line?.trade ?? 'Manual',
        source: fields.source.trim() || 'Manual · ' + date() };
      if (!item.name || !item.unit || (!existing && !fields.section.trim())) return announce('Fill in the required fields.');
      if (!validAmount(item)) return announce('Reduce the amount or split it into separate lines.');
      const original = line ?? (fields.material ? priceFor(fields.material, state.prices) : null);
      if (original && item.rate !== original.rate && item.source === original.source) item.source = 'Project override · ' + date();
      if (saveProject(currentProject, project => {
        if (!existing) {
          project.sections.push({ id: uid(), name: fields.section.trim(), inputs: '', method: '', lines: [item] });
          return;
        }
        const group = project.sections.find(entry => entry.id === section.id);
        const index = group?.lines.findIndex(entry => entry.id === item.id);
        if (index === undefined || index < 0) throw new Error('This BOQ line is no longer available.');
        group.lines[index] = item;
      })) finish('Project updated.', existing ? 'edit-line' : 'manual', existing ? section.id + '/' + line.id : '');
    });
  dialog.querySelector('[name=material]')?.addEventListener('change', event => {
    if (!event.target.value) return;
    const item = priceFor(event.target.value, state.prices);
    const fields = event.target.form.elements;
    fields.costType.value = 'Materials';
    fields.namedItem('name').value = item.name;
    fields.namedItem('unit').value = item.unit;
    fields.namedItem('rate').value = item.rate;
    fields.namedItem('source').value = item.source;
  });
}

function finish(message, action, value = '') {
  dialog.close();
  render();
  const target = action && Array.from(app.querySelectorAll('[data-action="' + action + '"]')).find(control => control.dataset.value === value);
  (target || document.querySelector('#workspace h1')).focus();
  announce(message);
}

const actions = {
  page: value => go(value),
  tool: value => {
    tool = value;
    render();
    app.querySelector('[data-action="tool"][aria-pressed="true"]').focus();
  },
  reset: () => {
    for (const field of calculators[tool].fields) drafts[tool][field.key] = field.value;
    render();
    app.querySelector('[data-action="reset"]').focus();
  },
  add: addQuote,
  'open-project': value => go('projects', value),
  'sample-project': openSampleProject,
  'new-project': () => modal('New project', projectFields(), 'Create project', fields => {
    if (!fields.name.trim()) return announce('Enter a project name.');
    const project = newProject(fields);
    if (change(next => next.projects.push(project))) { dialog.close(); go('projects', project.id); announce('Project created.'); }
  }),
  'edit-project': () => modal('Edit project', projectFields(selectedProject()), 'Save project', fields => {
    if (!fields.name.trim()) return announce('Enter a project name.');
    if (saveProject(currentProject, project => {
      project.name = fields.name.trim();
      project.location = fields.location.trim();
    })) finish('Project details saved.', 'edit-project');
  }),
  'cost-settings': () => {
    const project = selectedProject();
    const percent = { unit: '%', max: 1000, step: 0.01 };
    modal('Project costing', numeric('overhead', 'Overhead on direct cost', project.overhead ?? 0, percent) +
      numeric('markup', 'Markup on direct cost plus overhead', project.markup ?? 0, percent), 'Save costing', fields => {
      if (saveProject(project.id, item => {
        item.overhead = Number(fields.overhead);
        item.markup = Number(fields.markup);
      })) finish('Project costing saved.', 'cost-settings');
    });
  },
  manual: () => lineForm(),
  'edit-line': value => {
    const [sectionId, lineId] = value.split('/');
    const section = selectedProject().sections.find(item => item.id === sectionId);
    lineForm(section, section.lines.find(item => item.id === lineId));
  },
  remove: value => modal('Remove work item?', '<p>This removes the work item and its material lines from the project.</p>', 'Remove work item', () => {
    if (saveProject(currentProject, project => { project.sections = project.sections.filter(item => item.id !== value); })) finish('Work item removed.');
  }),
  'delete-project': () => modal('Delete project?', '<p>This removes the project and its bill of quantities from this browser.</p>', 'Delete project', () => {
    if (change(next => { next.projects = next.projects.filter(item => item.id !== currentProject); })) {
      dialog.close(); go('projects'); announce('Project deleted.');
    }
  }),
  'edit-price': value => {
    const material = starterPrices.find(item => item.id === value);
    const local = state.prices[value];
    modal('Edit unit rate', `<p><strong>${material.name}</strong> · per ${material.unit}</p>` +
      numeric('price', 'Unit rate', local?.rate ?? material.rate, { unit: 'PHP', step: 0.01 }) +
      textField('note', 'Supplier or price note (optional)', local?.note, 160, false), 'Save local rate', fields => {
      if (change(next => { next.prices[value] = { rate: Number(fields.price), note: fields.note.trim(), date: date() }; }))
        finish('Local rate saved.', 'edit-price', value);
    }, local ? button('Use starter rate', 'reset-price', value, 'text-button') : '');
  },
  'reset-price': value => {
    if (change(next => { delete next.prices[value]; })) finish('Starter rate restored.', 'edit-price', value);
  },
  'close-dialog': () => dialog.close(),
  backup: () => {
    try {
      download(JSON.stringify(load(), null, 2), 'Tantiya-backup-' + date() + '.json', 'application/json');
      announce('Workspace backup downloaded.');
    } catch { announce('The workspace could not be read.'); }
  },
  pdf: (_, control) => exportProject(control, exportPdf, 'PDF'),
  xlsx: (_, control) => exportProject(control, exportExcel, 'Excel'),
};

async function exportProject(control, run, type) {
  const project = selectedProject();
  if (!project || !itemLines(project).length) return;
  control.disabled = true;
  try { await run(project); announce(type + ' BOQ downloaded.'); }
  catch (error) { announce(type + ' export failed. ' + error.message); }
  finally { control.disabled = false; }
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (control) actions[control.dataset.action](control.dataset.value, control);
});

app.addEventListener('input', event => {
  if (event.target.form?.id !== 'measure-form') return;
  drafts[tool][event.target.name] = event.target.value;
  refreshQuote();
});

document.addEventListener('submit', async event => {
  event.preventDefault();
  if (event.target.id === 'dialog-form') {
    dialogSubmit(Object.fromEntries(new FormData(event.target)));
    return;
  }
  if (event.target.id !== 'restore-form') return;
  const fields = Object.fromEntries(new FormData(event.target));
  try {
    if (fields.backup.size > 10 * 1024 * 1024) throw new Error('Choose a backup smaller than 10 MB.');
    const backup = readBackup(await fields.backup.text());
    if (change(next => mergeBackup(next, backup))) {
      event.target.reset();
      announce('Backup restored.');
    }
  } catch { announce('Choose a valid Tantiya backup file no larger than 10 MB.'); }
});

systemDark.addEventListener('change', () => {
  if (!themeRoot.dataset.theme) refreshTheme();
});

window.addEventListener('storage', event => {
  if (event.key === themeKey) {
    if (event.newValue === 'light' || event.newValue === 'dark') themeRoot.dataset.theme = event.newValue;
    else delete themeRoot.dataset.theme;
    refreshTheme();
    return;
  }
  try {
    state = load();
    if (!dialog.open && !document.activeElement?.matches('input, select')) render();
  } catch { announce('The workspace could not be refreshed.'); }
});

render();
