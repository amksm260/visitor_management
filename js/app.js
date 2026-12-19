// =========================================================
// AMI's Visitor Management Service — Shared JavaScript
// OS Desktop Window, Smooth Sliding Nav & Client Router
// =========================================================

const STORAGE_KEY = "gatepass_visitors";
const NAV_MEM_KEY = "ami_last_nav_page";

const PAGE_LABELS = {
  "index.html": "Home",
  "visitor-entry.html": "Entry",
  "logs.html": "Logs",
  "about.html": "About",
  "contact.html": "Contact"
};

function getPageName(href = window.location.pathname) {
  try {
    const url = new URL(href, window.location.href);
    const file = url.pathname.split("/").pop();
    return file && PAGE_LABELS[file] ? file : "index.html";
  } catch (_) {
    return "index.html";
  }
}

function getLocalDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isRecordToday(visitor) {
  const todayKey = getLocalDayKey();
  if (visitor.checkInIso) {
    const parsed = new Date(visitor.checkInIso);
    if (!Number.isNaN(parsed.getTime())) {
      return getLocalDayKey(parsed) === todayKey;
    }
  }
  return false;
}

function normalizeVisitor(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "AMI-LEGACY";
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Visitor";
  const status = raw.status === "Checked Out" ? "Checked Out" : "Checked In";
  return {
    id,
    name,
    phone: typeof raw.phone === "string" ? raw.phone : "",
    email: typeof raw.email === "string" ? raw.email : "",
    host: typeof raw.host === "string" ? raw.host : "—",
    purpose: typeof raw.purpose === "string" ? raw.purpose : "Visit",
    checkInTime: typeof raw.checkInTime === "string" ? raw.checkInTime : "—",
    checkInIso: typeof raw.checkInIso === "string" ? raw.checkInIso : "",
    checkOutTime: typeof raw.checkOutTime === "string" ? raw.checkOutTime : null,
    checkOutIso: typeof raw.checkOutIso === "string" ? raw.checkOutIso : "",
    status
  };
}

function getVisitors() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeVisitor).filter(Boolean);
  } catch (err) {
    return [];
  }
}

function saveVisitors(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "Storage unavailable" };
  }
}

