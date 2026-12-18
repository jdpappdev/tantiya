import { costType, costTypes, projectCosting } from './costing.js';
import { assemblies, assemblyAllowance, calculatorFields, calculators, takeoffTools, calculate, cents, cutGroupFields, date, isUsedField, maxCutRows, number, php, priceCatalog, priceFor, starterPrices, starterSource, total, uid } from './estimate.js';
import { estimateProducts, productFamily, productSpecs } from './product-rates.js';
import { load, save, readBackup, mergeBackup } from './storage.js';
import { createClientQuotePdf, download, exportExcel, exportPdf } from './exports.js';
import { quoteLimits, validQuoteDetails } from './client-quote.js';
import { analyzeSupplierRows, readSupplierFile, supplierHeaders } from './supplier-import.js';
import { compareRevisions, createRevision, revisionLabel } from './revisions.js';
import { drawSketch } from './sketch.js';
import { activateConverter, converterHtml } from './unit-converter-view.js';
import { readCalculatorLength } from './unit-converter.js';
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
  converter: ['<span class="ruler-icon"></span>', 'Unit converter'],
  projects: [projectsIcon, 'Projects'],
  prices: [pricesIcon, 'Price book'],
  data: [backupIcon, 'Backup & restore'],
};
const drafts = Object.fromEntries(Object.entries(takeoffTools).map(([id, calc]) => [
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
let revisionView = null;
let comparisonSelection = null;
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

function go(next, project = null, revision = null) {
  page = next;
  if (project !== currentProject) comparisonSelection = null;
  currentProject = project;
  revisionView = revision;
  render();
  document.querySelector('#workspace h1').focus();
  window.scrollTo(0, 0);
}

function header(title, description, actions = '') {
  return `<header class="page-head"><div><h1 tabindex="-1">${escape(title)}</h1>
    <p>${description}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</header>`;
}

function render() {
  const pickerScroll = app.querySelector('.tool-picker')?.scrollLeft ?? 0;
  const navScroll = app.querySelector('.sidebar nav')?.scrollLeft ?? 0;
  const converter = () => header('Unit converter', 'Convert site measurements and supplier specs as you type.') + converterHtml();
  const content = { calculator, converter, projects, prices, data }[page]();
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
  setupRail(app.querySelector('.sidebar nav'), '[aria-current="page"]', navScroll);
  if (page === 'calculator') {
    setupRail(app.querySelector('.tool-picker'), '[aria-pressed="true"]', pickerScroll);
    refreshQuote();
  }
  if (page === 'converter') activateConverter(app.querySelector('#unit-converter'));
}

function setupRail(rail, selected, scrollLeft) {
  enableRailMouseDrag(rail);
  if (rail.scrollWidth <= rail.clientWidth) return;
  rail.scrollLeft = scrollLeft;
  const bounds = rail.getBoundingClientRect();
  const active = rail.querySelector(selected).getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(rail).scrollPaddingLeft) || 0;
  if (active.left < bounds.left + inset) rail.scrollLeft += active.left - bounds.left - inset;
  else if (active.right > bounds.right - inset) rail.scrollLeft += active.right - bounds.right + inset;
}

function enableRailMouseDrag(rail) {
  let drag;
  let suppressClick = false;

  rail.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0 || rail.scrollWidth <= rail.clientWidth) return;
    const contentBottom = rail.getBoundingClientRect().top + rail.clientTop + rail.clientHeight;
    if (event.clientY >= contentBottom) return;
    drag = { id: event.pointerId, x: event.clientX, scrollLeft: rail.scrollLeft, scrolling: false };
  });

  rail.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!drag.scrolling) {
      if (Math.abs(distance) < 6) return;
      drag.scrolling = true;
      rail.setPointerCapture(event.pointerId);
      rail.classList.add('is-dragging');
    }
    event.preventDefault();
    rail.scrollLeft = drag.scrollLeft - distance;
  });

  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    suppressClick = drag.scrolling;
    rail.classList.remove('is-dragging');
    drag = undefined;
  }

  rail.addEventListener('pointerup', endDrag);
  rail.addEventListener('pointercancel', endDrag);
  rail.addEventListener('lostpointercapture', endDrag);
  rail.addEventListener('pointerleave', event => {
    if (drag && !drag.scrolling) endDrag(event);
  });
  rail.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

function numeric(id, label, value, { key = id, unit = '', min = 0, max = 1e9, step = 'any', describedBy = '', locked = false, lengthUnit = '' } = {}) {
  const inputType = lengthUnit
    ? `type="text" data-length-unit="${lengthUnit}" autocomplete="off" spellcheck="false" maxlength="80"`
    : `type="number" inputmode="${step === 1 ? 'numeric' : 'decimal'}" min="${min}" max="${max}" step="${step}"`;
  const labelUnit = lengthUnit ? ` <span class="dimension-unit">${lengthUnit}</span>` : '';
  return `<label class="field" for="${id}"><span>${label}${labelUnit}</span><span class="input-wrap">
    <input id="${id}" name="${key}" ${inputType} value="${escape(value)}" required${locked ? ' readonly' : ''}${describedBy ? ` aria-describedby="${describedBy}"` : ''}>
    ${unit && !lengthUnit ? `<span class="unit">${unit}</span>` : ''}</span></label>`;
}

const lengthInputUnit = field => !field.locked && ['m', 'mm'].includes(field.unit) ? field.unit : '';

