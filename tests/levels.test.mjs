import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { grade, measure } from '../docs/levels.js';

function fixture(n = 100) {
  const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10));
  return {
    dates, cats: ['a', 'b', 'c', 'd'],
    cfg: { l1min: 2, l2cats: ['a', 'b', 'c'], gap: 3, split: dates[30], horizons: [20, 60] },
    k: { '0.05': Array(4).fill('0'.repeat(n)), '0.01': Array(4).fill('0'.repeat(n)) },
    close: { WA: Array.from({ length: n }, (_, i) => 100 + i), EW: Array(n).fill(100) }
  };
}
function count(D, key, cat, day, value) {
  const chars = [...D.k[key][cat]];
  chars[day] = value.toString(36);
  D.k[key][cat] = chars.join('');
}
function masks(D, days) {
  const a = D.dates.map((_, i) => Number(days.includes(i)));
  return { lv: [...a], ne: [...a], l1: [...a], l2: [...a], l3: [...a] };
}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

test('grade decodes category-major base36 counts and independent masks; chart takes highest', () => {
  const D = fixture();
  count(D, '0.05', 3, 0, 2); // Only level 1.
  for (let c = 0; c < 3; c++) count(D, '0.05', c, 1, 1); // Only level 2.
  count(D, '0.01', 3, 2, 5); // Only level 3, without right-side confirmation.
  for (let c = 0; c < 3; c++) count(D, '0.05', c, 3, 2);
  count(D, '0.01', 0, 3, 10);
  const before = JSON.stringify(D);
  const L = grade(D);
  assert.deepEqual(L.lv.slice(0, 5), [1, 2, 3, 3, 0]);
  assert.deepEqual(L.l1.slice(0, 5), [1, 0, 0, 1, 0]);
  assert.deepEqual(L.l2.slice(0, 5), [0, 1, 0, 1, 0]);
  assert.deepEqual(L.l3.slice(0, 5), [0, 0, 1, 1, 0]);
  assert.equal(L.extCounts[0][3], 10);
  assert.equal(L.counts[3][0], 2);
  assert.equal(L.ne[3], 10);
  for (const key of ['lv', 'ne', 'l1', 'l2', 'l3']) assert.ok(Array.isArray(L[key]));
  assert.equal(JSON.stringify(D), before);
  assert.equal(grade(D, { x: 0 }).l3[99], 1);
  assert.throws(() => grade(D, { tail: .02 }), /tail|threshold/i);
});

test('grade rejects malformed counters, unknown categories and nonfinite parameters', () => {
  const D = fixture();
  assert.throws(() => grade(D, { x: NaN }), /x/i);
  assert.throws(() => grade(D, { x: -1 }), /x/i);
  D.k['0.05'][0] = '?'.repeat(100);
  assert.throws(() => grade(D), /count|base36/i);
  D.k['0.05'][0] = '0';
  assert.throws(() => grade(D), /length|count/i);
  D.k['0.05'][0] = '0'.repeat(100);
  D.cfg.l2cats = ['unknown'];
  assert.throws(() => grade(D), /categor/i);
});

test('measure merges whole-history episodes before filtering and counts all triggers in range', () => {
  const D = fixture();
  const L = masks(D, [0, 3, 7, 9, 95]);
  const M = measure(D, L, { start: 2, end: 8 });
  assert.equal(M.levels[1].days, 2); // Day 3 belongs to a segment starting before the range.
  assert.equal(M.levels[1].episodes, 1);
  const row = M.levels[1].eps[0];
  assert.deepEqual([row.startIndex, row.endIndex, row.days], [7, 9, 2]);
  assert.equal(row.end, D.dates[9]); // Segment tail is intentionally not clipped.
  near(M.range.years, 6 / 365.25);
  near(M.levels[1].per_year, 365.25 / 6);
  near(M.levels[1].by[20].mean, 128 / 108 - 1); // Entry=8, exit=28, beyond range end.
  assert.equal(M.baseline.by[20].n, 7);
  assert.equal(M.range.days, 7);
});

