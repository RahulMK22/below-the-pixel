/* Land-cover legends, exactly as each producer publishes them, plus the shared
   vocabulary used to compare them. The mapping to shared classes is a judgement,
   so it is written out here in full and shown on the page. */
(function () {
  // Shared classes used only for comparison.
  const SHARED = {
    trees: "Trees",
    range: "Shrub and grass",
    crops: "Crops",
    built: "Built",
    bare: "Bare ground",
    water: "Water",
    wetland: "Wetland",
    snow: "Snow and ice"
  };

  // ESA WorldCover 2021 v200 (10 m).  code: [name, colour, shared class]
  const WC = {
    10: ["Tree cover", "#006400", "trees"],
    20: ["Shrubland", "#ffbb22", "range"],
    30: ["Grassland", "#ffff4c", "range"],
    40: ["Cropland", "#f096ff", "crops"],
    50: ["Built-up", "#fa0000", "built"],
    60: ["Bare or sparse vegetation", "#b4b4b4", "bare"],
    70: ["Snow and ice", "#f0f0f0", "snow"],
    80: ["Permanent water", "#0064c8", "water"],
    90: ["Herbaceous wetland", "#0096a0", "wetland"],
    95: ["Mangroves", "#00cf75", "wetland"],
    100: ["Moss and lichen", "#fae6a0", "range"]
  };

  // Impact Observatory / Esri annual land cover v02 (10 m).
  const IO = {
    1: ["Water", "#419bdf", "water"],
    2: ["Trees", "#397d49", "trees"],
    4: ["Flooded vegetation", "#7a87c6", "wetland"],
    5: ["Crops", "#e49635", "crops"],
    7: ["Built area", "#c4281b", "built"],
    8: ["Bare ground", "#a59b8f", "bare"],
    9: ["Snow and ice", "#a8ebff", "snow"],
    10: ["Clouds", "#616161", null],
    11: ["Rangeland", "#e3e2c3", "range"]
  };

  // ESA CCI / Copernicus C3S Land Cover (300 m), UN Land Cover Classification System.
  const CCI = {
    10: ["Cropland, rainfed", "#ffff64", "crops"],
    11: ["Cropland, rainfed, herbaceous", "#ffff64", "crops"],
    12: ["Cropland, rainfed, tree or shrub", "#ffff00", "crops"],
    20: ["Cropland, irrigated", "#aaf0f0", "crops"],
    30: ["Mosaic: mostly cropland, some natural vegetation", "#dcf064", "crops"],
    40: ["Mosaic: mostly natural vegetation, some cropland", "#c8c864", "range"],
    50: ["Tree cover, broadleaved evergreen", "#006400", "trees"],
    60: ["Tree cover, broadleaved deciduous", "#00a000", "trees"],
    61: ["Tree cover, broadleaved deciduous, closed", "#00a000", "trees"],
    62: ["Tree cover, broadleaved deciduous, open", "#aac800", "trees"],
    70: ["Tree cover, needleleaved evergreen", "#003c00", "trees"],
    71: ["Tree cover, needleleaved evergreen, closed", "#003c00", "trees"],
    72: ["Tree cover, needleleaved evergreen, open", "#005000", "trees"],
    80: ["Tree cover, needleleaved deciduous", "#285000", "trees"],
    81: ["Tree cover, needleleaved deciduous, closed", "#285000", "trees"],
    82: ["Tree cover, needleleaved deciduous, open", "#286400", "trees"],
    90: ["Tree cover, mixed leaf type", "#788200", "trees"],
    100: ["Mosaic: mostly tree and shrub, some herbaceous", "#8ca000", "trees"],
    110: ["Mosaic: mostly herbaceous, some tree and shrub", "#be9600", "range"],
    120: ["Shrubland", "#966400", "range"],
    121: ["Shrubland, evergreen", "#784b00", "range"],
    122: ["Shrubland, deciduous", "#966400", "range"],
    130: ["Grassland", "#ffb432", "range"],
    140: ["Lichens and mosses", "#ffdcd2", "range"],
    150: ["Sparse vegetation", "#ffebaf", "bare"],
    151: ["Sparse tree cover", "#ffc864", "bare"],
    152: ["Sparse shrub cover", "#ffd278", "bare"],
    153: ["Sparse herbaceous cover", "#ffebaf", "bare"],
    160: ["Tree cover, flooded, fresh or brackish water", "#00785a", "wetland"],
    170: ["Tree cover, flooded, saline water", "#009678", "wetland"],
    180: ["Shrub or herbaceous cover, flooded", "#00dc82", "wetland"],
    190: ["Urban", "#c31400", "built"],
    200: ["Bare areas", "#fff5d7", "bare"],
    201: ["Bare areas, consolidated", "#dcdcdc", "bare"],
    202: ["Bare areas, unconsolidated", "#fff5d7", "bare"],
    210: ["Water", "#0046c8", "water"],
    220: ["Permanent snow and ice", "#ffffff", "snow"]
  };

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  BTP.classes = { SHARED, WC, IO, CCI, hexToRgb };
})();
