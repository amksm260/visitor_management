// =========================================================
// Live Visitor Logs (Search, Filter, Check-Out & Undo)
// =========================================================

(function () {
  let activeStorageHandler = null;

  function initLogsPage() {
    const logsBody = document.getElementById("logsTableBody");
    const emptyState = document.getElementById("logsEmptyState");
    const searchInput = document.getElementById("logSearch");
    const filterButtons = Array.from(document.querySelectorAll(".filter-pill"));
    const countLabel = document.getElementById("logsCountLabel");
    const actionBanner = document.getElementById("logsActionBanner");

    if (!logsBody || logsBody.dataset.bound === "true") return;
    logsBody.dataset.bound = "true";

    let currentFilter = "All";
    let lastCheckedOutId = "";

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function showBanner(html, isWarn = false) {
      if (!actionBanner) return;
      actionBanner.classList.toggle("warn", isWarn);
      actionBanner.innerHTML = html;
      actionBanner.classList.add("show");
    }

    function checkOutVisitor(passId) {
      const visitors = typeof getVisitors === "function" ? getVisitors() : [];
      const target = visitors.find((v) => v.id === passId);
      if (!target) return;

      const now = new Date();
      const timeLabel = now.toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short"
      });

      const updated = visitors.map((v) =>
        v.id === passId
          ? {
              ...v,
              status: "Checked Out",
              checkOutTime: timeLabel,
              checkOutIso: now.toISOString()
            }
          : v
      );

      const saved =
        typeof saveVisitors === "function" ? saveVisitors(updated) : { ok: false };
      if (!saved.ok) {
        showBanner("Unable to update check-out: browser storage is blocked.", true);
        return;
      }

      lastCheckedOutId = passId;
      if (typeof updateHeaderCount === "function") updateHeaderCount();
      renderLogs();

      showBanner(
        `<span>Checked out <strong>${escapeHtml(target.name)}</strong> (${escapeHtml(passId)}).</span> ` +
          `<button type="button" class="undo-link" id="undoCheckoutBtn">Undo</button>`
      );
    }

    function undoLastCheckOut() {
      if (!lastCheckedOutId) return;
      const visitors = typeof getVisitors === "function" ? getVisitors() : [];
      const updated = visitors.map((v) =>
        v.id === lastCheckedOutId
          ? { ...v, status: "Checked In", checkOutTime: null, checkOutIso: "" }
          : v
      );
      const saved =
        typeof saveVisitors === "function" ? saveVisitors(updated) : { ok: false };
      if (!saved.ok) {
        return;
      }

      lastCheckedOutId = "";
      if (typeof updateHeaderCount === "function") updateHeaderCount();
      actionBanner?.classList.remove("show", "warn");
      renderLogs();
    }

    function renderLogs() {
      const visitors = typeof getVisitors === "function" ? getVisitors() : [];
      const query = (searchInput?.value || "").trim().toLowerCase();

      const filtered = visitors.filter((v) => {
        const matchesStatus = currentFilter === "All" || v.status === currentFilter;
        const matchesQuery =
          !query ||
          v.name.toLowerCase().includes(query) ||
          v.id.toLowerCase().includes(query) ||
          v.host.toLowerCase().includes(query) ||
          v.phone.toLowerCase().includes(query);
        return matchesStatus && matchesQuery;
      });

      if (countLabel) {
        countLabel.textContent = `${filtered.length} record${filtered.length === 1 ? "" : "s"}`;
      }

      if (!filtered.length) {
        logsBody.innerHTML = "";
        if (emptyState) emptyState.style.display = "block";
        return;
      }

      if (emptyState) emptyState.style.display = "none";

      logsBody.innerHTML = filtered
        .map((v) => {
          const isIn = v.status === "Checked In";
          return `
            <tr>
              <td data-label="Pass ID" class="mono"><span>${escapeHtml(v.id)}</span></td>
              <td data-label="Visitor">
                <span class="cell-stack">
                  <strong>${escapeHtml(v.name)}</strong>
                  <span class="log-sub">${escapeHtml(v.email)}</span>
                </span>
              </td>
              <td data-label="Phone" class="mono"><span>${escapeHtml(v.phone || "—")}</span></td>
              <td data-label="Host"><span>${escapeHtml(v.host)}</span></td>
              <td data-label="Purpose"><span>${escapeHtml(v.purpose)}</span></td>
              <td data-label="Time">
                <span class="cell-stack">
                  <span>In: ${escapeHtml(v.checkInTime)}</span>
                  ${v.checkOutTime ? `<span class="log-sub">Out: ${escapeHtml(v.checkOutTime)}</span>` : ""}
                </span>
              </td>
              <td data-label="Status">
                <span>
                  <span class="status-badge ${isIn ? "in" : "out"}">
                    ${escapeHtml(v.status)}
                  </span>
                </span>
              </td>
              <td data-label="Action">
                <span>
                  ${
                    isIn
                      ? `<button type="button" class="btn btn-dark btn-sm checkout-btn" data-id="${escapeHtml(v.id)}">Check Out</button>`
                      : `<span class="mono log-done">Completed</span>`
                  }
                </span>
              </td>
            </tr>
          `;
        })
        .join("");
    }

    logsBody.addEventListener("click", (e) => {
      const btn = e.target.closest(".checkout-btn");
      if (!btn) return;
      checkOutVisitor(btn.dataset.id);
    });

    actionBanner?.addEventListener("click", (e) => {
      if (e.target.closest("#undoCheckoutBtn")) {
        undoLastCheckOut();
      }
    });

    searchInput?.addEventListener("input", renderLogs);

    filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        currentFilter = btn.dataset.filter || "All";
        filterButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        renderLogs();
      });
    });

    if (activeStorageHandler) {
      window.removeEventListener("storage", activeStorageHandler);
    }
    activeStorageHandler = (e) => {
      if (e.key === "gatepass_visitors" && document.body.contains(logsBody)) {
        renderLogs();
      }
    };
    window.addEventListener("storage", activeStorageHandler);

    renderLogs();
  }

  window.initLogsPage = initLogsPage;
  document.addEventListener("DOMContentLoaded", initLogsPage);
})();
