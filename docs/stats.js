"use strict";
/* points: [[dayNumber, value], ...] sorted by day. */
const Stats = (() => {
  const DAY = 864e5, day = iso => Date.parse(iso + "T00:00Z") / DAY, iso = d => new Date(d * DAY).toISOString().slice(0, 10);

  function quantile(sorted, q) {
    const i = (sorted.length - 1) * q, lo = Math.floor(i);
    return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
  }
  function summary(p) {
    if (!p.length) return null;
    const v = p.map(x => x[1]), s = [...v].sort((a, b) => a - b), n = v.length, sum = v.reduce((a, b) => a + b, 0), mean = sum / n;
    const at = val => p.find(x => x[1] === val)[0];
    const mx = p.reduce((a, x) => a + x[0], 0) / n;
    const sxx = p.reduce((a, x) => a + (x[0] - mx) ** 2, 0), sxy = p.reduce((a, x) => a + (x[0] - mx) * (x[1] - mean), 0);
    return {
      n, sum, mean, median: quantile(s, .5), p10: quantile(s, .1), p90: quantile(s, .9),
      min: s[0], minAt: at(s[0]), max: s[n - 1], maxAt: at(s[n - 1]),
      sd: n > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null,
      slope: n > 2 && sxx ? sxy / sxx : null, first: p[0][0], last: p[n - 1][0], latest: v[n - 1],
      wet: v.filter(x => x > 0).length,
    };
  }
  function ticks(lo, hi, n = 5) {
    if (lo === hi) { const d = Math.abs(lo) * .1 || 1; lo -= d; hi += d; }
    const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw * .999) * mag;
    const out = [];
    for (let i = Math.floor(lo / step + 1e-9); i <= Math.ceil(hi / step - 1e-9); i++) out.push(+(i * step).toPrecision(12));
    return out;
  }
  function histogram(p) {
    const v = p.map(x => x[1]), lo = Math.min(...v.slice(0, 1)), min = v.reduce((a, b) => Math.min(a, b), lo), max = v.reduce((a, b) => Math.max(a, b), lo);
    if (min === max) return [{ lo: min, hi: max, n: v.length }];
    const t = ticks(min, max, Math.min(12, Math.max(5, Math.ceil(Math.sqrt(v.length)))));
    const bins = t.slice(1).map((hi, i) => ({ lo: t[i], hi, n: 0 }));
    for (const x of v) { let i = bins.findIndex(b => x < b.hi); bins[i < 0 ? bins.length - 1 : i].n++; }
    return bins;
  }
  /* Percent of readings that are at or above each value (Weibull plotting position). */
  const exceedance = p => p.map(x => x[1]).sort((a, b) => b - a).map((v, i, a) => [100 * (i + 1) / (a.length + 1), v]);

  function group(p, keyOf, total) {
    const g = new Map();
    for (const [d, v] of p) { const k = keyOf(iso(d)); (g.get(k) || g.set(k, []).get(k)).push(v); }
    return [...g].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([key, v]) => {
      const sum = v.reduce((a, b) => a + b, 0);
      return { key, n: v.length, value: total ? sum : sum / v.length, min: v.reduce((a, b) => Math.min(a, b)), max: v.reduce((a, b) => Math.max(a, b)) };
    });
  }
  const yearly = (p, total) => group(p, d => d.slice(0, 4), total);
  /* Typical calendar month: average of the values, or of each month's total. */
  function climate(p, total) {
    if (!total) return group(p, d => d.slice(5, 7), false);
    return group(group(p, d => d.slice(0, 7), true).map(m => [day(m.key + "-01"), m.value]), d => d.slice(5, 7), false);
  }
  return { day, iso, summary, ticks, histogram, exceedance, yearly, climate };
})();
if (typeof module !== "undefined") module.exports = Stats;
