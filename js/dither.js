// =========================================================
// Animated Halftone / Bayer Dither Wave Canvas for Hero
// Crisp diagonal pixel-dot field inspired by editorial print
// =========================================================

(function () {
  // 4x4 Bayer ordered dithering threshold matrix (0..15 normalized to 0..1)
  const BAYER_4X4 = [
    [0 / 16, 8 / 16, 2 / 16, 10 / 16],
    [12 / 16, 4 / 16, 14 / 16, 6 / 16],
    [3 / 16, 11 / 16, 1 / 16, 9 / 16],
    [15 / 16, 7 / 16, 13 / 16, 5 / 16]
  ];

  // Subtle neutral ink tints per slide (kept understated and print-like)
  const SLIDE_INKS = [
    [28, 24, 24], // Warm charcoal
    [40, 32, 48], // Soft plum charcoal
    [26, 40, 36]  // Soft sage charcoal
  ];

  window.initHeroDither = function initHeroDither(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return null;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const container = canvas.parentElement;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let inView = true;
    let time = 0;
    let lastTs = 0;

    let currentInk = [...SLIDE_INKS[0]];
    let targetInk = [...SLIDE_INKS[0]];

    function resize() {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width));
      const nextH = Math.max(1, Math.round(rect.height));
      if (nextW === width && nextH === height) return;

      width = nextW;
      height = nextH;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);

      const isMobile = width <= 820;
      const cell = isMobile ? 8 : 7;
      const dotSize = isMobile ? 4.5 : 4.5;
      const cols = Math.ceil(width / cell);
      const rows = Math.ceil(height / cell);

      const r = Math.round(currentInk[0]);
      const g = Math.round(currentInk[1]);
      const b = Math.round(currentInk[2]);

      const cx = width * 0.5;
      const cy = height * 0.48;
      const invW = 1 / Math.max(1, width);
      const invH = 1 / Math.max(1, height);

      // Draw in two subtle alpha buckets for speed while preserving crisp tonal texture
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.065)`;
      ctx.beginPath();
      const strongDots = [];

      for (let row = 0; row < rows; row++) {
        const y = row * cell;
        const ny = y * invH;
        const bayerRow = BAYER_4X4[row & 3];

        for (let col = 0; col < cols; col++) {
          const x = col * cell;
          const nx = x * invW;

          // Diagonal flowing wave bands matching editorial dithered pattern
          const diag = nx * 1.15 - ny * 0.85;
          const wave1 = Math.sin(diag * 11.5 - time * 0.55) * 0.5 + 0.5;
          const wave2 = Math.sin((nx * 0.6 + ny * 0.9) * 7.2 + time * 0.35) * 0.5 + 0.5;
          const ridge = wave1 * 0.65 + wave2 * 0.35;

          // Calm down the dots softly behind the centered headline so copy stays effortless to read
          const dx = (x - cx) * invW * 1.7;
          const dy = (y - cy) * invH * 1.65;
          const distSq = dx * dx + dy * dy;
          const centerClear = Math.min(1, Math.max(0.28, (distSq - 0.04) * 1.35 + 0.28));

          // Slightly enrich the outer left/right flanks
          const edgeBoost = 0.72 + Math.min(0.45, Math.abs(nx - 0.5) * 0.9);
          const intensity = Math.pow(ridge, 1.35) * centerClear * edgeBoost * 0.62;

          const threshold = bayerRow[col & 3];
          if (intensity > threshold) {
            if (intensity - threshold > 0.24) {
              strongDots.push(x, y);
            } else {
              ctx.rect(x, y, dotSize, dotSize);
            }
          }
        }
      }
      ctx.fill();

      if (strongDots.length) {
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.115)`;
        ctx.beginPath();
        for (let i = 0; i < strongDots.length; i += 2) {
          ctx.rect(strongDots[i], strongDots[i + 1], dotSize, dotSize);
        }
        ctx.fill();
      }
    }

    function tick(now) {
      rafId = 0;
      if (!inView || document.hidden || reduce) return;

      // Throttle subtly on mobile for crisp battery efficiency
      const isMobile = width <= 820;
      if (isMobile && lastTs && now - lastTs < 48) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      time += dt;

      // Smooth ink color interpolation when switching slides
      for (let i = 0; i < 3; i++) {
        currentInk[i] += (targetInk[i] - currentInk[i]) * Math.min(1, dt * 4);
      }

      draw();
      rafId = requestAnimationFrame(tick);
    }

    function start() {
      if (!rafId && inView && !document.hidden && !reduce) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) start();
      },
      { threshold: 0 }
    );
    if (container) observer.observe(container);

    const onResize = () => resize();
    const onVisibility = () => {
      if (!document.hidden && inView && !destroyed) start();
    };
    let destroyed = false;

    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    resize();
    start();

    return {
      setSlide(index) {
        const next = SLIDE_INKS[index % SLIDE_INKS.length] || SLIDE_INKS[0];
        targetInk = [...next];
        if (reduce) {
          currentInk = [...targetInk];
          draw();
        }
      },
      resize,
      destroy() {
        destroyed = true;
        cancelAnimationFrame(rafId);
        rafId = 0;
        observer.disconnect();
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  };
})();