function fieldHtml(field, value) {
  const id = 'dimension-' + field.key;
  const lengthUnit = lengthInputUnit(field);
  const describedBy = [field.hint && id + '-hint', lengthUnit && id + '-equivalent', id + '-feedback'].filter(Boolean).join(' ');
  const control = field.options
    ? `<label class="field" for="${id}"><span>${field.label}</span><select name="${field.key}" id="${id}" aria-describedby="${describedBy}">
      ${field.options.map(([key, label]) => `<option value="${escape(key)}" ${key === value ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select></label>`
    : numeric(id, field.label, value, { ...field, describedBy, lengthUnit });
  return `<div class="measure-field${['scope', 'tileLayout', 'framingLayout'].includes(field.key) ? ' measure-mode' : ''}">${control}
    ${field.hint ? `<small class="input-hint" id="${id}-hint">${field.hint}</small>` : ''}
    ${lengthUnit ? `<small class="input-equivalent" id="${id}-equivalent" hidden></small>` : ''}
    <small class="input-feedback" id="${id}-feedback" hidden></small></div>`;
}

function cutListInputs(fields, values) {
  const rowCount = values.cutRows ?? 1;
  const rows = Array.from({ length: rowCount }, (_, index) => {
    const row = index + 1;
    const inputs = fields.filter(field => field.cutRow === row).map(field => fieldHtml(field, values[field.key])).join('');
    return `<fieldset class="cut-group"><legend>Cut group ${row}</legend><div class="form-grid">${inputs}</div>
      ${rowCount > 1 ? button(`Remove <span class="sr-only">cut group ${row}</span>`, 'remove-cut-group', row, 'text-button') : ''}</fieldset>`;
  }).join('');
  return `<section class="cut-groups" aria-labelledby="cut-groups-title"><h3 id="cut-groups-title">Cuts needed</h3>
    ${rows}${rowCount < maxCutRows ? button('Add cut group', 'add-cut-group') : `<p class="input-hint">${maxCutRows} cut groups added.</p>`}</section>`;
}

function calculator() {
  const calc = takeoffTools[tool];
  const slab = tool === 'slab';
  const assembly = assemblies[tool];
  const draft = drafts[tool];
  const products = estimateProducts(tool, draft, state.prices);
  const values = { ...draft, ...products.overrides };
  const fields = calculatorFields(calc, values);
  const acceptsTape = fields.some(field => lengthInputUnit(field) && !Object.hasOwn(products.overrides, field.key));
  const gridSelected = tool === 'tile' && values.tileLayout === 'grid';
  const cutListSelected = calc.cutList && values.scope === 'stock';
  const renderFields = group => group.map(field => {
    const locked = Object.hasOwn(products.overrides, field.key);
    const label = slab && field.key === 'count' ? 'Slab count' : field.label;
    return fieldHtml({ ...field, label, locked, hint: locked ? 'Set by the selected product.' : field.hint }, values[field.key] ?? field.value);
  }).join('');
  const detailed = fields.filter(field => field.detailed);
  const mainFields = fields.filter(field => !field.detailed && !field.cutRow && !field.repeatRow);
  const dimensionFields = mainFields.filter(field => ['m', 'mm', 'm²'].includes(field.unit) && !field.options);
  const setupFields = mainFields.filter(field => field.options || field.key === calc.repeat?.key);
  const remainingFields = mainFields.filter(field => !dimensionFields.includes(field) && !setupFields.includes(field));
  const tapeNote = acceptsTape ? '<p class="measurement-note" id="measurement-note">Lengths accept tape readings like <b>5 ft 8 1/2 in</b>.</p>' : '';
  const groups = new Set(detailed.map(field => field.group).filter(Boolean));
  const measurementGroups = new Set(fields.filter(field => field.repeatRow).map(field => field.repeatRow));
  const picker = (tools, label) => `<div role="group" aria-label="${label}">${Object.entries(tools).map(([id, item]) =>
    `<button type="button" data-action="tool" data-value="${id}" aria-pressed="${id === tool}">${item.name}</button>`).join('')}</div>`;
  const recipe = assembly ? `<section class="assembly-recipe" aria-label="Allowances per square metre"><h3>Allowances per m²</h3><dl></dl></section>` : '';
  const sketchTitles = {
    slab: 'Slab sketch', wall: 'Hollow block sketch', rebar: 'Rebar sketch', tile: 'Tile sketch',
    ceiling: 'Ceiling board sketch', paint: 'Painted wall sketch', roof: 'Roof sheet sketch', wire: 'Wire sketch', pipe: 'PVC pipe sketch',
  };
  const sketchTitle = gridSelected ? 'Straight-grid drawing'
    : measurementGroups.size ? `First ${calc.repeat.label.toLowerCase()} sketch` : sketchTitles[calc.sketch];
  const hasSketch = !assembly && !cutListSelected;
  return header(calc.name, calc.desc) +
    `<section class="tool-picker" aria-label="Select a takeoff tool">
      ${picker(calculators, 'Material calculators')}
      ${picker(assemblies, 'Work assemblies')}
    </section>
    <div class="worksheet${hasSketch ? ' worksheet-with-sketch' : ''}">
      <section class="panel measure" aria-labelledby="measure-title">
        <div class="panel-heading"><h2 id="measure-title">Measurements</h2>${assembly ? '<span class="tag">Per m²</span>' : ''}</div>
        <form id="measure-form" aria-labelledby="measure-title"${acceptsTape ? ' aria-describedby="measurement-note"' : ''}>
        ${setupFields.length ? `<div class="form-grid worksheet-setup">${renderFields(setupFields)}</div>` : ''}
        ${dimensionFields.length ? `<fieldset class="worksheet-dimensions"><legend>${slab ? 'Slab dimensions' : 'Dimensions'}</legend>
          <div class="form-grid">${renderFields(dimensionFields)}</div>${tapeNote}</fieldset>` : tapeNote}
        ${remainingFields.length ? `<div class="form-grid worksheet-allowances">${renderFields(remainingFields)}</div>` : ''}
        ${[...measurementGroups].map(group => `<fieldset class="calculator-field-group"><legend>${calc.repeat.label} ${group}</legend>
          <div class="form-grid">${renderFields(fields.filter(field => field.repeatRow === group))}</div></fieldset>`).join('')}
        ${products.fields.length ? `<fieldset class="calculator-field-group product-options"><legend>Price book products</legend>
          <div class="form-grid">${products.fields.map(field => fieldHtml(field, field.value)).join('')}</div></fieldset>` : ''}
        ${detailed.length ? `<details class="calculator-settings"><summary>${calc.settings}</summary>
          <p>${calc.settingsHint}</p>
          <div class="form-grid">${renderFields(detailed.filter(field => !field.group))}</div>
          ${[...groups].map(group => `<fieldset class="calculator-field-group"><legend>${group}</legend>
            <div class="form-grid">${renderFields(detailed.filter(field => field.group === group))}</div></fieldset>`).join('')}
        </details>` : ''}
        ${cutListSelected ? cutListInputs(fields, values) : ''}
        <div class="measure-actions">${button('Reset inputs', 'reset', '', 'text-button')}</div></form>
        ${recipe}
      </section>
      <section class="panel result" aria-labelledby="result-title">
        <div class="panel-heading"><h2 id="result-title">Estimate</h2></div>
        <div id="estimate-result"></div><span id="estimate-status" class="sr-only" role="status"></span>
        <details id="quantity-breakdown" class="quantity-breakdown">
          <summary>How quantities were calculated</summary><ul></ul>
        </details>
        <div class="result-actions">${button(assembly ? 'Add assembly to project' : 'Add to project', 'add', '', 'primary')}
          ${button('Price book', 'page', 'prices', 'text-button')}</div>
      </section>
      ${hasSketch ? `<section class="panel worksheet-sketch" aria-labelledby="worksheet-sketch-title">
        <div class="panel-heading"><h2 id="worksheet-sketch-title">${sketchTitle}</h2><span class="schematic-label">Schematic</span></div>
        <div class="blueprint"><canvas width="560" height="245" aria-hidden="true"></canvas></div></section>` : ''}
    </div>
    <div class="method"><strong>Estimate basis</strong><span id="estimate-method">${calc.method}</span></div>`;
}

function quantityBreakdown(lines) {
  const measure = (value, unit) => (value > 0 && value < 0.0001 ? '&lt;0.0001' : number(value, 4)) + ' ' + escape(unit);
  return lines.map(line => {
    const { base, withAllowance, allowance, increment, note } = line.quantityBasis;
    const quantity = value => measure(value, line.unit);
    const adjustment = allowance ? ` · With ${number(allowance, 6)}% waste <b>${quantity(withAllowance)}</b>` : '';
    return `<li><strong>${escape(line.name)}</strong>
      ${note ? `<p>${escape(note)}</p>` : ''}
      <p>${allowance ? 'Base quantity' : 'Before rounding'} <b>${quantity(base)}</b>${adjustment}</p>
      <p>Round up in steps of ${quantity(increment)} · Order <b>${quantity(line.qty)}</b></p></li>`;
  }).join('');
}

function tileLayoutBreakdown(grid) {
  const pieces = items => items.length ? `<ul>${items.map(piece =>
    `<li>${number(piece.count)} <span>of</span> ${number(piece.length, 3)} × ${number(piece.width, 3)} mm</li>`).join('')}</ul>` : '<p>None</p>';
  return `<section class="tile-layout" aria-labelledby="tile-layout-title">
    <h3 id="tile-layout-title">Straight-grid breakdown</h3>
    <dl class="tile-counts">
      <div><dt class="tile-key-full">Full tiles</dt><dd>${number(grid.fullTiles)}</dd></div>
      <div><dt class="tile-key-cut">Cut pieces</dt><dd>${number(grid.cutPieces)}</dd></div>
      <div><dt>Cuts from offcuts</dt><dd>${number(grid.reusedCuts)}</dd></div>
    </dl>
    <div class="tile-piece-lists">
      <div><h4>Pieces to cut</h4>${pieces(grid.cuts)}</div>
      <div><h4>Offcuts left for reuse</h4>${pieces(grid.offcuts)}</div>
    </div>
    <p>Sizes are length × width. The grid starts at one corner and reuses offcuts in the same orientation.</p>
  </section>`;
}

function cutListBreakdown(plan) {
  const loss = value => `${number(value * 1000, 3)} mm`;
  const length = value => `${number(value, 6)} m`;
  const headings = ['Stock pieces', 'Cuts per piece', 'Blade loss per piece', 'Leftover per piece'];
  const rows = plan.patterns.map(pattern => `<tr><th scope="row">${number(pattern.count)} × ${length(plan.stockLength)}</th>
    <td>${pattern.cuts.map(cut => `${number(cut.count)} × ${length(cut.length)}`).join('<br>')}</td>
    <td>${loss(pattern.bladeLoss)}</td><td>${length(pattern.leftover)}</td></tr>`).join('');
  return `<section class="cut-plan" aria-labelledby="cut-plan-title"><h3 id="cut-plan-title">Stock cut list</h3>
    <dl class="tile-counts">
      <div><dt>Stock pieces</dt><dd>${number(plan.stockCount)}</dd></div>
      <div><dt>Total blade loss</dt><dd>${loss(plan.bladeLoss)}</dd></div>
      <div><dt>Reusable leftovers</dt><dd>${length(plan.leftover)}</dd></div>
    </dl>
    ${tableRegion('Cuts and leftovers per stock piece', `<table><thead><tr>${headings.map(column).join('')}</tr></thead><tbody>${rows}</tbody></table>`)}
    <p>Identical stock pieces share a row. The plan fits longer cuts first and uses leftover space for smaller cuts.</p>
  </section>`;
}

function ceilingFramingBreakdown(framing) {
  return `<section class="ceiling-framing" aria-labelledby="framing-summary-title"><h3 id="framing-summary-title">Framing layout</h3>
    <dl class="tile-counts">
      <div><dt>Furring runs</dt><dd>${number(framing.furringRows)}</dd></div>
      <div><dt>Carrying runs</dt><dd>${number(framing.carryingRows)}</dd></div>
      <div><dt>Hangers per channel</dt><dd>${number(framing.hangersPerRow)}</dd></div>
    </dl>
    ${framing.furringSplices ? `<p>Furring needs ${number(framing.furringSplices)} ${framing.furringSplices === 1 ? 'splice' : 'splices'}, adding ${number(framing.furringSpliceLength, 6)} m.</p>` : ''}
    ${framing.carryingSplices ? `<p>Carrying channels need ${number(framing.carryingSplices)} ${framing.carryingSplices === 1 ? 'splice' : 'splices'}, adding ${number(framing.carryingSpliceLength, 6)} m.</p>` : ''}
  </section>`;
}

function measurementValue(input) {
  const unit = input.dataset.lengthUnit;
  if (!unit) return input.type === 'number' ? input.valueAsNumber : input.value;
  const { value, converted } = readCalculatorLength(input.value, unit);
  const equivalent = document.getElementById(input.id + '-equivalent');
  const showEquivalent = converted && Number.isFinite(value);
  equivalent.textContent = showEquivalent ? `${number(value, 6)} ${unit} equivalent` : '';
  equivalent.hidden = !showEquivalent;
  return value;
}

function refreshQuote() {
  const form = document.querySelector('#measure-form');
  const values = Object.fromEntries(Array.from(form.elements)
    .filter(input => input.name)
    .map(input => [input.name, measurementValue(input)]));
  if (takeoffTools[tool].cutList && values.scope === 'stock') values.cutRows = drafts[tool].cutRows ?? 1;
  for (const field of calculatorFields(takeoffTools[tool], values)) {
    if (field.quantityKey) form.elements.namedItem(field.key).disabled = !isUsedField(field, values);
  }
  const assembly = assemblies[tool];
  const recipe = assembly ? document.querySelector('.assembly-recipe') : null;
  const canvas = assembly ? null : document.querySelector('canvas');
  const gridSelected = tool === 'tile' && values.tileLayout === 'grid';
  if (canvas && !gridSelected) drawSketch(canvas, calculators[tool].sketch, values, isDark());
  const output = document.querySelector('#estimate-result');
  const add = document.querySelector('[data-action="add"]');
  const breakdown = document.querySelector('#quantity-breakdown');
  const previous = form.querySelector('[aria-invalid="true"]');
  if (previous) {
    previous.removeAttribute('aria-invalid');
    const feedback = document.getElementById(previous.id + '-feedback');
    feedback.hidden = true;
    feedback.textContent = '';
  }
  try {
    quote = calculate(tool, values, state.prices);
    if (quote.lines.some(line => !validAmount(line))) throw new Error('Use smaller dimensions or divide the takeoff into separate work items.');
    document.querySelector('#estimate-method').textContent = quote.method;
    if (recipe) {
      recipe.hidden = false;
      recipe.querySelector('dl').innerHTML = quote.components.map(component =>
        `<div><dt>${component.label}</dt><dd>${assemblyAllowance(component)}</dd></div>`).join('');
    }
    if (gridSelected) drawSketch(canvas, 'tile-grid', values, isDark(), quote.grid);
    const labor = quote.lines.filter(line => line.costType === 'Labor');
    const materials = quote.lines.filter(line => costType(line) === 'Materials');
    const mixedCosts = assembly || labor.length > 0;
    const tableLabel = assembly ? 'Assembly takeoff' : mixedCosts ? 'Material and labor takeoff' : 'Material takeoff';
    const split = labor.length ? `<span class="net">Materials <b>${php(total(materials))}</b></span>
      <span class="net">Labor <b>${php(total(labor))}</b></span>` : '';
    output.innerHTML = `<div class="estimate-total"><span>${labor.length ? 'ESTIMATED DIRECT COST' : 'ESTIMATED MATERIAL COST'}</span><strong>${php(total(quote.lines))}</strong>
      <span class="net">${quote.label} <b>${number(quote.value, 4)} ${quote.unit}</b></span>${split}</div>
      ${tableRegion(tableLabel, `<table><thead><tr>${[mixedCosts ? 'Component' : 'Material', mixedCosts ? 'Quantity' : 'Order qty', 'Amount'].map(column).join('')}</tr></thead>
        <tbody>${quote.lines.map(line => {
          const rateLabel = line.source.includes('Estimated by package size') || line.source.includes('Estimated by package weight') ? 'Scaled package allowance' :
            line.costType === 'Labor' ? 'Labor allowance' : line.source.startsWith('Local') ? 'Local rate' : 'Starter rate';
          return `<tr><th scope="row">${escape(line.name)}<small>${php(line.rate)} / ${line.unit} · ${rateLabel}</small></th>
            <td>${number(line.qty, 4)} ${line.unit}</td><td>${php(cents(line) / 100)}</td></tr>`;
        }).join('')}</tbody></table>`)}${quote.grid ? tileLayoutBreakdown(quote.grid) : ''}${quote.cutPlan ? cutListBreakdown(quote.cutPlan) : ''}
      ${quote.framing ? ceilingFramingBreakdown(quote.framing) : ''}`;
    breakdown.hidden = false;
    breakdown.querySelector('ul').innerHTML = quantityBreakdown(quote.lines);
    add.disabled = false;
  } catch (error) {
    quote = undefined;
    if (recipe) recipe.hidden = true;
    if (gridSelected) drawSketch(canvas, 'tile-grid', values, isDark());
    add.disabled = true;
    breakdown.hidden = true;
    document.querySelector('#estimate-status').textContent = '';
    const input = form.elements.namedItem(error.field ?? '');
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      const feedback = document.getElementById(input.id + '-feedback');
      feedback.hidden = false;
      feedback.textContent = input.dataset.lengthUnit && !Number.isFinite(values[input.name])
        ? `Enter a number in ${input.dataset.lengthUnit} or a tape reading like 5 ft 8 1/2 in.` : error.message;
      const settings = input.closest('details');
      if (settings) settings.open = true;
    }
    output.innerHTML = `<p class="notice" role="status">${input ? 'Check the highlighted input to see an estimate.' : escape(error.message)}</p>`;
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
  if (event.target.id === 'revision-baseline' || event.target.id === 'revision-later') {
    const baseline = app.querySelector('#revision-baseline').value;
    const later = app.querySelector('#revision-later').value;
    comparisonSelection = { baseline, later };
    const comparison = app.querySelector('#revision-comparison');
    comparison.innerHTML = revisionComparison(selectedProject(), baseline, later);
    const difference = comparison.querySelector('.revision-delta')?.textContent;
    app.querySelector('#revision-comparison-status').textContent = difference ?? comparison.textContent;
    return;
  }
  if (event.target.form?.id === 'measure-form' && quote) {
    const includesLabor = quote.lines.some(line => line.costType === 'Labor');
    document.querySelector('#estimate-status').textContent = (includesLabor ? 'Estimated direct cost ' : 'Estimated materials ') + php(total(quote.lines));
  }
});

function projects() {
  const project = selectedProject();
  if (project) {
    if (revisionView === 'history') return revisionsPage(project);
    const revision = revisionView && savedRevision(project, revisionView);
    return revision ? projectDetail(revision.estimate, revision) : projectDetail(project);
  }
  const sampleLabel = state.projects.some(item => item.id === sampleProjectId) ? 'Open sample project' : 'Load sample project';
  const actions = button(sampleLabel, 'sample-project') + button('New project', 'new-project', '', 'primary');
  return header('Projects', 'Open a saved estimate or start a new bill of quantities.', actions) +
    (state.projects.length ? `<div class="project-list">${[...state.projects].reverse().map(item => `<article class="panel project-card">
      <p class="eyebrow">${item.sections.length} work item${item.sections.length === 1 ? '' : 's'}</p><h2>${escape(item.name)}</h2>
      <p>${escape(item.location || 'Local project')} · ${item.updated}</p><strong>${php(projectCosting(item).quoted)}</strong>
      ${button('Open project', 'open-project', item.id, 'secondary')}</article>`).join('')}</div>` :
      `<div class="panel empty"><h2>No saved projects yet</h2><p>Create a project here or add a takeoff from a calculator.</p>
      ${button('Open calculators', 'page', 'calculator')}</div>`);
}

function savedRevision(project, id) {
  const index = project?.revisions?.findIndex(revision => revision.id === id) ?? -1;
  return index < 0 ? null : { ...project.revisions[index], number: index + 1 };
}

function projectDetail(project, revision) {
  const lines = itemLines(project);
  const costing = projectCosting(project);
  const actions = revision ? button('Client quote PDF', 'client-quote', revision.id, 'primary')
    : button('Estimate revisions', 'show-revisions') + button('Edit project', 'edit-project') +
      button('Manual item', 'manual', '', 'primary');
  const title = revision ? revisionLabel(revision, revision.number) : project.name;
  const details = revision ? [project.name, project.location, 'Saved ' + revision.date] : [project.location, 'Updated ' + project.updated];
  const back = revision ? button('All revisions', 'show-revisions', '', 'text-button back')
    : button('All projects', 'page', 'projects', 'text-button back');
  return back + header(title, details.filter(Boolean).map(escape).join(' · '), actions) +
    (revision?.note ? `<p class="notice revision-note">${escape(revision.note)}</p>` : '') +
    `<div class="project-summary"><div><span class="project-summary-label">Quoted total</span><strong>${php(costing.quoted)}</strong></div>
      ${lines.length ? revisionDownloads(revision?.id) : ''}</div>` +
    `<section class="panel boq-section"><div class="panel-heading"><h2>Project costing</h2>${revision ? '' : button('Edit overhead and markup', 'cost-settings')}</div>
      <dl class="cost-breakdown">${costing.rows.map(([label, amount]) => `<div><dt>${label}</dt><dd>${php(amount / 100)}</dd></div>`).join('')}</dl></section>` +
    (lines.length ? project.sections.map((section, index) => `<section class="panel boq-section">
      <div class="panel-heading"><div><p class="eyebrow">WORK ITEM ${String(index + 1).padStart(2, '0')}</p><h2>${escape(section.name)}</h2>
      ${section.inputs ? `<p>${escape(section.inputs)}</p>` : ''}</div>${revision ? '' : button('Remove item', 'remove', section.id, 'text-button')}</div>
      ${tableRegion('BOQ lines', `<table class="boq"><thead><tr>${['Description', 'Quantity', 'Unit rate', 'Amount'].map(column).join('')}${revision ? '' : column('Action')}</tr></thead>
      <tbody>${section.lines.map(line => {
        const quantity = `${number(line.qty, 4)} ${escape(line.unit)}`;
        const rate = php(line.rate);
        return `<tr><th scope="row">${escape(line.name)}<small class="mobile-table-detail">${quantity} × ${rate}</small>
          <small>${costType(line)} · ${escape(line.source)}</small></th>
          <td>${quantity}</td><td>${rate}</td><td>${php(cents(line) / 100)}</td>
          ${revision ? '' : `<td>${button('<span>Edit<span class="sr-only"> ' + escape(line.name) + '</span></span>', 'edit-line', section.id + '/' + line.id, 'text-button')}</td>`}</tr>`;
      }).join('')}</tbody></table>`)}
      ${section.method ? `<p class="basis">${escape(section.method)}</p>` : ''}</section>`).join('') :
    `<div class="panel empty"><h2>Your bill of quantities is empty</h2><p>Add a calculator result or create a manual line for labor, delivery, equipment, or other costs.</p>
      ${button('Open calculators', 'page', 'calculator')}</div>`) +
    (revision ? '' : button('Delete project', 'delete-project', '', 'text-button danger'));
}

function revisionDownloads(id) {
  return `<div class="actions">${button('Download PDF', 'pdf', id)}${button('Download Excel', 'xlsx', id)}</div>`;
}

function revisionsPage(project) {
  const revisions = project.revisions ?? [];
  const compare = revisions.length >= 2;
  const baseline = comparisonSelection?.baseline ?? revisions.at(-2)?.id;
  const later = comparisonSelection?.later ?? revisions.at(-1)?.id;
  const options = selected => revisions.map((revision, index) =>
    `<option value="${revision.id}"${revision.id === selected ? ' selected' : ''}>${escape(revisionLabel(revision, index + 1))}</option>`).join('');
  const comparison = compare ? `<section class="panel revision-panel" aria-labelledby="compare-title">
      <h2 id="compare-title">Compare revisions</h2>
      <div class="form-grid revision-controls">
        <label class="field">Baseline<select id="revision-baseline">${options(baseline)}</select></label>
        <label class="field">Compare with<select id="revision-later">${options(later)}</select></label>
      </div>
      <div id="revision-comparison">${revisionComparison(project, baseline, later)}</div>
      <span id="revision-comparison-status" class="sr-only" role="status"></span></section>` : '';
  const history = revisions.length ? `<ul class="revision-list">${revisions.map((revision, index) => `<li>
        <div><h3>${escape(revisionLabel(revision, index + 1))}</h3><p>Saved ${revision.date}${revision.note ? ' · ' + escape(revision.note) : ''}</p></div>
        <div><strong>${php(projectCosting(revision.estimate).quoted)}</strong>
          ${button('Open BOQ<span class="sr-only"> ' + escape(revisionLabel(revision, index + 1)) + '</span>', 'view-revision', revision.id)}</div>
      </li>`).reverse().join('')}</ul>` : '<p>Save the current BOQ to start a revision history.</p>';
  return button('Back to working BOQ', 'open-project', project.id, 'text-button back') +
    header('Estimate revisions', escape(project.name) + ' · Saved revisions keep their quantities, rates, and costing.',
      project.sections.length ? button('Save current BOQ', 'save-revision', '', 'primary') : '') +
    comparison + `<section class="panel revision-panel"><h2>Saved revisions</h2>${history}
      ${revisions.length === 1 ? '<p>Save another revision to compare the two versions.</p>' : ''}
      ${!project.sections.length ? '<p>Add a work item to the working BOQ before saving a revision.</p>' : ''}</section>`;
}

function revisionComparison(project, baseline, later) {
  if (baseline === later) return '<p class="notice">Choose two different revisions to compare.</p>';
  const before = savedRevision(project, baseline);
  const after = savedRevision(project, later);
  if (!before || !after) return '';
  const { costs, lines } = compareRevisions(before.estimate, after.estimate);
  const delta = cents => (cents > 0 ? '+' : cents < 0 ? '−' : '') + php(Math.abs(cents) / 100);
  const percent = (estimate, key) => number(estimate[key] ?? 0, 2) + '% · ';
  const entry = value => value
    ? `${number(value.line.qty, 4)} ${escape(value.line.unit)}<small>${php(value.line.rate)} / ${escape(value.line.unit)}<br>${escape(value.line.source)}</small>`
    : '—';
  const breakdown = tableRegion('Cost comparison', `<table class="revision-cost-table"><thead><tr>
    ${['Cost', 'Baseline', 'Compared revision', 'Difference'].map(column).join('')}</tr></thead><tbody>
    ${costs.map(({ label, before: earlier, after: later, amount }) => {
      const key = label === 'Overhead' || label === 'Markup' ? label.toLowerCase() : '';
      return `<tr><th scope="row">${label}</th><td>${key ? percent(before.estimate, key) : ''}${php(earlier / 100)}</td>
        <td>${key ? percent(after.estimate, key) : ''}${php(later / 100)}</td><td>${delta(amount)}</td></tr>`;
    }).join('')}</tbody></table>`);
  const details = lines.length ? tableRegion('Changed BOQ lines', `<table class="revision-lines-table"><thead><tr>
    ${['BOQ line', 'Change', 'Baseline', 'Compared revision', 'Difference'].map(column).join('')}</tr></thead><tbody>
    ${lines.map(({ before, after, changes, amount }) => {
      const item = after ?? before;
      const previousName = before && after && before.line.name !== after.line.name ? '<small>Previously ' + escape(before.line.name) + '</small>' : '';
      return `<tr><th scope="row">${escape(item.line.name)}<small>${escape(item.section)}</small>${previousName}</th>
        <td>${changes.join(', ')}</td><td>${entry(before)}</td><td>${entry(after)}</td><td>${delta(amount)}</td></tr>`;
    }).join('')}</tbody></table>`) : '<p>No changes to BOQ lines.</p>';
  return `<div class="revision-delta"><span>Quoted total difference</span> <strong>${delta(costs.at(-1).amount)}</strong></div>
    ${breakdown}<h3>Changed BOQ lines</h3>${details}`;
}

function prices() {
  return header('Price book', 'Set the unit rates used for new estimates. Saved BOQ rates stay with their projects.',
    button('Add product rate', 'add-product', '', 'primary') + button('Import supplier prices', 'import-prices')) +
    `<div class="notice"><strong>${starterSource}</strong><br>Add a product rate to keep a supplier quote with its size, coverage, or stock length. Select that product in the matching calculator.</div>
    <section class="panel price-panel">${tableRegion('Philippine peso price book', `<table class="price-table">
      <thead><tr>${['Material', 'Trade', 'Unit', 'Unit rate', 'Source', 'Action'].map(column).join('')}</tr></thead>
      <tbody>${priceCatalog(state.prices).map(item => {
        const local = state.prices[item.id];
        const { rate } = priceFor(item.id, state.prices);
        const source = local ? escape(local.note || 'User-entered rate') + ' · ' + local.date : 'Starter allowance';
        return `<tr><th scope="row">${escape(item.name)}<small class="mobile-table-detail">${item.trade} · ${source}</small></th>
          <td>${item.trade}</td><td>${item.unit}</td><td>${php(rate)}<small class="mobile-table-detail">per ${item.unit}</small></td>
          <td>${source}</td>
          <td>${button('Edit<span class="sr-only"> ' + escape(item.name) + '</span>', 'edit-price', item.id, 'text-button')}</td></tr>`;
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
  dialog.innerHTML = `<form id="dialog-form" aria-labelledby="dialog-title"><div class="dialog-head"><h2 id="dialog-title" tabindex="-1">${title}</h2>
    ${button('Close', 'close-dialog', '', 'text-button')}</div><div class="dialog-body">${body}</div>
    <p class="dialog-status" role="status"></p>
    <div class="dialog-actions">${extra}<button class="primary" type="submit">${submitLabel}</button></div></form>`;
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('input, select') || dialog.querySelector('#dialog-title')).focus();
}

function productForm(id) {
  const existing = id ? state.prices[id] : null;
  const family = productFamily(id) ?? 'roof';
  const families = starterPrices.filter(item => Object.hasOwn(productSpecs, item.id));
  const specFields = (type, values = {}) => productSpecs[type].map(spec =>
    numeric(`product-${spec.key}`, spec.label, values[spec.key] ?? spec.value, { ...spec, key: `spec-${spec.key}` })).join('');
  const category = families.find(item => item.id === family);
  modal(existing ? 'Edit product rate' : 'Add product rate',
    (existing ? `<p>${escape(category.name)}</p>` : `<label class="field">Material family<select name="family">${families.map(item =>
      `<option value="${item.id}"${item.id === family ? ' selected' : ''}>${escape(item.name)}</option>`).join('')}</select></label>`) +
    textField('productName', 'Product name or supplier SKU', existing?.name, 96) +
    `<div class="form-grid" id="product-spec-fields">${specFields(family, existing?.specs)}</div>` +
    numeric('product-price', 'Unit rate', existing?.rate ?? '', { key: 'price', unit: 'PHP', step: 0.01 }) +
    `<p id="product-unit">Priced per ${category.unit}.</p>` +
    textField('note', 'Supplier or price note (optional)', existing?.note, 160, false),
    'Save product rate', fields => {
      const type = existing ? family : fields.family;
      if (!fields.productName.trim()) return announce('Enter a product name.');
      const specs = Object.fromEntries(productSpecs[type].map(({ key }) => [key, Number(fields[`spec-${key}`])]));
      const key = id ?? `${type}:${uid()}`;
      if (change(next => {
        if (id && !next.prices[id]) throw new Error('This product is no longer available.');
        next.prices[key] = { name: fields.productName.trim(), specs, rate: Number(fields.price), note: fields.note.trim(), date: date() };
      })) finish('Product rate saved.', 'edit-price', key);
    }, existing ? button('Remove product', 'remove-product', id, 'text-button') : '');
  dialog.querySelector('[name=family]')?.addEventListener('change', event => {
    const type = event.target.value;
    dialog.querySelector('#product-spec-fields').innerHTML = specFields(type);
    dialog.querySelector('#product-unit').textContent = `Priced per ${families.find(item => item.id === type).unit}.`;
  });
}

function supplierImport() {
  modal('Import supplier prices',
    '<p>Choose a CSV or Excel (.xlsx) file with Material, Unit, and Unit rate (PHP) columns. For Excel, put the prices on the first worksheet. Use the template for the Price book names and units.</p>' +
    '<label class="field">Price file<input type="file" required name="supplierFile" accept=".csv,.xlsx"></label>' +
    textField('supplier', 'Supplier or quote reference (optional)', '', 160, false),
    'Preview prices', async ({ supplierFile, supplier }) => {
      const form = dialog.querySelector('form');
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      submit.textContent = 'Reading file…';
      const isCurrent = () => dialog.open && dialog.querySelector('form') === form;
      try {
        const rows = await readSupplierFile(supplierFile);
        if (isCurrent()) supplierPreview(rows, supplier.trim() || supplierFile.name.slice(0, 160));
      } catch (error) {
        if (isCurrent()) {
          announce(error.message || 'The price file could not be read.');
          submit.disabled = false;
          submit.textContent = 'Preview prices';
        }
      }
    }, button('Download CSV template', 'supplier-template', '', 'text-button'));
}

function supplierPreview(rows, source) {
  const preview = analyzeSupplierRows(rows, load().prices);
  const ready = preview.filter(row => !row.issues.length);
  const skipped = preview.length - ready.length;
  const price = rate => rate == null ? '—' : php(rate);
  const table = `<table><thead><tr>${['Row', 'Material', 'Check', 'File unit', 'Book unit', 'Current rate', 'Import rate'].map(column).join('')}</tr></thead>
    <tbody>${preview.map(row => `<tr><td>${row.number}</td><th scope="row">${escape(row.item?.name ?? row.material.slice(0, 160)) || '—'}</th>
      <td>${row.issues.length ? `<strong class="import-issue">${row.issues.join(' · ')}</strong>` : 'Ready'}</td>
      <td>${escape(row.unit.slice(0, 40)) || '—'}</td><td>${row.item?.unit ?? '—'}</td>
      <td>${price(row.current?.rate)}</td><td>${price(row.rate)}</td></tr>`).join('')}</tbody></table>`;
  modal('Preview supplier prices',
    `<div class="import-preview"><div class="notice"><strong>${ready.length} ready · ${skipped} skipped</strong><br>
      ${ready.length ? 'Applying updates the Price book for new estimates. Saved BOQs keep their original rates.' : 'Correct the listed issues and choose the file again.'}</div>
      ${tableRegion('Supplier price preview', table)}</div>`,
    `Apply ${ready.length} ${ready.length === 1 ? 'rate' : 'rates'}`, () => {
      if (!ready.length) return;
      if (change(next => {
        for (const row of ready) {
          const current = priceFor(row.item.id, next.prices);
          if (!current || current.rate !== row.current.rate || current.source !== row.current.source || current.name !== row.current.name) {
            throw new Error('A price changed after this preview. Choose the file again to see the current rates.');
          }
        }
        const importedOn = date();
        for (const row of ready) next.prices[row.item.id] = { ...next.prices[row.item.id], rate: row.rate, note: source, date: importedOn };
      })) finish(`Imported ${ready.length} ${ready.length === 1 ? 'rate' : 'rates'}.`, 'import-prices');
    }, button('Choose another file', 'import-prices', '', 'text-button'));
  if (!ready.length) dialog.querySelector('[type=submit]').disabled = true;
}

function projectFields(project = {}) {
  return textField('name', 'Project name', project.name) + textField('location', 'Location (optional)', project.location, 120, false);
}

function newProject(fields) {
  return { id: uid(), name: fields.name.trim(), location: fields.location.trim(), date: date(), updated: date(), sections: [] };
}

function takeoffSection(name, quote) {
  return { id: uid(), name, inputs: quote.inputs, method: quote.method,
    lines: quote.lines.map(({ quantityBasis, ...line }) => ({ ...line, id: uid() })) };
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

function saveCurrentRevision() {
  const project = selectedProject();
  if (!project.sections.length) return;
  modal('Save BOQ revision',
    `<p>Save a copy of the working BOQ at its current quoted total of <strong>${php(projectCosting(project).quoted)}</strong>.</p>` +
    textField('revisionName', 'Revision name', '', 60) +
    textField('note', 'Reason for this revision (optional)', '', 240, false), 'Save revision', fields => {
      const name = fields.revisionName.trim();
      if (!name) return announce('Enter a revision name.');
      if (saveProject(project.id, item => {
        (item.revisions ??= []).push(createRevision(project, name, fields.note.trim()));
      })) {
        comparisonSelection = null;
        finish('BOQ revision saved.', 'save-revision');
      }
    });
}

function openClientQuote(id) {
  const project = selectedProject();
  const revision = savedRevision(project, id);
  if (!revision) return announce('This saved revision is no longer available.');
  const saved = revision.clientQuote ?? {};
  const copyField = (name, label, required) => `<label class="field">${label}
    <textarea name="${name}" rows="3" maxlength="${quoteLimits[name]}" ${required ? 'required' : ''}>${escape(saved[name])}</textarea></label>`;
  modal('Client quote PDF',
    `<div class="notice"><strong>${escape(revisionLabel(revision, revision.number))} · ${php(projectCosting(revision.estimate).quoted)}</strong><br>
    Quote details are saved with this revision on this device.</div>` +
    textField('clientName', 'Client name', saved.clientName, quoteLimits.clientName) +
    `<div class="form-grid quote-fields">
      ${textField('quoteNumber', 'Quote number', saved.quoteNumber, quoteLimits.quoteNumber)}
      <label class="field">Valid until<input type="date" name="validUntil" required value="${escape(saved.validUntil)}"></label></div>` +
    copyField('scope', 'Scope of work', true) + copyField('exclusions', 'Exclusions (optional)', false),
    'Save details and download PDF', async fields => {
      const details = Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, value.trim()]));
      if (!validQuoteDetails(details)) return announce('Enter a client name, quote number, valid date, and scope of work.');
      const form = dialog.querySelector('form');
      const submit = form.querySelector('[type=submit]');
      if (submit.disabled) return;
      const isCurrent = () => dialog.open && dialog.querySelector('form') === form;
      submit.disabled = true;
      submit.textContent = 'Preparing PDF…';
      try {
        const { blob, filename } = await createClientQuotePdf(revision, details);
        if (!isCurrent()) return;
        if (!change(next => {
          const stored = next.projects.find(item => item.id === project.id)?.revisions?.find(item => item.id === id);
          if (!stored) throw new Error('This saved revision is no longer available.');
          stored.clientQuote = details;
        })) return;
        download(blob, filename, 'application/pdf');
        finish('Client quote PDF downloaded.', 'client-quote', id);
      } catch (error) {
        if (isCurrent()) announce('The quote PDF could not be downloaded. ' + error.message);
      } finally {
        if (isCurrent()) {
          submit.disabled = false;
          submit.textContent = 'Save details and download PDF';
        }
      }
    });
}

function addQuote() {
  if (!quote) return;
  const value = quote;
  const choices = state.projects.map(project => `<option value="${project.id}">${escape(project.name)}</option>`).join('');
  modal(assemblies[tool] ? 'Add assembly to project' : 'Add takeoff to project',
    textField('section', 'Work item name', takeoffTools[tool].name) +
    (choices ? `<label class="field">Save to<select name="project"><option value="">New project</option>${choices}</select></label>` : '') +
    `<div id="new-project-fields">${projectFields()}</div>`, 'Save takeoff', fields => {
      if (!fields.project && !fields.name.trim()) return announce('Enter a project name.');
      const name = fields.section.trim();
      if (!name) return announce('Enter a work item name.');
      const section = takeoffSection(name, value);
      let id = fields.project;
      const saved = id ? saveProject(id, project => project.sections.push(section)) : change(next => {
        const project = newProject(fields);
        project.sections.push(section);
        next.projects.push(project);
        id = project.id;
      });
      if (saved) { dialog.close(); go('projects', id); announce('Takeoff saved to the project.'); }
    });
  dialog.querySelector('[name=project]')?.addEventListener('change', event => {
    const group = dialog.querySelector('#new-project-fields');
    group.hidden = Boolean(event.target.value);
    group.querySelectorAll('input').forEach(input => { input.disabled = group.hidden; });
  });
}

const validAmount = line => line.qty >= 0.0001 && line.qty <= 1e9 && line.rate >= 0 && line.rate <= 1e9 && cents(line) <= 1e12;
function lineForm(section, line) {
  const existing = Boolean(line);
  const catalog = '<label class="field">Use price book (optional)<select name="material">' +
    '<option value="">Enter a custom line</option>' +
    priceCatalog(state.prices).map(item => `<option value="${escape(item.id)}">${escape(item.name)}</option>`).join('') + '</select></label>';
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
    app.querySelector('[data-action="tool"][aria-pressed="true"]').focus({ preventScroll: true });
  },
  reset: () => {
    drafts[tool] = Object.fromEntries(takeoffTools[tool].fields.map(field => [field.key, field.value]));
    render();
    app.querySelector('[data-action="reset"]').focus();
  },
  'add-cut-group': () => {
    const draft = drafts[tool];
    draft.cutRows = (draft.cutRows ?? 1) + 1;
    const [length, count] = cutGroupFields(draft.cutRows);
    draft[length.key] = '';
    draft[count.key] = count.value;
    render();
    document.getElementById('dimension-' + length.key).focus();
  },
  'remove-cut-group': value => {
    const draft = drafts[tool];
    const row = Number(value);
    for (let index = row; index < draft.cutRows; index += 1) {
      const next = cutGroupFields(index + 1);
      cutGroupFields(index).forEach((field, position) => { draft[field.key] = draft[next[position].key]; });
    }
    draft.cutRows -= 1;
    render();
    const [length] = cutGroupFields(Math.min(row, draft.cutRows));
    document.getElementById('dimension-' + length.key).focus();
  },
  add: addQuote,
  'open-project': value => go('projects', value),
  'show-revisions': () => go('projects', currentProject, 'history'),
  'view-revision': value => go('projects', currentProject, value),
  'save-revision': saveCurrentRevision,
  'client-quote': openClientQuote,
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
  remove: value => modal('Remove work item?', '<p>This removes the work item and its lines from the project.</p>', 'Remove work item', () => {
    if (saveProject(currentProject, project => { project.sections = project.sections.filter(item => item.id !== value); })) finish('Work item removed.');
  }),
  'delete-project': () => modal('Delete project?', '<p>This removes the project, its bill of quantities, and any saved revisions from this browser.</p>', 'Delete project', () => {
    if (change(next => { next.projects = next.projects.filter(item => item.id !== currentProject); })) {
      dialog.close(); go('projects'); announce('Project deleted.');
    }
  }),
  'edit-price': value => {
    if (productFamily(value)) return productForm(value);
    const material = starterPrices.find(item => item.id === value);
    const local = state.prices[value];
    modal('Edit unit rate', `<p><strong>${material.name}</strong> · per ${material.unit}</p>` +
      numeric('price', 'Unit rate', local?.rate ?? material.rate, { unit: 'PHP', step: 0.01 }) +
      textField('note', 'Supplier or price note (optional)', local?.note, 160, false), 'Save local rate', fields => {
      if (change(next => { next.prices[value] = { rate: Number(fields.price), note: fields.note.trim(), date: date() }; }))
        finish('Local rate saved.', 'edit-price', value);
    }, local ? button('Use starter rate', 'reset-price', value, 'text-button') : '');
  },
  'add-product': () => productForm(),
  'remove-product': value => modal('Remove product rate?',
    '<p>This removes the product from the Price book and new estimates. Saved BOQs retain their rate and description.</p>',
    'Remove product', () => {
      if (change(next => { delete next.prices[value]; })) finish('Product rate removed.', 'add-product');
    }),
  'import-prices': supplierImport,
  'supplier-template': () => {
    const csvCell = value => '"' + value.replaceAll('"', '""') + '"';
    const rows = [supplierHeaders, ...priceCatalog(state.prices).map(item => [item.family ? item.id : item.name, item.unit, ''])];
    download('\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n'), 'Tantiya-supplier-prices.csv', 'text/csv;charset=utf-8');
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
  pdf: (value, control) => exportProject(value, control, exportPdf, 'PDF'),
  xlsx: (value, control) => exportProject(value, control, exportExcel, 'Excel'),
};

async function exportProject(revisionId, control, run, type) {
  const working = selectedProject();
  const revision = revisionId ? savedRevision(working, revisionId) : null;
  if (revisionId && !revision) return announce('This saved revision is no longer available.');
  const project = revision?.estimate ?? working;
  if (!project || !itemLines(project).length) return;
  control.disabled = true;
  try { await run(project, revision); announce(type + ' BOQ downloaded.'); }
  catch (error) { announce(type + ' export failed. ' + error.message); }
  finally { control.disabled = false; }
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (control) actions[control.dataset.action](control.dataset.value, control);
});

app.addEventListener('input', event => {
  const field = event.target;
  if (field.form?.id !== 'measure-form') return;
  drafts[tool][field.name] = field.value;
  if (['scope', 'tileLayout', 'framingLayout', 'mortarWasteMode', 'routeCount', 'slopeCount'].includes(field.name) || field.name.endsWith('Product')) {
    const inSettings = field.closest('.calculator-settings');
    const settingsOpen = app.querySelector('.calculator-settings')?.open;
    render();
    const replacement = document.getElementById(field.id);
    const settings = app.querySelector('.calculator-settings');
    if (settings && (inSettings || settingsOpen)) settings.open = true;
    replacement?.focus();
    return;
  }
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
    if (!dialog.open) {
      if (!document.activeElement?.matches('input, select')) render();
      else if (page === 'calculator') refreshQuote();
    }
  } catch { announce('The workspace could not be refreshed.'); }
});

render();
