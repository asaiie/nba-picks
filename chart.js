// Season accuracy by day. data = accuracyTimeline(...) from shared.js; mineName bolds the signed-in player.
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
};

export function accuracyChart(root, data, mineName) {
  root.replaceChildren();
  root.classList.add("acc-chart");
  const series = data.series.map((s, i) => ({
    ...s,
    color: COLORS[i % COLORS.length],
    vals: s.pts.map(([c, n]) => (n ? c / n : null)),
  }));

  const legend = document.createElement("div");
  legend.className = "acc-legend";
  for (const s of series) {
    const item = document.createElement("span");
    const key = document.createElement("i");
    key.style.background = s.color;
    item.append(key, document.createTextNode(s.name));
    if (s.name === mineName) item.classList.add("acc-me");
    legend.append(item);
  }
  const plot = document.createElement("div");
  plot.className = "acc-plot";
  const tip = document.createElement("div");
  tip.className = "acc-tip";
  tip.hidden = true;
  plot.append(tip);
  root.append(plot, legend);

  const W = Math.max(300, plot.clientWidth || 640);
  const H = W < 500 ? 240 : 300;
  const m = { t: 12, r: W < 500 ? 100 : 104, b: 26, l: 40 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const all = series.flatMap((s) => s.vals).filter((v) => v !== null);
  const lo = Math.floor(Math.min(...all) * 20) / 20;
  const hi = Math.ceil(Math.max(...all) * 20) / 20;
  const n = data.days.length;
  const x = (i) => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => m.t + (1 - (v - lo) / (hi - lo || 1)) * ih;

  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img",
    "aria-label": "Season accuracy by day for each player. Exact figures are in the table below." });
  plot.prepend(svg);

  const grid = el("g", { class: "acc-grid" }, svg);
  for (let v = lo; v <= hi + 1e-9; v += 0.05) {
    el("line", { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v) }, grid);
    el("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, grid).textContent = Math.round(v * 100) + "%";
  }
  // x labels: the first game day of each month. Narrow screens show the month only.
  // Labels are measured and any that would crowd its neighbour is dropped; a partial
  // first month gives way to the next month's label.
  const narrow = W < 500;
  const kept = [];
  data.days.forEach((d, i) => {
    if (i && d.slice(0, 7) === data.days[i - 1].slice(0, 7)) return;
    const t = el("text", { x: x(i), y: H - 6, "text-anchor": i === 0 ? "start" : "middle" }, grid);
    t.textContent = new Date(d + "T12:00:00").toLocaleString("en-US", narrow ? { month: "short" } : { month: "short", day: "numeric" });
    const b = t.getBBox();
    const prev = kept.at(-1);
    if (prev && b.x < prev.right + 12) {
      if (prev.i === 0) { prev.t.remove(); kept.pop(); }
      else { t.remove(); return; }
    }
    kept.push({ i, t, right: b.x + b.width });
  });

  const hair = el("line", { class: "acc-hair", y1: m.t, y2: m.t + ih, visibility: "hidden" }, svg);
  // draw the signed-in player last so it sits on top
  const order = [...series].sort((a, b) => (a.name === mineName) - (b.name === mineName));
  for (const s of order) {
    const d = s.vals.map((v, i) => (v === null ? "" : `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join("");
    el("path", { d, class: "acc-line" + (s.name === mineName ? " acc-me" : ""), stroke: s.color }, svg);
  }
  const dots = series.map((s) => el("circle", { r: 4, fill: s.color, class: "acc-dot", visibility: "hidden" }, svg));

  // direct end labels with simple collision avoidance
  const ends = series
    .map((s) => ({ s, v: s.vals[n - 1], y: y(s.vals[n - 1]) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14);
  const over = ends.length ? ends[ends.length - 1].y - (m.t + ih) : 0;
  if (over > 0) ends.forEach((e) => (e.y -= over));
  for (const e of ends) {
    const t = el("text", { x: x(n - 1) + 8, y: e.y + 4, class: "acc-end" + (e.s.name === mineName ? " acc-me" : "") }, svg);
    el("tspan", { class: "v" }, t).textContent = (e.v * 100).toFixed(1) + "% ";
    el("tspan", {}, t).textContent = e.s.name;
  }

  const show = (i) => {
    hair.setAttribute("x1", x(i));
    hair.setAttribute("x2", x(i));
    hair.setAttribute("visibility", "visible");
    series.forEach((s, k) => {
      dots[k].setAttribute("cx", x(i));
      dots[k].setAttribute("cy", y(s.vals[i]));
      dots[k].setAttribute("visibility", "visible");
    });
    tip.replaceChildren();
    const head = document.createElement("div");
    head.className = "acc-tip-day";
    head.textContent = new Date(data.days[i] + "T12:00:00").toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric" });
    tip.append(head);
    for (const s of [...series].sort((a, b) => b.vals[i] - a.vals[i])) {
      const row = document.createElement("div");
      const key = document.createElement("i");
      key.style.background = s.color;
      const val = document.createElement("b");
      val.textContent = (s.vals[i] * 100).toFixed(1) + "%";
      const [c, t] = s.pts[i];
      const name = document.createElement("span");
      name.textContent = s.name;
      const rec = document.createElement("span");
      rec.className = "acc-rec";
      rec.textContent = `${c}/${t}`;
      row.className = "acc-row" + (s.name === mineName ? " acc-me" : "");
      row.append(key, val, name, rec);
      tip.append(row);
    }
    tip.hidden = false;
    const left = x(i) + 14;
    tip.style.left = (left + tip.offsetWidth > W ? x(i) - 14 - tip.offsetWidth : left) + "px";
  };
  const hide = () => {
    tip.hidden = true;
    hair.setAttribute("visibility", "hidden");
    dots.forEach((d) => d.setAttribute("visibility", "hidden"));
  };
  const hit = el("rect", { x: m.l, y: 0, width: iw, height: H, fill: "transparent", tabindex: 0,
    "aria-label": "Move along the chart to read each day" }, svg);
  let cur = n - 1;
  hit.addEventListener("pointermove", (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    cur = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / iw) * (n - 1))));
    show(cur);
  });
  hit.addEventListener("pointerleave", hide);
  hit.addEventListener("focus", () => show(cur));
  hit.addEventListener("blur", hide);
  hit.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft") cur = Math.max(0, cur - 1);
    else if (ev.key === "ArrowRight") cur = Math.min(n - 1, cur + 1);
    else return;
    ev.preventDefault();
    show(cur);
  });
}
