/* The title is resampled the way a sensor resamples the ground: every block shows
   the average of whatever lies under it. Point at a picture and the title is redrawn
   at that instrument's pixel size, with a Sentinel-2 pixel taken as 4 screen pixels. */
(function () {
  const TEXT = "Below the Pixel";
  const FONT = '"Atkinson Hyperlegible Next", Verdana, sans-serif';
  const cv = document.getElementById("title");
  const ctx = cv.getContext("2d");
  const sharp = document.createElement("canvas");
  let alpha = null;      // coverage of the sharp title, one byte per device pixel
  let block = 0;         // current block size in CSS pixels; 0 means sharp
  let dpr = 1;

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, cv.parentElement.clientWidth);
    const s = sharp.getContext("2d");
    // Fit the words to the column width, up to a ceiling, then make the canvas just tall enough.
    s.font = `800 100px ${FONT}`;
    const per100 = s.measureText(TEXT).width;
    const sizeCss = Math.min(150, (cssW / per100) * 100);
    const cssH = Math.ceil(sizeCss * 0.98);
    cv.style.height = cssH + "px";
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    cv.width = sharp.width = w;
    cv.height = sharp.height = h;
    s.clearRect(0, 0, w, h);
    s.fillStyle = "#000";
    s.font = `800 ${sizeCss * dpr}px ${FONT}`;
    s.textBaseline = "alphabetic";
    s.fillText(TEXT, 0, sizeCss * dpr * 0.78);
    const px = s.getImageData(0, 0, w, h).data;
    alpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) alpha[i] = px[i * 4 + 3];
    draw();
  }

  function draw() {
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    if (block <= 1 || !alpha) { ctx.drawImage(sharp, 0, 0); return; }
    const b = Math.max(2, Math.round(block * dpr));
    for (let y = 0; y < h; y += b) {
      for (let x = 0; x < w; x += b) {
        const x1 = Math.min(w, x + b), y1 = Math.min(h, y + b);
        let sum = 0;
        for (let yy = y; yy < y1; yy++) {
          const row = yy * w;
          for (let xx = x; xx < x1; xx++) sum += alpha[row + xx];
        }
        // Average over the full block, as a sensor averages over its full footprint.
        const a = sum / (b * b * 255);
        if (a > 0.004) { ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; ctx.fillRect(x, y, b, b); }
      }
    }
  }

  let arriving = [];
  function setBlock(b) {
    // A person pointing at a picture overrides the opening sequence.
    for (const id of arriving) clearTimeout(id);
    arriving = [];
    if (b === block) return;
    block = b;
    draw();
  }

  // One moment on load: the title comes into focus through the instruments, coarse to fine.
  function arrive() {
    const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) { block = 0; draw(); return; }
    block = 120; draw();
    const steps = [[100, 260], [12, 560], [4, 860], [0, 1160]];
    arriving = steps.map(([b, at]) => setTimeout(() => { block = b; draw(); }, at));
  }

  function start() {
    layout();
    arrive();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(layout, 120); });
  }

  const ready = document.fonts && document.fonts.load ? document.fonts.load(`800 80px ${FONT}`, TEXT) : Promise.resolve();
  ready.then(start, start);

  BTP.title = {
    // metres per pixel of the instrument being pointed at; 0 returns the sharp title
    resample(metres) { setBlock(metres ? Math.max(2, Math.round((metres / 10) * 4)) : 0); }
  };
})();