test('manual path uses next close, excludes entry from MAE, and includes the final close', () => {
  const D = fixture(70);
  D.cfg.gap = 0;
  D.close.WA[1] = 100;
  D.close.WA[2] = 80;
  D.close.WA[3] = 110;
  const M = measure(D, masks(D, [0]), { start: 0, end: 0, horizon: 2 });
  const a = M.levels[1].by[2];
  near(a.mean, .1);
  near(a.median, .1);
  near(a.mae, -.2);
  near(a.worst, -.2);
  assert.equal(a.win, 1);
  assert.equal(a.n, 1);
  assert.equal(M.levels[1].per_year, null);
  assert.deepEqual(M.levels[1].eps[0].by[2], {
    entry: D.dates[1], exit: D.dates[3], ret: 110 / 100 - 1, mae: 80 / 100 - 1, status: 'valid'
  });
  assert.deepEqual(M.horizons, [2, 20, 60]);
});

test('maturity and missing endpoint/path data have distinct denominators', () => {
  const D = fixture();
  D.cfg.gap = 0;
  D.close.WA[1] = 0; // Invalid entry, not an infinite return.
  D.close.WA[5] = null; // Invalid signal-day close.
  D.close.WA[12] = NaN; // Internal missing price only, forward return remains usable.
  const M = measure(D, masks(D, [0, 5, 10, 79, 99]));
  const a = M.levels[3].by[20];
  assert.deepEqual([a.total, a.n, a.pending, a.missing, a.mae_n], [5, 1, 2, 2, 0]);
  assert.equal(a.mae, null);
  assert.equal(a.worst, null);
  assert.equal(a.win, 1);
  assert.deepEqual(a.each, [null, null, 131 / 111 - 1, null, null]);
  assert.deepEqual(a.each_mae, [null, null, null, null, null]);
  assert.equal(M.levels[3].eps[4].by[20].status, 'pending');
});

test('median, strict-positive win rate, split inclusion, and no-return groups', () => {
  const D = fixture();
  D.cfg.gap = 0;
  D.cfg.split = D.dates[3];
  for (const [i, price] of [[1, 100], [2, 120], [4, 100], [5, 80], [7, 100], [8, 100]]) D.close.WA[i] = price;
  const M = measure(D, masks(D, [0, 3, 6]), { horizon: 1 });
  const a = M.levels[1].by[1];
  near(a.mean, 0);
  near(a.median, 0);
  near(a.win, 1 / 3);
  assert.deepEqual([a.early.n, a.late.n], [2, 1]);
  near(a.early.median, 0);
  assert.equal(a.each[2], 0);
  const empty = measure(D, masks(D, []));
  assert.equal(empty.levels[1].by[20].mean, null);
  assert.equal(empty.levels[1].by[20].median, null);
  assert.equal(empty.levels[1].by[20].win, null);
});

test('date range uses UTC calendar duration, inclusive bounds, and no input mutation', () => {
  const D = fixture();
  const L = masks(D, [4, 10]);
  const before = JSON.stringify({ D, L });
  const M = measure(D, L, { start: D.dates[4], end: D.dates[10], target: 'EW', horizon: 20 });
  assert.deepEqual([M.range.start, M.range.end, M.range.days], [4, 10, 7]);
  assert.equal(M.levels[1].by[20].mean, 0);
  assert.equal(M.levels[1].by[20].win, 0);
  assert.equal(JSON.stringify({ D, L }), before);
  assert.equal(measure(D, L, { start: -5, end: 1000 }).range.days, 100);
  assert.throws(() => measure(D, L, { start: 8, end: 2 }), /range/i);
  assert.throws(() => measure(D, L, { start: '2020-02-30' }), /date/i);
  assert.throws(() => measure(D, L, { target: 'unknown' }), /target/i);
  assert.throws(() => measure(D, L, { horizon: 0 }), /horizon/i);
  assert.throws(() => measure(D, { l1: [] }), /mask|length/i);
  D.dates[3] = D.dates[2];
  assert.throws(() => measure(D, L), /date|order/i);
});

