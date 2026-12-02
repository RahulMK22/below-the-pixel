/* Records from people. They are kept apart from instrument data on purpose:
   each one carries who said it, how they know, and the terms they set.
   Alongside each record the page stores what the maps claimed about the same spot. */
(function () {
  const { geo, config } = BTP;
  const KEY = "below-the-pixel.witness.v1";

  const KIND = {
    living: "A living thing", sound: "A sound", name: "A name for this place", use: "A use of this land",
    season: "Something seasonal", correction: "A correction to a map", question: "A question for the sensors"
  };
  const BASIS = {
    saw: "saw or heard it themselves", live: "lives or works here",
    told: "was told by someone here", document: "found it in a document or record"
  };
  const TERMS = {
    open: "Open with credit (CC BY 4.0)", ask: "Ask before copying", sensitive: "Sensitive place: exact location never published"
  };

  let mine = [];      // records written in this browser
  let reviewed = [];  // records that passed review and ship with the site
  let draft = null;
  let memoryOnly = false;

  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const $ = (id) => document.getElementById(id);

  function loadMine() {
    try {
      const raw = localStorage.getItem(KEY);
      mine = raw ? JSON.parse(raw).features || [] : [];
    } catch (e) { mine = []; memoryOnly = true; }
  }
  function saveMine() {
    try { localStorage.setItem(KEY, JSON.stringify(collection(mine))); }
    catch (e) { memoryOnly = true; }
  }
  function collection(features) {
    return { type: "FeatureCollection", name: "Below the Pixel witness records", features };
  }
  async function loadReviewed() {
    try {
      const r = await fetch("data/witness.geojson");
      if (!r.ok) return;
      reviewed = ((await r.json()).features || []).map((f) => ({ ...f, properties: { ...f.properties, status: "reviewed" } }));
    } catch (e) { reviewed = []; }
  }

  function inFrame(f, frame) {
    const [lon, lat] = f.geometry.coordinates;
    const [u, v] = geo.lonLatToUv(frame, lon, lat);
    return u >= 0 && u <= 1 && v >= 0 && v <= 1;
  }

  function saidLine(said) {
    if (!said) return null;
    const parts = [];
    if (said.cci) parts.push(`${said.cci.toLowerCase()} (CCI 300 m)`);
    if (said.wc) parts.push(`${said.wc.toLowerCase()} (WorldCover)`);
    if (said.io) parts.push(`${said.io.toLowerCase()} (Impact Observatory)`);
    return parts.length ? "The maps call this spot: " + parts.join("; ") + "." : null;
  }

  function issueUrl(f) {
    const p = f.properties;
    const copy = JSON.parse(JSON.stringify(f));
    if (p.terms === "sensitive") {
      // Round to about a kilometre before anything leaves the witness's device.
      copy.geometry.coordinates = copy.geometry.coordinates.map((c) => Math.round(c * 100) / 100);
      copy.properties.location_note = "Exact location withheld by the witness";
    }
    const body = "A witness record offered for review.\n\n```json\n" + JSON.stringify(copy, null, 2) + "\n```\n";
    return `https://github.com/${config.reviewRepo}/issues/new?title=${encodeURIComponent("Witness record: " + KIND[p.kind])}&body=${encodeURIComponent(body)}`;
  }

  function render() {
    const frame = BTP.lens.state.frame;
    if (!frame) return;
    const here = [...reviewed, ...mine].filter((f) => inFrame(f, frame));
    const list = $("w-list");
    list.replaceChildren();
    here.forEach((f, i) => {
      const p = f.properties;
      const li = h("li");
      li.append(h("div", "w-n", String(i + 1)));
      const main = h("div");
      main.append(h("p", "w-text", p.text));
      const meta = h("p", "w-meta");
      const b = (t) => Object.assign(document.createElement("b"), { textContent: t });
      meta.append(b(KIND[p.kind] || p.kind), ". ", p.witness ? p.witness : "Someone who chose not to be named", " ", BASIS[p.basis] || "", p.observed_on ? `, ${BTP.lens.shortDate(p.observed_on)}` : "", ". ",
        b(TERMS[p.terms] || p.terms), ". ", p.status === "reviewed" ? "Reviewed." : "Saved on this device only, not yet reviewed.");
      main.append(meta);
      const said = saidLine(p.maps_said);
      if (said) main.append(h("p", "w-said", said));
      li.append(main);
      if (p.status !== "reviewed") {
        const acts = h("div");
        acts.style.cssText = "display:flex;flex-direction:column;gap:6px";
        if (config.reviewRepo) {
          const a = h("a", null, "Send for review");
          a.href = issueUrl(f); a.target = "_blank"; a.rel = "noopener";
          acts.append(a);
        }
        const del = h("button", "quiet", "Remove");
        del.type = "button";
        del.addEventListener("click", () => { mine = mine.filter((x) => x !== f); saveMine(); render(); });
        acts.append(del);
        li.append(acts);
      }
      list.append(li);
    });
    $("w-empty").hidden = here.length > 0;
    $("w-where").textContent = memoryOnly
      ? "This browser is not letting the page save anything, so records will be lost when you close the tab. Save them as a file."
      : config.reviewRepo
        ? "Your records stay in this browser until you send them for review."
        : "Your records stay in this browser. A shared, reviewed record is the next thing to build; until then, save them as a file to pass them on.";
    BTP.lens.setPins(here.map((f, i) => ({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], n: i + 1 })));
  }

  function open(read) {
    draft = read;
    $("w-form").reset();
    $("w-spot").textContent = "Spot: " + geo.fmtCoord(read.lat, read.lon, 5);
    const said = saidLine(read.said);
    $("w-said").textContent = said || "";
    $("w-said").hidden = !said;
    const dlg = $("w-dialog");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    $("w-text").focus();
  }
  function close() {
    const dlg = $("w-dialog");
    if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
    draft = null;
  }

  function save(ev) {
    ev.preventDefault();
    if (!draft) return;
    const text = $("w-text").value.trim();
    if (!text) { $("w-text").focus(); return; }
    mine.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [+draft.lon.toFixed(6), +draft.lat.toFixed(6)] },
      properties: {
        id: "w-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
        kind: $("w-kind").value,
        text,
        basis: $("w-basis").value,
        observed_on: $("w-date").value || null,
        witness: $("w-who").value.trim() || null,
        terms: $("w-terms").value,
        recorded_at: new Date().toISOString(),
        provenance: "witnessed",
        maps_said: draft.said,
        status: "local"
      }
    });
    saveMine();
    close();
    render();
    document.getElementById("witness").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function exportFile() {
    if (!mine.length) { $("w-where").textContent = "There is nothing to save yet. Add a record first."; return; }
    const blob = new Blob([JSON.stringify(collection(mine), null, 2)], { type: "application/geo+json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "below-the-pixel-witness.geojson";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function start() {
    loadMine();
    await loadReviewed();
    $("w-form").addEventListener("submit", save);
    $("w-cancel").addEventListener("click", close);
    $("w-export").addEventListener("click", exportFile);
    $("w-show").addEventListener("change", (e) => BTP.lens.setShowPins(e.target.checked));
    $("w-add").addEventListener("click", () => open(BTP.lens.readAt(0.5, 0.5)));
    BTP.lens.state.onPick = open;
    render();
  }

  BTP.witness = { start, render };
})();
