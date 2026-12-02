/* Below the Pixel: settings you can change without touching the rest of the code. */
window.BTP = window.BTP || {};

BTP.config = {
  // Where the observatory opens. Any place on Earth works; this is only the starting view.
  site: { name: "Asola Bhatti Wildlife Sanctuary, Delhi", lat: 28.4547, lon: 77.2296 },

  // Side of the square frame on the ground, in metres. 2560 m = 256 Sentinel-2 pixels.
  frameMeters: 2560,

  // Side of the wider "where" view, in metres.
  contextMeters: 25600,

  // A satellite pass counts as a clear view when the whole scene is under this cloud percentage.
  clearCloudPct: 20,

  // GitHub repository that reviews witness records, as "owner/name".
  // Leave empty until the repository exists; records then stay on the witness's own device.
  reviewRepo: "",

  version: "0.1"
};
