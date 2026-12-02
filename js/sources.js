/* Every outside archive the observatory reads from. All of them are public and
   need no key. Nothing on the page is mocked: if an archive cannot be reached,
   the page says so instead of drawing a stand-in. */
(function () {
  const STAC = "https://planetarycomputer.microsoft.com/api/stac/v1";
  const DATA = "https://planetarycomputer.microsoft.com/api/data/v1";
  const GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi";
  const EOX = "https://tiles.maps.eox.at/wms";
  const GBIF = "https://api.gbif.org/v1";
  const NOMINATIM = "https://nominatim.openstreetmap.org";

  function host(url) {
    try { return new URL(url).hostname; } catch (e) { return "the archive"; }
  }

  async function fetchT(url, opts = {}, ms = 60000) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { ...opts, signal: ctl.signal });
      if (!r.ok) throw new Error(`${host(url)} answered with error ${r.status}`);
      return r;
    } catch (e) {
      if (e.name === "AbortError") throw new Error(`${host(url)} did not answer in time`);
      if (e instanceof TypeError) throw new Error(`Could not reach ${host(url)}`);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function json(url, opts) {
    return (await fetchT(url, opts)).json();
  }

  // Decode an image without colour management, so pixel values arrive untouched.
  // Archives occasionally send a damaged picture; ask once more before giving up.
  async function bitmap(url) {
    for (let attempt = 0; ; attempt++) {
      const blob = await (await fetchT(url)).blob();
      try {
        return await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      } catch (e) {
        if (attempt >= 1) throw new Error(`${host(url)} sent a picture that could not be read`);
        await new Promise((r) => setTimeout(r, 900));
      }
    }
  }

  function isoDay(d) {
    return d.toISOString().slice(0, 10);
  }

  const src = {
    isoDay,

    /* ---- Planetary Computer: catalogue search ---- */
    async stac(body) {
      const res = await json(`${STAC}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      return res.features || [];
    },

    // Every pass of a satellite over one point during the last `days` days.
    async passes(collection, lat, lon, days = 365) {
      const end = new Date();
      const start = new Date(end.getTime() - days * 864e5);
      const feats = await src.stac({
        collections: [collection],
        intersects: { type: "Point", coordinates: [lon, lat] },
        datetime: `${isoDay(start)}T00:00:00Z/${isoDay(end)}T23:59:59Z`,
        limit: 400,
        sortby: [{ field: "datetime", direction: "desc" }],
        fields: {
          include: ["id", "properties.datetime", "properties.eo:cloud_cover", "properties.platform"],
          exclude: ["assets", "links", "geometry", "bbox"]
        }
      });
      // Several scenes can share a day; keep the clearest one per day.
      const byDay = new Map();
      for (const f of feats) {
        const day = f.properties.datetime.slice(0, 10);
        const cloud = f.properties["eo:cloud_cover"];
        const item = { id: f.id, day, cloud: typeof cloud === "number" ? cloud : null, platform: f.properties.platform };
        const prev = byDay.get(day);
        if (!prev || (item.cloud ?? 101) < (prev.cloud ?? 101)) byDay.set(day, item);
      }
      return { start: isoDay(start), end: isoDay(end), days, list: [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1)) };
    },

    // The single item of an annual map that covers a point in a given year.
    async annualItem(collection, lat, lon, year) {
      const feats = await src.stac({
        collections: [collection],
        intersects: { type: "Point", coordinates: [lon, lat] },
        datetime: `${year}-06-01T00:00:00Z/${year}-06-30T00:00:00Z`,
        limit: 5,
        fields: { include: ["id", "properties.start_datetime"], exclude: ["assets", "links", "geometry", "bbox"] }
      });
      if (!feats.length) throw new Error("This map has no data for this place");
      return feats[0].id;
    },

    /* ---- Planetary Computer: pixels for the frame ---- */
    frameUrl(f, size, query) {
      return `${DATA}/item/bbox/${f.w},${f.s},${f.e},${f.n}/${size}x${size}.png?${query}` +
        "&resampling=nearest&reproject=nearest&dst_crs=epsg:3857";
    },
    sentinelUrl(f, size, item) {
      return src.frameUrl(f, size, `collection=sentinel-2-l2a&item=${encodeURIComponent(item)}` +
        "&assets=visual&asset_bidx=visual%7C1,2,3&nodata=0");
    },
    landsatUrl(f, size, item) {
      const formula = encodeURIComponent("gamma RGB 2.7, saturation 1.5, sigmoidal RGB 15 0.55");
      return src.frameUrl(f, size, `collection=landsat-c2-l2&item=${encodeURIComponent(item)}` +
        `&assets=red&assets=green&assets=blue&color_formula=${formula}&nodata=0`);
    },
    classUrl(f, size, collection, item, asset) {
      return src.frameUrl(f, size, `collection=${collection}&item=${encodeURIComponent(item)}&assets=${asset}`);
    },

    // Raw class codes for the frame: one byte per pixel, plus a mask of where data exists.
    async classGrid(url, size) {
      const bmp = await bitmap(url);
      const cv = document.createElement("canvas");
      cv.width = cv.height = size;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bmp, 0, 0, size, size);
      const px = ctx.getImageData(0, 0, size, size).data;
      const data = new Uint8Array(size * size);
      const mask = new Uint8Array(size * size);
      for (let i = 0; i < size * size; i++) {
        data[i] = px[i * 4];
        mask[i] = px[i * 4 + 3] > 0 ? 1 : 0;
      }
      return { data, mask, size };
    },

    bitmap,

    /* ---- NASA GIBS: MODIS daily image for the frame ---- */
    modisUrl(f, size, day) {
      const b = f.merc.join(",");
      return `${GIBS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor` +
        `&STYLES=&CRS=EPSG:3857&BBOX=${b}&WIDTH=${size}&HEIGHT=${size}&FORMAT=image/png&TIME=${day}`;
    },

    /* ---- EOX: wide view with place names, used only to choose where to look ---- */
    contextUrl(f, size) {
      const b = f.merc.join(",");
      return `${EOX}?service=WMS&request=GetMap&version=1.1.1&layers=s2cloudless_3857,overlay_bright_3857` +
        `&styles=&srs=EPSG:3857&bbox=${b}&width=${size}&height=${size}&format=image/jpeg`;
    },

    /* ---- GBIF: what is on record as living inside the frame ---- */
    async gbif(f) {
      const q = `${GBIF}/occurrence/search?decimalLatitude=${f.s},${f.n}&decimalLongitude=${f.w},${f.e}` +
        "&hasCoordinate=true&limit=0" +
        "&facet=classKey&facet=kingdomKey&facet=basisOfRecord&facet=year&facet=datasetKey&facet=speciesKey" +
        "&classKey.facetLimit=60&year.facetLimit=300&datasetKey.facetLimit=3&speciesKey.facetLimit=5000";
      const d = await json(q);
      const facet = (name) => {
        const f2 = (d.facets || []).find((x) => x.field === name);
        return f2 ? f2.counts.map((c) => ({ key: c.name, count: c.count })) : [];
      };
      const out = {
        total: d.count,
        classes: facet("CLASS_KEY"),
        kingdoms: facet("KINGDOM_KEY"),
        basis: facet("BASIS_OF_RECORD"),
        years: facet("YEAR"),
        datasets: facet("DATASET_KEY"),
        species: facet("SPECIES_KEY").length
      };
      // Names for the classes and datasets that actually occur here.
      await Promise.all([
        ...out.classes.map(async (c) => {
          try { c.name = (await json(`${GBIF}/species/${c.key}`)).canonicalName; } catch (e) { c.name = null; }
        }),
        ...out.datasets.map(async (ds) => {
          try { ds.title = (await json(`${GBIF}/dataset/${ds.key}`)).title; } catch (e) { ds.title = null; }
        })
      ]);
      return out;
    },

    /* ---- OpenStreetMap Nominatim: place names ---- */
    async findPlace(text) {
      const r = await json(`${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=1&accept-language=en`);
      if (!r.length) return null;
      return { lat: parseFloat(r[0].lat), lon: parseFloat(r[0].lon), name: r[0].display_name };
    },
    async namePlace(lat, lon) {
      const r = await json(`${NOMINATIM}/reverse?lat=${lat}&lon=${lon}&format=jsonv2&zoom=14&accept-language=en`);
      return r && r.display_name ? r.display_name : null;
    }
  };

  BTP.src = src;
})();