test('nontrading date bounds select the next start and previous end without inventing sessions', () => {
  const D = fixture();
  D.dates = D.dates.map((_, i) => new Date(Date.UTC(2020, 0, 1 + i * 2)).toISOString().slice(0, 10));
  D.cfg.split = '2020-02-01';
  const M = measure(D, masks(D, [2]), { start: '2020-01-04', end: '2020-01-08' });
  assert.deepEqual([M.range.startDate, M.range.endDate], ['2020-01-05', '2020-01-07']);
  assert.throws(() => measure(D, masks(D, []), { start: '2030-01-01' }), /range/i);
  assert.throws(() => measure(D, masks(D, []), { end: '2010-01-01' }), /range/i);
});

test('maturity boundary is exact and all invalid critical prices are excluded from return denominators', () => {
  const D = fixture();
  D.cfg.gap = 0;
  const M = measure(D, masks(D, [78, 79]));
  assert.deepEqual([M.levels[1].by[20].n, M.levels[1].by[20].pending], [1, 1]);
  assert.equal(M.levels[1].eps[0].by[20].exit, D.dates[99]);
  assert.equal(M.levels[1].eps[1].by[20].exit, null);
  for (const bad of [null, undefined, NaN, Infinity, -1, 0, '100']) for (const index of [0, 1, 21]) {
    const snapshot = fixture();
    snapshot.close.WA[index] = bad;
    const a = measure(snapshot, masks(snapshot, [0])).levels[1].by[20];
    assert.deepEqual([a.n, a.missing, a.pending], [0, 1, 0]);
    assert.equal(a.mean, null);
    assert.equal(a.mae, null);
    assert.equal(a.win, null);
  }
});

// Standalone integration reference: reads only the new public JSON, never a sibling site's JS.
test('new public dataset agrees with a separate scalar reference across thresholds and windows', async () => {
  const D = JSON.parse(await readFile(new URL('../docs/data/oversold.json', import.meta.url), 'utf8'));
  for (const tail of Object.keys(D.k)) for (const ext of Object.keys(D.k)) for (const x of [0, 2, 5, 8, 10]) {
    const L = grade(D, { tail: +tail, ext: +ext, x });
    for (let i = 0; i < D.dates.length; i++) {
      const c = D.k[tail].map(s => parseInt(s[i], 36));
      const ne = D.k[ext].reduce((sum, s) => sum + parseInt(s[i], 36), 0);
      const l1 = Number(c.some(v => v >= D.cfg.l1min));
      const l2 = Number(D.cfg.l2cats.every(cat => c[D.cats.indexOf(cat)] >= 1));
      const l3 = Number(ne >= x);
      assert.equal(L.lv[i], l3 ? 3 : l2 ? 2 : l1 ? 1 : 0);
      assert.equal(L.ne[i], ne);
    }
  }
  for (const x of [2, 5, 8]) for (const target of Object.keys(D.close)) for (const [start, end] of [[0, D.dates.length - 1], [1000, 3000], [D.dates.length - 260, D.dates.length - 1]]) {
    const L = grade(D, { x });
    const M = measure(D, L, { start, end, target });
    for (const level of [1, 2, 3]) {
      const mask = L[`l${level}`];
      const hits = mask.flatMap((v, i) => v ? [i] : []);
      const heads = hits.filter((i, j) => j === 0 || i - hits[j - 1] > D.cfg.gap).filter(i => i >= start && i <= end);
      assert.equal(M.levels[level].days, mask.slice(start, end + 1).reduce((a, b) => a + b, 0));
      assert.equal(M.levels[level].episodes, heads.length);
      for (const h of [20, 60]) {
        const close = D.close[target];
        const returns = heads.filter(i => i + 1 + h < close.length && [close[i], close[i + 1], close[i + 1 + h]].every(v => Number.isFinite(v) && v > 0)).map(i => close[i + 1 + h] / close[i + 1] - 1);
        const a = M.levels[level].by[h];
        assert.equal(a.n, returns.length);
        if (returns.length) near(a.mean, returns.reduce((sum, v) => sum + v, 0) / returns.length);
      }
    }
  }
});
