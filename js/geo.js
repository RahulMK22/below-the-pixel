/* Geometry: one square frame on the ground, shared by every sensing system. */
(function () {
  const R = 6378137;
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  const geo = {
    toMerc(lon, lat) {
      return [rad(lon) * R, Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) * R];
    },
    toLonLat(x, y) {
      return [deg(x / R), deg(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2)];
    },

    // A square of `meters` on the ground, centred on lat/lon. Web Mercator stretches
    // distances by 1/cos(latitude), so the square is widened by that factor in map units.
    frame(lat, lon, meters) {
      const [mx, my] = geo.toMerc(lon, lat);
      const hm = meters / 2 / Math.cos(rad(lat));
      const [w, s] = geo.toLonLat(mx - hm, my - hm);
      const [e, n] = geo.toLonLat(mx + hm, my + hm);
      return { lat, lon, meters, mx, my, hm, w, s, e, n, merc: [mx - hm, my - hm, mx + hm, my + hm] };
    },

    // u, v run 0..1 from the top-left corner of a frame.
    uvToLonLat(f, u, v) {
      return geo.toLonLat(f.merc[0] + u * 2 * f.hm, f.merc[3] - v * 2 * f.hm);
    },
    lonLatToUv(f, lon, lat) {
      const [x, y] = geo.toMerc(lon, lat);
      return [(x - f.merc[0]) / (2 * f.hm), (f.merc[3] - y) / (2 * f.hm)];
    },

    fmtCoord(lat, lon, places = 4) {
      const ns = lat >= 0 ? "N" : "S";
      const ew = lon >= 0 ? "E" : "W";
      return `${Math.abs(lat).toFixed(places)}° ${ns}, ${Math.abs(lon).toFixed(places)}° ${ew}`;
    }
  };

  BTP.geo = geo;
})();
