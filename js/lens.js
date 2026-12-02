/* The Lens: one square of ground, drawn once for every sensing system.
   Pictures are requested at each instrument's own pixel count and never smoothed,
   so one block on screen is one pixel of the source. */
(function () {
  const { geo, src, classes, config } = BTP;
  const NS = "http://www.w3.org/2000/svg";
  const GRID = 256; // comparison grid: 256 x 256 pixels of 10 m

  const PLATES = [
    { id: "modis", group: "measured", name: "MODIS on Terra", px: 250,
      facts: [["Pixel", "250 m"], ["Looks", "every day"], ["Operated by", "NASA"]] },
    { id: "landsat", group: "measured", name: "Landsat 8 and 9", px: 30,
      facts: [["Pixel", "30 m"], ["Looks", "every 8 days"], ["Operated by", "USGS and NASA"]] },
    { id: "s2", group: "measured", name: "Sentinel-2", px: 10,
      facts: [["Pixel", "10 m"], ["Looks", "every 5 days or better"], ["Operated by", "ESA, Copernicus"]] },
    { id: "cci", group: "modelled", name: "ESA CCI Land Cover", px: 300, legend: "CCI",
      collection: "esa-cci-lc", asset: "lccs_class", year: 2020,
      facts: [["Pixel", "300 m"], ["Describes", "2020"], ["Made by", "ESA Climate Change Initiative"]] },
    { id: "wc", group: "modelled", name: "ESA WorldCover", px: 10, legend: "WC",
      collection: "esa-worldcover", asset: "map", year: 2021,
      facts: [["Pixel", "10 m"], ["Describes", "2021"], ["Made by", "ESA WorldCover consortium"]] },
    { id: "io", group: "modelled", name: "Impact Observatory and Esri", px: 10, legend: "IO",
      collection: "io-lulc-annual-v02", asset: "data", year: 2021,
      facts: [["Pixel", "10 m"], ["Describes", "2021"], ["Made by", "Impact Observatory, Microsoft, Esri"]] },
    { id: "diff", group: "modelled", name: "Where the two 10 m maps disagree", px: 10, derived: true, facts: [] }
  ];
  const byId = Object.fromEntries(PLATES.map((p) => [p.id, p]));

  const state = {
    gen: 0,
    frame: null,
    passes: { s2: null, landsat: null },
    pick: { s2: null, landsat: null },
    grids: {},
    pins: [],
    showPins: true,
    onPick: null,
    onPasses: null,
    onSummary: null
  };

  /* ---------- small DOM helpers ---------- */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === "class") e.className = attrs[k];
      else if (k === "text") e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    for (const kid of kids) if (kid != null) e.append(kid);
    return e;
  }
  function s(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }
  const $ = (sel, root = document) => root.querySelector(sel);
  const plate = (id) => document.getElementById("plate-" + id);

  function longDate(day) {
    const d = new Date(day + "T00:00:00Z");
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  function shortDate(day) {
    const d = new Date(day + "T00:00:00Z");
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function pct(x, places = 0) {
    if (x > 0 && x < 0.5 && places === 0) return "under 1";
    return x.toFixed(places);
  }

  /* ---------- build ---------- */
  function build() {
    for (const def of PLATES) {
      const view = h("div", { class: "plate-view", "data-plate": def.id, tabindex: "0", role: "img", "aria-label": def.name });
      const cv = h("canvas", { class: "plate-img", width: "8", height: "8" });
      const marks = s("svg", { class: "plate-marks", viewBox: "0 0 1000 1000", preserveAspectRatio: "none", "aria-hidden": "true" });
      for (const g of ["m-pixel", "m-scale", "m-pins", "m-cross"]) marks.append(s("g", { class: g }));
      const status = h("p", { class: "plate-status", text: "Loading" });
      view.append(cv, marks, status);

      const rebate = h("div", { class: "plate-rebate" }, h("span", { text: def.name }), h("span", { text: def.derived ? "" : def.px + " m" }));
      const film = h("div", { class: "plate-film" }, view, rebate);

      const cap = h("figcaption", null, h("div", { class: "plate-when" }), h("div", { class: "plate-says" }));
      if (def.facts.length) {
        const dl = h("dl", { class: "plate-facts" });
        for (const [k, v] of def.facts) dl.append(h("dt", { text: k }), h("dd", { text: v }));
        cap.append(dl);
      }
      const fig = h("figure", { class: "plate", id: "plate-" + def.id }, film, cap);
      document.getElementById(def.group === "measured" ? "plates-measured" : "plates-modelled").append(fig);
      drawFixedMarks(def);
    }
    wirePointer();
  }

  // Scale bar and the single-pixel square. Both are true to scale for the frame.
  function drawFixedMarks(def) {
    const root = plate(def.id);
    const unit = 1000 / config.frameMeters; // SVG units per metre
    const gScale = $(".m-scale", root);
    gScale.replaceChildren();
    const barM = 500, x0 = 40, y = 955, x1 = x0 + barM * unit;
    gScale.append(
      s("line", { x1: x0, y1: y, x2: x1, y2: y, class: "mk-case", "stroke-width": "6" }),
      s("line", { x1: x0, y1: y, x2: x1, y2: y, class: "mk-line", "stroke-width": "2.5" })
    );
    const t = s("text", { x: x0, y: y - 18, "font-size": "38" });
    t.textContent = "500 m";
    gScale.append(t);

    const gPx = $(".m-pixel", root);
    gPx.replaceChildren();
    if (!def.derived) {
      const side = def.px * unit;
      gPx.append(
        s("rect", { x: 40, y: 40, width: side, height: side, class: "mk-case", "stroke-width": "5" }),
        s("rect", { x: 40, y: 40, width: side, height: side, class: "mk-line", "stroke-width": "2" })
      );
    }
  }

  function setStatus(id, text, bad) {
    const el = $(".plate-status", plate(id));
    if (!text) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle("bad", !!bad);
  }
  function clearPlate(id) {
    const cv = $(".plate-img", plate(id));
    cv.width = cv.height = 8;
    $(".plate-when", plate(id)).replaceChildren();
    $(".plate-says", plate(id)).replaceChildren();
  }
  function fail(ids, err) {
    for (const id of ids) setStatus(id, (err && err.message) || "This source could not be read", true);
  }

  function drawBitmap(id, bmp, n) {
    const cv = $(".plate-img", plate(id));
    cv.width = cv.height = n;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, n, n);
    ctx.drawImage(bmp, 0, 0, n, n);
    return ctx;
  }

  /* ---------- measured: three instruments ---------- */
  function defaultPick(list) {
    if (!list.length) return null;
    const clear = list.find((p) => p.cloud !== null && p.cloud < 10);
    if (clear) return clear;
    return [...list].sort((a, b) => (a.cloud ?? 101) - (b.cloud ?? 101))[0];
  }

  function dateSelect(kind, label) {
    const p = state.passes[kind];
    const sel = h("select", { id: "when-" + kind });
    for (const item of p.list) {
      const o = h("option", { value: item.day, text: `${shortDate(item.day)}, cloud ${item.cloud === null ? "unknown" : Math.round(item.cloud) + "%"}` });
      if (state.pick[kind] && item.day === state.pick[kind].day) o.selected = true;
      sel.append(o);
    }
    sel.addEventListener("change", () => choose(kind, sel.value));
    return h("div", null, h("label", { for: "when-" + kind, text: label }), sel);
  }

  function choose(kind, day) {
    const p = state.passes[kind];
    if (!p) return;
    const item = p.list.find((x) => x.day === day);
    if (!item) return;
    state.pick[kind] = item;
    if (kind === "s2") { renderS2(state.gen); renderModis(state.gen); }
    else renderLandsat(state.gen);
    if (state.onPasses) state.onPasses();
  }

  async function renderS2(gen) {
    const item = state.pick.s2, f = state.frame;
    if (!item) { setStatus("s2", "Sentinel-2 has no picture of this place from the past year", true); return; }
    setStatus("s2", "Loading " + shortDate(item.day));
    try {
      const n = Math.round(f.meters / 10);
      const bmp = await src.bitmap(src.sentinelUrl(f, n, item.id));
      if (gen !== state.gen || state.pick.s2 !== item) return;
      drawBitmap("s2", bmp, n);
      $(".plate-when", plate("s2")).replaceChildren(dateSelect("s2", "Day photographed"));
      $(".plate-says", plate("s2")).replaceChildren(
        h("p", { text: `${n} by ${n} pixels, each 10 m across. A person standing in the open covers about one two-hundredth of a pixel.` })
      );
      setStatus("s2", null);
    } catch (e) { if (gen === state.gen) fail(["s2"], e); }
  }

  async function renderModis(gen) {
    const item = state.pick.s2, f = state.frame;
    // MODIS passes daily. Use the Sentinel-2 day when there is one, otherwise two days ago,
    // which is recent enough to be published everywhere.
    const day = item ? item.day : src.isoDay(new Date(Date.now() - 2 * 864e5));
    setStatus("modis", "Loading " + shortDate(day));
    try {
      const n = Math.max(2, Math.round(f.meters / 250));
      const bmp = await src.bitmap(src.modisUrl(f, n, day));
      if (gen !== state.gen || state.pick.s2 !== item) return;
      const ctx = drawBitmap("modis", bmp, n);
      const px = ctx.getImageData(0, 0, n, n).data;
      let seen = 0;
      for (let i = 0; i < n * n; i++) if (px[i * 4 + 3] > 0 && px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2] > 0) seen++;
      $(".plate-when", plate("modis")).replaceChildren(h("p", { text: item ? `${longDate(day)}, the same day as the Sentinel-2 picture.` : `${longDate(day)}.` }));
      $(".plate-says", plate("modis")).replaceChildren(
        h("p", { text: `${n} by ${n} pixels cover the whole frame. Each one averages about 6 hectares into a single colour.` })
      );
      setStatus("modis", seen ? null : "NASA has no MODIS picture of this square for this day", !seen);
    } catch (e) { if (gen === state.gen) fail(["modis"], e); }
  }

  async function renderLandsat(gen) {
    const item = state.pick.landsat, f = state.frame;
    if (!item) { setStatus("landsat", "Landsat has no picture of this place from the past year", true); return; }
    setStatus("landsat", "Loading " + shortDate(item.day));
    try {
      const n = Math.round(f.meters / 30);
      const bmp = await src.bitmap(src.landsatUrl(f, n, item.id));
      if (gen !== state.gen || state.pick.landsat !== item) return;
      drawBitmap("landsat", bmp, n);
      $(".plate-when", plate("landsat")).replaceChildren(dateSelect("landsat", "Day photographed"));
      $(".plate-says", plate("landsat")).replaceChildren(
        h("p", { text: `${n} by ${n} pixels. Nine Sentinel-2 pixels fit inside each one.` })
      );
      setStatus("landsat", null);
    } catch (e) { if (gen === state.gen) fail(["landsat"], e); }
  }

  /* ---------- modelled: three land-cover maps ---------- */
  function drawClassPlate(id, grid) {
    const def = byId[id], LEG = classes[def.legend];
    const cv = $(".plate-img", plate(id));
    cv.width = cv.height = grid.size;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(grid.size, grid.size);
    const counts = new Map();
    let valid = 0;
    for (let i = 0; i < grid.data.length; i++) {
      const code = grid.data[i], entry = LEG[code];
      if (!grid.mask[i] || code === 0) { img.data[i * 4 + 3] = 0; continue; }
      const [r, g, b] = entry ? classes.hexToRgb(entry[1]) : [128, 128, 128];
      img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
      counts.set(code, (counts.get(code) || 0) + 1);
      valid++;
    }
    ctx.putImageData(img, 0, 0);

    const says = $(".plate-says", plate(id));
    if (!valid) {
      says.replaceChildren(h("p", { text: "This map holds no data for this frame." }));
      return;
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const ul = h("ul", { class: "says" });
    let shown = 0;
    for (const [code, c] of top) {
      const share = (100 * c) / valid;
      if (shown >= 5 || (share < 1 && shown >= 2)) break;
      const entry = LEG[code] || ["Class " + code, "#808080"];
      const chip = h("span", { class: "chip" });
      chip.style.background = entry[1];
      ul.append(h("li", null, chip, h("span", { text: entry[0] }), h("span", { class: "pct", text: pct(share) + "%" })));
      shown++;
    }
    says.replaceChildren(h("p", { text: "It calls this frame:" }), ul);
  }

  async function loadMap(def, gen) {
    const f = state.frame;
    setStatus(def.id, "Loading");
    try {
      const item = await src.annualItem(def.collection, f.lat, f.lon, def.year);
      const grid = await src.classGrid(src.classUrl(f, GRID, def.collection, item, def.asset), GRID);
      if (gen !== state.gen) return;
      state.grids[def.id] = grid;
      drawClassPlate(def.id, grid);
      setStatus(def.id, null);
      compare();
    } catch (e) {
      if (gen !== state.gen) return;
      fail([def.id], e);
      if (def.id === "wc" || def.id === "io") setStatus("diff", "Nothing to compare: one of the two 10 m maps has no data here", true);
    }
  }

  /* ---------- compared: where the maps contradict each other ---------- */
  function sharedAt(id, i) {
    const g = state.grids[id];
    if (!g || !g.mask[i]) return null;
    const entry = classes[byId[id].legend][g.data[i]];
    return entry ? entry[2] : null;
  }
  function nameAt(id, i) {
    const g = state.grids[id];
    if (!g || !g.mask[i] || g.data[i] === 0) return null;
    const entry = classes[byId[id].legend][g.data[i]];
    return entry ? entry[0] : "Class " + g.data[i];
  }

  function compare() {
    const wc = state.grids.wc, io = state.grids.io, cci = state.grids.cci;
    if (!wc || !io) return;
    const n = GRID * GRID;
    const cv = $(".plate-img", plate("diff"));
    cv.width = cv.height = GRID;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(GRID, GRID);
    let valid = 0, same = 0, valid3 = 0, same3 = 0;
    const clashes = new Map();
    for (let i = 0; i < n; i++) {
      const a = sharedAt("wc", i), b = sharedAt("io", i);
      if (!a || !b) { img.data[i * 4 + 3] = 0; continue; }
      valid++;
      const agree = a === b;
      if (agree) same++;
      else {
        const key = wc.data[i] + "|" + io.data[i];
        clashes.set(key, (clashes.get(key) || 0) + 1);
      }
      // white where they agree, magenta where they do not
      img.data[i * 4] = agree ? 255 : 230;
      img.data[i * 4 + 1] = agree ? 255 : 0;
      img.data[i * 4 + 2] = agree ? 255 : 126;
      img.data[i * 4 + 3] = 255;
      if (cci) {
        const c = sharedAt("cci", i);
        if (c) { valid3++; if (agree && b === c) same3++; }
      }
    }
    ctx.putImageData(img, 0, 0);
    const says = $(".plate-says", plate("diff"));
    const when = $(".plate-when", plate("diff"));
    if (!valid) {
      when.replaceChildren();
      says.replaceChildren(h("p", { text: "The two maps do not both cover this frame." }));
      setStatus("diff", null);
      return;
    }
    const off = 100 * (1 - same / valid);
    when.replaceChildren(
      h("p", { class: "big absent", text: pct(off, off < 10 ? 1 : 0) + "%" }),
      h("p", { text: "of this frame is put in different classes by two maps made from the same satellites for the same year." })
    );
    const ul = h("ul", { class: "clash" });
    const top = [...clashes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    for (const [key, c] of top) {
      const [w, o] = key.split("|").map(Number);
      const li = h("li");
      li.append(
        h("b", { text: pct((100 * c) / valid, 1) + "% " }),
        document.createTextNode(`WorldCover says ${classes.WC[w][0].toLowerCase()}. Impact Observatory says ${classes.IO[o][0].toLowerCase()}.`)
      );
      ul.append(li);
    }
    const kids = [h("p", { class: "small", text: "Magenta: the two maps disagree. White: they agree." }), ul];
    if (cci && valid3) {
      kids.push(h("p", { text: `Add the 300 m map and all three agree on ${pct((100 * same3) / valid3)}% of the frame.` }));
    }
    says.replaceChildren(...kids);
    setStatus("diff", null);
    state.summary = { off, valid, same3: valid3 ? (100 * same3) / valid3 : null };
    if (state.onSummary) state.onSummary();
  }

  /* ---------- pointing: crosshair and readout ---------- */
  function readAt(u, v) {
    const f = state.frame;
    const [lon, lat] = geo.uvToLonLat(f, u, v);
    const x = Math.min(GRID - 1, Math.max(0, Math.floor(u * GRID)));
    const y = Math.min(GRID - 1, Math.max(0, Math.floor(v * GRID)));
    const i = y * GRID + x;
    const said = {};
    for (const id of ["cci", "wc", "io"]) said[id] = nameAt(id, i);
    const a = sharedAt("wc", i), b = sharedAt("io", i);
    return { lat, lon, said, split: !!(a && b && a !== b) };
  }

  function showReadout(r) {
    const bar = document.getElementById("readout");
    if (!r) {
      bar.replaceChildren(h("span", { class: "readout-hint", text: "Point at any picture to read what each map says about that spot. Click or tap to add what you know about it." }));
      return;
    }
    const part = (who, what) => h("span", null, h("span", { class: "who", text: who + ": " }), document.createTextNode(what || "no data"));
    const kids = [
      h("span", { class: "at", text: geo.fmtCoord(r.lat, r.lon) }),
      part("CCI 300 m", r.said.cci),
      part("WorldCover 10 m", r.said.wc),
      part("Impact Observatory 10 m", r.said.io)
    ];
    if (r.split) kids.push(h("span", { class: "split", text: "The 10 m maps disagree here" }));
    bar.replaceChildren(...kids);
  }

  function drawCross(u, v) {
    for (const def of PLATES) {
      const g = $(".m-cross", plate(def.id));
      g.replaceChildren();
      if (u == null) continue;
      g.append(
        s("line", { x1: u * 1000, y1: 0, x2: u * 1000, y2: 1000, class: "mk-cross" }),
        s("line", { x1: 0, y1: v * 1000, x2: 1000, y2: v * 1000, class: "mk-cross" })
      );
    }
  }

  function uvFrom(view, ev) {
    const r = view.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))];
  }

  function wirePointer() {
    document.addEventListener("pointermove", (ev) => {
      const view = ev.target.closest && ev.target.closest(".plate-view");
      if (!view || !state.frame) return;
      const [u, v] = uvFrom(view, ev);
      drawCross(u, v);
      showReadout(readAt(u, v));
      const def = byId[view.dataset.plate];
      BTP.title.resample(def.derived ? 10 : def.px);
    });
    document.addEventListener("pointerout", (ev) => {
      const view = ev.target.closest && ev.target.closest(".plate-view");
      if (!view) return;
      if (ev.relatedTarget && view.contains(ev.relatedTarget)) return;
      drawCross(null);
      showReadout(null);
      BTP.title.resample(0);
    });
    document.addEventListener("click", (ev) => {
      const view = ev.target.closest && ev.target.closest(".plate-view");
      if (!view || !state.frame || !state.onPick) return;
      const [u, v] = uvFrom(view, ev);
      state.onPick(readAt(u, v));
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      const view = ev.target.classList && ev.target.classList.contains("plate-view") ? ev.target : null;
      if (!view || !state.frame || !state.onPick) return;
      ev.preventDefault();
      state.onPick(readAt(0.5, 0.5));
    });
  }

  /* ---------- records from people, drawn over every picture ---------- */
  function drawPins() {
    for (const def of PLATES) {
      const g = $(".m-pins", plate(def.id));
      g.replaceChildren();
      if (!state.showPins || !state.frame) continue;
      for (const pin of state.pins) {
        const [u, v] = geo.lonLatToUv(state.frame, pin.lon, pin.lat);
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        g.append(s("circle", { cx: u * 1000, cy: v * 1000, r: 34, class: "mk-pin" }));
        const t = s("text", { x: u * 1000, y: v * 1000 + 14, "font-size": "40", class: "mk-pin-n" });
        t.textContent = pin.n;
        g.append(t);
      }
    }
  }

  /* ---------- load a place ---------- */
  function load(lat, lon) {
    const gen = ++state.gen;
    const f = (state.frame = geo.frame(lat, lon, config.frameMeters));
    state.grids = {};
    state.passes = { s2: null, landsat: null };
    state.pick = { s2: null, landsat: null };
    state.summary = null;
    for (const def of PLATES) { clearPlate(def.id); setStatus(def.id, def.derived ? "Waiting for both maps" : "Loading"); }
    drawPins();
    if (state.onPasses) state.onPasses();

    src.passes("sentinel-2-l2a", lat, lon).then((p) => {
      if (gen !== state.gen) return;
      state.passes.s2 = p;
      state.pick.s2 = defaultPick(p.list);
      renderS2(gen); renderModis(gen);
      if (state.onPasses) state.onPasses();
    }).catch((e) => { if (gen === state.gen) fail(["s2", "modis"], e); });

    src.passes("landsat-c2-l2", lat, lon).then((p) => {
      if (gen !== state.gen) return;
      state.passes.landsat = p;
      state.pick.landsat = defaultPick(p.list);
      renderLandsat(gen);
      if (state.onPasses) state.onPasses();
    }).catch((e) => { if (gen === state.gen) fail(["landsat"], e); });

    for (const def of PLATES) if (def.collection) loadMap(def, gen);
    return f;
  }

  BTP.lens = {
    build, load, choose, state, readAt, shortDate, longDate,
    setPins(pins) { state.pins = pins; drawPins(); },
    setShowPins(on) { state.showPins = on; drawPins(); }
  };
})();
