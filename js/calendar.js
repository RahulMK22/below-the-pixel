/* How often each instrument actually saw the place in the past year.
   One column per day. The longest wait for a clear view is marked in magenta. */
(function () {
  const { config } = BTP;
  const NS = "http://www.w3.org/2000/svg";
  const DAY = 864e5;
  const W = 3; // SVG units per day

  function s(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const dayIndex = (start, day) => Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) / DAY);

  // Longest run of days with no clear view, counting the edges of the year.
  function longestGap(p, clearDays) {
    const marks = [-1, ...clearDays.map((d) => dayIndex(p.start, d)).sort((a, b) => a - b), p.days + 1];
    let best = { len: 0, from: 0, to: 0 };
    for (let i = 1; i < marks.length; i++) {
      const len = marks[i] - marks[i - 1] - 1;
      if (len > best.len) best = { len, from: marks[i - 1] + 1, to: marks[i] - 1 };
    }
    best.from = Math.max(0, best.from);
    best.to = Math.min(p.days, best.to);
    best.len = best.to - best.from + 1;
    return best;
  }

  function months(start, days) {
    const svg = s("svg", { class: "cal-months", viewBox: `0 0 ${(days + 1) * W} 18`, preserveAspectRatio: "none", "aria-hidden": "true" });
    const t0 = Date.parse(start + "T00:00:00Z");
    for (let i = 0; i <= days; i++) {
      const d = new Date(t0 + i * DAY);
      if (d.getUTCDate() !== 1) continue;
      svg.append(s("line", { x1: i * W, y1: 0, x2: i * W, y2: 5, stroke: "#000", "stroke-width": "1", "vector-effect": "non-scaling-stroke" }));
    }
    return svg;
  }
  function monthLabels(start, days) {
    const row = h("div", "cal-monthnames");
    row.style.cssText = "grid-column:2;position:relative;height:16px;font-size:12px;color:var(--mute);overflow:hidden";
    const t0 = Date.parse(start + "T00:00:00Z");
    for (let i = 0; i <= days; i++) {
      const d = new Date(t0 + i * DAY);
      if (d.getUTCDate() !== 1) continue;
      const lab = h("span", null, d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) + (d.getUTCMonth() === 0 ? " " + d.getUTCFullYear() : ""));
      lab.style.cssText = `position:absolute;left:${(100 * i) / (days + 1)}%;padding-left:3px;white-space:nowrap`;
      row.append(lab);
    }
    return row;
  }

  function row(name, kind, p, picked) {
    const wrap = h("div", "cal-row");
    wrap.append(h("div", "cal-name", name));
    const svg = s("svg", { class: "cal-strip", viewBox: `0 0 ${(p.days + 1) * W} 30`, preserveAspectRatio: "none", role: "img" });
    const clear = p.list.filter((x) => x.cloud !== null && x.cloud < config.clearCloudPct);
    const gap = longestGap(p, clear.map((x) => x.day));

    for (const item of p.list) {
      const i = dayIndex(p.start, item.day);
      const isClear = item.cloud !== null && item.cloud < config.clearCloudPct;
      svg.append(s("rect", { x: i * W, y: 0, width: W, height: 30, fill: isClear ? "#000" : "#9aa2aa" }));
    }
    if (gap.len > 0) {
      svg.append(s("rect", { x: gap.from * W, y: 25, width: (gap.to - gap.from + 1) * W, height: 5, fill: "#e6007e" }));
    }
    if (picked) {
      const i = dayIndex(p.start, picked.day);
      svg.append(s("rect", { x: i * W - 1.5, y: 0, width: W + 3, height: 30, fill: "none", stroke: "#ffd400", "stroke-width": "3", "vector-effect": "non-scaling-stroke" }));
    }
    svg.setAttribute("aria-label", `${name}: passed on ${p.list.length} of ${p.days} days, clear on ${clear.length}.`);
    svg.addEventListener("click", (ev) => {
      const r = svg.getBoundingClientRect();
      const at = ((ev.clientX - r.left) / r.width) * (p.days + 1);
      let best = null, dist = 4;
      for (const item of p.list) {
        const d = Math.abs(dayIndex(p.start, item.day) + 0.5 - at);
        if (d < dist) { dist = d; best = item; }
      }
      if (best) BTP.lens.choose(kind, best.day);
    });
    wrap.append(svg);

    const text = h("p", "cal-text");
    const b = (v) => { const e = document.createElement("b"); e.textContent = v; return e; };
    if (!p.list.length) {
      text.append("Did not photograph this place ", b("at all"), ` in the last ${p.days} days.`);
    } else {
      text.append(
        "Passed over on ", b(p.list.length), ` of the last ${p.days} days. The sky was mostly clear on `, b(clear.length), ". ",
        gap.len > 0 ? "Longest wait for a clear view: " : "",
        gap.len > 0 ? b(gap.len + " days") : "",
        gap.len > 0 ? "." : ""
      );
    }
    wrap.append(text);
    return wrap;
  }

  function draw() {
    const root = document.getElementById("calendar");
    const st = BTP.lens.state;
    root.replaceChildren();
    const any = st.passes.s2 || st.passes.landsat;

    // MODIS passes every day; this page does not check its cloud, and says so.
    const m = h("div", "cal-row");
    m.append(h("div", "cal-name", "MODIS, 250 m"));
    const days = any ? any.days : 365;
    const ms = s("svg", { class: "cal-strip still", viewBox: `0 0 ${(days + 1) * W} 30`, preserveAspectRatio: "none", role: "img", "aria-label": "MODIS passes every day" });
    ms.append(s("rect", { x: 0, y: 0, width: (days + 1) * W, height: 30, fill: "#9aa2aa" }));
    m.append(ms);
    m.append(h("p", "cal-text", "Passes over every day. This page does not check how many of those days were clear, so every day is drawn grey."));
    root.append(m);

    for (const [kind, name] of [["landsat", "Landsat, 30 m"], ["s2", "Sentinel-2, 10 m"]]) {
      const p = st.passes[kind];
      if (!p) {
        const w = h("div", "cal-row");
        w.append(h("div", "cal-name", name), h("p", "pending", "Counting passes"));
        root.append(w);
        continue;
      }
      root.append(row(name, kind, p, st.pick[kind]));
    }
    if (any) {
      const last = h("div", "cal-row");
      last.append(h("div"), months(any.start, any.days), monthLabels(any.start, any.days));
      root.append(last);
    }
  }

  BTP.calendar = { draw };
})();
