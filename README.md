# Below the Pixel

An observatory of what sensors miss. Prototype 0.1.

Pick any place on Earth. The page shows the same 2.56 km square as each sensing
system sees it, then shows what all of them leave out.

Everything loads live from public archives. Nothing is mocked, no key is needed,
there is no build step and no JavaScript dependency.

## What it does

1. **Measured from orbit.** MODIS (250 m), Landsat (30 m) and Sentinel-2 (10 m)
   pictures of the same square, each drawn at its real pixel size with no smoothing.
2. **Decided by models.** Three land-cover maps of the same square: ESA CCI (300 m),
   ESA WorldCover (10 m) and Impact Observatory / Esri (10 m). The page reads the
   raw class codes and computes, pixel by pixel, where the two 10 m maps disagree.
3. **How often each one looked.** Every Sentinel-2 and Landsat pass over the place in
   the last 365 days, which passes were clear, and the longest wait for a clear view.
4. **Recorded by naturalists.** Everything GBIF holds for the square, by group, with
   empty groups stated instead of hidden.
5. **Told by people who know the place.** Anyone can add a record at a spot. Each
   record keeps who said it, how they know and the terms they set, and stores what
   the maps claimed about that spot. Records never mix with instrument data.

## Run it

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly also works.

## Put it online

It is a static site. Push the folder to a GitHub repository, then either:

- **Vercel:** import the repository, framework preset "Other", no build command,
  output directory left as the root.
- **GitHub Pages:** Settings, Pages, deploy from the main branch, root folder.

To link to a place, add `#latitude,longitude` to the address,
for example `#23.55,69.70`.

## Settings

`js/config.js` holds the starting place, the frame size, the cloud threshold for a
"clear" pass, and `reviewRepo`. Set `reviewRepo` to `owner/name` of a GitHub
repository and every unreviewed record gets a "Send for review" link that opens a
prefilled issue there. Records marked sensitive have their location rounded to about
a kilometre before they leave the witness's device. Reviewed records go in
`data/witness.geojson` and are then shown to everyone.

## Files

| File | Job |
|---|---|
| `index.html`, `css/style.css` | Page and styles |
| `js/config.js` | Settings |
| `js/geo.js` | The frame: one square shared by every source |
| `js/sources.js` | Every outside archive the page reads |
| `js/classes.js` | Land-cover legends and the translation used to compare them |
| `js/lens.js` | Pictures, map comparison, pointing and readout |
| `js/calendar.js` | Passes over the last year |
| `js/ledger.js` | GBIF records by group |
| `js/witness.js` | Records from people |
| `js/title.js` | The title, resampled at each instrument's pixel size |
| `js/main.js` | Choosing a place and reloading everything |
| `data/witness.geojson` | Reviewed records (empty for now) |

## Data sources

| Source | Terms | Read through |
|---|---|---|
| MODIS Terra corrected reflectance, NASA | Free and open | NASA GIBS |
| Landsat Collection 2 Level 2, USGS and NASA | Public domain | Microsoft Planetary Computer |
| Sentinel-2 Level 2A, ESA / Copernicus | Free, full and open | Microsoft Planetary Computer |
| ESA CCI Land Cover 2020 | Free with credit | Microsoft Planetary Computer |
| ESA WorldCover 2021 v200 | CC BY 4.0 | Microsoft Planetary Computer |
| Impact Observatory / Esri annual land cover v02 | CC BY 4.0 | Microsoft Planetary Computer |
| GBIF occurrence records | Per dataset: CC0, CC BY or CC BY-NC | GBIF API |
| Sentinel-2 cloudless 2016 and place names, EOX and OpenStreetMap | CC BY 4.0, ODbL | EOX Maps |
| Nominatim place search, OpenStreetMap | ODbL | Nominatim |

## Limits

- "Clear" is judged on the whole satellite scene, not on the frame.
- Comparing maps needs a translation between their class lists. The translation is in
  `js/classes.js` and printed on the page. It is a judgement and can be argued with.
- The 300 m map describes 2020; the 10 m maps describe 2021.
- GBIF shows where naturalists go, not where life is.
- Each archive colours its pictures with its own recipe.
- A frame that straddles the edge of a map tile shows data for one tile only.

## Not built yet

- Shared review and publication of records from people. Today they stay in the
  browser of the person who wrote them, or go to GitHub issues if `reviewRepo` is set.
- Ground instruments (audio recorders) beside the orbital ones.
- National classifications such as India's wasteland categories.
- Cloud cover measured inside the frame, and cloud for MODIS.
- Independence from a single data host. Most pixels are read through Microsoft's
  Planetary Computer; the sources themselves are open and could be mirrored.

## Values seen on 2 December 2026

These change as the archives update. They are here so a reader can check the page
against a known reading.

| Place | 10 m maps disagree | Sentinel-2 clear days | GBIF records in the frame |
|---|---|---|---|
| Asola Bhatti Wildlife Sanctuary, Delhi (`#28.4547,77.2296`) | 24% | 35 of 365 | 244, 93% birds, no plants |
| Kutch, north of Bhuj (`#23.55,69.70`) | 90% | 53 of 365 | none |
| Tempelhofer Feld, Berlin (`#52.4730,13.4010`) | 28% | 39 of 365 | 61,767 |

## Licence

Code: MIT. Typeface: Atkinson Hyperlegible Next, SIL Open Font Licence
(`fonts/OFL-LICENSE.txt`).
