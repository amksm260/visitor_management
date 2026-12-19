// =========================================================
// Crowd Canvas — Walking Visitors Above Footer
// Pure requestAnimationFrame (zero GSAP) + self-hosted sheet
// =========================================================

(function () {
  const PEEPS_SHEET_URL = "images/open-peeps-sheet.png";

  /**
   * Generates a fallback sprite sheet matching the exact rows x cols grid.
   */
  function createFallbackSheet(rows, cols) {
    const cellW = 120;
    const cellH = 180;
    const sheet = document.createElement("canvas");
    sheet.width = cellW * rows;
    sheet.height = cellH * cols;
    const sctx = sheet.getContext("2d");
    if (!sctx) return sheet;

    const coats = ["#1c1a1f", "#ab9ac4", "#94bdb4", "#d1ad6c", "#d396a7", "#fbf7f2"];
    for (let r = 0; r < cols; r++) {
      for (let c = 0; c < rows; c++) {
        const x = c * cellW + cellW / 2;
        const y = r * cellH;
        const coat = coats[(c + r) % coats.length];

        sctx.save();
        sctx.lineCap = "round";
        sctx.lineJoin = "round";
        sctx.strokeStyle = "#1c1a1f";
        sctx.lineWidth = 4;

        sctx.beginPath();
        sctx.moveTo(x - 8, y + 118);
        sctx.lineTo(x - 16, y + 168);
        sctx.moveTo(x + 8, y + 118);
        sctx.lineTo(x + 18, y + 168);
        sctx.stroke();

        sctx.fillStyle = coat;
        sctx.beginPath();
        sctx.roundRect(x - 18, y + 66, 36, 56, 12);
        sctx.fill();
        sctx.stroke();

        sctx.fillStyle = "#f0e8e0";
        sctx.beginPath();
        sctx.arc(x, y + 44, 16, 0, Math.PI * 2);
        sctx.fill();
        sctx.stroke();

        sctx.restore();
      }
    }
    return sheet;
  }

  window.initCrowdCanvas = function initCrowdCanvas(canvas, options = {}) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return null;

    const rows = options.rows || 15;
    const cols = options.cols || 7;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const stage = { width: 0, height: 0, dpr: 1 };
    const allPeeps = [];
    const availablePeeps = [];
    const crowd = [];
    let rafId = 0;
    let activeSource = null;
    let sourceWidth = 0;
    let sourceHeight = 0;
    let scaledSheet = null;
    let destroyed = false;
    let inView = true;
    let lastTime = 0;

    const randomRange = (min, max) => min + Math.random() * (max - min);
    const randomIndex = (arr) => (randomRange(0, arr.length) | 0);
    const removeFromArray = (arr, i) => arr.splice(i, 1)[0];
    const removeItemFromArray = (arr, item) => {
      const idx = arr.indexOf(item);
      if (idx !== -1) removeFromArray(arr, idx);
    };
    const removeRandomFromArray = (arr) => removeFromArray(arr, randomIndex(arr));

    function resetPeep(peep) {
      const direction = Math.random() > 0.5 ? 1 : -1;
      const depthCurve = Math.random() * Math.random();

      const offsetY = 10 - 22 * depthCurve;
      const startY = stage.height - peep.drawHeight + offsetY;
      let startX;
      let endX;

      if (direction === 1) {
        startX = -peep.drawWidth;
        endX = stage.width;
        peep.scaleX = 1;
      } else {
        startX = stage.width + peep.drawWidth;
        endX = 0;
        peep.scaleX = -1;
      }

      const speed = randomRange(0.55, 1.3);
      peep.x = startX;
      peep.y = startY;
      peep.anchorY = startY;
      peep.walk = {
        startX,
        startY,
        endX,
        bobHeight: stage.width < 640 ? 5 : 7,
        duration: 10 / speed,
        elapsed: 0
      };
    }

    function buildPeeps(totalW, totalH, scale) {
      allPeeps.length = 0;
      const cellW = totalW / rows;
      const cellH = totalH / cols;
      const total = rows * cols;
      const drawW = cellW * scale;
      const drawH = cellH * scale;

      for (let i = 0; i < total; i++) {
        const col = i % rows;
        const row = (i / rows) | 0;
        allPeeps.push({
          sx: Math.round(col * cellW),
          sy: Math.round(row * cellH),
          sw: Math.round(cellW),
          sh: Math.round(cellH),
          drawWidth: drawW,
          drawHeight: drawH,
          x: 0,
          y: 0,
          anchorY: 0,
          scaleX: 1,
          walk: null
        });
      }
    }

    function buildScaledSheet(source, totalW, totalH, scale) {
      // Only create a high-quality 2x supersampled sheet if downscaling heavily;
      // otherwise render straight from the crisp 3600x2268 original PNG.
      if (scale * stage.dpr >= 0.5) return source;

      const midW = Math.max(1, Math.round(totalW * 0.5));
      const midH = Math.max(1, Math.round(totalH * 0.5));
      const mid = document.createElement("canvas");
      mid.width = midW;
      mid.height = midH;
      const mctx = mid.getContext("2d");
      if (!mctx) return source;
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = "high";
      mctx.drawImage(source, 0, 0, midW, midH);

      // Update source crop coordinates to match the 0.5x mipmap
      for (let i = 0; i < allPeeps.length; i++) {
        const p = allPeeps[i];
        p.sx = Math.round(p.sx * 0.5);
        p.sy = Math.round(p.sy * 0.5);
        p.sw = Math.round(p.sw * 0.5);
        p.sh = Math.round(p.sh * 0.5);
      }
      return mid;
    }

    function addPeepToCrowd(randomProgress = false) {
      if (!availablePeeps.length) return null;
      const peep = removeRandomFromArray(availablePeeps);
      resetPeep(peep);

      if (randomProgress && peep.walk) {
        peep.walk.elapsed = Math.random() * peep.walk.duration;
        const t = peep.walk.elapsed / peep.walk.duration;
        peep.x = peep.walk.startX + (peep.walk.endX - peep.walk.startX) * t;
      }

      crowd.push(peep);
      crowd.sort((a, b) => a.anchorY - b.anchorY);
      return peep;
    }

    function initCrowd() {
      const targetCount =
        stage.width < 640 ? 12 : stage.width < 1024 ? 22 : Math.min(allPeeps.length, 36);
      let count = 0;
      while (availablePeeps.length && count < targetCount) {
        addPeepToCrowd(true);
        count++;
      }
    }

    function renderFrame(now) {
      rafId = 0;
      if (destroyed || !inView || document.hidden || !scaledSheet) return;

      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;

      if (!reduce) {
        for (let i = 0; i < crowd.length; i++) {
          const peep = crowd[i];
          const w = peep.walk;
          if (!w) continue;
          w.elapsed += dt;
          if (w.elapsed >= w.duration) {
            removeItemFromArray(crowd, peep);
            availablePeeps.push(peep);
            addPeepToCrowd(false);
            continue;
          }
          const t = w.elapsed / w.duration;
          peep.x = w.startX + (w.endX - w.startX) * t;
          peep.y = w.startY - (0.5 - 0.5 * Math.cos(w.elapsed * Math.PI * 7)) * w.bobHeight;
        }
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const sheet = scaledSheet;
      const dpr = stage.dpr;

      for (let i = 0; i < crowd.length; i++) {
        const p = crowd[i];
        const dw = Math.round(p.drawWidth * dpr);
        const dh = Math.round(p.drawHeight * dpr);
        const dx = Math.round(p.x * dpr);
        const dy = Math.round(p.y * dpr);
        ctx.save();
        ctx.translate(dx, dy);
        if (p.scaleX < 0) ctx.scale(-1, 1);
        ctx.drawImage(sheet, p.sx, p.sy, p.sw, p.sh, 0, 0, dw, dh);
        ctx.restore();
      }

      if (!reduce) {
        rafId = requestAnimationFrame(renderFrame);
      }
    }

    function startLoop() {
      if (destroyed || reduce || !inView || document.hidden || rafId) return;
      lastTime = 0;
      rafId = requestAnimationFrame(renderFrame);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    }

    function resize(force = false) {
      if (destroyed || !activeSource) return;
      const nextWidth = canvas.clientWidth || window.innerWidth;
      const nextHeight = canvas.clientHeight || 190;

      if (!force && Math.abs(nextWidth - stage.width) < 4 && Math.abs(nextHeight - stage.height) < 20) {
        return;
      }

      stage.width = nextWidth;
      stage.height = nextHeight;
      stage.dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.round(stage.width * stage.dpr));
      canvas.height = Math.max(1, Math.round(stage.height * stage.dpr));

      const rawCellH = sourceHeight / cols;
      const scale = Math.min(0.75, (stage.height * 0.88) / rawCellH);

      buildPeeps(sourceWidth, sourceHeight, scale);
      scaledSheet = buildScaledSheet(activeSource, sourceWidth, sourceHeight, scale);

      crowd.length = 0;
      availablePeeps.length = 0;
      availablePeeps.push(...allPeeps);
      initCrowd();

      if (reduce) {
        inView = true;
        renderFrame(performance.now());
      } else if (inView) {
        startLoop();
      }
    }

    function startWithSource(source, totalW, totalH) {
      if (destroyed) return;
      activeSource = source;
      sourceWidth = totalW;
      sourceHeight = totalH;
      resize(true);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible === inView) return;
        inView = visible;
        if (inView) startLoop();
        else stopLoop();
      },
      { rootMargin: "180px 0px" }
    );
    observer.observe(canvas);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopLoop();
      else if (inView) startLoop();
    });

    const img = new Image();
    img.onload = () => startWithSource(img, img.naturalWidth, img.naturalHeight);
    img.onerror = () => {
      const fallback = createFallbackSheet(rows, cols);
      startWithSource(fallback, fallback.width, fallback.height);
    };
    img.src = options.src || PEEPS_SHEET_URL;

    const onResize = () => resize(false);
    window.addEventListener("resize", onResize);

    return {
      destroy() {
        destroyed = true;
        observer.disconnect();
        window.removeEventListener("resize", onResize);
        stopLoop();
      }
    };
  };
})();
