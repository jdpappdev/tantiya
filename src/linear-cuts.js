const unitsPerMetre = 1_000_000; // Keep exact fits and blade widths in whole micrometres.
const micrometres = metres => Math.round(metres * unitsPerMetre);
const metres = units => units / unitsPerMetre;

function capacity(remaining, length, blade) {
  const pitch = length + blade;
  // The last piece needs no cut if the remaining stock already matches it exactly.
  return Math.floor(remaining / pitch) + Number(remaining % pitch === length);
}

export function planLinearCuts(stockLength, bladeWidth, requirements) {
  const stock = micrometres(stockLength);
  const blade = Math.round(bladeWidth * 1000);
  const demand = new Map();
  for (const part of requirements) {
    const length = micrometres(part.length);
    if (!capacity(stock, length, blade)) return { blocked: part };
    demand.set(length, (demand.get(length) ?? 0) + part.count);
  }

  let patterns = [];
  for (const [length, count] of [...demand].sort(([a], [b]) => b - a)) {
    let needed = count;
    const updated = [];
    const fill = (pattern, copies, pieces) => {
      if (!copies) return;
      const kerf = pieces * (length + blade) > pattern.remaining ? (pieces - 1) * blade : pieces * blade;
      updated.push({ count: copies, remaining: pattern.remaining - pieces * length - kerf,
        loss: pattern.loss + kerf, cuts: [...pattern.cuts, { length: metres(length), count: pieces }] });
    };

    // Try the tightest existing fit first. Keep identical stock pieces grouped.
    for (const pattern of patterns.sort((a, b) => a.remaining - b.remaining)) {
      const fits = capacity(pattern.remaining, length, blade);
      if (!fits || !needed) {
        updated.push(pattern);
        continue;
      }
      const used = Math.min(needed, fits * pattern.count);
      const full = Math.floor(used / fits);
      const partial = used % fits;
      fill(pattern, full, fits);
      fill(pattern, Number(partial > 0), partial);
      const untouched = pattern.count - full - Number(partial > 0);
      if (untouched) updated.push({ ...pattern, count: untouched });
      needed -= used;
    }

    const blank = { remaining: stock, loss: 0, cuts: [] };
    const fits = capacity(stock, length, blade);
    const partial = needed % fits;
    fill(blank, Math.floor(needed / fits), fits);
    fill(blank, Number(partial > 0), partial);
    patterns = updated;
  }

  return {
    stockLength,
    stockCount: patterns.reduce((sum, piece) => sum + piece.count, 0),
    cutCount: [...demand.values()].reduce((sum, count) => sum + count, 0),
    bladeLoss: metres(patterns.reduce((sum, piece) => sum + piece.loss * piece.count, 0)),
    leftover: metres(patterns.reduce((sum, piece) => sum + piece.remaining * piece.count, 0)),
    patterns: patterns.map(({ count, remaining, loss, cuts }) => ({ count, leftover: metres(remaining), bladeLoss: metres(loss), cuts })),
  };
}
