import { number } from './estimate.js';

const plane = [[196, 52], [459, 52], [356, 153], [93, 153]];
const roofPlane = [[181, 39], [452, 39], [368, 166], [97, 166]];
const mix = ([x, y], [endX, endY], t) => [x + (endX - x) * t, y + (endY - y) * t];
const point = ([a, b, c, d], u, v) => mix(mix(a, b, u), mix(d, c, u), v);
const strip = (surface, u, v, right, bottom) => [
  point(surface, u, v), point(surface, right, v), point(surface, right, bottom), point(surface, u, bottom),
];
const mark = (value, unit) => Number.isFinite(value) ? `${number(value, 3)} ${unit}` : '—';

const colors = {
  light: { edge: '#36485b', label: '#182842', backdrop: '#f1f5fb', dimension: '#965600', tile: '#dce7ec', cut: '#ffcd74' },
  dark: { edge: '#b3c5d9', label: '#f0f5ff', backdrop: '#1f304b', dimension: '#f4aa28', tile: '#577384', cut: '#a36517' },
};

export function drawSketch(canvas, kind, values, dark, grid) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const ink = dark ? colors.dark : colors.light;
  const labelSize = canvas.clientWidth < 340 ? 22 : 20;
  ctx.clearRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const path = (points, closed = false) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (closed) ctx.closePath();
  };
  const line = (points, color = ink.edge, weight = 1.5) => {
    path(points);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  const face = (points, fill, outline = ink.edge) => {
    path(points, true);
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  };
  const gradient = (top, bottom, stops) => {
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    for (const [offset, color] of stops) fill.addColorStop(offset, color);
    return fill;
  };
  const oval = (x, y, rx, ry, fill, outline) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  };
  const shadow = (x, y, rx) => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, rx);
    fill.addColorStop(0, dark ? '#0712239c' : '#34486335');
    fill.addColorStop(1, '#0000');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.13);
    ctx.translate(-x, -y);
    oval(x, y, rx, rx, fill);
    ctx.restore();
  };
  const label = (text, x, y, angle = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `700 ${labelSize}px Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = ink.backdrop;
    ctx.lineWidth = 6;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = ink.label;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const dimension = (a, b, text, [dx, dy]) => {
    line([a, b], ink.dimension);
    for (const [x, y] of [a, b]) line([[x - 5, y + 5], [x + 5, y - 5]], ink.dimension);
    label(text, (a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy, Math.atan2(b[1] - a[1], b[0] - a[0]));
  };
  const planeDimensions = (surface, offset) => {
    const [, b, c, d] = surface;
    dimension([d[0], 204], [c[0], 204], mark(values.length, 'm'), [0, 18]);
    dimension([c[0] + 19, c[1] + offset], [b[0] + 19, b[1] + offset], mark(values.width, 'm'), [14, 12]);
  };

  function speckle(surface, count) {
    // Stable placement keeps the aggregate still when a dimension or the theme changes.
    for (let i = 1; i <= count; i += 1) {
      const u = ((i * 1337) % 997) / 997;
      const v = ((i * 2579) % 991) / 991;
      const [x, y] = point(surface, 0.014 + u * 0.972, 0.027 + v * 0.946);
      const size = 0.6 + ((i * 13) % 11) / 10;
      oval(x, y, size, size * 0.62, i % 3 ? '#2b303346' : '#ffffff7a');
    }
  }

  function drawConcrete() {
    const [, b, c, d] = plane;
    const depth = Number.isFinite(values.depth) ? values.depth : 125;
    const thickness = Math.max(8, Math.min(42, depth / 5));
    const drop = ([x, y]) => [x, y + thickness];
    const front = [d, c, drop(c), drop(d)];
    const side = [c, b, drop(b), drop(c)];
    shadow(258, 155 + thickness, 167);
    face(front, gradient(153, 153 + thickness, [[0, '#96918c'], [1, '#77736f']]));
    face(side, gradient(52, 153 + thickness, [[0, '#8a8580'], [1, '#666560']]));
    face(plane, gradient(52, 153, [[0, '#dad7cc'], [1, '#bdb8ad']]));
    speckle(plane, 410);
    speckle(front, 145);
    speckle(side, 80);
    line([[95, 153], [354, 153]], '#f5f0e6c4');
    line([[467, 52], [484, 52], [484, 52 + thickness], [467, 52 + thickness]], ink.dimension);
    label(mark(values.depth, 'mm'), 477, 28);
    planeDimensions(plane, thickness + 10);
  }

  function drawPanel(ceiling) {
    const fiberCement = ceiling && values.board === 'ceilingFiberCement';
    const [, b, c, d] = plane;
    const thickness = ceiling ? 8 : 13;
    const drop = ([x, y]) => [x, y + thickness];
    const tones = fiberCement ? ['#b7bec1', '#a8b0b3', '#c2c8cb'] : ceiling
      ? ['#eeeae0', '#e4e0d7', '#f4f0e7'] : ['#d6e1e3', '#cad9dc', '#e2eaeb'];
    shadow(254, 171, 167);
    face([d, c, drop(c), drop(d)], ceiling ? '#a79d8c' : '#9a8b7b');
    face([c, b, drop(b), drop(c)], ceiling ? '#817967' : '#756b64');
    face(plane, '#878b8c');
    const rows = ceiling ? 3 : 4;
    const columns = ceiling ? 3 : 6;
    for (let row = 0; row < rows; row += 1) {
      const cuts = ceiling && row % 2 ? [0, 1 / 6, 1 / 2, 5 / 6, 1] :
        Array.from({ length: columns + 1 }, (_, i) => i / columns);
      for (let col = 0; col < cuts.length - 1; col += 1) {
        const panel = strip(plane, cuts[col] + 0.003, row / rows + 0.006, cuts[col + 1] - 0.003, (row + 1) / rows - 0.006);
        face(panel, tones[(row * 2 + col) % tones.length], null);
        if (fiberCement) speckle(panel, 15);
        line([mix(panel[0], panel[1], 0.06), mix(panel[0], panel[1], 0.94)], '#fff9', 1);
      }
    }
    planeDimensions(plane, 25);
  }

  function drawRoof() {
    const [, b, c, d] = roofPlane;
    shadow(256, 179, 172);
    face([d, c, [c[0], c[1] + 6], [d[0], d[1] + 6]], '#657889');
    face(roofPlane, gradient(39, 166, [[0, '#9aaebc'], [0.45, '#d6e5eb'], [1, '#91a7b6']]));
    for (let rib = 1; rib <= 10; rib += 1) {
      const u = rib / 11 - 0.021;
      const profile = strip(roofPlane, u, 0, u + 0.043, 1);
      face(profile, '#465b6a', null);
      face(strip(roofPlane, u + 0.006, 0, u + 0.026, 1), '#dbe7ed', null);
      line([point(roofPlane, u + 0.008, 0), point(roofPlane, u + 0.008, 1)], '#f4f8fa', 1.1);
      line([point(roofPlane, u + 0.04, 0), point(roofPlane, u + 0.04, 1)], '#354c5a', 1.3);
    }
    planeDimensions(roofPlane, 18);
  }

  function drawWall(painted) {
    const x = 95, y = 49, right = 438, bottom = 179;
    const depth = painted ? 12 : 37;
    const rise = painted ? 9 : 20;
    const front = [[x, y], [right, y], [right, bottom], [x, bottom]];
    const topFace = [[x + depth, y - rise], [right + depth, y - rise], [right, y], [x, y]];
    shadow(278, 183, 187);
    face([[right, y], [right + depth, y - rise], [right + depth, bottom - rise], [right, bottom]], painted ? '#66796f' : '#777773');
    face(topFace, painted ? '#d3d9cb' : '#a3a19a');
    face(front, painted ? '#e0e4d7' : '#c6c2b9');
    if (painted) {
      ctx.fillStyle = gradient(49, 179, [[0, '#738c7b'], [1, '#9eb0a1']]);
      ctx.fillRect(x + 1, y + 1, 239, bottom - y - 2);
      ctx.fillStyle = '#f0f4e32d';
      ctx.fillRect(x + 1, y + 2, 238, 9);
      face([[292, 82], [350, 82], [350, 99], [292, 99]], '#a8b9a9');
      oval(350, 90.5, 4, 8.5, '#617b6c', ink.edge);
      line([[354, 90], [365, 90], [365, 110], [337, 110], [337, 131]], '#52606b', 4);
      line([[337, 129], [337, 151]], '#875e38', 9);
    } else {
      for (let row = 0; row < 5; row += 1) {
        const boundaries = row % 2 ? [0, 0.14, 0.38, 0.62, 0.86, 1] : [0, 0.25, 0.5, 0.75, 1];
        for (let index = 0; index < boundaries.length - 1; index += 1) {
          const block = strip(front, boundaries[index] + 0.003, row / 5 + 0.008, boundaries[index + 1] - 0.003, (row + 1) / 5 - 0.008);
          face(block, ['#96958f', '#aaa9a3', '#a2a09a'][(index + row * 2) % 3], null);
          speckle(block, 14);
        }
      }
      for (let index = 0; index < 4; index += 1) {
        const u = index / 4;
        if (index) line([point(topFace, u, 0), point(topFace, u, 1)], '#d6d2ca', 1);
        for (const offset of [0.025, 0.103, 0.18]) {
          face(strip(topFace, u + offset, 0.22, u + offset + 0.052, 0.76), '#454b4c', '#777873');
        }
      }
    }
    dimension([x, 203], [right, 203], mark(values.length, 'm'), [0, 18]);
    dimension([493, y], [493, bottom], mark(values.height, 'm'), [16, 0]);
  }

  function drawRun(material) {
    const wire = material === 'wire';
    const steel = material === 'rebar';
    const start = 90, end = wire ? 397 : 443, center = 118;
    const radius = steel ? 18 : wire ? 22 : 34;
    const top = center - radius, bottom = center + radius;
    const ramp = steel ? ['#4c575f', '#c9d0d3', '#505d64'] : wire
      ? ['#173453', '#467fb6', '#132c49'] : ['#9ca5a8', '#eef2ed', '#98a4a8'];
    shadow(274, bottom + 11, 189);
    face([[start, top], [end, top], [end, bottom], [start, bottom]],
      gradient(top, bottom, [[0, ramp[0]], [0.34, ramp[1]], [1, ramp[2]]]));
    line([[start + 5, top + radius * 0.48], [end, top + radius * 0.48]], '#fff8', 1.5);
    oval(end, center, radius * 0.42, radius, steel ? '#8d999e' : wire ? '#183b60' : '#c3cac8', ink.edge);
    if (steel) {
      for (let x = start + 7; x < end - 8; x += 15) {
        line([[x + 4, top + 3], [x, center], [x - 5, bottom - 3]], '#414b51', 4);
        line([[x + 6, top + 3], [x + 2, center], [x - 3, bottom - 3]], '#c2cbce', 1.7);
      }
      dimension([478, top], [478, bottom], mark(values.diameter, 'mm'), [31, 0]);
    } else if (wire) {
      for (let i = 0; i < 5; i += 1) {
        const y = center - 7 + i * 3.5;
        line([[end + 1, y], [477 - i * 2, y]], i % 2 ? '#a75b38' : '#db9968', 3);
      }
      oval(477, center - 7, 2, 2, '#e5ab75');
    } else {
      oval(end, center, radius * 0.29, radius * 0.74, gradient(top, bottom, [[0, '#303c46'], [1, '#60707a']]), '#738289');
    }
    dimension([start, 185], [wire ? 475 : end, 185], mark(values.length, 'm'), [0, 18]);
  }

  function drawTileGrid() {
    if (!grid) return;
    const scale = Math.min(448 / values.length, 145 / values.width) / 1000;
    const spanX = values.length * 1000 * scale;
    const spanY = values.width * 1000 * scale;
    const x = (width - spanX) / 2;
    const y = 25 + (145 - spanY) / 2;
    ctx.fillStyle = ink.tile;
    ctx.fillRect(x, y, spanX, spanY);
    ctx.fillStyle = ink.cut;
    const cutWidth = grid.x.partial * scale;
    const cutHeight = grid.y.partial * scale;
    ctx.fillRect(x + spanX - cutWidth, y, cutWidth, spanY);
    ctx.fillRect(x, y + spanY - cutHeight, spanX, cutHeight);

    const joint = values.jointWidth / 2;
    for (let i = 1; grid.x.joints <= 40 && i <= grid.x.joints; i += 1) {
      const position = x + (i * grid.x.pitch - joint) * scale;
      line([[position, y], [position, y + spanY]], ink.edge, 1.3);
    }
    for (let i = 1; grid.y.joints <= 40 && i <= grid.y.joints; i += 1) {
      const position = y + (i * grid.y.pitch - joint) * scale;
      line([[x, position], [x + spanX, position]], ink.edge, 1.3);
    }
    ctx.strokeStyle = ink.edge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, spanX, spanY);
    dimension([x, y + spanY + 13], [x + spanX, y + spanY + 13], mark(values.length, 'm'), [0, 19]);
    dimension([x + spanX + 13, y], [x + spanX + 13, y + spanY], mark(values.width, 'm'), [19, 0]);
  }

  switch (kind) {
    case 'slab': drawConcrete(); break;
    case 'wall': drawWall(false); break;
    case 'paint': drawWall(true); break;
    case 'tile': drawPanel(false); break;
    case 'ceiling': drawPanel(true); break;
    case 'roof': drawRoof(); break;
    case 'rebar':
    case 'wire':
    case 'pipe': drawRun(kind); break;
    case 'tile-grid': drawTileGrid(); break;
  }
}
