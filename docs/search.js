"use strict";
/* The search line: free words plus key:value pairs. Shared by the page and the tests. */
const Search = (() => {
  const KEYS = {
    district: "dist", dist: "dist", division: "div", div: "div", river: "river", station: "station", name: "station",
    id: "id", area: "area", upazila: "upz", thana: "upz", type: "param", parameter: "param", param: "param",
    source: "source", site: "source",
  };
  // Other spellings -> the spelling used in the data.
  const ALIAS = {
    barishal: "barisal", jashore: "jessore", bogra: "bogura", comilla: "cumilla", chittagong: "chattogram",
    "cox's": "coxs", chapainawabganj: "nawabganj", jhalokati: "jhalokathi", netrakona: "netrokona",
    maulvibazar: "moulvibazar", khagrachari: "khagrachhari", laxmipur: "lakshmipur",
  };
  const norm = t => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const forms = t => { const a = norm(t).split(" ").map(w => ALIAS[w] || w).join(" "); return a === norm(t) ? [a] : [norm(t), a]; };

  function parse(text) {
    const terms = [];
    for (const m of String(text).matchAll(/(?:([a-z]+)\s*[:=]\s*)?(?:"([^"]*)"?|([^\s"]+))/gi)) {
      const value = m[2] ?? m[3], key = m[1] && KEYS[m[1].toLowerCase()];
      if (m[1] && !key) terms.push({ key: null, any: forms(m[1] + " " + value) });
      else if (norm(value)) terms.push({ key: key || null, any: forms(value) });
    }
    return terms;
  }

  /* rec: {id,name,river,dist,div,upz,source,params:[labels and ids]} */
  function matches(rec, terms) {
    return terms.every(t => {
      const has = (...fields) => fields.some(f => t.any.some(v => norm(f).includes(v)));
      switch (t.key) {
        case "id": return t.any.some(v => norm(rec.id).startsWith(v));
        case "station": return has(rec.name, rec.id);
        case "area": return has(rec.upz, rec.dist, rec.div);
        case "param": return has(...rec.params);
        case null: return has(rec.name, rec.id, rec.river, rec.dist, rec.div, rec.upz, ...rec.params);
        default: return has(rec[t.key]);
      }
    });
  }
  return { parse, matches, norm };
})();
if (typeof module !== "undefined") module.exports = Search;
