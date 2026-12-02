/* Ties the page together: where to look, and reloading everything when the place changes. */
(function () {
  const { geo, src, config, classes } = BTP;
  const NS = "http://www.w3.org/2000/svg";
  const $ = (id) => document.getElementById(id);

  let center = { lat: config.site.lat, lon: config.site.lon };
  let contextMeters = config.contextMeters;
  let contextFrame = null;
  let gen = 0;

  function s(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }

  /* ---------- the wide map used to choose a place ---------- */
  async function drawContext(mine) {
    const f = (contextFrame = geo.frame(center.lat, center.lon, contextMeters));
    const status = $("context-status");
    status.hidden = false; status.classList.remove("bad"); status.textContent = "Loading";
    const marks = $("context-marks");
    marks.replaceChildren();
    const side = (config.frameMeters / contextMeters) * 1000;
    const at = 500 - side / 2;
    marks.append(
      s("rect", { x: at, y: at, width: side, height: side, class: "mk-frame-case" }),
      s("rect", { x: at, y: at, width: side, height: side, class: "mk-frame" })
    );
    const t = s("text", { x: 30, y: 965, "font-size": "58" });
    t.textContent = (contextMeters / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " km across";
    marks.append(t);
    try {
      const bmp = await src.bitmap(src.contextUrl(f, 512));
      if (mine !== gen) return;
      const cv = $("context-img");
      cv.getContext("2d").drawImage(bmp, 0, 0, 512, 512);
      status.hidden = true;
    } catch (e) {
      if (mine !== gen) return;
      status.textContent = (e && e.message) || "The map could not be loaded";
      status.classList.add("bad");
    }
  }

  /* ---------- what the archives say about this frame, in one paragraph ---------- */
  function findings() {
    const st = BTP.lens.state, el = $("found");
    const b = (v) => { const e = document.createElement("b"); e.textContent = v; return e; };
    const parts = [];
    if (st.summary) {
      const off = st.summary.off;
      parts.push(["Two 10 m maps made from the same satellites disagree about ", b((off < 10 ? off.toFixed(1) : Math.round(off)) + "%"), " of this ground. "]);
    }
    if (st.passes.s2) {
      const clear = st.passes.s2.list.filter((x) => x.cloud !== null && x.cloud < config.clearCloudPct).length;
      if (!st.passes.s2.list.length) parts.push(["Sentinel-2 did not photograph this place ", b("at all"), ` in the last ${st.passes.s2.days} days. `]);
      else parts.push(["Sentinel-2 had a clear view on ", b(clear), ` of the last ${st.passes.s2.days} days. `]);
    }
    const d = BTP.ledger.data;
    if (d) {
      if (!d.total) parts.push(["The global species record holds ", b("nothing"), " for this square."]);
      else {
        const rows = BTP.ledger.rows;
        const top = rows.reduce((a, r) => (r[1] > a[1] ? r : a), rows[0]);
        const plants = (rows.find((r) => r[0] === "Plants") || [0, 1])[1];
        const named = top[0] !== "Everything else" && top[0] !== "Other animals";
        if (named) {
          parts.push(["The global species record holds ", b(d.total.toLocaleString("en-GB")), " entries for this square: ",
            b(Math.round((100 * top[1]) / d.total) + "%"), ` are ${top[0].toLowerCase()}`, plants === 0 && top[0] !== "Plants" ? ", and not one is a plant." : "."]);
        } else {
          parts.push(["The global species record holds ", b(d.total.toLocaleString("en-GB")), " entries for this square."]);
        }
      }
    }
    if (!parts.length) { el.textContent = "Reading the archives for this place."; return; }
    el.replaceChildren(...parts.flat());
  }

  /* ---------- go to a place ---------- */
  function setPlace(lat, lon, name) {
    lat = Math.max(-84, Math.min(84, lat));
    lon = ((((lon + 180) % 360) + 360) % 360) - 180;
    center = { lat, lon };
    const mine = ++gen;
    const frame = BTP.lens.load(lat, lon);
    BTP.ledger.data = null;
    findings();
    BTP.calendar.draw();
    BTP.ledger.load(frame);
    BTP.witness.render();
    drawContext(mine);

    $("place-coord").textContent = geo.fmtCoord(lat, lon);
    $("place-name").textContent = name || "Finding the name of this place";
    try { history.replaceState(null, "", "#" + lat.toFixed(4) + "," + lon.toFixed(4)); } catch (e) { /* file:// */ }
    if (!name) {
      src.namePlace(lat, lon).then((n) => { if (mine === gen) $("place-name").textContent = n || "A place without a name on the map"; })
        .catch(() => { if (mine === gen) $("place-name").textContent = "A place without a name on the map"; });
    }
  }

  function say(text, bad) {
    const m = $("go-msg");
    m.textContent = text || "";
    m.classList.toggle("bad", !!bad);
  }

  async function onGo(ev) {
    ev.preventDefault();
    const text = $("go-text").value.trim();
    if (!text) return;
    const m = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
      if (Math.abs(lat) > 90 || Math.abs(lon) > 180) { say("Latitude runs from -90 to 90 and longitude from -180 to 180.", true); return; }
      say("");
      setPlace(lat, lon);
      return;
    }
    say("Searching");
    try {
      const hit = await src.findPlace(text);
      if (!hit) { say("No place by that name was found. Try a nearby town, or type coordinates.", true); return; }
      say("");
      setPlace(hit.lat, hit.lon, hit.name);
    } catch (e) {
      say((e && e.message) || "The place search could not be reached.", true);
    }
  }

  function onMe() {
    if (!navigator.geolocation) { say("This browser cannot share a location.", true); return; }
    say("Asking your browser where you are");
    navigator.geolocation.getCurrentPosition(
      (pos) => { say(""); setPlace(pos.coords.latitude, pos.coords.longitude); },
      () => say("The browser did not share a location. Search for a place instead.", true),
      { timeout: 15000, maximumAge: 600000 }
    );
  }

  function onContextClick(ev) {
    if (!contextFrame) return;
    const r = $("context-view").getBoundingClientRect();
    const u = (ev.clientX - r.left) / r.width, v = (ev.clientY - r.top) / r.height;
    const [lon, lat] = geo.uvToLonLat(contextFrame, u, v);
    setPlace(lat, lon);
  }

  /* ---------- the translation table, generated from the legends ---------- */
  function harmonyTable() {
    const root = $("harmony");
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Shared class</th><th>ESA WorldCover</th><th>Impact Observatory and Esri</th><th>ESA CCI Land Cover</th></tr></thead>";
    const body = document.createElement("tbody");
    const names = (LEG, key) => {
      const seen = [];
      for (const code in LEG) if (LEG[code][2] === key && !seen.includes(LEG[code][0])) seen.push(LEG[code][0]);
      return seen.join("; ") || "none";
    };
    for (const key in classes.SHARED) {
      const tr = document.createElement("tr");
      for (const text of [classes.SHARED[key], names(classes.WC, key), names(classes.IO, key), names(classes.CCI, key)]) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      }
      body.append(tr);
    }
    table.append(body);
    root.append(table);
  }

  function fromHash() {
    const m = location.hash.match(/^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat, lon };
  }

  async function start() {
    $("version").textContent = config.version;
    $("clear-pct").textContent = config.clearCloudPct;
    const km = config.frameMeters / 1000;
    $("frame-size").textContent = `${km} km on each side, ${(km * km).toFixed(2)} square kilometres`;

    BTP.lens.build();
    BTP.lens.state.onPasses = () => { BTP.calendar.draw(); findings(); };
    BTP.lens.state.onSummary = findings;
    BTP.ledger.onData = findings;
    harmonyTable();

    $("go").addEventListener("submit", onGo);
    $("go-me").addEventListener("click", onMe);
    $("go-wide").addEventListener("click", () => {
      const wide = contextMeters === config.contextMeters;
      contextMeters = wide ? config.contextMeters * 10 : config.contextMeters;
      $("go-wide").textContent = wide ? "Closer map" : "Wider map";
      drawContext(gen);
    });
    $("context-view").addEventListener("click", onContextClick);

    await BTP.witness.start();

    const h = fromHash();
    if (h) setPlace(h.lat, h.lon);
    else setPlace(config.site.lat, config.site.lon, config.site.name);
    window.addEventListener("hashchange", () => {
      const p = fromHash();
      if (p && (Math.abs(p.lat - center.lat) > 1e-4 || Math.abs(p.lon - center.lon) > 1e-4)) setPlace(p.lat, p.lon);
    });
  }

  start();
})();
