/* What the global biodiversity record holds for the frame, and what it does not.
   Every row is always shown, so an empty group is stated instead of left out. */
(function () {
  const { src } = BTP;
  const NS = "http://www.w3.org/2000/svg";

  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const n = (x) => x.toLocaleString("en-GB");

  const REPTILES = ["Squamata", "Testudines", "Crocodylia", "Sphenodontia", "Reptilia"];

  function groups(d) {
    const cls = (name) => d.classes.filter((c) => c.name === name).reduce((a, c) => a + c.count, 0);
    const kingdom = (key) => (d.kingdoms.find((k) => k.key === String(key)) || { count: 0 }).count;
    const animals = kingdom(1), plants = kingdom(6), fungi = kingdom(5);
    const birds = cls("Aves"), mammals = cls("Mammalia"), amphibians = cls("Amphibia");
    const insects = cls("Insecta"), arachnids = cls("Arachnida");
    const reptiles = d.classes.filter((c) => REPTILES.includes(c.name)).reduce((a, c) => a + c.count, 0);
    const otherAnimals = Math.max(0, animals - birds - mammals - amphibians - insects - arachnids - reptiles);
    const rest = Math.max(0, d.total - animals - plants - fungi);
    return [
      ["Birds", birds],
      ["Mammals", mammals],
      ["Reptiles", reptiles],
      ["Amphibians", amphibians],
      ["Insects", insects],
      ["Spiders and other arachnids", arachnids],
      ["Other animals", otherAnimals],
      ["Plants", plants],
      ["Fungi and lichens", fungi],
      ["Everything else", rest]
    ];
  }

  function years(d) {
    const ys = d.years.map((y) => ({ year: +y.key, count: y.count })).filter((y) => y.year > 1700).sort((a, b) => a.year - b.year);
    if (!ys.length) return null;
    const first = ys[0].year, last = ys[ys.length - 1].year, span = last - first + 1;
    const max = Math.max(...ys.map((y) => y.count));
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "years");
    svg.setAttribute("viewBox", `0 0 ${span * 10} 54`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Records per year, ${first} to ${last}`);
    for (const y of ys) {
      const r = document.createElementNS(NS, "rect");
      const hgt = Math.max(1.5, (y.count / max) * 40);
      r.setAttribute("x", (y.year - first) * 10 + 1);
      r.setAttribute("y", 40 - hgt);
      r.setAttribute("width", 8);
      r.setAttribute("height", hgt);
      svg.append(r);
    }
    const wrap = h("div");
    wrap.append(svg);
    const ends = h("p", "small");
    ends.style.cssText = "display:flex;justify-content:space-between;margin:0";
    ends.append(h("span", null, String(first)), h("span", null, "records per year"), h("span", null, String(last)));
    wrap.append(ends);
    return wrap;
  }

  function render(d, frame) {
    const root = document.getElementById("ledger-body");
    root.replaceChildren();
    const km2 = ((frame.meters / 1000) ** 2).toFixed(2);

    if (!d.total) {
      const p = h("p", "ledger-lead");
      p.append("The global record holds ", Object.assign(h("b"), { textContent: "nothing at all" }), ` for these ${km2} square kilometres. No plant, animal or fungus has a single entry.`);
      root.append(p);
      return;
    }

    const rows = groups(d);
    const top = rows.reduce((a, r) => (r[1] > a[1] ? r : a), rows[0]);
    const topShare = (100 * top[1]) / d.total;
    const empty = rows.filter((r) => r[1] === 0 && r[0] !== "Everything else" && r[0] !== "Other animals").map((r) => r[0].toLowerCase());

    const lead = h("p", "ledger-lead");
    const b = (t) => Object.assign(h("b"), { textContent: t });
    lead.append(b(n(d.total)), ` records of `, b(n(d.species)), ` species in these ${km2} square kilometres. `);
    if (top[0] !== "Everything else" && top[0] !== "Other animals") lead.append(b(Math.round(topShare) + "%"), ` are ${top[0].toLowerCase()}.`);
    const left = h("div");
    left.append(lead);
    if (empty.length) {
      const p = h("p");
      p.style.color = "var(--absent)";
      p.style.fontWeight = "650";
      p.textContent = "Nothing on record for: " + empty.join(", ") + ".";
      left.append(p);
    }
    const human = d.basis.find((x) => x.key === "HUMAN_OBSERVATION");
    const machine = d.basis.find((x) => x.key === "MACHINE_OBSERVATION");
    const specimen = d.basis.find((x) => x.key === "PRESERVED_SPECIMEN");
    const bits = [];
    if (human) bits.push(`${Math.round((100 * human.count) / d.total)}% are sightings logged by people`);
    if (specimen) bits.push(`${n(specimen.count)} are museum specimens`);
    bits.push(machine ? `${n(machine.count)} come from automatic recorders or cameras` : "none come from automatic recorders or cameras");
    left.append(h("p", null, bits.join("; ") + "."));
    if (d.datasets.length && d.datasets[0].title) {
      const ds = d.datasets[0];
      left.append(h("p", null, `${Math.round((100 * ds.count) / d.total)}% of the records come from one source: ${ds.title}.`));
    }
    const yr = years(d);
    if (yr) left.append(yr);

    const table = h("table", "ledger-table");
    const head = h("thead");
    head.innerHTML = '<tr><th>Group</th><th class="num">Records</th><th><span class="vh">Share</span></th></tr>';
    table.append(head);
    const body = h("tbody");
    const max = Math.max(...rows.map((r) => r[1]));
    for (const [name, count] of rows) {
      if (name === "Everything else" && count === 0) continue;
      const tr = h("tr", count === 0 ? "zero" : null);
      tr.append(h("td", null, name), h("td", "num", count === 0 ? "none" : n(count)));
      const bar = h("td", "bar");
      const track = h("div", "track");
      if (count > 0) {
        const fill = h("div", "fill");
        fill.style.width = Math.max(0.5, (100 * count) / max) + "%";
        track.append(fill);
      }
      bar.append(track);
      tr.append(bar);
      body.append(tr);
    }
    table.append(body);

    const grid = h("div", "ledger-top");
    grid.append(left, table);
    root.append(grid);
  }

  let gen = 0;
  async function load(frame) {
    const mine = ++gen;
    const root = document.getElementById("ledger-body");
    root.replaceChildren(h("p", "pending", "Asking GBIF what is on record here"));
    BTP.ledger.data = null;
    try {
      const d = await src.gbif(frame);
      if (mine !== gen) return;
      BTP.ledger.data = d;
      BTP.ledger.rows = d.total ? groups(d) : [];
      render(d, frame);
      if (BTP.ledger.onData) BTP.ledger.onData();
    } catch (e) {
      if (mine !== gen) return;
      root.replaceChildren(h("p", "failed", (e && e.message) || "GBIF could not be read"));
    }
  }

  BTP.ledger = { load, data: null, rows: [], onData: null };
})();