function maskPhone(phone) {
  const clean = String(phone || "").replace(/\D/g, "");
  if (clean.length < 4) return clean || "—";
  return `${"*".repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}

function updateHeaderCount() {
  const countEl = document.getElementById("navActiveCount");
  if (!countEl) return;

  const visitors = getVisitors();
  const activeToday = visitors.filter(
    (v) => v.status === "Checked In" && isRecordToday(v)
  ).length;
  countEl.textContent = `${activeToday} in`;
  const chip = countEl.closest(".chip-status");
  if (chip) chip.classList.toggle("has-active", activeToday > 0);
}

function animateCounter(el, target) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const start = parseInt(el.dataset.lastVal || "0", 10) || 0;
  el.dataset.lastVal = String(target);
  if (reduce || start === target) {
    el.textContent = String(target);
    return;
  }

  const duration = 560;
  const startTime = performance.now();
  const diff = target - start;

  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(start + diff * eased));
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = String(target);
  }
  requestAnimationFrame(step);
}

function updateHomeStats() {
  const totalEl = document.getElementById("statTotal");
  const activeEl = document.getElementById("statActive");
  const outEl = document.getElementById("statOut");
  if (!totalEl || !activeEl || !outEl) return;

  const todayVisitors = getVisitors().filter(isRecordToday);
  const active = todayVisitors.filter((v) => v.status === "Checked In").length;
  const out = todayVisitors.filter((v) => v.status === "Checked Out").length;

  animateCounter(totalEl, todayVisitors.length);
  animateCounter(activeEl, active);
  animateCounter(outEl, out);
}

/* =========================================================
   Live OS Titlebar Date, Day & Time (macOS menu bar style)
   ========================================================= */
function initTitlebarClock() {
  const controls = document.querySelector(".os-window-controls");
  if (!controls || document.getElementById("osClock")) return;

  const meta = document.createElement("div");
  meta.className = "os-window-meta";
  meta.innerHTML = `<span class="os-date" id="osDate"></span><span class="os-clock" id="osClock"></span>`;
  controls.parentNode.insertBefore(meta, controls);

  const dateEl = meta.querySelector("#osDate");
  const clockEl = meta.querySelector("#osClock");
  const render = () => {
    const now = new Date();
    if (dateEl) {
      const weekday = now.toLocaleDateString(undefined, { weekday: "short" });
      const day = now.getDate();
      const month = now.toLocaleDateString(undefined, { month: "short" });
      dateEl.textContent = `${weekday} ${day} ${month}`;
    }
    if (clockEl) {
      clockEl.textContent = now.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      });
    }
  };
  render();
  setInterval(render, 15000);
}

/* =========================================================
   Subtle Pointer Spotlight Sheen on Cards (desktop only)
   ========================================================= */
function initCardSpotlight() {
  if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;

  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const card = e.target.closest(".card, .workflow-step");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
    },
    { passive: true }
  );
}

/* =========================================================
   Staggered Scroll Reveal Animations
   ========================================================= */
let revealObserver = null;

function initScrollReveals() {
  const targets = Array.from(
    document.querySelectorAll(
      "#pageContent .stat-card, #pageContent .feature-card, #pageContent .workflow-card, #pageContent .about-grid .card, #pageContent .entry-form-card, #pageContent .pass-wrap, #pageContent .logs-card, #pageContent .contact-single"
    )
  );
  if (!targets.length) return;

  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (reduce || !("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-revealed"));
    return;
  }

  if (revealObserver) revealObserver.disconnect();

  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          revealObserver?.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
  );

  targets.forEach((el, idx) => {
    el.classList.remove("is-revealed");
    el.classList.add("reveal-item");
    el.style.setProperty("--reveal-delay", `${Math.min(idx % 4, 3) * 65}ms`);
    revealObserver.observe(el);
  });
}

/* =========================================================
   AMI's Logo Halo Rim, Lens-Blur Glow & Scramble/Typewriter
   ========================================================= */
function createHaloTrack() {
  const track = document.createElement("span");
  track.className = "halo-track";
  track.setAttribute("aria-hidden", "true");
  track.innerHTML =
    '<span class="halo-glow-band"><span class="halo-blob-a"></span><span class="halo-blob-b"></span></span>';
  return track;
}

function initHaloBorders() {
  const brand = document.querySelector(".brand");
  if (!brand || brand.parentElement?.classList.contains("halo-shell")) return;

  const shell = document.createElement("span");
  shell.className = "halo-shell halo-brand-shell";
  brand.parentNode.insertBefore(shell, brand);
  shell.appendChild(createHaloTrack());
  shell.appendChild(brand);
}

function initLogoLensBlur() {
  const brand = document.querySelector(".brand");
  if (!brand || !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;

  brand.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const rect = brand.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    brand.style.setProperty("--lx", `${x.toFixed(1)}%`);
    brand.style.setProperty("--ly", `${y.toFixed(1)}%`);
  });

  brand.addEventListener("pointerleave", () => {
    brand.style.setProperty("--lx", "50%");
    brand.style.setProperty("--ly", "50%");
  });
}

function initLogoScramble() {
  const brand = document.querySelector(".brand");
  const label = brand?.querySelector("span");
  if (!brand || !label) return;

  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (reduce) return;

  const finalText = label.textContent.trim();
  const glyphs = "!○≠/■●█‡{:[※<";
  const fineHover = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;
  let scrambling = false;
  let hoverTimer = 0;
  let hovered = false;

  const setTyped = (text, showCursor) => {
    label.textContent = text;
    if (showCursor) {
      const cursor = document.createElement("i");
      cursor.className = "brand-cursor";
      cursor.setAttribute("aria-hidden", "true");
      label.appendChild(cursor);
    }
  };

  const runScramble = () => {
    scrambling = true;
    const startWidth = Math.ceil(label.getBoundingClientRect().width);
    if (startWidth > 0) {
      label.style.width = `${startWidth}px`;
      label.style.overflow = "hidden";
    }

    const totalFrames = 16;
    let frame = 0;

    const timer = setInterval(() => {
      frame++;
      const locked = Math.floor((frame / totalFrames) * finalText.length);
      let out = "";

      for (let i = 0; i < finalText.length; i++) {
        if (i < locked || finalText[i] === " ") {
          out += finalText[i];
        } else {
          out += glyphs[Math.floor(Math.random() * glyphs.length)];
        }
      }

      label.textContent = out;

      if (frame >= totalFrames) {
        clearInterval(timer);
        label.textContent = finalText;
        label.style.width = "";
        label.style.overflow = "";
        scrambling = false;
      }
    }, 48);
  };

  if (fineHover) {
    const runTypewriterCycle = () => {
      if (!hovered || scrambling) return;
      let len = finalText.length;
      let phase = "delete";

      const step = () => {
        if (!hovered || scrambling) return;

        if (phase === "delete") {
          if (len > 0) {
            len--;
            setTyped(finalText.slice(0, len), true);
            hoverTimer = setTimeout(step, 55);
          } else {
            phase = "pauseEmpty";
            setTyped("", true);
            hoverTimer = setTimeout(step, 180);
          }
        } else if (phase === "pauseEmpty") {
          phase = "type";
          hoverTimer = setTimeout(step, 40);
        } else if (phase === "type") {
          if (len < finalText.length) {
            len++;
            setTyped(finalText.slice(0, len), true);
            hoverTimer = setTimeout(step, 85);
          } else {
            phase = "delete";
            setTyped(finalText, true);
            hoverTimer = setTimeout(step, 1400);
          }
        }
      };

      setTyped(finalText, true);
      hoverTimer = setTimeout(step, 120);
    };

    brand.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      hovered = true;
      if (scrambling) return;
      const baseWidth = Math.ceil(label.getBoundingClientRect().width) + 4;
      label.style.width = `${baseWidth}px`;
      clearTimeout(hoverTimer);
      runTypewriterCycle();
    });

    brand.addEventListener("pointerleave", () => {
      hovered = false;
      clearTimeout(hoverTimer);
      if (!scrambling) {
        label.textContent = finalText;
        label.style.width = "";
      }
    });
  }

  if (document.readyState === "complete") {
    setTimeout(runScramble, 120);
  } else {
    window.addEventListener("load", () => setTimeout(runScramble, 120), { once: true });
  }
}

/* =========================================================
   Scroll-linked Grainient Palette Shifts
   ========================================================= */
let updateScrollPaletteFn = null;

function initScrollPalette() {
  const palettes = [
    ["#e6d4b5", "#f0e3ce", "#f5efe6", "#d8c9de", "#cbe0da"], // Warm gold & cream
    ["#d8c7e2", "#e8dceb", "#f3ede8", "#e5c5cf", "#c9dad6"], // Soft lilac & blush
    ["#c6dcd6", "#dcedea", "#f3eee6", "#e0cfaf", "#d2c3dc"]  // Soft mint & sand
  ];

  let activeIdx = -1;

  updateScrollPaletteFn = (force = false) => {
    if (!window.grainientInstance?.setColors) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    const idx =
      progress < 0.34 ? 0 :
      progress < 0.68 ? 1 : 2;
    if (force || idx !== activeIdx) {
      activeIdx = idx;
      window.grainientInstance.setColors(palettes[idx]);
    }
  };

  window.addEventListener("scroll", () => updateScrollPaletteFn?.(false), { passive: true });
  updateScrollPaletteFn(true);
}

/* =========================================================
   Smooth Sliding Nav Pill Indicator + Active State Sync
   ========================================================= */
let moveNavIndicatorFn = null;

function initSlidingNav() {
  const pill = document.querySelector(".nav-pill");
  if (!pill) return;

  let indicator = pill.querySelector(".nav-pill-indicator");
  if (!indicator) {
    indicator = document.createElement("li");
    indicator.className = "nav-pill-indicator";
    indicator.setAttribute("aria-hidden", "true");
    pill.prepend(indicator);
  }

  pill.classList.add("has-indicator");

  const getTargetLink = (pageName) =>
    pill.querySelector(`a[href="${pageName}"]`) ||
    pill.querySelector("a.active") ||
    pill.querySelector("a");

  const positionTo = (link, instant = false) => {
    if (!link) return;
    const pillRect = pill.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    const x = linkRect.left - pillRect.left + pill.scrollLeft;
    const w = linkRect.width;

    if (instant) {
      indicator.style.transition = "none";
      indicator.style.transform = `translate3d(${x}px, 0, 0)`;
      indicator.style.width = `${w}px`;
      indicator.style.opacity = "1";
      void indicator.offsetWidth;
      indicator.style.transition = "";
    } else {
      indicator.style.opacity = "1";
      indicator.style.transform = `translate3d(${x}px, 0, 0)`;
      indicator.style.width = `${w}px`;
    }
  };

  moveNavIndicatorFn = (pageName, instant = false) => {
    const link = getTargetLink(pageName);
    positionTo(link, instant);
  };

  const currentPage = getPageName();
  let lastPage = "";
  try {
    lastPage = sessionStorage.getItem(NAV_MEM_KEY) || "";
    sessionStorage.setItem(NAV_MEM_KEY, currentPage);
  } catch (_) {}

  // If navigated via full reload (e.g., file:///), animate cleanly from last tab!
  const prevLink = lastPage && lastPage !== currentPage ? getTargetLink(lastPage) : null;
  if (prevLink) {
    positionTo(prevLink, true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => moveNavIndicatorFn(currentPage, false));
    });
  } else {
    positionTo(getTargetLink(currentPage), true);
  }

  window.addEventListener("resize", () => moveNavIndicatorFn(getPageName(), true), { passive: true });
  document.fonts?.ready?.then(() => moveNavIndicatorFn(getPageName(), true));
}

function syncActiveChrome(pageName) {
  const label = PAGE_LABELS[pageName] || "Home";

  // Update header nav pill active link + glide indicator smoothly
  document.querySelectorAll(".nav-pill a").forEach((a) => {
    const isMatch = getPageName(a.getAttribute("href")) === pageName;
    a.classList.toggle("active", isMatch);
    if (isMatch) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  moveNavIndicatorFn?.(pageName, false);

  // Update desktop folder icons
  document.querySelectorAll(".desktop-folder").forEach((folder) => {
    const isMatch = getPageName(folder.getAttribute("href")) === pageName;
    folder.classList.toggle("is-active", isMatch);
  });

  // Update footer navigation links (both classic pill & Apple pipe links)
  document.querySelectorAll(".footer-links a, .footer-apple-links a").forEach((a) => {
    const isMatch = getPageName(a.getAttribute("href")) === pageName;
    a.classList.toggle("active", isMatch);
  });

  // Update window titlebar label
  const winTitle = document.getElementById("osWindowTitleText");
  if (winTitle) winTitle.textContent = label;

  try {
    sessionStorage.setItem(NAV_MEM_KEY, pageName);
  } catch (_) {}
}

/* =========================================================
   Re-run Page-Specific Initializers after Smooth View Swap
   ========================================================= */
function initCurrentPageModules() {
  // Destroy any active Home hero animations before re-binding
  if (window.heroDitherInstance?.destroy) {
    window.heroDitherInstance.destroy();
    window.heroDitherInstance = null;
  }
  if (typeof window.destroyHeroSlider === "function") {
    window.destroyHeroSlider();
  }

  const heroDitherCanvas = document.getElementById("heroDitherCanvas");
  if (heroDitherCanvas && typeof window.initHeroDither === "function") {
    window.heroDitherInstance = window.initHeroDither(heroDitherCanvas);
  }

  if (document.getElementById("heroSlider") && typeof window.initHeroSlider === "function") {
    window.initHeroSlider();
  }

  updateHeaderCount();
  updateHomeStats();

  if (document.getElementById("visitorForm") && typeof window.initEntryPage === "function") {
    window.initEntryPage();
  }

  if (document.getElementById("logsTableBody") && typeof window.initLogsPage === "function") {
    window.initLogsPage();
  }

  initScrollReveals();
  updateScrollPaletteFn?.(false);
}

/* =========================================================
   OS Window Controls (Smooth Roll-Up Minimize + Typewriter Credits)
   ========================================================= */
let setWindowMinimizedFn = null;

function initWindowControls() {
  const desktop = document.querySelector(".os-desktop");
  const osWindow = document.getElementById("osWindow");
  const viewport = document.getElementById("osWindowViewport");
  const minBtn = document.getElementById("winMinimizeBtn");
  const maxBtn = document.getElementById("winMaximizeBtn");

  if (!desktop || !osWindow || !viewport) return;

  // Wrap #osWindow + #minimizedBox inside .os-window-slot so the thanks box
  // ALWAYS sits directly in the window's space (well above the last folder!)
  let slot = osWindow.parentElement?.classList.contains("os-window-slot")
    ? osWindow.parentElement
    : null;
  if (!slot) {
    slot = document.createElement("div");
    slot.className = "os-window-slot";
    osWindow.parentNode.insertBefore(slot, osWindow);
    slot.appendChild(osWindow);
  }

  // Create minimized typewriter card once right beneath the rolled-up titlebar
  let minBox = document.getElementById("minimizedBox");
  if (!minBox) {
    minBox = document.createElement("section");
    minBox.id = "minimizedBox";
    minBox.className = "minimized-box";
    minBox.setAttribute("aria-live", "polite");
    minBox.setAttribute("aria-label", "Project credits");
    minBox.innerHTML = `
      <h2 class="minimized-heading" id="minHeading"></h2>
      <div class="minimized-sub" id="minSub">
        <span class="minimized-line" id="minLineA"></span>
        <span class="minimized-line" id="minLineB"></span>
        <span class="minimized-line" id="minLineC"></span>
      </div>
      <button type="button" class="minimized-restore-btn" id="minRestoreBtn">Restore Window</button>
    `;
    slot.appendChild(minBox);
  }

  const headingEl = minBox.querySelector("#minHeading");
  const lineAEl = minBox.querySelector("#minLineA");
  const lineBEl = minBox.querySelector("#minLineB");
  const lineCEl = minBox.querySelector("#minLineC");
  const restoreBtn = minBox.querySelector("#minRestoreBtn");

  const STEPS = [
    { el: headingEl, text: "👋 thanks for visiting!", speed: 52, pauseAfter: 260 },
    { el: lineAEl, text: "prepared by", speed: 34, pauseAfter: 160 },
    { el: lineBEl, text: "Abhishek Mishra (0827CS251011)", speed: 30, pauseAfter: 160 },
    { el: lineCEl, text: "and Amit Parmar (0827CS251028).", speed: 30, pauseAfter: 0 }
  ];

  let typeTimer = 0;
  let rollTimer = 0;
  let isMinimized = false;

  function stopTyping() {
    clearTimeout(typeTimer);
    typeTimer = 0;
  }

  function startTyping() {
    stopTyping();
    if (!headingEl || !lineAEl || !lineBEl || !lineCEl) return;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduce) {
      STEPS.forEach((s) => {
        s.el.textContent = s.text;
      });
      return;
    }

    STEPS.forEach((s) => {
      s.el.textContent = "";
    });

    const cursor = document.createElement("span");
    cursor.className = "type-cursor";
    cursor.setAttribute("aria-hidden", "true");

    let stepIdx = 0;
    let charIdx = 0;

    function typeNext() {
      if (!isMinimized) return;
      const step = STEPS[stepIdx];
      if (!step) return;

      const chars = Array.from(step.text);
      if (charIdx < chars.length) {
        charIdx++;
        step.el.textContent = chars.slice(0, charIdx).join("");
        step.el.appendChild(cursor);
        const ch = chars[charIdx - 1];
        const delay = ch === "(" || ch === ")" || ch === "." ? step.speed + 30 : step.speed;
        typeTimer = setTimeout(typeNext, delay);
      } else if (stepIdx < STEPS.length - 1) {
        stepIdx++;
        charIdx = 0;
        typeTimer = setTimeout(typeNext, step.pauseAfter);
      } else {
        step.el.textContent = step.text;
        step.el.appendChild(cursor);
      }
    }

    headingEl.appendChild(cursor);
    typeTimer = setTimeout(typeNext, 260);
  }

  function setMinimized(nextState) {
    if (nextState === isMinimized) return;
    isMinimized = nextState;
    clearTimeout(rollTimer);
    stopTyping();

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const barHeight = osWindow.querySelector(".os-window-bar")?.offsetHeight || 40;

    if (isMinimized) {
      const startH = osWindow.getBoundingClientRect().height;
      if (!reduce) {
        osWindow.style.height = `${startH}px`;
        void osWindow.offsetHeight;
      }
      osWindow.classList.add("is-minimized");
      if (!reduce) {
        osWindow.style.height = `${barHeight}px`;
      }
      minBtn?.setAttribute("aria-label", "Restore window");
      if (minBtn) {
        minBtn.title = "Restore";
        minBtn.textContent = "+";
      }

      minBox.classList.add("is-mounted");
      void minBox.offsetHeight;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      rollTimer = setTimeout(() => {
        minBox.classList.add("is-visible");
        startTyping();
      }, reduce ? 0 : 620);
    } else {
      minBox.classList.remove("is-visible");
      setTimeout(() => {
        if (!isMinimized) minBox.classList.remove("is-mounted");
      }, reduce ? 0 : 320);

      osWindow.style.height = `${barHeight}px`;
      osWindow.classList.remove("is-minimized");
      viewport.style.height = "";
      viewport.style.maxHeight = "";
      const targetH = Math.max(barHeight + viewport.scrollHeight, window.innerHeight - 126);

      if (!reduce) {
        void osWindow.offsetHeight;
        osWindow.style.height = `${targetH}px`;
        rollTimer = setTimeout(() => {
          osWindow.style.height = "";
          window.heroDitherInstance?.resize?.();
          window.dispatchEvent(new Event("resize"));
        }, 1080);
      } else {
        osWindow.style.height = "";
      }

      minBtn?.setAttribute("aria-label", "Minimize window");
      if (minBtn) {
        minBtn.title = "Minimize";
        minBtn.innerHTML = "&#8211;";
      }
    }
  }

  setWindowMinimizedFn = setMinimized;

  minBtn?.addEventListener("click", () => setMinimized(!isMinimized));
  restoreBtn?.addEventListener("click", () => setMinimized(false));

  // Press Escape to smoothly restore a minimized window
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isMinimized) {
      setMinimized(false);
    }
  });

  maxBtn?.addEventListener("click", () => {
    setMinimized(false);
    const maximized = desktop.classList.toggle("is-maximized");
    maxBtn.setAttribute("aria-label", maximized ? "Restore window size" : "Expand window");
    maxBtn.title = maximized ? "Restore size" : "Expand";
    setTimeout(() => {
      window.heroDitherInstance?.resize?.();
      window.dispatchEvent(new Event("resize"));
    }, 340);
  });
}

/* =========================================================
   Smooth Client-Side Router (Window & Header Selector Flow)
   ========================================================= */
function initDesktopRouter() {
  const stage = document.getElementById("pageContent");
  const osWindow = document.getElementById("osWindow");
  if (!stage) return;

  let navigating = false;
  const pageCache = new Map();

  async function navigateTo(href, pushHistory = true) {
    const targetPage = getPageName(href);
    const currentPage = getPageName();
    if (navigating) return;

    // Restore window smoothly if minimized
    setWindowMinimizedFn?.(false);

    if (targetPage === currentPage && pushHistory) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Smoothly slide header selector and highlight folder right away!
    syncActiveChrome(targetPage);

    // If opened directly via file://, fall back gracefully to normal load
    if (window.location.protocol === "file:") {
      window.location.href = href;
      return;
    }

    navigating = true;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    try {
      let html = pageCache.get(targetPage);
      if (!html) {
        const res = await fetch(targetPage, { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        html = await res.text();
        pageCache.set(targetPage, html);
      }

      const parser = new DOMParser();
      const nextDoc = parser.parseFromString(html, "text/html");
      const nextStage = nextDoc.getElementById("pageContent");
      if (!nextStage) throw new Error("Missing #pageContent");

      if (!reduce) {
        stage.classList.add("is-leaving");
        await new Promise((r) => setTimeout(r, 170));
      }

      // Swap window body & document metadata
      stage.innerHTML = nextStage.innerHTML;
      document.title = nextDoc.title || document.title;
      document.body.className = nextDoc.body.className || "";

      if (pushHistory) {
        history.pushState({ page: targetPage }, "", targetPage);
      }

      window.scrollTo({ top: 0, behavior: "auto" });
      initCurrentPageModules();

      if (!reduce) {
        stage.classList.remove("is-leaving");
        stage.classList.add("is-entering");
        void stage.offsetWidth;
        requestAnimationFrame(() => {
          stage.classList.remove("is-entering");
        });
      }
    } catch (_) {
      window.location.href = href;
    } finally {
      navigating = false;
    }
  }

  // Intercept internal page links cleanly
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest("a[href]");
    if (!link || link.target) return;

    const rawHref = link.getAttribute("href");
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;
    if (/^https?:\/\//i.test(rawHref) && !rawHref.startsWith(window.location.origin)) return;

    const page = getPageName(rawHref);
    if (!PAGE_LABELS[page]) return;

    e.preventDefault();
    navigateTo(page, true);
  });

  window.addEventListener("popstate", () => {
    navigateTo(getPageName(), false);
  });
}

/* =========================================================
   Boot
   ========================================================= */
document.addEventListener("DOMContentLoaded", () => {
  initHaloBorders();
  initLogoLensBlur();
  initLogoScramble();
  initSlidingNav();
  initTitlebarClock();
  initCardSpotlight();
  initWindowControls();
  initDesktopRouter();
  syncActiveChrome(getPageName());

  // Sync counts across open browser tabs
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      updateHeaderCount();
      updateHomeStats();
    }
  });

  // Interactive Grainient wallpaper behind the OS desktop window
  const grainientEl = document.getElementById("grainientBg");
  if (grainientEl && typeof window.initGrainient === "function") {
    window.grainientInstance = window.initGrainient(grainientEl, {
      colors: ["#e6d4b5", "#f0e3ce", "#f5efe6", "#d8c9de", "#cbe0da"],
      angle: 150,
      flow: 0.72,
      silk: 0.36,
      grainAmount: 0.06,
      stir: 1.35,
      clickSwirl: true
    });
    initScrollPalette();
  }

  // Initialize active page modules (dither hero, slider, entry form, logs table)
  initCurrentPageModules();

  // Persistent walking visitors crowd above the dark footer inside the window
  const crowdCanvas = document.getElementById("crowdCanvas");
  if (crowdCanvas && typeof window.initCrowdCanvas === "function") {
    window.initCrowdCanvas(crowdCanvas);
  }

  // Silently unlock Web Audio on first gesture; play a single soft click ONLY on desktop folders
  const unlockOnce = () => {
    if (typeof window.unlockSound === "function") window.unlockSound();
  };
  document.addEventListener("pointerdown", unlockOnce, { passive: true });
  document.addEventListener("keydown", unlockOnce, { passive: true });

  document.addEventListener("click", (e) => {
    const folder = e.target.closest(".desktop-folder");
    if (!folder || typeof window.playFolderSound !== "function") return;
    try {
      window.playFolderSound();
    } catch (_) {}
  });

  // Toggle scrolled state on header
  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = () => {
      header.classList.toggle("scrolled", window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }
});
