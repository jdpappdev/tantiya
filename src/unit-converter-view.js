import { convertUnits, readConversionAmount, unitCategories } from './unit-converter.js';

const drafts = Object.fromEntries(Object.entries(unitCategories).map(([id, { pairs: [[from, to]] }]) => [
  id, { amount: '1', from, to },
]));
let category = 'length';

const numberFormat = new Intl.NumberFormat('en-PH', { maximumSignificantDigits: 12 });
const compactNumber = value => String(Number(value.toPrecision(12)));
const format = value => value !== 0 && (Math.abs(value) < 1e-6 || Math.abs(value) >= 1e12)
  ? Number(value.toPrecision(12)).toExponential()
  : numberFormat.format(Number(compactNumber(value)));

export function converterHtml() {
  const categories = Object.entries(unitCategories).map(([id, { label }]) =>
    `<button type="button" data-category="${id}" aria-pressed="false">${label}</button>`).join('');
  return `<section class="panel converter" id="unit-converter" aria-label="Unit conversion">
    <div class="converter-categories" role="group" aria-label="Measurement type">${categories}</div>
    <div class="converter-grid">
      <div class="converter-inputs">
        <label class="field converter-amount" for="conversion-amount"><span>Value</span>
          <input id="conversion-amount" type="text" autocomplete="off" spellcheck="false" maxlength="80"
            aria-describedby="conversion-hint conversion-feedback">
        </label>
        <p class="input-hint" id="conversion-hint"></p>
        <p class="input-feedback" id="conversion-feedback" hidden></p>
        <div class="converter-units">
          <label class="field" for="conversion-from"><span id="conversion-from-label">From</span>
            <select id="conversion-from" aria-labelledby="conversion-from-label"></select></label>
          <label class="field" for="conversion-to"><span id="conversion-to-label">To</span>
            <select id="conversion-to" aria-labelledby="conversion-to-label"></select></label>
          <button class="secondary converter-swap" type="button" data-swap>Swap units</button>
        </div>
      </div>
      <div class="converter-result">
        <h2 id="conversion-result-title">Result</h2>
        <output for="conversion-amount conversion-from conversion-to" aria-labelledby="conversion-result-title" aria-atomic="true">
          <strong id="conversion-number"></strong><span id="conversion-unit"></span>
        </output>
        <p id="conversion-reference"></p>
        <div class="converter-copy"><button class="primary" type="button" data-copy>Copy number</button>
          <span role="status" data-copy-status></span></div>
      </div>
    </div>
    <div class="converter-pairs" role="group" aria-label="Common conversions"><span>Common conversions</span><div data-pairs></div></div>
  </section>`;
}

export function activateConverter(panel) {
  const amount = panel.querySelector('#conversion-amount');
  const from = panel.querySelector('#conversion-from');
  const to = panel.querySelector('#conversion-to');
  const hint = panel.querySelector('#conversion-hint');
  const feedback = panel.querySelector('#conversion-feedback');
  const resultNumber = panel.querySelector('#conversion-number');
  const resultUnit = panel.querySelector('#conversion-unit');
  const reference = panel.querySelector('#conversion-reference');
  const pairs = panel.querySelector('[data-pairs]');
  const copy = panel.querySelector('[data-copy]');
  const copyStatus = panel.querySelector('[data-copy-status]');
  let result;

  function refresh() {
    const draft = drafts[category];
    const { from: source, to: target } = draft;
    const fractions = source === 'ft' || source === 'in';
    amount.inputMode = fractions ? 'text' : 'decimal';
    hint.textContent = source === 'ft' ? 'Enter a number or a tape reading like 5 ft 8 1/2 in.'
      : source === 'in' ? 'Enter a decimal or fraction like 3/8.' : '';
    hint.hidden = !fractions;
    const value = readConversionAmount(draft.amount, source);
    result = convertUnits(value, category, source, target);
    const blank = !draft.amount.trim();
    const invalid = !blank && !Number.isFinite(result);
    feedback.textContent = '';
    if (invalid) {
      feedback.textContent = Number.isFinite(value) ? 'This result is outside the supported number range.' : 'Enter a valid value in the selected unit.';
    }
    feedback.hidden = !invalid;
    amount.setAttribute('aria-invalid', String(invalid));
    resultNumber.textContent = Number.isFinite(result) ? format(result) : '—';
    resultUnit.textContent = Number.isFinite(result) ? target : '';
    copy.disabled = !Number.isFinite(result);
    copyStatus.textContent = '';
    const example = category === 'temperature' ? 0 : 1;
    reference.textContent = `${example} ${source} = ${format(convertUnits(example, category, source, target))} ${target}`;
    for (const [index, button] of [...pairs.children].entries()) {
      const [pairFrom, pairTo] = unitCategories[category].pairs[index];
      button.setAttribute('aria-pressed', String(source === pairFrom && target === pairTo));
    }
  }

  function selectUnits(source, target) {
    Object.assign(drafts[category], { from: source, to: target });
    from.value = source;
    to.value = target;
    refresh();
  }

  function selectCategory(id) {
    category = id;
    for (const button of panel.querySelectorAll('[data-category]')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    }
    const options = Object.entries(unitCategories[id].units);
    for (const select of [from, to]) {
      select.replaceChildren(...options.map(([unit, [name]]) => new Option(`${unit} · ${name}`, unit)));
    }
    pairs.innerHTML = unitCategories[id].pairs.map(([source, target], index) =>
      `<button type="button" data-pair="${index}" aria-pressed="false">${source} to ${target}</button>`).join('');
    const draft = drafts[id];
    amount.value = draft.amount;
    selectUnits(draft.from, draft.to);
  }

  amount.addEventListener('input', () => {
    drafts[category].amount = amount.value;
    refresh();
  });
  for (const select of [from, to]) {
    select.addEventListener('change', () => selectUnits(from.value, to.value));
  }
  panel.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.category) selectCategory(button.dataset.category);
    if (button.hasAttribute('data-pair')) selectUnits(...unitCategories[category].pairs[button.dataset.pair]);
    if (button.hasAttribute('data-swap')) {
      if (Number.isFinite(result)) {
        amount.value = String(Number(result.toPrecision(15)));
        drafts[category].amount = amount.value;
      }
      selectUnits(to.value, from.value);
    }
    if (button === copy && Number.isFinite(result)) {
      try {
        await navigator.clipboard.writeText(compactNumber(result));
        copyStatus.textContent = 'Copied';
      } catch {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(resultNumber);
        selection.removeAllRanges();
        selection.addRange(range);
        copyStatus.textContent = 'Copy the selected number manually.';
      }
    }
  });
  selectCategory(category);
}
