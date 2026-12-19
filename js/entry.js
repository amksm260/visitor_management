// =========================================================
// Visitor Entry Validation, QR Pass Generation & Safe Save
// =========================================================

function initEntryPage() {
  const form = document.getElementById("visitorForm");
  if (!form || form.dataset.bound === "true") return;
  form.dataset.bound = "true";

  const nameInput = document.getElementById("visitorName");
  const phoneInput = document.getElementById("visitorPhone");
  const emailInput = document.getElementById("visitorEmail");
  const hostInput = document.getElementById("visitorHost");
  const purposeInput = document.getElementById("visitorPurpose");

  const banner = document.getElementById("entrySuccessBanner");
  const passCard = document.getElementById("passCard");
  const passStatusPill = document.getElementById("passStatusPill");
  const passIdEl = document.getElementById("passId");
  const passNameEl = document.getElementById("passName");
  const passPhoneEl = document.getElementById("passPhone");
  const passHostEl = document.getElementById("passHost");
  const passPurposeEl = document.getElementById("passPurpose");
  const passTimeEl = document.getElementById("passTime");
  const passQrEl = document.getElementById("passQr");
  const printBtn = document.getElementById("printPassBtn");
  const resetBtn = document.getElementById("resetEntryBtn");

  let hasIssuedPass = false;
  let isSubmitting = false;

  function hasMinLetters(value, minCount) {
    const letters = value.match(/\p{L}/gu);
    return (letters ? letters.length : 0) >= minCount;
  }

  /**
   * Normalizes Indian mobile formats (+91 98765 43210, 09876543210, 9876543210).
   */
  function normalizeIndianPhone(raw) {
    let digits = String(raw || "").replace(/[^\d+]/g, "");
    if (digits.startsWith("+91")) digits = digits.slice(3);
    else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
    else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
    digits = digits.replace(/\D/g, "");
    return /^\d{10}$/.test(digits) ? digits : "";
  }

  function generateUniquePassId(existingList) {
    const year = new Date().getFullYear();
    const usedIds = new Set(existingList.map((v) => v.id));
    let candidate = "";
    let attempts = 0;
    do {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      candidate = `AMI-${year}-${code}`;
      attempts++;
    } while (usedIds.has(candidate) && attempts < 200);

    if (usedIds.has(candidate)) {
      candidate = `AMI-${year}-${Date.now().toString().slice(-6)}`;
    }
    return candidate;
  }

  function setError(input, errorId, message) {
    const errEl = document.getElementById(errorId);
    if (errEl) errEl.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function validateForm() {
    let firstInvalid = null;
    const markInvalid = (el) => {
      if (!firstInvalid) firstInvalid = el;
    };

    const name = nameInput.value.trim();
    if (!hasMinLetters(name, 2)) {
      setError(nameInput, "errName", "Enter a valid full name with at least 2 letters.");
      markInvalid(nameInput);
    } else {
      setError(nameInput, "errName", "");
    }

    const phone = normalizeIndianPhone(phoneInput.value);
    if (!phone) {
      setError(phoneInput, "errPhone", "Enter a valid 10-digit Indian mobile number.");
      markInvalid(phoneInput);
    } else {
      setError(phoneInput, "errPhone", "");
    }

    const email = emailInput.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(emailInput, "errEmail", "Enter a valid email address.");
      markInvalid(emailInput);
    } else {
      setError(emailInput, "errEmail", "");
    }

    const host = hostInput.value.trim();
    if (!hasMinLetters(host, 2)) {
      setError(hostInput, "errHost", "Enter the host's name (at least 2 letters).");
      markInvalid(hostInput);
    } else {
      setError(hostInput, "errHost", "");
    }

    if (!purposeInput.value) {
      setError(purposeInput, "errPurpose", "Please choose the purpose of visit.");
      markInvalid(purposeInput);
    } else {
      setError(purposeInput, "errPurpose", "");
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return null;
    }

    return { name, phone, email, host, purpose: purposeInput.value };
  }

  [
    [nameInput, "errName"],
    [phoneInput, "errPhone"],
    [emailInput, "errEmail"],
    [hostInput, "errHost"],
    [purposeInput, "errPurpose"]
  ].forEach(([input, errId]) => {
    input.addEventListener("input", () => setError(input, errId, ""));
    input.addEventListener("change", () => setError(input, errId, ""));
  });

  function renderPass(visitor) {
    passIdEl.textContent = `PASS ID · ${visitor.id}`;
    passNameEl.textContent = visitor.name;
    passPhoneEl.textContent =
      typeof maskPhone === "function" ? maskPhone(visitor.phone) : visitor.phone;
    passHostEl.textContent = visitor.host;
    passPurposeEl.textContent = visitor.purpose;
    passTimeEl.textContent = visitor.checkInTime;
    passStatusPill.textContent = "CHECKED IN";
    passStatusPill.classList.add("active");

    if (passQrEl && typeof window.renderQrSvg === "function") {
      passQrEl.innerHTML = window.renderQrSvg(
        `${visitor.id}|${visitor.name}|AB Tower`,
        `QR code for ${visitor.id}`
      );
    }

    passCard.classList.remove("issued");
    void passCard.offsetWidth;
    passCard.classList.add("issued");
    hasIssuedPass = true;
  }

  function resetPassPreview() {
    hasIssuedPass = false;
    passIdEl.textContent = "PASS ID · AMI-2026-000000";
    passNameEl.textContent = "Guest Name";
    passHostEl.textContent = "—";
    passPurposeEl.textContent = "—";
    passPhoneEl.textContent = "—";
    passTimeEl.textContent = "—";
    passStatusPill.textContent = "PREVIEW";
    passStatusPill.classList.remove("active");
    if (passQrEl && typeof window.renderQrSvg === "function") {
      passQrEl.innerHTML = window.renderQrSvg("AMI-PREVIEW|AB Tower", "Preview QR code");
    }
  }

  resetPassPreview();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validData = validateForm();
    if (!validData) {
      return;
    }

    isSubmitting = true;
    const now = new Date();
    const existing = typeof getVisitors === "function" ? getVisitors() : [];
    const visitor = {
      id: generateUniquePassId(existing),
      name: validData.name,
      phone: validData.phone,
      email: validData.email,
      host: validData.host,
      purpose: validData.purpose,
      checkInTime: now.toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short"
      }),
      checkInIso: now.toISOString(),
      checkOutTime: null,
      checkOutIso: "",
      status: "Checked In"
    };

    existing.unshift(visitor);
    const saved =
      typeof saveVisitors === "function" ? saveVisitors(existing) : { ok: false };

    if (!saved.ok) {
      banner.classList.add("warn");
      banner.textContent =
        "Unable to save pass: browser storage is blocked or full.";
      banner.classList.add("show");
      isSubmitting = false;
      return;
    }

    if (typeof updateHeaderCount === "function") {
      updateHeaderCount();
    }

    renderPass(visitor);
    // Clear form after issuing so accidental double-taps cannot duplicate entries
    form.reset();
    banner.classList.remove("warn");
    banner.textContent = `Pass ${visitor.id} issued for ${visitor.name}!`;
    banner.classList.add("show");

    if (window.innerWidth <= 820) {
      const reduce =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      passCard.scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "nearest"
      });
    }

    setTimeout(() => {
      isSubmitting = false;
    }, 350);
  });

  printBtn?.addEventListener("click", () => {
    if (!hasIssuedPass) {
      banner.classList.add("warn");
      banner.textContent = "Please register a visitor first before printing a pass.";
      banner.classList.add("show");
      return;
    }

    window.print();
  });

  resetBtn?.addEventListener("click", () => {
    form.reset();
    banner.classList.remove("show", "warn");
    resetPassPreview();
    [
      [nameInput, "errName"],
      [phoneInput, "errPhone"],
      [emailInput, "errEmail"],
      [hostInput, "errHost"],
      [purposeInput, "errPurpose"]
    ].forEach(([input, errId]) => setError(input, errId, ""));
  });
}

window.initEntryPage = initEntryPage;
document.addEventListener("DOMContentLoaded", initEntryPage);
