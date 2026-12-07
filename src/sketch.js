import { number } from './estimate.js';

const lightColors = {
  stroke: '#364a6d',
  label: '#182842',
  dimension: '#965600',
  grid: '#8398b8',
  top: '#d5e2f3',
  front: '#a9bfdc',
  side: '#849fc7',
  cut: '#ffcd74',
};

const darkColors = {
  stroke: '#b6c9e9',
  label: '#f0f5ff',
  dimension: '#f4aa28',
  grid: '#7d9bc2',
  top: '#42628b',
  front: '#315078',
  side: '#243e64',
  cut: '#a36517',
};

export function drawSketch(canvas, kind, values, dark, grid) {
  const sketchColors = dark ? darkColors : lightColors;
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  const line = (points, colour = sketchColors.stroke, lineWidth = 2) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = colour;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };
  const face = (points, fill) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = sketchColors.stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  const mark = (value, unit) => Number.isFinite(value) ? number(value, 3) + ' ' + unit : '—';
  const dimension = (a, b, label, offset = [0, -11]) => {
    const tangent = Math.atan2(b[1] - a[1], b[0] - a[0]);
    line([a, b], sketchColors.dimension, 1.3);
    for (const [x, y] of [a, b]) {
      line([[x - 5, y + 5], [x + 5, y - 5]], sketchColors.dimension, 1.6);
    }
    ctx.save();
    ctx.translate((a[0] + b[0]) / 2 + offset[0], (a[1] + b[1]) / 2 + offset[1]);
    ctx.rotate(tangent);
    ctx.fillStyle = sketchColors.label;
    ctx.font = '600 17px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  };
  if (kind === 'tile-grid') {
    if (!grid) return;
    const scale = Math.min(448 / values.length, 145 / values.width) / 1000;
    const spanX = values.length * 1000 * scale;
    const spanY = values.width * 1000 * scale;
    const x = (width - spanX) / 2;
    const y = 25 + (145 - spanY) / 2;
    ctx.fillStyle = sketchColors.top;
    ctx.fillRect(x, y, spanX, spanY);
    ctx.fillStyle = sketchColors.cut;
    const cutWidth = grid.x.partial * scale;
    const cutHeight = grid.y.partial * scale;
    ctx.fillRect(x + spanX - cutWidth, y, cutWidth, spanY);
    ctx.fillRect(x, y + spanY - cutHeight, spanX, cutHeight);

    const joint = values.jointWidth / 2;
    for (let i = 1; grid.x.joints <= 40 && i <= grid.x.joints; i += 1) {
      const position = x + (i * grid.x.pitch - joint) * scale;
      line([[position, y], [position, y + spanY]], sketchColors.stroke, 1);
    }
    for (let i = 1; grid.y.joints <= 40 && i <= grid.y.joints; i += 1) {
      const position = y + (i * grid.y.pitch - joint) * scale;
      line([[x, position], [x + spanX, position]], sketchColors.stroke, 1);
    }
    ctx.strokeStyle = sketchColors.stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, spanX, spanY);
    dimension([x, y + spanY + 13], [x + spanX, y + spanY + 13], mark(values.length, 'm'), [0, 22]);
    dimension([x + spanX + 13, y], [x + spanX + 13, y + spanY], mark(values.width, 'm'), [13, 0]);
  } else if (kind === 'wall' || kind === 'paint') {
    face([[109, 51], [428, 51], [428, 188], [109, 188]], sketchColors.top);
    if (kind === 'wall') {
      for (let y = 78, row = 0; y < 189; y += 27, row += 1) {
        line([[109, y], [428, y]], sketchColors.grid, 1);
        for (let x = 109 + (row % 2 ? 17 : 42); x < 428; x += 53) line([[x, y - 27], [x, y]], sketchColors.grid, 1);
      }
    }
    dimension([109, 211], [428, 211], mark(values.length, 'm'), [0, 22]);
    dimension([456, 51], [456, 188], mark(values.height, 'm'), [12, 0]);
  } else if (kind === 'run') {
    face([[96, 109], [442, 109], [442, 142], [96, 142]], sketchColors.front);
    ctx.beginPath();
    ctx.ellipse(442, 125.5, 10, 16.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = sketchColors.side;
    ctx.fill();
    ctx.stroke();
    dimension([96, 175], [442, 175], mark(values.length ?? values.cutLength, 'm'), [0, 24]);
  } else {
    const a = [225, 72], b = [448, 72], c = [329, 158], d = [106, 158];
    const down = ([x, y]) => [x, y + 20];
    if (kind !== 'ceiling') {
      face([d, c, down(c), down(d)], sketchColors.front);
      face([c, b, down(b), down(c)], sketchColors.side);
    }
    face([a, b, c, d], sketchColors.top);
    for (let i = 1; i < 8; i += 1) {
      const t = i / 8;
      line([[a[0] - 119 * t, a[1] + 86 * t], [b[0] - 119 * t, b[1] + 86 * t]], sketchColors.grid, 1);
      line([[a[0] + 223 * t, a[1]], [d[0] + 223 * t, d[1]]], sketchColors.grid, 1);
    }
    dimension([106, 203], [329, 203], mark(values.length, 'm'), [0, 22]);
    dimension([347, 196], [465, 110], mark(values.width, 'm'), [14, 13]);
    if ('depth' in values) {
      line([[454, 72], [477, 72], [477, 92], [454, 92]], sketchColors.dimension, 1);
      ctx.fillStyle = sketchColors.label;
      ctx.font = '600 15px Consolas, monospace';
      ctx.fillText(mark(values.depth, 'mm'), 484, 87);
    }
  }
}
