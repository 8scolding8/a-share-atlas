// Public MS_OVS snapshot only. No network, DOM, clock, state, or external dependencies.
// Date strings label exchange sessions; UTC is used only for calendar-year duration.
// Returns/win rates are fractions, never annualized. Episodes/year uses 365.25 days.
const DAY = 86400000;

function dateValue(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new TypeError('Invalid ISO date');
  const value = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(value) || new Date(value).toISOString().slice(0, 10) !== date) throw new TypeError('Invalid calendar date');
  return value;
}

function datesOf(D) {
  if (!Array.isArray(D?.dates) || !D.dates.length) throw new TypeError('Nonempty dates required');
  for (let i = 0; i < D.dates.length; i++) {
    dateValue(D.dates[i]);
    if (i && D.dates[i] <= D.dates[i - 1]) throw new RangeError('Dates must be unique and ordered');
  }
  return D.dates;
}

function integer(value, name, min = 0) {
  if (!Number.isInteger(value) || value < min) throw new RangeError(`${name} must be an integer >= ${min}`);
  return value;
}

function counters(D, threshold, name, n) {
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1) throw new RangeError(`Invalid ${name} threshold`);
  const rows = D.k?.[String(threshold)];
  if (!Array.isArray(rows) || rows.length !== D.cats.length) throw new RangeError(`Unavailable ${name} threshold`);
  return rows.map(row => {
    if (typeof row !== 'string' || row.length !== n) throw new RangeError('Counter length differs from dates');
    if (!/^[0-9a-z]+$/i.test(row)) throw new TypeError('Invalid base36 count');
    return Array.from(row, char => parseInt(char, 36));
  });
}

/**
 * Category-major counts[categoryIndex][dayIndex], following D.cats verbatim.
 * l1/l2/l3 are separate trigger masks and may overlap. lv is the chart's highest
 * active level; ne is the sum of all categories' extreme-tail counters.
 * Level 3 depends only on ne >= x, without any auxiliary confirmation.
 */
export function grade(D, { tail = .05, ext = .01, x = 5 } = {}) {
  const n = datesOf(D).length;
  if (!Array.isArray(D.cats) || !D.cats.length || new Set(D.cats).size !== D.cats.length) throw new TypeError('Invalid categories');
  integer(x, 'x');
  integer(D.cfg?.l1min, 'l1min', 1);
  if (!Array.isArray(D.cfg.l2cats) || !D.cfg.l2cats.length) throw new TypeError('Level 2 categories required');
  const l2cats = D.cfg.l2cats.map(cat => {
    const index = D.cats.indexOf(cat);
    if (index < 0) throw new RangeError('Unknown level 2 category');
    return index;
  });
  const counts = counters(D, tail, 'tail', n);
  const extCounts = counters(D, ext, 'ext', n);
  const lv = [], ne = [], l1 = [], l2 = [], l3 = [];
  for (let i = 0; i < n; i++) {
    ne.push(extCounts.reduce((sum, row) => sum + row[i], 0));
    l1.push(Number(counts.some(row => row[i] >= D.cfg.l1min)));
    l2.push(Number(l2cats.every(c => counts[c][i] >= 1)));
    l3.push(Number(ne[i] >= x));
    lv.push(l3[i] ? 3 : l2[i] ? 2 : l1[i] ? 1 : 0);
  }
  return { lv, ne, l1, l2, l3, counts, extCounts };
}

function rangeOf(dates, start, end) {
  const n = dates.length;
  const bound = (value, isStart) => {
    if (typeof value === 'number') {
      if (!Number.isInteger(value)) throw new TypeError('Range index must be an integer');
      return Math.max(0, Math.min(n - 1, value));
    }
    dateValue(value);
    if (isStart) {
      const index = dates.findIndex(date => date >= value);
      return index < 0 ? n : index;
    }
    for (let i = n - 1; i >= 0; i--) if (dates[i] <= value) return i;
    return -1;
  };
  start = bound(start, true);
  end = bound(end, false);
  if (start > end || start >= n || end < 0) throw new RangeError('Empty or reversed range');
  return {
    start, end, startDate: dates[start], endDate: dates[end], days: end - start + 1,
    years: (dateValue(dates[end]) - dateValue(dates[start])) / DAY / 365.25
  };
}

const validPrice = value => typeof value === 'number' && Number.isFinite(value) && value > 0;

