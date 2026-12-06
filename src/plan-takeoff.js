import { number } from './estimate.js';
import { measuredAreas, pointDistance, validateOpening, validateTrace } from './plan-geometry.js';
import { openPlanPdf } from './plan-pdf.js';

const control = (label, action, style = 'secondary') => `<button type="button" class="${style}" data-plan="${action}">${label}</button>`;
const modeHelp = {
  scale: 'Mark both ends of a known dimension, then enter its length in metres.',
  wall: 'Mark the wall corners in order, then finish the outline.',
  opening: 'Mark the corners of one opening in order, then finish the outline.',
};
const newMeasurement = () => ({ calibration: null, wall: [], openings: [], points: [], mode: 'scale', known: '', cursor: null });
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

async function drawPdfPage(pdf, pageNumber) {
  const page = await pdf.getPage(pageNumber);
  const size = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(3, 2600 / Math.max(size.width, size.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  canvas.setAttribute('aria-hidden', 'true');
  await page.render({ canvas, viewport, annotationMode: 0 }).promise;
  page.cleanup();
  return { canvas, width: size.width, height: size.height };
}

export function createPlanTakeoff(sendArea, areaRange) {
  const root = document.createElement('div');
  root.className = 'plan-takeoff';
  root.innerHTML = `
    <div class="panel plan-file">
      ${control('Open PDF plan', 'choose-file')}
      <input type="file" aria-label="PDF plan" accept=".pdf,application/pdf" hidden>
      <p class="plan-file-name" role="status"></p>
    </div>
    <p class="notice plan-file-error" role="alert" hidden></p>
    <div class="plan-workspace" hidden>
      <section class="panel plan-viewer" aria-label="Plan viewer">
        <div class="plan-toolbar">
          <div class="actions">${control('Previous page', 'previous')}${control('Next page', 'next')} <span class="plan-page-number"></span></div>
          <div class="actions">${control('Zoom out', 'zoom-out')}${control('Zoom in', 'zoom-in')} <span class="plan-zoom"></span></div>
        </div>
        <div class="plan-scroll">
          <div class="plan-sheet" tabindex="0" role="group" aria-label="Draw on the PDF" aria-describedby="plan-help plan-keyboard">
            <div class="plan-image"></div><svg class="plan-overlay" preserveAspectRatio="none" aria-hidden="true"></svg>
          </div>
        </div>
        <p id="plan-keyboard">Select corners on the page. With the plan focused, use arrow keys and Enter to mark points. Hold Shift for larger steps.</p>
      </section>
      <section class="panel plan-tools" aria-labelledby="plan-measure-title">
        <h2 id="plan-measure-title">Measurements</h2>
        <div class="actions plan-modes">
          ${control('Calibrate scale', 'scale')}${control('Trace wall', 'wall')}${control('Trace opening', 'opening')}
        </div>
        <p id="plan-help" role="status"></p>
        <form class="plan-calibrate">
          <label class="field">Known distance (m)<input type="number" min="0.001" max="100000" step="any" required></label>
          <button type="submit" class="primary">Set scale</button>
        </form>
        <div class="actions plan-drawing-actions">
          ${control('Undo point', 'undo')}${control('Finish trace', 'finish', 'primary')}${control('Cancel drawing', 'cancel')}
        </div>
        <p class="notice plan-trace-error" role="alert" hidden></p>
        <p class="plan-scale-note"></p>
        <dl class="plan-totals">
          <div><dt>Gross wall</dt><dd data-total="gross">—</dd></div>
          <div><dt>Openings</dt><dd data-total="deductions">—</dd></div>
          <div><dt>Net area</dt><dd data-total="net">—</dd></div>
        </dl>
        <div class="actions">${control('Remove last opening', 'remove-opening', 'text-button')}${control('Clear traces', 'clear', 'text-button')}</div>
        <p class="plan-transfer-note">The assembly uses the net area rounded to 0.01 m².</p>
        ${control('Use in Block wall assembly', 'send', 'primary')}
      </section>
    </div>`;

  const select = query => root.querySelector(query);
  const fileInput = select('input[type=file]');
  const stage = select('.plan-sheet');
  const scroll = select('.plan-scroll');
  const overlay = select('.plan-overlay');
  const calibrate = select('.plan-calibrate');
  const knownInput = calibrate.querySelector('input');
  const action = key => select(`[data-plan="${key}"]`);
  const measurements = new Map();
  let session;
  let filename = '';
  let pageNumber = 1;
  let view;
  let zoom = 1;
  let busy = false;
  let drawing;

  function error(message = '', target = 'trace') {
    for (const location of ['file', 'trace']) {
      const feedback = select(`.plan-${location}-error`);
      feedback.hidden = location !== target || !message;
      feedback.textContent = location === target ? message : '';
    }
  }

  function areas() {
    return drawing.wall.length ? measuredAreas(drawing.wall, drawing.openings, drawing.calibration.factor) : null;
  }

  function refresh() {
    fileInput.disabled = busy;
    action('choose-file').disabled = busy;
    select('.plan-workspace').hidden = !view;
    if (!view) return;
    const { mode, calibration, points, wall, openings } = drawing;
    select('.plan-page-number').textContent = 'Page ' + pageNumber + ' of ' + session.pdf.numPages;
    select('.plan-zoom').textContent = Math.round(zoom * 100) + '%';
    stage.style.setProperty('--plan-zoom', zoom * 100 + '%');
    stage.setAttribute('aria-busy', String(busy));
    stage.toggleAttribute('data-drawing', Boolean(mode));
    action('previous').disabled = busy || pageNumber === 1;
    action('next').disabled = busy || pageNumber === session.pdf.numPages;
    action('zoom-out').disabled = busy || zoom <= 0.75;
    action('zoom-in').disabled = busy || zoom >= 3;
    action('scale').disabled = busy;
    action('wall').disabled = busy || !calibration || wall.length > 0;
    action('opening').disabled = busy || !wall.length;
    for (const key of Object.keys(modeHelp)) action(key).setAttribute('aria-pressed', String(mode === key));
    select('.plan-drawing-actions').hidden = !mode;
    action('undo').disabled = busy || !points.length;
    action('finish').hidden = mode !== 'wall' && mode !== 'opening';
    action('finish').disabled = busy || points.length < 3;
    action('cancel').hidden = !mode;
    action('cancel').disabled = busy;
    action('remove-opening').hidden = !openings.length;
    action('remove-opening').disabled = busy || Boolean(mode);
    action('clear').hidden = !wall.length;
    action('clear').disabled = busy || Boolean(mode);
    calibrate.hidden = mode !== 'scale';
    knownInput.disabled = busy;
    calibrate.querySelector('button').disabled = busy || points.length !== 2 || !knownInput.validity.valid;
    const guidance = mode ? modeHelp[mode] + (points.length ? ' ' + points.length + ' marked.' : '')
      : wall.length ? 'Trace any additional openings or send the measured area to the assembly.'
        : calibration ? 'Trace the wall to measure its gross area.' : 'Calibrate this page to begin.';
    select('#plan-help').textContent = busy ? 'Rendering PDF page…' : guidance;
    select('.plan-scale-note').textContent = calibration ? 'Scale set with a ' + number(calibration.known, 4) + ' m reference.' : 'Scale pending for this page.';
    const dimensions = areas();
    const net = dimensions && Number(dimensions.net.toFixed(2));
    for (const key of ['gross', 'deductions', 'net']) select(`[data-total="${key}"]`).textContent =
      dimensions ? number(dimensions[key], 2) + ' m²' : '—';
    const fits = dimensions && net >= areaRange.min && net <= areaRange.max;
    action('send').disabled = busy || Boolean(mode) || !fits;
    select('.plan-transfer-note').textContent = dimensions && !fits
      ? `The assembly accepts net areas from ${areaRange.min} to ${number(areaRange.max)} m².`
      : 'The assembly uses the net area rounded to 0.01 m².';
    paintOverlay();
  }

  function paintOverlay() {
    const pointsText = points => points.map(({ x, y }) => x + ',' + y).join(' ');
    const outline = (points, style, closed = false) => {
      if (!points.length) return '';
      const tag = closed ? 'polygon' : 'polyline';
      return `<${tag} points="${pointsText(points)}" class="${style}" vector-effect="non-scaling-stroke"/>`;
    };
    const markers = points => points.map(({ x, y }) => `<circle cx="${x}" cy="${y}" r="${Math.max(view.width, view.height) / 185}" vector-effect="non-scaling-stroke"/>`).join('');
    const reference = drawing.calibration?.points ?? [];
    const cursor = drawing.cursor;
    overlay.innerHTML = outline(drawing.wall, 'wall-outline', true) +
      drawing.openings.map(points => outline(points, 'opening-outline', true)).join('') +
      outline(reference, 'scale-outline') + markers(reference) +
      outline(drawing.points, 'pending-outline') + markers(drawing.points) +
      (cursor ? `<circle cx="${cursor.x}" cy="${cursor.y}" r="${Math.max(view.width, view.height) / 110}" class="plan-cursor" vector-effect="non-scaling-stroke"/>` : '');
  }

  function showPage(rendered, nextPage) {
    view = rendered;
    pageNumber = nextPage;
    if (!measurements.has(pageNumber)) measurements.set(pageNumber, newMeasurement());
    drawing = measurements.get(pageNumber);
    knownInput.value = drawing.known;
    stage.style.aspectRatio = view.width + ' / ' + view.height;
    overlay.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
    select('.plan-image').replaceChildren(view.canvas);
    scroll.scrollTop = scroll.scrollLeft = 0;
  }

  async function loadFile(file) {
    if (!file || busy) return;
    busy = true;
    error();
    select('.plan-file-name').textContent = 'Opening ' + file.name + '…';
    refresh();
    let next;
    try {
      next = await openPlanPdf(file);
      const rendered = await drawPdfPage(next.pdf, 1);
      if (session) await session.close().catch(() => {});
      session = next;
      filename = file.name;
      measurements.clear();
      zoom = 1;
      showPage(rendered, 1);
    } catch (problem) {
      if (next) await next.close().catch(() => {});
      error('Could not open the plan. ' + (problem.message || 'Choose a readable PDF.'), 'file');
    } finally {
      busy = false;
      select('.plan-file-name').textContent = filename;
      fileInput.value = '';
      refresh();
    }
  }

  async function movePage(amount) {
    const target = pageNumber + amount;
    if (busy || target < 1 || target > session.pdf.numPages) return;
    busy = true;
    error();
    refresh();
    try { showPage(await drawPdfPage(session.pdf, target), target); }
    catch { error('Could not render this page. Choose another page or PDF.', 'file'); }
    finally { busy = false; refresh(); }
  }

  function setMode(mode) {
    drawing.mode = mode;
    drawing.points = [];
    drawing.cursor = null;
    error();
    refresh();
    if (mode) {
      stage.focus({ preventScroll: true });
      scroll.scrollIntoView({ block: 'nearest' });
    }
  }

  function addPoint(point) {
    if (!drawing?.mode || busy) return;
    if (drawing.mode === 'scale' && drawing.points.length >= 2) return;
    if (drawing.points.length >= 250) return error('Finish this outline before adding more corners.');
    if (drawing.points.some(previous => pointDistance(previous, point) < 0.00001)) {
      return error('Mark a different point for each corner.');
    }
    drawing.points.push(point);
    error();
    refresh();
  }

  function finishTrace() {
    try {
      if (drawing.mode === 'wall') {
        validateTrace(drawing.points);
        drawing.wall = drawing.points;
      } else {
        validateOpening(drawing.wall, drawing.openings, drawing.points);
        drawing.openings.push(drawing.points);
      }
      setMode(null);
    } catch (problem) { error(problem.message); }
  }

  const actions = {
    'choose-file': () => fileInput.click(),
    previous: () => movePage(-1),
    next: () => movePage(1),
    'zoom-out': () => { zoom = Math.max(0.75, zoom - 0.25); refresh(); },
    'zoom-in': () => { zoom = Math.min(3, zoom + 0.25); refresh(); },
    scale: () => setMode('scale'),
    wall: () => setMode('wall'),
    opening: () => setMode('opening'),
    undo: () => { drawing.points.pop(); error(); refresh(); },
    finish: finishTrace,
    cancel: () => setMode(null),
    'remove-opening': () => { drawing.openings.pop(); error(); refresh(); },
    clear: () => { drawing.wall = []; drawing.openings = []; error(); refresh(); },
    send: () => {
      const dimensions = areas();
      sendArea({ ...dimensions, area: Number(dimensions.net.toFixed(2)), filename, page: pageNumber,
        reference: drawing.calibration.known, openings: drawing.openings.length });
    },
  };

  root.addEventListener('click', event => {
    const button = event.target.closest('[data-plan]');
    if (button && !button.disabled) actions[button.dataset.plan]();
  });
  fileInput.addEventListener('change', () => loadFile(fileInput.files[0]));
  knownInput.addEventListener('input', () => { drawing.known = knownInput.value; refresh(); });
  calibrate.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    if (busy || drawing.points.length !== 2) return;
    const length = pointDistance(...drawing.points);
    const known = knownInput.valueAsNumber;
    drawing.calibration = { points: drawing.points, known, factor: known / length };
    setMode(null);
    action(drawing.wall.length ? 'opening' : 'wall').focus();
  });
  stage.addEventListener('click', event => {
    if (!drawing?.mode || busy) return;
    const rect = stage.getBoundingClientRect();
    drawing.cursor = null;
    addPoint({
      x: (event.clientX - rect.left) * view.width / rect.width,
      y: (event.clientY - rect.top) * view.height / rect.height,
    });
  });
  stage.addEventListener('keydown', event => {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!drawing?.mode || busy || (!direction && event.key !== 'Enter')) return;
    event.preventDefault();
    drawing.cursor ??= { x: view.width / 2, y: view.height / 2 };
    if (!direction) { addPoint({ ...drawing.cursor }); return; }
    const step = event.shiftKey ? 10 : 1;
    drawing.cursor.x = clamp(drawing.cursor.x + direction[0] * step, 0, view.width);
    drawing.cursor.y = clamp(drawing.cursor.y + direction[1] * step, 0, view.height);
    paintOverlay();
  });
  return root;
}
