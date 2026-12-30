const test = require("node:test"), assert = require("node:assert");
const Search = require("../docs/search.js"), Stats = require("../docs/stats.js");
const rec = { id: "SW267", name: "Sylhet", river: "Surma-Meghna", dist: "Sylhet", div: "Sylhet", upz: "Sylhet Sadar", source: "BWDB", params: ["water level", "Water level"] };
const hit = (q, r = rec) => Search.matches(r, Search.parse(q));

test("search", () => {
  for (const q of ["", "surma", "SYLHET water", "district:Sylhet river:surma", 'area:"sylhet sadar"', "id:SW26", "type:water", "river: surma", 'river:"Surma'])
    assert.ok(hit(q), q);
  for (const q of ["dhaka", "river:sylhet", "id:267", "type:rainfall", "district:Sylhet river:Padma"]) assert.ok(!hit(q), q);
  assert.ok(hit("district:Jashore", { ...rec, dist: "Jessore" }));
  assert.ok(hit("Barishal", { ...rec, dist: "Barisal" }));
});
test("statistics", () => {
  const s = Stats.summary([[0, 1], [1, 2], [2, 3], [3, 4]]);
  assert.deepEqual([s.n, s.mean, s.median, s.min, s.max, s.slope, s.latest], [4, 2.5, 2.5, 1, 4, 1, 4]);
  assert.ok(Math.abs(s.sd - 1.29099) < 1e-4);
  assert.equal(Stats.summary([]), null);
});
test("histogram counts every reading", () => {
  for (const v of [[0, 0, 0], [0, 0, 5, 12.5], [-1.2, .3, .31, 4], [1e5, 2e5, 15e4]])
    assert.equal(Stats.histogram(v.map((x, i) => [i, x])).reduce((a, b) => a + b.n, 0), v.length);
});
test("years and months", () => {
  const p = [["2020-01-01", 1], ["2020-01-02", 3], ["2021-01-01", 10], ["2021-02-01", 6]].map(([d, v]) => [Stats.day(d), v]);
  assert.deepEqual(Stats.yearly(p, true).map(y => y.value), [4, 16]);
  assert.deepEqual(Stats.climate(p, true).map(m => [m.key, m.value]), [["01", 7], ["02", 6]]);
});
