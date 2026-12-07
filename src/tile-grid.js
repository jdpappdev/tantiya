const tolerance = 1e-7; // Millimetres. Keep exact module fits from creating sliver cuts.
const floorFit = (span, piece) => Math.floor((span + tolerance) / piece);

function gridAxis(span, tile, joint) {
  const pitch = tile + joint;
  const full = floorFit(span + joint, pitch);
  const cut = span - full * pitch;
  // A remainder no wider than a joint stays at the perimeter.
  const partial = cut > tolerance ? cut : 0;
  return { tile, pitch, full, partial, joints: Math.max(0, full + Number(partial > 0) - 1) };
}

export function straightTileGrid({ length, width, tileLength, tileWidth, jointWidth, bladeWidth }) {
  const x = gridAxis(length * 1000, tileLength, jointWidth);
  const y = gridAxis(width * 1000, tileWidth, jointWidth);
  const fullTiles = x.full * y.full;
  const cuts = [];
  const offcuts = [];
  let tilesToCut = 0;

  function addOffcut(length, width, count = 1) {
    if (count === 0 || length <= tolerance || width <= tolerance) return;
    const existing = offcuts.find(piece => Math.abs(piece.length - length) <= tolerance &&
      Math.abs(piece.width - width) <= tolerance);
    if (existing) existing.count += count;
    else offcuts.push({ length, width, count });
  }

  function cutStrips(acrossLength, count, size) {
    if (!count || !size) return;
    const stock = acrossLength ? tileLength : tileWidth;
    const capacity = floorFit(stock + bladeWidth, size + bladeWidth);
    const batches = Math.floor(count / capacity);
    const tail = count % capacity;
    tilesToCut += batches + Number(tail > 0);
    cuts.push({ length: acrossLength ? size : tileLength, width: acrossLength ? tileWidth : size, count });
    for (const [strips, tiles] of [[capacity, batches], [tail, Number(tail > 0)]]) {
      const remaining = stock - strips * (size + bladeWidth);
      addOffcut(acrossLength ? remaining : tileLength, acrossLength ? tileWidth : remaining, tiles);
    }
  }

  cutStrips(true, y.full, x.partial);
  cutStrips(false, x.full, y.partial);
  if (x.partial && y.partial) {
    const corner = { length: x.partial, width: y.partial, count: 1 };
    cuts.push(corner);
    // Keep the tile orientation. Take the corner from the smallest matching offcut.
    const stock = offcuts.filter(piece => piece.length + tolerance >= corner.length &&
      piece.width + tolerance >= corner.width).sort((a, b) => a.length * a.width - b.length * b.width)[0];
    if (stock) stock.count -= 1;
    else tilesToCut += 1;
    const cutLength = stock?.length ?? tileLength;
    const cutWidth = stock?.width ?? tileWidth;
    addOffcut(cutLength - corner.length - bladeWidth, cutWidth);
    addOffcut(corner.length, cutWidth - corner.width - bladeWidth);
  }

  const cutPieces = cuts.reduce((sum, cut) => sum + cut.count, 0);
  const tileSpanX = x.full * tileLength + x.partial;
  const tileSpanY = y.full * tileWidth + y.partial;
  const jointSpanX = x.joints * jointWidth;
  const jointSpanY = y.joints * jointWidth;
  const jointArea = (jointSpanX * (tileSpanY + jointSpanY) + tileSpanX * jointSpanY) / 1e6;
  return { x, y, fullTiles, cuts, cutPieces, tilesToCut, reusedCuts: cutPieces - tilesToCut,
    offcuts: offcuts.filter(piece => piece.count > 0), jointArea };
}
