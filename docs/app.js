"use strict";
const $ = id => document.getElementById(id), MAX = 4, PAGE = 100;
const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
const { num, date } = Chart;
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ""); else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}

let cat, stations = [], byKey = new Map(), found = [], shown = PAGE, map, dots, ring;
const state = { q: "", source: "", param: "", div: "", dist: "", river: "", key: null, p: null, compare: [], from: "", to: "" };
const cache = new Map();

/* ---------- data ---------- */
const pInfo = (src, p) => cat.sources[src].parameters[p];
const fileOf = r => `data/series/${r.s}/${r.p}/${r.id.replace(/[^A-Za-z0-9._-]/g, "_")}.csv`;
function load(r) {
  const f = fileOf(r);
  if (!cache.has(f)) cache.set(f, fetch(f, { cache: "no-cache" }).then(x => {
    if (!x.ok) throw new Error(`${x.status} for ${f}`);
    return x.text();
  }).then(t => t.trim().split("\n").slice(1).map(l => l.split(","))).catch(e => { cache.delete(f); throw e; }));
  return cache.get(f);
}
function group(records) {
  const m = new Map();
  for (const r of records) {
    const key = r.s + ":" + r.id;
    let g = m.get(key);
    if (!g) m.set(key, g = { key, s: r.s, id: r.id, name: r.name, river: "", dist: "", div: "", upz: "", note: "", recs: {} });
    for (const f of ["river", "dist", "div", "upz", "note", "lat", "lon"]) if (r[f] && !g[f]) g[f] = r[f];
    g.recs[r.p] = r;
  }
  for (const g of m.values()) {
    g.source = cat.sources[g.s].name + " " + g.s;
    g.params = Object.keys(g.recs).flatMap(p => [p.replace(/_/g, " "), pInfo(g.s, p).label]);
    g.has = Object.values(g.recs).some(r => r.n);
  }
  return [...m.values()].sort((a, b) => b.has - a.has || a.name.localeCompare(b.name));
}
const place = g => [g.river, [g.upz, g.dist].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")].filter(Boolean).join(" · ");

/* ---------- search ---------- */
const FILTERS = [["param", "Parameter"], ["div", "Division"], ["dist", "District"], ["river", "River"], ["source", "Website"]];
const pass = (g, skip) => (skip === "source" || !state.source || g.s === state.source)
  && (skip === "param" || !state.param || g.recs[state.param])
  && ["div", "dist", "river"].every(k => skip === k || !state[k] || g[k] === state[k]);

function drawFilters() {
  const labels = {};
  for (const s of Object.values(cat.sources)) for (const p in s.parameters) labels[p] ??= s.parameters[p].label;
  $("filters").replaceChildren(...FILTERS.map(([k, label]) => {
    const pool = stations.filter(g => pass(g, k));
    const opts = k === "param" ? Object.keys(labels).filter(p => pool.some(g => g.recs[p])).map(p => [p, labels[p]])
      : k === "source" ? Object.entries(cat.sources).map(([id, s]) => [id, s.name])
      : [...new Set(pool.map(g => g[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(v => [v, v]);
    if (state[k] && !opts.some(o => o[0] === state[k])) opts.push([state[k], labels[state[k]] || state[k]]);
    const sel = h("select", { id: "f-" + k, onchange: e => { state[k] = e.target.value; run(); $("f-" + k).focus(); } },
      h("option", { value: "" }, "All"), opts.map(([v, t]) => h("option", { value: v }, t)));
    sel.value = state[k];
    return h("label", {}, label, sel);
  }));
}
function run() {
  const terms = Search.parse(state.q);
  found = stations.filter(g => pass(g) && Search.matches(g, terms));
  shown = PAGE;
  drawFilters(); drawList(); drawMap(); save();
}
function drawList() {
  const n = found.length, recs = bulkRecords();
  $("count").textContent = `${n.toLocaleString()} station${n === 1 ? "" : "s"}`;
  $("dl-list").disabled = !n; $("dl-all").disabled = !recs.length;
  $("bulk").hidden = true;
  $("list").replaceChildren(...found.slice(0, shown).map(g => h("li", {},
    h("button", { type: "button", "data-key": g.key, "aria-current": g.key === state.key ? "true" : null, onclick: () => select(g.key, true) },
      h("b", {}, g.name), " ", g.id !== g.name && g.id,
      h("small", {}, place(g)),
      h("small", {}, Object.values(g.recs).filter(r => r.n).map(r => pInfo(g.s, r.p).label).join(", ") || "No values published")))));
  if (!n) $("list").append(h("li", { class: "empty" }, "No station matches. Try fewer words, or set a filter back to All."));
  $("more").hidden = n <= shown;
}

/* ---------- map ---------- */
function drawMap() {
  if (!window.L) return;
  if (!map) {
    map = L.map("map", { preferCanvas: true, scrollWheelZoom: true }).setView([23.75, 90.35], 6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenStreetMap contributors" }).addTo(map);
    dots = L.layerGroup().addTo(map);
  }
  dots.clearLayers();
  const css = getComputedStyle(document.documentElement), blue = css.getPropertyValue("--s1").trim(), pts = [];
  for (const g of found) {
    if (!g.lat) continue;
    pts.push([g.lat, g.lon]);
    const tip = document.createElement("span"); tip.textContent = `${g.name} (${g.id})`;
    L.circleMarker([g.lat, g.lon], { radius: 5, weight: 1, color: "#fff", fillColor: blue, fillOpacity: g.has ? .9 : .35 })
      .bindTooltip(tip).on("click", () => select(g.key)).addTo(dots);
  }
  if (pts.length && pts.length < stations.length * .9) map.fitBounds(pts, { padding: [24, 24], maxZoom: 11 }); else map.setView([23.75, 90.35], 6);
  drawRing();
}
function drawRing() {
  if (!map) return;
  ring?.remove(); ring = null;
  const g = byKey.get(state.key);
  if (g?.lat) ring = L.circleMarker([g.lat, g.lon], { radius: 10, weight: 3, color: "#f47230", fill: false, interactive: false }).addTo(map);
}

/* ---------- station ---------- */
function select(key, scroll) {
  const g = byKey.get(key); if (!g) return;
  const usable = Object.keys(g.recs).filter(p => g.recs[p].n);
  if (key !== state.key) { state.compare = []; state.from = state.to = ""; }
  state.key = key;
  if (!usable.includes(state.p)) state.p = usable.includes(state.param) ? state.param : usable[0] || null;
  document.querySelectorAll("#list button").forEach(b => b.dataset.key === key ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"));
  drawRing(); save();
  drawStation().then(() => scroll && $("station").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
}
let turn = 0;
async function drawStation() {
  const mine = ++turn, g = byKey.get(state.key), box = $("station");
  if (!g) return box.replaceChildren(h("p", { class: "sub" }, "Select a station from the list or the map to see its graphs, statistics and downloads."));
  const usable = Object.keys(g.recs).filter(p => g.recs[p].n), src = cat.sources[g.s];
  const card = h("div", { class: "card" },
    h("div", { class: "head" },
      h("div", {}, h("h2", {}, g.name), h("p", { class: "sub" }, [g.id, place(g), g.div && g.div + " division", g.note, g.lat && `${g.lat}, ${g.lon}`].filter(Boolean).join(" · "))),
      usable.length > 0 && h("button", { type: "button", onclick: () => downloadStation(g) }, usable.length > 1 ? "Download all parameters" : "Download station")));
  const about = h("details", {}, h("summary", {}, "Full record held by " + src.name),
    h("div", { class: "scroll" }, table(["Parameter", "First date", "Last date", "Readings here"],
      Object.values(g.recs).map(r => [pInfo(g.s, r.p).label, r.from ? date(Stats.day(r.from)) : "–", r.to ? date(Stats.day(r.to)) : "–", (r.n || 0).toLocaleString()]))),
    h("p", { class: "note" }, src.note, " ", h("a", { href: src.request_url || src.url, target: "_blank", rel: "noopener" }, src.request_url ? "How to request older data" : "Open the website")));
  if (!state.p) {
    about.open = true;
    card.append(h("p", {}, "This station has no values available here yet."), about);
    return box.replaceChildren(card);
  }
  const p = state.p, info = pInfo(g.s, p), total = info.kind === "bars";
  const chosen = [g, ...state.compare.map(k => byKey.get(k))].filter(x => x?.recs[p]?.n);
  let data;
  try { data = await Promise.all(chosen.map(x => load(x.recs[p]))); }
  catch (e) { if (mine === turn) { card.append(h("p", { role: "alert" }, "The values could not be loaded. Check your connection and select the station again.")); box.replaceChildren(card); } return; }
  if (mine !== turn) return;

  // One series per station, or per tide where a parameter has two fields and one station is chosen.
  const lo = state.from ? Stats.day(state.from) : -Infinity, hi = state.to ? Stats.day(state.to) : Infinity;
  const pick = (rows, f) => rows.filter(r => r[f + 1] !== "" && r[f + 1] != null).map(r => [Stats.day(r[0]), +r[f + 1]]).filter(x => x[0] >= lo && x[0] <= hi);
  const series = (chosen.length > 1 ? chosen.map((x, i) => ({ name: x.name + (info.fields.length > 1 ? ", " + info.names[0].toLowerCase() : ""), key: x.key, points: pick(data[i], 0) }))
    : info.fields.map((_, f) => ({ name: info.names[f], points: pick(data[0], f) })));
  series.forEach((s, i) => { s.color = COLORS[i]; s.stat = Stats.summary(s.points); });
  const live = series.filter(s => s.stat);

  card.append(h("div", { class: "tabs", role: "group", "aria-label": "Parameter" }, usable.map(k =>
    h("button", { type: "button", "aria-pressed": String(k === p), onclick: () => { state.p = k; state.compare = state.compare.filter(c => byKey.get(c).recs[k]?.n); state.from = state.to = ""; save(); drawStation(); } }, pInfo(g.s, k).label))));

  const setDate = k => e => { state[k] = e.target.value; save(); drawStation(); };
  const others = stations.filter(x => x.key !== g.key && x.recs[p]?.n && !state.compare.includes(x.key));
  const near = x => (x.river && x.river === g.river ? 0 : 2) + (x.dist === g.dist ? 0 : 1);
  const cmp = h("select", { disabled: chosen.length >= MAX, onchange: e => { state.compare.push(e.target.value); save(); drawStation(); } },
    h("option", { value: "" }, chosen.length >= MAX ? `Up to ${MAX} stations` : "Add a station"),
    others.sort((a, b) => near(a) - near(b) || a.name.localeCompare(b.name)).map(x => h("option", { value: x.key }, `${x.name} (${x.id}), ${x.river || x.dist}`)));
  card.append(h("div", { class: "controls" },
    h("label", {}, "From", h("input", { type: "date", value: state.from, onchange: setDate("from") })),
    h("label", {}, "To", h("input", { type: "date", value: state.to, onchange: setDate("to") })),
    (state.from || state.to) && h("button", { type: "button", onclick: () => { state.from = state.to = ""; save(); drawStation(); } }, "All dates"),
    h("label", { class: "wide" }, "Compare with", cmp),
    h("button", { type: "button", class: "primary", onclick: () => downloadShown(chosen, data, p, lo, hi) }, "Download CSV")));

  if (!live.length) { card.append(h("p", {}, "No readings between these dates."), about); return box.replaceChildren(card); }
  if (series.length > 1) card.append(h("ul", { class: "legend" }, series.map(s => {
    const key = h("i"); key.style.background = s.color;
    return h("li", {}, key, s.name, s.key && s.key !== g.key && h("button", { type: "button", "aria-label": `Remove ${s.name}`, onclick: () => { state.compare = state.compare.filter(k => k !== s.key); save(); drawStation(); } }, "✕"));
  })));

  const span = `${date(Math.min(...live.map(s => s.stat.first)))} to ${date(Math.max(...live.map(s => s.stat.last)))}`;
  card.append(Chart.draw({ title: `${info.label}${info.unit ? ` (${info.unit})` : ""}`, note: span, unit: info.unit, x: "date", kind: info.kind, zero: total, series: live }));
  card.append(statTable(live, info, total));

  const figs = h("div", { class: "figs" }), enough = live.filter(s => s.stat.n >= 5);
  if (enough.length) {
    if (enough.length === 1) {
      const b = Stats.histogram(enough[0].points);
      figs.append(Chart.draw({ title: "How often each value occurs", note: `Number of readings by ${info.label.toLowerCase()}${info.unit ? `, ${info.unit}` : ""}`, x: "band", bands: b.map(x => `${num(x.lo)} to ${num(x.hi)}`), kind: "bars", zero: true,
        tipX: i => `${num(b[i].lo)} to ${num(b[i].hi)} ${info.unit}`, unit: "readings", series: [{ ...enough[0], points: b.map((x, i) => [i, x.n]) }] }));
    }
    figs.append(Chart.draw({ title: "Share of readings at or above a value", note: `${info.label}${info.unit ? `, ${info.unit}` : ""}, against percent of readings`, x: "number", xUnit: "%", kind: "line", unit: info.unit, tipX: x => `${num(+x.toFixed(1))}% of readings`,
      series: enough.map(s => ({ ...s, points: Stats.exceedance(s.points) })) }));
  }
  if (total && live.some(s => s.stat.sum)) figs.append(Chart.draw({ title: "Running total", plain: true, note: `Sum since the first date shown, ${info.unit}`, x: "date", kind: "points", zero: true, unit: info.unit,
    series: live.map(s => { let t = 0; return { ...s, points: s.points.map(([d, v]) => [d, +(t += v).toFixed(3)]) }; }) }));
  const months = live.map(s => Stats.climate(s.points, total));
  if (months.some(m => m.length >= 4)) figs.append(Chart.draw({ title: "Typical month", note: `${total ? "Average monthly total" : "Average by calendar month"}, ${info.unit}`, x: "band", bands: Chart.MON, kind: total ? "bars" : "points", zero: total, unit: info.unit, tipX: i => Chart.MON[i],
    series: live.map((s, i) => ({ ...s, points: months[i].map(m => [+m.key - 1, m.value]) })) }));
  const years = live.map(s => Stats.yearly(s.points, total));
  if (years.some(y => y.length >= 2)) {
    const bands = [...new Set(years.flat().map(y => y.key))].sort(), pts = f => live.map((s, i) => ({ ...s, points: years[i].map(y => [bands.indexOf(y.key), y[f]]) }));
    const base = { x: "band", bands, unit: info.unit, tipX: i => bands[i] };
    figs.append(Chart.draw({ ...base, title: total ? "Total by year" : "Average by year", note: "Years with missing readings are included as they are", kind: total ? "bars" : "points", zero: total, series: pts("value") }),
      Chart.draw({ ...base, title: "Highest reading by year", note: info.unit, kind: "points", series: pts("max") }));
  }
  card.append(figs);

  const days = [...new Set(live.flatMap(s => s.points.map(x => x[0])))].sort((a, b) => b - a), look = live.map(s => new Map(s.points));
  card.append(h("details", {}, h("summary", {}, `Table of values (${days.length.toLocaleString()} dates)`),
    h("div", { class: "scroll" }, table(["Date", ...live.map(s => s.name + (info.unit ? ` (${info.unit})` : ""))], days.slice(0, 1000).map(d => [date(d), ...look.map(m => num(m.get(d)))]))),
    days.length > 1000 && h("p", { class: "note" }, "Showing the newest 1,000 dates. The download has all of them.")), about);
  box.replaceChildren(card);
}
function table(head, rows) {
  return h("table", {}, h("thead", {}, h("tr", {}, head.map(x => h("th", { scope: "col" }, x)))),
    h("tbody", {}, rows.map(r => h("tr", {}, r.map((c, i) => i ? h("td", {}, c) : h("th", { scope: "row" }, c))))));
}
function statTable(live, info, total) {
  const u = v => v == null ? "–" : `${num(+v.toPrecision(6))}${info.unit ? " " + info.unit : ""}`, on = (v, d) => [u(v), h("small", {}, date(d))];
  const daily = s => s.last - s.first + 1;
  const rows = [
    ["Readings", s => s.n.toLocaleString()],
    ["Latest", s => on(s.latest, s.last)],
    total && ["Total", s => u(s.sum)],
    total && ["Rainy days", s => `${s.wet} of ${s.n}`],
    ["Average", s => u(s.mean)], ["Median", s => u(s.median)],
    ["Highest", s => on(s.max, s.maxAt)], ["Lowest", s => on(s.min, s.minAt)],
    ["Standard deviation", s => u(s.sd)],
    ["Middle 80% of readings", s => `${num(+s.p10.toPrecision(6))} to ${u(s.p90)}`],
    !total && ["Straight-line trend", s => s.slope == null ? "–" : daily(s) > 730 ? `${s.slope > 0 ? "+" : ""}${u(s.slope * 365.25)} per year` : `${s.slope > 0 ? "+" : ""}${u(s.slope)} per day`],
  ].filter(Boolean);
  const wrap = h("div", { class: "scroll" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Statistic"), live.map(s => h("th", { scope: "col" }, s.name)))),
    h("tbody", {}, rows.map(([k, f]) => h("tr", {}, h("th", { scope: "row" }, k), live.map(s => h("td", {}, f(s.stat))))))));
  wrap.style.maxHeight = "none"; wrap.style.marginTop = "18px";
  return wrap;
}

/* ---------- downloads ---------- */
// Quotes where needed, and stops spreadsheets from running a cell as a formula.
const cell = v => { v = v == null ? "" : String(v); if (/^[=@\t]|^[+-](?![\d.])/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function save_file(name, head, rows) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + [head, ...rows].map(r => r.map(cell).join(",")).join("\r\n") + "\r\n"], { type: "text/csv" }));
  const a = h("a", { href: url, download: name.replace(/[^A-Za-z0-9._-]+/g, "_") + ".csv" }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}
const HEAD = ["website", "station_id", "station", "river", "division", "district", "upazila", "latitude", "longitude", "parameter", "unit", "date", "value"];
function long(g, p, rows, lo = -Infinity, hi = Infinity) {
  const i = pInfo(g.s, p), out = [];
  for (const r of rows) { const d = Stats.day(r[0]); if (d < lo || d > hi) continue;
    i.fields.forEach((_, f) => { if (r[f + 1]) out.push([cat.sources[g.s].name, g.id, g.name, g.river, g.div, g.dist, g.upz, g.lat, g.lon, i.fields.length > 1 ? `${i.label}, ${i.names[f].toLowerCase()}` : i.label, i.unit, r[0], r[f + 1]]); }); }
  return out;
}
const downloadShown = (chosen, data, p, lo, hi) => save_file(`${chosen.map(x => x.id).join("_")}_${p}`, HEAD, chosen.flatMap((g, i) => long(g, p, data[i], lo, hi)));
async function downloadStation(g) {
  const recs = Object.values(g.recs).filter(r => r.n);
  try { const d = await Promise.all(recs.map(load)); save_file(`${g.id}_${g.name}`, HEAD, recs.flatMap((r, i) => long(g, r.p, d[i]))); }
  catch { alert("The download failed. Check your connection and try again."); }
}
const bulkRecords = () => { const only = Search.parse(state.q).filter(t => t.key === "param");
  return found.flatMap(g => Object.values(g.recs).filter(r => r.n && (!state.param || r.p === state.param)
    && Search.matches({ params: [r.p.replace(/_/g, " "), pInfo(g.s, r.p).label] }, only)).map(r => [g, r])); };
async function downloadAll() {
  const recs = bulkRecords(), out = [], box = $("bulk"); let done = 0, bad = 0, next = 0;
  $("dl-all").disabled = true; box.hidden = false;
  const parts = new Array(recs.length);
  const work = async () => { while (next < recs.length) { const i = next++, [g, r] = recs[i];
    try { parts[i] = long(g, r.p, await load(r)); } catch { bad++; }
    if (++done % 10 === 0 || done === recs.length) box.textContent = `Preparing ${done.toLocaleString()} of ${recs.length.toLocaleString()} records`; } };
  await Promise.all(Array.from({ length: 12 }, work));
  for (const x of parts) if (x) for (const r of x) out.push(r);
  if (out.length) save_file("water_data_" + (state.q || [state.param, state.dist || state.div, state.river].filter(Boolean).join("_") || "all"), HEAD, out);
  box.textContent = `${out.length.toLocaleString()} readings from ${(recs.length - bad).toLocaleString()} records saved.` + (bad ? ` ${bad} records could not be loaded. Try again to include them.` : "");
  $("dl-all").disabled = false;
}
const downloadList = () => save_file("stations", ["website", "station_id", "station", "river", "division", "district", "upazila", "latitude", "longitude", "note", "parameter", "record_first_date", "record_last_date", "readings_here", "first_here", "last_here"],
  found.flatMap(g => Object.values(g.recs).map(r => [cat.sources[g.s].name, g.id, g.name, g.river, g.div, g.dist, g.upz, g.lat, g.lon, g.note, pInfo(g.s, r.p).label, r.from, r.to, r.n || 0, r.d0, r.d1])));

/* ---------- link to the current view ---------- */
const SHORT = { q: "q", source: "source", param: "param", div: "division", dist: "district", river: "river", key: "station", p: "show", from: "from", to: "to" };
function save() {
  const u = new URLSearchParams();
  for (const k in SHORT) if (state[k]) u.set(SHORT[k], state[k]);
  if (state.compare.length) u.set("compare", state.compare.join(","));
  history.replaceState(null, "", "#" + u);
}
function restore() {
  const u = new URLSearchParams(location.hash.slice(1));
  for (const k in SHORT) state[k] = u.get(SHORT[k]) || "";
  if (!byKey.has(state.key)) state.key = null;
  for (const k of ["from", "to"]) if (!/^\d{4}-\d\d-\d\d$/.test(state[k])) state[k] = "";
  if (state.source && !cat.sources[state.source]) state.source = "";
  state.compare = (u.get("compare") || "").split(",").filter(k => byKey.has(k)).slice(0, MAX - 1);
  $("q").value = state.q;
  run();
  if (state.key) select(state.key); else drawStation();
}

async function start() {
  try { const r = await fetch("data/catalog.json", { cache: "no-cache" }); if (!r.ok) throw 0; cat = await r.json(); }
  catch { $("count").textContent = "The station list could not be loaded. Reload the page to try again."; return; }
  stations = group(cat.stations); stations.forEach(g => byKey.set(g.key, g));
  $("updated").textContent = "Last collected " + date(Stats.day(cat.updated.slice(0, 10)));
  for (const k of ["district:", "division:", "river:", "station:", "area:", "id:", "type:"])
    $("keys").append(h("button", { type: "button", class: "key", onclick: () => { const q = $("q"); q.value = (q.value.trim() + " " + k).trim(); q.focus(); } }, k), k === "type:" ? "" : " ");
  const quote = v => /\s/.test(v) ? `"${v}"` : v, uniq = f => [...new Set(stations.map(g => g[f]).filter(Boolean))].sort();
  $("hints").append(...[["division", "div"], ["district", "dist"], ["river", "river"]].flatMap(([k, f]) => uniq(f).map(v => h("option", { value: `${k}:${quote(v)}` }))));
  $("foot").append(...Object.values(cat.sources).map(s => h("p", {}, h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name), ". ", s.note,
    s.updated ? ` Last collected ${date(Stats.day(s.updated.slice(0, 10)))}.` : " Nothing imported yet.")),
    h("p", {}, "Values are shown as published and have not been quality checked. This site is not run by the agencies named above."));
  let wait;
  $("q").addEventListener("input", e => { clearTimeout(wait); wait = setTimeout(() => { state.q = e.target.value; run(); }, 200); });
  $("prompt").addEventListener("submit", e => { e.preventDefault(); clearTimeout(wait); state.q = $("q").value; run(); if (found.length === 1) select(found[0].key, true); });
  $("more").addEventListener("click", () => { shown += PAGE; drawList(); });
  $("dl-list").addEventListener("click", downloadList); $("dl-all").addEventListener("click", downloadAll);
  addEventListener("hashchange", restore);
  restore();
}
start();
