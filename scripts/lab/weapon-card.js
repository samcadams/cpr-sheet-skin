/**
 * Fight tab weapon cards (T383): the range strip and the magazine drawn as shots. No Foundry here, so node tests can
 * import it.
 */

/** The eight range bands (metres) every system DV table uses. */
export const BANDS = [[0, 6], [7, 12], [13, 25], [26, 50], [51, 100], [101, 200], [201, 400], [401, 800]];

/** A DV table's results ({ range: [from, to], text }) -> the DV of each band, null where the weapon can't reach. */
export function bandDvs(results) {
  return BANDS.map(([from, to]) => {
    const result = results.find(r => r.range[0] === from && r.range[1] === to);
    const dv = Number.parseInt(result?.text, 10);
    return Number.isFinite(dv) ? dv : null;
  });
}

/**
 * The magazine as shots of `per` rounds, filled from the front: one group per shot, the next shot first. A group
 * with fewer rounds than a shot takes is `part`.
 */
export function magazineShots(loaded, max, per) {
  const size = Math.max(1, per);
  const groups = [];
  for (let start = 0; start < max; start += size) {
    const count = Math.min(size, max - start);
    const full = Math.max(0, Math.min(count, loaded - start));
    groups.push({ full, empty: count - full, next: start === 0 && full === size, part: size > 1 && full > 0 && full < size });
  }
  return { groups, shots: Math.ceil(Math.max(0, Math.min(loaded, max)) / size), part: groups.some(g => g.part) };
}
