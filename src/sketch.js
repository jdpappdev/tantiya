import { number } from './estimate.js';

export function drawSketch(canvas, kind, values) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  const line = (points, colour = '#667351', lineWidth = 2) => {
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
    ctx.strokeStyle = '#667351';
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  const mark = (value, unit) => Number.isFinite(value) ? number(value, 3) + ' ' + unit : '—';
  const dimension = (a, b, label, offset = [0, -11]) => {
    const tangent = Math.atan2(b[1] - a[1], b[0] - a[0]);
    line([a, b], '#64734e', 1.3);
    for (const [x, y] of [a, b]) {
      line([[x - 5, y + 5], [x + 5, y - 5]], '#64734e', 1.6);
    }
    ctx.save();
    ctx.translate((a[0] + b[0]) / 2 + offset[0], (a[1] + b[1]) / 2 + offset[1]);
    ctx.rotate(tangent);
    ctx.fillStyle = '#48563a';
    ctx.font = '600 17px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  };
  if (kind === 'wall') {
    face([[109, 51], [428, 51], [428, 188], [109, 188]], '#d9dfc8');
    for (let y = 78, row = 0; y < 189; y += 27, row += 1) {
      line([[109, y], [428, y]], '#849271', 1);
      for (let x = 109 + (row % 2 ? 17 : 42); x < 428; x += 53) line([[x, y - 27], [x, y]], '#849271', 1);
    }
    dimension([109, 211], [428, 211], mark(values.length, 'm'), [0, 22]);
    dimension([456, 51], [456, 188], mark(values.height, 'm'), [12, 0]);
  } else if (kind === 'run') {
    face([[96, 109], [442, 109], [442, 142], [96, 142]], '#c2cdb1');
    ctx.beginPath();
    ctx.ellipse(442, 125.5, 10, 16.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#aebc97';
    ctx.fill();
    ctx.stroke();
    dimension([96, 175], [442, 175], mark(values.length, 'm'), [0, 24]);
  } else {
    const a = [225, 72], b = [448, 72], c = [329, 158], d = [106, 158];
    const down = ([x, y]) => [x, y + 20];
    face([d, c, down(c), down(d)], '#aebb99');
    face([c, b, down(b), down(c)], '#97a582');
    face([a, b, c, d], '#d9dfc8');
    for (let i = 1; i < 8; i += 1) {
      const t = i / 8;
      line([[a[0] - 119 * t, a[1] + 86 * t], [b[0] - 119 * t, b[1] + 86 * t]], '#b5c29f', 1);
      line([[a[0] + 223 * t, a[1]], [d[0] + 223 * t, d[1]]], '#b5c29f', 1);
    }
    dimension([106, 203], [329, 203], mark(values.length, 'm'), [0, 22]);
    dimension([347, 196], [465, 110], mark(values.width, 'm'), [14, 13]);
    if ('depth' in values) {
      line([[454, 72], [477, 72], [477, 92], [454, 92]], '#64734e', 1);
      ctx.fillStyle = '#48563a';
      ctx.font = '600 15px Consolas, monospace';
      ctx.fillText(mark(values.depth, 'mm'), 484, 87);
    }
  }
}