function pathAt(dates, close, i, h) {
  const entryIndex = i + 1, exitIndex = entryIndex + h;
  const entry = dates[entryIndex] ?? null, exit = dates[exitIndex] ?? null;
  const out = { entry, exit, ret: null, mae: null, status: 'pending' };
  if (exitIndex >= dates.length) return out;
  out.status = 'missing';
  if (![close[i], close[entryIndex], close[exitIndex]].every(validPrice)) return out;
  const ret = close[exitIndex] / close[entryIndex] - 1;
  if (!Number.isFinite(ret)) return out;
  out.ret = ret;
  out.status = 'valid';
  let low = close[entryIndex]; // Including entry caps the adverse excursion at zero.
  for (let j = entryIndex + 1; j <= exitIndex; j++) {
    if (!validPrice(close[j])) return out; // Forward return stays usable, MAE does not.
    low = Math.min(low, close[j]);
  }
  out.mae = Math.min(low / close[entryIndex] - 1, 0);
  return out;
}

function aggregate(paths) {
  const each = paths.map(path => path.ret);
  const each_mae = paths.map(path => path.mae);
  const values = each.filter(value => value !== null);
  const adverse = each_mae.filter(value => value !== null);
  const sorted = [...values].sort((a, b) => a - b), n = values.length;
  const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  return {
    total: paths.length, n, mean: mean(values),
    median: n ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 : null,
    win: n ? values.filter(value => value > 0).length / n : null,
    mae: mean(adverse), mae_n: adverse.length, worst: adverse.length ? Math.min(...adverse) : null,
    pending: paths.filter(path => path.status === 'pending').length,
    missing: paths.filter(path => path.status === 'missing').length,
    each, each_mae
  };
}

function withSplit(paths, indices, dates, split) {
  return {
    ...aggregate(paths),
    early: aggregate(paths.filter((_, j) => dates[indices[j]] <= split)),
    late: aggregate(paths.filter((_, j) => dates[indices[j]] > split))
  };
}

function segments(mask, gap) {
  const out = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const last = out[out.length - 1];
    if (last && i - last.endIndex <= gap) {
      last.endIndex = i;
      last.days++;
    } else out.push({ startIndex: i, endIndex: i, days: 1 });
  }
  return out;
}

/**
 * Historical descriptive statistics, not a right-side-confirmed trading rule.
 * A segment merges successive trigger indices whose difference <= cfg.gap,
 * over ALL history, then retains only segment heads in the inclusive range.
 * Segment tails and completed forward paths may extend beyond range.end.
 * day counts use each independent mask, not lv === level. Segment days count
 * triggered sessions, not calendar span. No-return groups expose null metrics.
 *
 * by[h]: total = n + pending + missing; win uses n; mae uses mae_n, which can
 * be smaller than n when an interior price is missing. pending means insufficient
 * future sessions in the entire snapshot, missing means an invalid signal/entry/
 * exit close after maturity. Entry is head+1; exit is head+1+h. MAE uses closes
 * from head+2 through head+1+h, capped at zero. Both date and numeric bounds
 * are supported; non-session bounds round inward, numeric bounds clamp.
 */
export function measure(D, levels, { start = 0, end = D.dates.length - 1, target = 'WA', horizon = 20 } = {}) {
  const dates = datesOf(D), n = dates.length;
  integer(horizon, 'horizon', 1);
  integer(D.cfg?.gap, 'gap');
  dateValue(D.cfg.split);
  const close = D.close?.[target];
  if (!Array.isArray(close) || close.length !== n) throw new RangeError('Invalid target or target close length');
  for (const level of [1, 2, 3]) {
    const mask = levels?.[`l${level}`];
    if ((!Array.isArray(mask) && !ArrayBuffer.isView(mask)) || mask.length !== n || !Array.from(mask).every(v => v === 0 || v === 1)) throw new TypeError('Invalid level mask length or value');
  }
  const range = rangeOf(dates, start, end), split = D.cfg.split;
  const horizons = [...new Set([20, 60, horizon])].sort((a, b) => a - b);
  const allPaths = Object.fromEntries(horizons.map(h => [h, dates.map((_, i) => pathAt(dates, close, i, h))]));
  const indices = Array.from({ length: range.days }, (_, j) => range.start + j);
  const baseline = { days: range.days, by: {} };
  for (const h of horizons) baseline.by[h] = withSplit(indices.map(i => allPaths[h][i]), indices, dates, split);
  const summaries = {};
  for (const level of [1, 2, 3]) {
    const mask = levels[`l${level}`];
    const eps = segments(mask, D.cfg.gap).filter(e => e.startIndex >= range.start && e.startIndex <= range.end).map(e => ({
      ...e, start: dates[e.startIndex], end: dates[e.endIndex],
      by: Object.fromEntries(horizons.map(h => [h, { ...allPaths[h][e.startIndex] }]))
    }));
    const heads = eps.map(e => e.startIndex), by = {};
    for (const h of horizons) by[h] = withSplit(heads.map(i => allPaths[h][i]), heads, dates, split);
    summaries[level] = {
      days: indices.reduce((sum, i) => sum + mask[i], 0), episodes: eps.length,
      per_year: range.years > 0 ? eps.length / range.years : null, by, eps
    };
  }
  return { target, horizon, horizons, split, range, levels: summaries, baseline };
}
