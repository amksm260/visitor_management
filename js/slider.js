// =========================================================
// 3-Slide Hero Switcher (Clean fade & subtle horizontal glide)
// Auto-advances every 6.5s, pauses on hover/focus/touch
// Re-initializable for smooth SPA page transitions
// =========================================================

(function () {
  const AUTO_INTERVAL_MS = 6500;
  const DURATION_MS = 520;
  let activeCleanup = null;

  function initHeroSlider() {
    if (typeof activeCleanup === "function") {
      activeCleanup();
      activeCleanup = null;
    }

    const hero = document.getElementById("heroSlider");
    if (!hero) return;

    const slides = Array.from(hero.querySelectorAll(".hero-slide"));
    const dashes = Array.from(hero.querySelectorAll(".slider-dash"));
    const prevBtn = document.getElementById("heroPrev");
    const nextBtn = document.getElementById("heroNext");
    const hintEl = document.getElementById("heroStepHint");
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    if (!slides.length) return;

    let current = 0;
    let switching = false;
    let interactionPaused = false;
    let autoTimer = 0;
    let finishTimer = 0;
    let touchStartX = 0;
    let touchStartY = 0;

    function updateDashes(index) {
      dashes.forEach((dash, i) => {
        const active = i === index;
        dash.classList.toggle("active", active);
        dash.setAttribute("aria-selected", String(active));
      });
      slides.forEach((slide, i) => {
        slide.setAttribute("aria-hidden", String(i !== index));
      });
      if (hintEl) {
        hintEl.textContent = `0${index + 1} / 0${slides.length}`;
      }
    }

    function finishSwitch(toIdx) {
      clearTimeout(finishTimer);
      slides.forEach((slide, i) => {
        const isCurrent = i === toIdx;
        slide.classList.toggle("is-active", isCurrent);
        slide.style.transition = "";
        slide.style.opacity = "";
        slide.style.transform = "";
        slide.style.zIndex = "";
        slide.style.visibility = isCurrent ? "visible" : "hidden";
        slide.style.pointerEvents = isCurrent ? "auto" : "none";
      });
      switching = false;
      current = toIdx;
      updateDashes(toIdx);
    }

    function restartTimer() {
      clearInterval(autoTimer);
      if (reduce || interactionPaused || document.hidden) return;
      autoTimer = setInterval(() => {
        goTo(current + 1, 1, false);
      }, AUTO_INTERVAL_MS);
    }

    function goTo(nextIndex, direction, userTriggered = true) {
      const target = (nextIndex + slides.length) % slides.length;
      if (target === current && !switching) return;

      if (userTriggered) {
        restartTimer();
      }

      if (switching) {
        finishSwitch(current);
      }

      const dir = direction || (target > current ? 1 : -1);
      const fromSlide = slides[current];
      const toSlide = slides[target];

      if (window.heroDitherInstance?.setSlide) {
        window.heroDitherInstance.setSlide(target);
      }

      if (reduce) {
        finishSwitch(target);
        return;
      }

      switching = true;
      current = target;
      updateDashes(target);

      const ease = "cubic-bezier(0.22, 0.8, 0.24, 1)";

      fromSlide.style.visibility = "visible";
      fromSlide.style.zIndex = "1";
      fromSlide.style.pointerEvents = "none";
      fromSlide.style.transition = `opacity ${DURATION_MS}ms ${ease}, transform ${DURATION_MS}ms ${ease}`;
      fromSlide.style.opacity = "1";
      fromSlide.style.transform = "translate3d(0, 0, 0)";

      toSlide.style.visibility = "visible";
      toSlide.style.zIndex = "2";
      toSlide.style.pointerEvents = "auto";
      toSlide.style.transition = "none";
      toSlide.style.opacity = "0";
      toSlide.style.transform = `translate3d(${dir * 28}px, 0, 0)`;

      void toSlide.offsetWidth;

      toSlide.style.transition = `opacity ${DURATION_MS}ms ${ease}, transform ${DURATION_MS}ms ${ease}`;
      fromSlide.style.opacity = "0";
      fromSlide.style.transform = `translate3d(${-dir * 28}px, 0, 0)`;
      toSlide.style.opacity = "1";
      toSlide.style.transform = "translate3d(0, 0, 0)";

      finishTimer = setTimeout(() => {
        finishSwitch(target);
      }, DURATION_MS + 30);
    }

    const onPrev = () => goTo(current - 1, -1, true);
    const onNext = () => goTo(current + 1, 1, true);
    prevBtn?.addEventListener("click", onPrev);
    nextBtn?.addEventListener("click", onNext);

    dashes.forEach((dash, index) => {
      dash.addEventListener("click", () => {
        if (index === current) return;
        goTo(index, index > current ? 1 : -1, true);
      });
    });

    const onKeyDown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (window.scrollY > window.innerHeight * 0.5) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(current + 1, 1, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(current - 1, -1, true);
      }
    };

    const onEnter = (e) => {
      if (e.pointerType !== "mouse") return;
      interactionPaused = true;
      clearInterval(autoTimer);
    };
    const onLeave = (e) => {
      if (e.pointerType !== "mouse") return;
      interactionPaused = false;
      restartTimer();
    };
    const onFocusIn = () => {
      interactionPaused = true;
      clearInterval(autoTimer);
    };
    const onFocusOut = (e) => {
      if (!hero.contains(e.relatedTarget)) {
        interactionPaused = false;
        restartTimer();
      }
    };
    const onTouchStart = (e) => {
      interactionPaused = true;
      clearInterval(autoTimer);
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    };
    const onTouchEnd = (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
        goTo(current + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1, true);
      }
      interactionPaused = false;
      restartTimer();
    };
    const onVisibility = () => {
      if (document.hidden) clearInterval(autoTimer);
      else restartTimer();
    };

    window.addEventListener("keydown", onKeyDown);
    hero.addEventListener("pointerenter", onEnter);
    hero.addEventListener("pointerleave", onLeave);
    hero.addEventListener("focusin", onFocusIn);
    hero.addEventListener("focusout", onFocusOut);
    hero.addEventListener("touchstart", onTouchStart, { passive: true });
    hero.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    updateDashes(0);
    restartTimer();

    activeCleanup = () => {
      clearInterval(autoTimer);
      clearTimeout(finishTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }

  window.initHeroSlider = initHeroSlider;
  window.destroyHeroSlider = () => {
    if (typeof activeCleanup === "function") {
      activeCleanup();
      activeCleanup = null;
    }
  };

  document.addEventListener("DOMContentLoaded", initHeroSlider);
})();
