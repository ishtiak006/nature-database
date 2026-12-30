"use strict";
/* Small SVG charts. Every label is set as text, never as HTML. */
const Chart = (() => {
  const NS = "http://www.w3.org/2000/svg", H = 260, M = { t: 10, r: 14, b: 28 };
  const el = (n, a = {}, text) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
  const html = (n, cls, text) => { const e = document.createElement(n); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const num = v => v == null ? "–" : v.toLocaleString("en-GB", { maximumFractionDigits: Math.abs(v) >= 100 ? 1 : 3 });
  const date = d => { const t = new Date(d * 864e5); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]} ${t.getUTCFullYear()}`; };

  function dateTicks(lo, hi, room) {
    const span = hi - lo, out = [], a = new Date(lo * 864e5), at = (y, m, d = 1) => Date.UTC(y, m, d) / 864e5;
    if (span < 75) {
      const step = [1, 2, 5, 7, 14, 28].find(s => span / s <= room) || 28;
      for (let d = Math.ceil(lo); d <= hi; d += step) { const t = new Date(d * 864e5); out.push([d, `${t.getUTCDate()} ${MON[t.getUTCMonth()]}`]); }
    } else {
      const months = span / 30.4, step = [1, 2, 3, 6, 12, 24, 60, 120, 240].find(s => months / s <= room) || 240;
      const start = step >= 12 ? Math.floor(a.getUTCFullYear() / (step / 12)) * step : a.getUTCFullYear() * 12;
      for (let m = start; ; m += step) {
        const y = Math.floor(m / 12), dd = at(y, m % 12);
        if (dd > hi) break;
        if (dd >= lo) out.push([dd, step >= 12 ? String(y) : `${MON[m % 12]} ${y}`]);
      }
    }
    return out;
  }

  /* opt: {title, note, unit, x: "date"|"number"|"band", xLabel, bands:[...], kind, zero,
           series:[{name,color,points:[[x,y],...]}], tipX(x)} */
  function draw(opt) {
    const fig = html("figure"), cap = html("figcaption", "", opt.title);
    if (opt.note) cap.append(html("small", "", opt.note));
    const svg = el("svg", { class: "chart", role: "img", height: H, tabindex: 0, "aria-label": `${opt.title}. Use the left and right arrow keys to read values.` });
    const tip = html("div", "tip"); tip.hidden = true;
    fig.append(cap, svg, tip);
    let W = 0, xs = [], X, Y, cross, dots, cur = -1;

    function render() {
      W = Math.max(260, fig.clientWidth || 600);
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.replaceChildren();
      const all = opt.series.flatMap(s => s.points);
      let lo = Infinity, hi = -Infinity, x0 = Infinity, x1 = -Infinity;
      for (const [x, y] of all) { lo = Math.min(lo, y); hi = Math.max(hi, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      if (opt.zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); if (lo === hi) hi = 1; }
      const yt = Stats.ticks(lo, hi, 4), y0 = yt[0], y1 = yt[yt.length - 1];
      const L = 14 + 7 * Math.max(...yt.map(t => num(t).length)), PW = W - L - M.r, PH = H - M.t - M.b;
      const band = opt.x === "band", bars = opt.kind === "bars";
      if (band) { x0 = -.5; x1 = opt.bands.length - .5; } else if (bars) { x0 -= .5; x1 += .5; } else if (x0 === x1) { x0 -= 1; x1 += 1; }
      X = v => L + (v - x0) / (x1 - x0) * PW; Y = v => M.t + (y1 - v) / (y1 - y0) * PH;
      for (const t of yt) {
        svg.append(el("line", { x1: L, x2: W - M.r, y1: Y(t), y2: Y(t), stroke: "var(--grid)" }),
          el("text", { x: L - 7, y: Y(t) + 4, "text-anchor": "end" }, num(t)));
      }
      const room = Math.max(2, Math.floor(PW / 90));
      let xt;
      if (band) { const k = Math.ceil(opt.bands.length * (Math.max(...opt.bands.map(b => b.length)) * 7 + 10) / PW); xt = opt.bands.map((b, i) => [i, b]).filter((_, i) => i % k === 0); }
      else if (opt.x === "date") xt = dateTicks(x0, x1, room);
      else xt = Stats.ticks(x0, x1, room).filter(t => t >= x0 && t <= x1).map(t => [t, num(t) + (opt.xUnit || "")]);
      for (const [v, label] of xt) {
        const px = X(v), w = label.length * 3.4;
        svg.append(el("text", { x: Math.min(W - w - 2, Math.max(w, px)), y: H - 8, "text-anchor": "middle" }, label));
      }
      const base = Math.min(Math.max(0, y0), y1);
      svg.append(el("line", { x1: L, x2: W - M.r, y1: Y(bars || opt.zero ? base : y0), y2: Y(bars || opt.zero ? base : y0), stroke: "var(--axis)" }));

      const slot = PW / (x1 - x0), ns = opt.series.length;
      opt.series.forEach((s, si) => {
        if (bars) {
          const gap = slot > 6 ? 2 : 0, group = Math.min(slot - gap, 24 * ns + 2 * (ns - 1)), w = Math.max(.6, (group - gap * (ns - 1)) / ns);
          let d = "";
          for (const [x, y] of s.points) {
            if (y === base) continue;
            const l = X(x) - group / 2 + si * (w + gap), a = Y(base), b = Y(y), up = b < a, r = Math.min(4, w / 2, Math.abs(a - b)), k = up ? 1 : -1;
            d += `M${l.toFixed(1)} ${a.toFixed(1)}V${(b + k * r).toFixed(1)}Q${l.toFixed(1)} ${b.toFixed(1)} ${(l + r).toFixed(1)} ${b.toFixed(1)}H${(l + w - r).toFixed(1)}Q${(l + w).toFixed(1)} ${b.toFixed(1)} ${(l + w).toFixed(1)} ${(b + k * r).toFixed(1)}V${a.toFixed(1)}Z`;
          }
          svg.append(el("path", { d, fill: s.color }));
          return;
        }
        // Break the line where readings are missing.
        const steps = s.points.slice(1).map((p, i) => p[0] - s.points[i][0]).sort((a, b) => a - b);
        const limit = opt.x === "date" && opt.kind !== "points" && steps.length ? 3 * steps[steps.length >> 1] : Infinity;
        let d = "", px = null, prev = null, mn, mx, last;
        const flush = () => { if (px !== null) d += `L${px} ${Y(mn).toFixed(1)}L${px} ${Y(mx).toFixed(1)}L${px} ${Y(last).toFixed(1)}`; px = null; };
        const dense = s.points.length > PW * 2;
        for (const [x, y] of s.points) {
          const jump = prev === null || x - prev > limit;
          const cx = dense ? Math.round(X(x)) : X(x).toFixed(1);
          if (jump) { flush(); d += `M${cx} ${Y(y).toFixed(1)}`; }
          else if (!dense) d += `L${cx} ${Y(y).toFixed(1)}`;
          if (dense) { if (cx !== px) { flush(); px = cx; mn = mx = y; } mn = Math.min(mn, y); mx = Math.max(mx, y); last = y; }
          prev = x;
        }
        flush();
        svg.append(el("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        if (s.points.length <= (opt.kind === "points" && !opt.plain ? 80 : 1)) for (const [x, y] of s.points)
          svg.append(el("circle", { cx: X(x), cy: Y(y), r: 4.5, fill: s.color, stroke: "var(--surface)", "stroke-width": 2 }));
      });
      cross = el("line", { y1: M.t, y2: H - M.b, stroke: "var(--ink2)", "stroke-dasharray": "3 3", visibility: "hidden" });
      dots = opt.series.map(s => el("circle", { r: 4.5, fill: s.color, stroke: "var(--surface)", "stroke-width": 2, visibility: "hidden" }));
      svg.append(cross, ...(bars ? [] : dots));
      xs = [...new Set(all.map(p => p[0]))].sort((a, b) => a - b);
      cur = -1; tip.hidden = true;
    }
    const lookup = opt.series.map(s => new Map(s.points));

    function show(i) {
      if (i < 0 || i >= xs.length) return;
      cur = i; const x = xs[i], px = X(x);
      cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible");
      tip.replaceChildren(html("span", "", opt.tipX ? opt.tipX(x) : opt.x === "date" ? date(x) : num(x)));
      opt.series.forEach((s, k) => {
        const y = lookup[k].get(x);
        dots[k].setAttribute("visibility", y == null ? "hidden" : "visible");
        if (y == null) return;
        dots[k].setAttribute("cx", px); dots[k].setAttribute("cy", Y(y));
        const row = html("div"), key = html("i"); key.style.background = s.color;
        row.append(key, html("b", "", `${num(y)}${opt.unit ? " " + opt.unit : ""}`));
        if (opt.series.length > 1) row.append(html("span", "", s.name));
        tip.append(row);
      });
      tip.hidden = false;
      const scale = svg.clientWidth / W, left = px * scale, w = tip.offsetWidth;
      tip.style.left = Math.max(0, left + 14 + w > fig.clientWidth ? left - w - 14 : left + 14) + "px";
      tip.style.top = cap.offsetHeight + 12 + "px";
    }
    const hide = () => { tip.hidden = true; cross?.setAttribute("visibility", "hidden"); dots?.forEach(d => d.setAttribute("visibility", "hidden")); };
    svg.addEventListener("pointermove", e => {
      const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
      let lo = 0, hi = xs.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; X(xs[m]) < px ? lo = m : hi = m; }
      show(Math.abs(X(xs[lo]) - px) <= Math.abs(X(xs[hi]) - px) ? lo : hi);
    });
    svg.addEventListener("pointerleave", hide); svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", e => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step) { e.preventDefault(); show(Math.max(0, Math.min(xs.length - 1, cur < 0 ? (step > 0 ? 0 : xs.length - 1) : cur + step))); }
      if (e.key === "Escape") hide();
    });
    new ResizeObserver(() => { if (fig.clientWidth && fig.clientWidth !== W) render(); }).observe(fig);
    return fig;
  }
  return { draw, num, date, MON };
})();
