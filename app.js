/* =========================================================
   BOOK TRANSPORT & DISPATCH MANAGEMENT — APP LOGIC
   ========================================================= */

const RECORD_FIELDS = [
  { key: "dateBooking", label: "Date of Booking", type: "date", required: true },
  { key: "dateEntry", label: "Date of Entry (Vikry/Pete)", type: "date" },
  { key: "party", label: "Party / School Name", type: "text", required: true },
  { key: "area", label: "Area", type: "text-list", list: "areaListOptions" },
  { key: "invNo", label: "Inv. No.", type: "text" },
  { key: "bundles", label: "No of Bundles", type: "number" },
  { key: "transport", label: "Transport", type: "text-list", list: "transporterListOptions" },
  { key: "bultyNo", label: "Bulty No", type: "text" },
  { key: "amount", label: "Amount", type: "number" },
  { key: "voucherSrlNo", label: "Voucher Srl Number", type: "text" },
  { key: "voucherNo", label: "Voucher No", type: "text" },
  { key: "driver", label: "Driver", type: "text-list", list: "driverListOptions" },
];

const APP = {
  records: [],
  expenses: [],
  exports: [],
  drivers: [],
  transporters: [],
  areas: [],
  settings: {},
  filters: { from: "", to: "", driver: "", mode: "", transporter: "", area: "", search: "" },
  sort: { key: "srlNo", dir: "asc" },
  view: "all", // all | regular | railways | relocation
  page: 1,
  pageSize: 5, // 0 = show all
  totalPages: 1,
  pageStart: 0,
  selected: new Set(),
  pendingDeleteFn: null,
  pendingImportRows: null,
  pendingExportBatch: null,
  editingRecordId: null,
  editingDriverId: null,
  editingTransporterId: null,
  editingAreaId: null,
  selectedExports: new Set(),
  viewingExportNo: null,
  // Cargo Entry page
  cargos: [],
  cargoEntries: [],
  cargoReports: [],
  activeCargoId: null,
  editingCargoId: null,
  editingCargoEntryId: null,
  cargoSelected: new Set(),
  pendingCargoPool: null,
};

/* ================= INIT ================= */
document.addEventListener("DOMContentLoaded", init);

function init() {
  loadState();
  loadCargoState();
  setupNav();
  setupModals();
  setupDispatchPage();
  setupExpensePage();
  setupMastersPage();
  setupSettingsPage();
  setupExportRegisterPage();
  setupCargoPage();
  renderAll();
}

function loadState() {
  const seeded = Store.get(STORE_KEYS.seeded, false);
  if (!seeded) {
    APP.records = SEED_DISPATCH_RECORDS.map(r => ({
      id: uid("rec"),
      exportStatus: "Not Exported",
      exportNo: null,
      voucherSrlNo: "",
      voucherNo: "",
      ...r,
    }));
    APP.drivers = SEED_DRIVERS.slice();
    APP.transporters = SEED_TRANSPORTERS.slice();
    APP.areas = SEED_AREAS.slice();
    APP.expenses = [];
    APP.exports = [];
    APP.settings = { ...DEFAULT_SETTINGS };
    persistAll();
    Store.set(STORE_KEYS.seeded, true);
  } else {
    APP.records = Store.get(STORE_KEYS.records, []);
    APP.expenses = Store.get(STORE_KEYS.expenses, []);
    APP.exports = Store.get(STORE_KEYS.exports, []);
    APP.drivers = Store.get(STORE_KEYS.drivers, SEED_DRIVERS.slice());
    APP.transporters = Store.get(STORE_KEYS.transporters, SEED_TRANSPORTERS.slice());
    // People upgrading from an earlier version won't have an areas master yet —
    // build one from whatever areas already appear in their records.
    const storedAreas = Store.get(STORE_KEYS.areas, null);
    if (storedAreas) {
      APP.areas = storedAreas;
    } else {
      const existingAreaNames = [...new Set(APP.records.map(r => r.area).filter(Boolean))];
      APP.areas = existingAreaNames.length
        ? existingAreaNames.sort().map(name => ({ id: uid("area"), name, status: "Active" }))
        : SEED_AREAS.slice();
      saveAreas();
    }
    APP.settings = { ...DEFAULT_SETTINGS, ...Store.get(STORE_KEYS.settings, {}) };
  }
}

function persistAll() {
  Store.set(STORE_KEYS.records, APP.records);
  Store.set(STORE_KEYS.expenses, APP.expenses);
  Store.set(STORE_KEYS.exports, APP.exports);
  Store.set(STORE_KEYS.drivers, APP.drivers);
  Store.set(STORE_KEYS.transporters, APP.transporters);
  Store.set(STORE_KEYS.areas, APP.areas);
  Store.set(STORE_KEYS.settings, APP.settings);
}

let saveTimer = null;
function markSaving() {
  const ind = document.getElementById("saveIndicator");
  ind.classList.add("is-saving");
  ind.querySelector("span").textContent = "Saving…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    ind.classList.remove("is-saving");
    ind.querySelector("span").textContent = "All changes saved";
  }, 450);
}

function saveRecords() { Store.set(STORE_KEYS.records, APP.records); markSaving(); }
function saveExpenses() { Store.set(STORE_KEYS.expenses, APP.expenses); markSaving(); }
function saveExports() { Store.set(STORE_KEYS.exports, APP.exports); markSaving(); }
function saveDrivers() { Store.set(STORE_KEYS.drivers, APP.drivers); markSaving(); }
function saveTransporters() { Store.set(STORE_KEYS.transporters, APP.transporters); markSaving(); }
function saveAreas() { Store.set(STORE_KEYS.areas, APP.areas); markSaving(); }
function saveSettings() { Store.set(STORE_KEYS.settings, APP.settings); markSaving(); }

function renderAll() {
  renderMasterOptions();
  renderDashboard();
  renderDispatchTable();
  renderExpenseTable();
  renderExportRegister();
  renderDriverTable();
  renderTransporterTable();
  renderAreaTable();
  renderCargoPage();
  loadSettingsForm();
}

/* ================= TOASTS ================= */
function showToast(message, type) {
  const stack = document.getElementById("toastStack");
  const el = document.createElement("div");
  el.className = "toast" + (type ? " toast-" + type : "");
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity .25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

/* ================= NAVIGATION ================= */
function setupNav() {
  document.querySelectorAll(".nav-item[data-page]").forEach(btn => {
    btn.addEventListener("click", () => showPage(btn.dataset.page));
  });
  document.querySelectorAll("[data-page]").forEach(el => {
    if (!el.classList.contains("nav-item")) {
      el.addEventListener("click", () => showPage(el.dataset.page));
    }
  });

  const menuToggle = document.getElementById("menuToggle");
  const sidebar = document.getElementById("sidebar");
  const scrim = document.getElementById("sidebarScrim");
  menuToggle.addEventListener("click", () => {
    sidebar.classList.add("is-open");
    scrim.classList.add("is-open");
  });
  scrim.addEventListener("click", () => {
    sidebar.classList.remove("is-open");
    scrim.classList.remove("is-open");
  });
}

const PAGE_TITLES = {
  dashboard: ["Dashboard", "Book Publication & Distribution System"],
  dispatch: ["Dispatch Records", "Book Publication & Distribution System"],
  expenses: ["Transport Expenses", "Book Publication & Distribution System"],
  exports: ["Export Register", "Book Publication & Distribution System"],
  masters: ["Masters", "Book Publication & Distribution System"],
  settings: ["Settings", "Book Publication & Distribution System"],
  cargo: ["Cargo Entry", "Book Publication & Distribution System"],
};

function showPage(name) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("is-active"));
  document.getElementById("page-" + name).classList.add("is-active");
  document.querySelectorAll(".nav-item[data-page]").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.page === name);
  });
  document.getElementById("sidebar").classList.remove("is-open");
  document.getElementById("sidebarScrim").classList.remove("is-open");
  if (name === "dashboard") renderDashboard();
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

/* ================= MODALS ================= */
function setupModals() {
  document.querySelectorAll("[data-close-modal]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll(".modal-overlay").forEach(ov => {
    ov.addEventListener("click", (e) => { if (e.target === ov) closeModal(ov.id); });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-overlay:not([hidden])").forEach(ov => closeModal(ov.id));
    }
  });
}
function openModal(id) { document.getElementById(id).hidden = false; }
function closeModal(id) { document.getElementById(id).hidden = true; }

/* =========================================================
   MASTER OPTIONS (dropdowns, datalists) — rebuilt whenever
   drivers / transporters / areas change
   ========================================================= */
function renderMasterOptions() {
  const activeDrivers = APP.drivers.filter(d => d.status !== "Inactive");
  const activeTransporters = APP.transporters.filter(t => t.status !== "Inactive");
  const activeAreaNames = APP.areas.filter(a => a.status !== "Inactive").map(a => a.name);
  const recordAreaNames = APP.records.map(r => r.area).filter(Boolean);
  const areas = [...new Set([...activeAreaNames, ...recordAreaNames])].sort();

  // Filter bar selects
  fillSelect("fDriver", activeDrivers.map(d => d.name), "All Drivers");
  fillSelect("fMode", TRANSPORT_MODES, "All Modes");
  fillSelect("fTransporter", activeTransporters.map(t => t.name), "All Transporters");
  fillSelect("fArea", areas, "All Areas");

  // Settings selects
  fillSelect("setDefaultDriver", activeDrivers.map(d => d.name), "None");
  fillSelect("setDefaultMode", TRANSPORT_MODES, null);

  // Transporter mode select (masters modal)
  fillSelect("trnMode", TRANSPORT_MODES, null);

  // Datalists
  fillDatalist("driverListOptions", activeDrivers.map(d => d.name));
  fillDatalist("transporterListOptions", activeTransporters.map(t => t.name));
  fillDatalist("areaListOptions", areas);
  fillDatalist("modeListOptions", TRANSPORT_MODES);
}

function fillSelect(id, values, placeholderLabel) {
  const sel = document.getElementById(id);
  const prevValue = sel.value;
  sel.innerHTML = "";
  if (placeholderLabel !== null) {
    const opt = document.createElement("option");
    opt.value = ""; opt.textContent = placeholderLabel;
    sel.appendChild(opt);
  }
  values.forEach(v => {
    const opt = document.createElement("option");
    opt.value = v; opt.textContent = v;
    sel.appendChild(opt);
  });
  if (values.includes(prevValue) || prevValue === "") sel.value = prevValue;
}

function fillDatalist(id, values) {
  const dl = document.getElementById(id);
  dl.innerHTML = values.map(v => `<option value="${escapeHtml(v)}">`).join("");
}

/* =========================================================
   DASHBOARD
   ========================================================= */
function renderDashboard() {
  const records = APP.records;
  const totalBundles = records.reduce((s, r) => s + toNum(r.bundles), 0);
  const totalAmount = computeDedupedAmount(records); // shared bilty counted once
  const exported = records.filter(r => r.exportStatus === "Exported").length;
  const pending = records.length - exported;

  document.getElementById("statTotalRecords").textContent = formatNumber(records.length);
  document.getElementById("statTotalBundles").textContent = formatNumber(totalBundles);
  document.getElementById("statTotalAmount").textContent = formatINR(totalAmount);
  document.getElementById("statExported").textContent = formatNumber(exported);
  document.getElementById("statPending").textContent = formatNumber(pending);

  // Mode bars — derive mode via transporter lookup, fallback "Other"
  const modeCounts = {};
  TRANSPORT_MODES.forEach(m => modeCounts[m] = 0);
  records.forEach(r => {
    const mode = getModeForTransportName(r.transport) || "Other";
    modeCounts[mode] = (modeCounts[mode] || 0) + 1;
  });
  const maxCount = Math.max(1, ...Object.values(modeCounts));
  const wrap = document.getElementById("modeBars");
  wrap.innerHTML = Object.entries(modeCounts)
    .filter(([, c]) => c > 0)
    .map(([mode, c]) => `
      <div class="mode-row">
        <span class="mode-name">${escapeHtml(mode)}</span>
        <span class="mode-track"><span class="mode-fill" style="width:${(c / maxCount * 100).toFixed(0)}%"></span></span>
        <span class="mode-count">${c}</span>
      </div>`).join("") || `<p style="color:var(--ink-500);font-size:13.5px;">No records yet.</p>`;

  // Recent records
  const recent = [...records].sort((a, b) => (b.dateBooking || "").localeCompare(a.dateBooking || "")).slice(0, 6);
  const tbody = document.querySelector("#recentTable tbody");
  tbody.innerHTML = recent.map(r => `
    <tr>
      <td>${escapeHtml(formatDateDMY(r.dateBooking))}</td>
      <td>${escapeHtml(r.party)}</td>
      <td>${escapeHtml(r.area)}</td>
      <td>${formatINR(r.amount)}</td>
      <td>${statusBadge(r.exportStatus)}</td>
    </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--ink-500);padding:20px;">No records yet.</td></tr>`;
}

function getModeForTransportName(transportName) {
  const t = APP.transporters.find(t => t.name.toLowerCase() === (transportName || "").toLowerCase());
  return t ? t.mode : null;
}

function statusBadge(status) {
  if (status === "Exported") return `<span class="badge badge-exported">Exported</span>`;
  return `<span class="badge badge-pending">Not Exported</span>`;
}

/* =========================================================
   DISPATCH RECORDS PAGE
   ========================================================= */
function setupDispatchPage() {
  document.getElementById("btnApplyFilter").addEventListener("click", applyFiltersFromInputs);
  document.getElementById("btnResetFilter").addEventListener("click", resetFilters);
  document.getElementById("viewTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".view-tab");
    if (!btn) return;
    APP.view = btn.dataset.view;
    APP.page = 1;
    renderDispatchTable();
  });
  document.getElementById("btnEmptyReset").addEventListener("click", resetFilters);
  document.getElementById("fSearch").addEventListener("input", debounce(applyFiltersFromInputs, 300));
  ["fFromDate", "fToDate", "fDriver", "fMode", "fTransporter", "fArea"].forEach(id => {
    document.getElementById(id).addEventListener("change", applyFiltersFromInputs);
  });

  document.getElementById("btnAddRow").addEventListener("click", () => openRecordModal(null));
  document.getElementById("btnSaveRecord").addEventListener("click", saveRecordFromModal);

  document.getElementById("btnExportReport").addEventListener("click", startExportFlow);
  document.getElementById("btnConfirmExport").addEventListener("click", confirmExport);

  document.getElementById("btnPrintTable").addEventListener("click", printDispatchTable);

  document.getElementById("selectAllCheck").addEventListener("change", (e) => {
    const rows = paginateRows(getFilteredRecords());
    if (e.target.checked) rows.forEach(r => APP.selected.add(r.id));
    else rows.forEach(r => APP.selected.delete(r.id));
    renderDispatchTable();
  });

  document.querySelectorAll("#sheetTable thead th.sortable").forEach(th => {
    th.addEventListener("click", () => {
      const key = th.dataset.key;
      APP.page = 1;
      if (APP.sort.key === key) APP.sort.dir = APP.sort.dir === "asc" ? "desc" : "asc";
      else { APP.sort.key = key; APP.sort.dir = "asc"; }
      renderDispatchTable();
    });
  });

  // Excel import/export
  document.getElementById("btnImportExcel").addEventListener("click", () => {
    document.getElementById("importFileInput").value = "";
    document.getElementById("importPreviewWrap").hidden = true;
    document.getElementById("btnConfirmImport").disabled = true;
    APP.pendingImportRows = null;
    openModal("modalImport");
  });
  document.getElementById("importFileInput").addEventListener("change", handleImportFile);
  document.getElementById("btnConfirmImport").addEventListener("click", confirmImport);


  document.getElementById("pager").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pg]");
    if (!b || b.disabled) return;
    APP.page = Number(b.dataset.pg);
    renderDispatchTable();
    document.getElementById("sheetTable").scrollIntoView({ block: "start" });
  });
  document.getElementById("pager").addEventListener("change", (e) => {
    if (e.target.id !== "pageSizeSelect") return;
    APP.pageSize = Number(e.target.value);
    APP.page = 1;
    renderDispatchTable();
  });

  setupExportExcelDropdown();

  // Delete confirm
  document.getElementById("btnConfirmDelete").addEventListener("click", () => {
    if (typeof APP.pendingDeleteFn === "function") APP.pendingDeleteFn();
    closeModal("modalDelete");
  });

  // Report print
  document.getElementById("btnPrintReport").addEventListener("click", () => window.print());
  document.getElementById("btnSaveReportComment").addEventListener("click", saveReportComment);
}

function setupExportExcelDropdown() {
  const btn = document.getElementById("btnExportExcel");
  const wrap = document.createElement("div");
  wrap.className = "dropdown-wrap";
  btn.parentNode.insertBefore(wrap, btn);
  wrap.appendChild(btn);
  const menu = document.createElement("div");
  menu.className = "dropdown-menu";
  menu.hidden = true;
  menu.innerHTML = `
    <button type="button" data-scope="filtered">Export Filtered Records</button>
    <button type="button" data-scope="all">Export All Records</button>`;
  wrap.appendChild(menu);

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
  });
  menu.addEventListener("click", (e) => {
    const scope = e.target.dataset.scope;
    if (scope) { exportExcel(scope); menu.hidden = true; }
  });
  document.addEventListener("click", () => { menu.hidden = true; });
}

/* ---------- Filtering ---------- */
function applyFiltersFromInputs() {
  APP.page = 1;
  APP.filters.from = document.getElementById("fFromDate").value;
  APP.filters.to = document.getElementById("fToDate").value;
  APP.filters.driver = document.getElementById("fDriver").value;
  APP.filters.mode = document.getElementById("fMode").value;
  APP.filters.transporter = document.getElementById("fTransporter").value;
  APP.filters.area = document.getElementById("fArea").value;
  APP.filters.search = document.getElementById("fSearch").value.trim().toLowerCase();
  renderDispatchTable();
}

function resetFilters() {
  APP.page = 1;
  APP.filters = { from: "", to: "", driver: "", mode: "", transporter: "", area: "", search: "" };
  document.getElementById("fFromDate").value = "";
  document.getElementById("fToDate").value = "";
  document.getElementById("fDriver").value = "";
  document.getElementById("fMode").value = "";
  document.getElementById("fTransporter").value = "";
  document.getElementById("fArea").value = "";
  document.getElementById("fSearch").value = "";
  renderDispatchTable();
}

// Which section a record belongs to (used by the tabs above the table):
//  Relocation = flagged as a relocation / local transport leg
//  Railways   = transport mode is Train, OR shares a Bulty No with another record
//  Regular    = everything else
function getBultyCounts() {
  const counts = {};
  APP.records.forEach(r => {
    const k = (r.bultyNo || "").trim().toLowerCase();
    if (k) counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}
function getRecordCategory(r, bultyCounts) {
  if (r.isRelocation) return "relocation";
  const k = (r.bultyNo || "").trim().toLowerCase();
  if (getModeForTransportName(r.transport) === "Train" || (k && bultyCounts[k] > 1)) return "railways";
  return "regular";
}

function renderViewTabs() {
  const bc = getBultyCounts();
  const counts = { all: 0, regular: 0, railways: 0, relocation: 0 };
  getFilteredRecords(true).forEach(r => { counts.all++; counts[getRecordCategory(r, bc)]++; });
  document.querySelectorAll("#viewTabs .view-tab").forEach(btn => {
    const v = btn.dataset.view;
    btn.classList.toggle("active", v === APP.view);
    btn.querySelector(".view-count").textContent = counts[v];
  });
}

function getFilteredRecords(ignoreView) {
  const f = APP.filters;
  const bultyCounts = (!ignoreView && APP.view !== "all") ? getBultyCounts() : null;
  let out = APP.records.filter(r => {
    if (bultyCounts && getRecordCategory(r, bultyCounts) !== APP.view) return false;
    if (f.from && (r.dateBooking || "") < f.from) return false;
    if (f.to && (r.dateBooking || "") > f.to) return false;
    if (f.driver && r.driver !== f.driver) return false;
    if (f.mode && getModeForTransportName(r.transport) !== f.mode) return false;
    if (f.transporter && r.transport !== f.transporter) return false;
    if (f.area && r.area !== f.area) return false;
    if (f.search) {
      const hay = [r.party, r.area, r.invNo, r.bultyNo, r.transport, r.driver].join(" ").toLowerCase();
      if (!hay.includes(f.search)) return false;
    }
    return true;
  });

  const { key, dir } = APP.sort;
  out.sort((a, b) => {
    let va = a[key], vb = b[key];
    if (key === "amount" || key === "bundles" || key === "srlNo") { va = toNum(va); vb = toNum(vb); }
    else { va = (va || "").toString().toLowerCase(); vb = (vb || "").toString().toLowerCase(); }
    if (va < vb) return dir === "asc" ? -1 : 1;
    if (va > vb) return dir === "asc" ? 1 : -1;
    return 0;
  });
  return out;
}

/* ---------- Table rendering ---------- */
function renderDispatchTable() {
  const all = getFilteredRecords();
  const rows = paginateRows(all); // only the current page is drawn
  const tbody = document.getElementById("sheetBody");
  const emptyState = document.getElementById("dispatchEmpty");
  const scroll = document.getElementById("sheetScroll");

  document.querySelectorAll("#sheetTable thead th.sortable").forEach(th => {
    th.classList.remove("sort-asc", "sort-desc");
    if (th.dataset.key === APP.sort.key) th.classList.add(APP.sort.dir === "asc" ? "sort-asc" : "sort-desc");
  });

  if (rows.length === 0) {
    tbody.innerHTML = "";
    emptyState.hidden = false;
    document.getElementById("sheetTable").style.display = "none";
  } else {
    document.getElementById("sheetTable").style.display = "";
    emptyState.hidden = true;
    // Consecutive rows sharing a Bulty No show ONE merged Amount cell (like the export report)
    const amtSpan = {}, amtSkip = new Set();
    for (let i = 0; i < rows.length;) {
      const key = (rows[i].bultyNo || "").trim().toLowerCase();
      let j = i + 1;
      if (key) while (j < rows.length && (rows[j].bultyNo || "").trim().toLowerCase() === key) j++;
      // BILTY-SEPARATE: amount cells are no longer merged
      i = j;
    }
    // Consecutive rows exported together (same Export No.) share ONE merged Charges cell
    const chgSpan = {}, chgSkip = new Set();
    for (let i = 0; i < rows.length;) {
      const en = rows[i].exportStatus === "Exported" ? rows[i].exportNo : null;
      let j = i + 1;
      if (en !== null && en !== undefined && en !== "") while (j < rows.length && rows[j].exportStatus === "Exported" && String(rows[j].exportNo) === String(en)) j++;
      if (j - i > 1) { chgSpan[i] = j - i; for (let k = i + 1; k < j; k++) chgSkip.add(k); }
      i = j;
    }
    tbody.innerHTML = rows.map((r, i) => rowHTML(r, { span: amtSpan[i] || 0, skip: amtSkip.has(i), cSpan: chgSpan[i] || 0, cSkip: chgSkip.has(i) })).join("");
  }

  document.getElementById("filterResultCount").textContent = all.length
    ? `Showing ${all.length} of ${APP.records.length} records`
    : "";

  renderViewTabs();
  updateSelectionInfo(all);
  renderSummaryBar(all);
  renderPager(all.length);
  bindRowEvents();
}

// Charges (Bus / Train parking, Railway handling, etc.) that were added to the export this record belongs to
function getExportChargeInfo(exportNo) {
  if (exportNo === null || exportNo === undefined || exportNo === "") return null;
  const ex = APP.exports.find(e => Number(e.exportNo) === Number(exportNo));
  if (!ex) return null;
  const rd = ex.reportData || {};
  let lines = (rd.charges || []).map(c => ({ name: c.label || "PAR.CHg", amount: toNum(c.amount), formula: c.formula || "" }));
  if (!lines.length && toNum(rd.parCharges) > 0) lines = [{ name: "PAR.CHg", amount: toNum(rd.parCharges), formula: "" }];
  return { exportNo: ex.exportNo, lines, total: lines.reduce((s, l) => s + l.amount, 0) };
}

function chargesCellHTML(r, amt) {
  if (amt.cSkip) return "";
  const rs = amt.cSpan > 1 ? ` rowspan="${amt.cSpan}"` : "";
  const info = r.exportStatus === "Exported" ? getExportChargeInfo(r.exportNo) : null;
  if (!info) return `<td class="charges-cell"${rs}></td>`;
  const body = info.lines.length
    ? info.lines.map(l => `<div class="chg-line"><span>${escapeHtml(l.name)}${l.formula ? ` <em>(${escapeHtml(l.formula)})</em>` : ""}</span><strong>${formatINR(l.amount)}</strong></div>`).join("")
      + (info.lines.length > 1 ? `<div class="chg-line chg-total"><span>Total</span><strong>${formatINR(info.total)}</strong></div>` : "")
    : `<div class="chg-none">No charges</div>`;
  return `<td class="charges-cell"${rs}><div class="chg-export">Export No. ${escapeHtml(String(info.exportNo))}</div>${body}</td>`;
}

function rowHTML(r, amt) {
  amt = amt || {};
  const selected = APP.selected.has(r.id) ? "is-selected" : "";
  const exportedClass = r.exportStatus === "Exported" ? "is-exported" : "";
  const cell = (field, display, extraClass) => `<td data-field="${field}" class="editable-cell ${extraClass || ""}" title="Click to edit"><div class="cell-inner">${display}</div></td>`;
  return `
  <tr data-id="${r.id}" class="${selected} ${exportedClass}">
    <td class="col-check"><input type="checkbox" class="row-check" ${APP.selected.has(r.id) ? "checked" : ""}></td>
    <td class="row-index">${r.srlNo}</td>
    ${cell("dateBooking", escapeHtml(formatDateDMY(r.dateBooking)))}
    ${cell("dateEntry", escapeHtml(formatDateDMY(r.dateEntry)))}
    ${cell("party", escapeHtml(r.party))}
    ${cell("area", escapeHtml(r.area))}
    ${cell("invNo", escapeHtml(r.invNo) + (r.isRelocation ? ` <span class="badge-mini" title="Relocation / Local Transport leg — duplicate invoice number allowed">R</span>` : ""))}
    ${cell("bundles", formatNumber(r.bundles), "num-cell")}
    ${cell("transport", escapeHtml(r.transport))}
    ${cell("bultyNo", escapeHtml(r.bultyNo))}
    ${amt.skip ? "" : (amt.span > 1
      ? `<td data-field="amount" class="editable-cell num-cell merged-amount" rowspan="${amt.span}" title="One bilty = one price (shared by ${amt.span} records)"><div class="cell-inner">${formatINR(r.amount)} <span class="badge-shared">shared</span></div></td>`
      : cell("amount", formatINR(r.amount), "num-cell"))}
    ${chargesCellHTML(r, amt)}
    ${cell("voucherSrlNo", escapeHtml(r.voucherSrlNo))}
    ${cell("voucherNo", escapeHtml(r.voucherNo))}
    ${cell("driver", escapeHtml(r.driver))}
    <td>${statusBadge(r.exportStatus)}</td>
    <td class="col-actions">
      <div class="cell-actions">
        <button class="icon-btn btn-sm" data-action="edit" title="Edit row">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </button>
        <button class="icon-btn btn-sm" data-action="duplicate" title="Duplicate row">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        </button>
        <button class="icon-btn btn-sm" data-action="delete" title="Delete row">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </div>
    </td>
  </tr>`;
}

function bindRowEvents() {
  const tbody = document.getElementById("sheetBody");
  tbody.querySelectorAll("tr").forEach(tr => {
    const id = tr.dataset.id;

    // Click any spreadsheet cell to edit it inline, spreadsheet-style
    tr.querySelectorAll("td.editable-cell").forEach(td => {
      td.addEventListener("click", () => {
        if (td.querySelector(".cell-edit-input")) return;
        const record = APP.records.find(r => r.id === id);
        const field = td.dataset.field;
        if (field === "amount") {
          const match = findMatchingBultyRecord(record.bultyNo, record.id);
          if (match) {
          }
        }
        const fieldDef = RECORD_FIELDS.find(f => f.key === field);
        startCellEdit(td, record, field, fieldDef.type);
      });
    });

    tr.querySelector(".row-check").addEventListener("change", (e) => {
      if (e.target.checked) APP.selected.add(id); else APP.selected.delete(id);
      tr.classList.toggle("is-selected", e.target.checked);
      updateSelectionInfo(getFilteredRecords());
    });

    tr.querySelector('[data-action="edit"]').addEventListener("click", () => openRecordModal(id));
    tr.querySelector('[data-action="duplicate"]').addEventListener("click", () => duplicateRecord(id));
    tr.querySelector('[data-action="delete"]').addEventListener("click", () => {
      APP.pendingDeleteFn = () => deleteRecord(id);
      document.getElementById("modalDeleteText").textContent = deleteWarningText(id);
      openModal("modalDelete");
    });
  });
}

const CELL_FIELD_ORDER = RECORD_FIELDS.map(f => f.key);

function startCellEdit(td, record, field, type) {
  const fieldDef = RECORD_FIELDS.find(f => f.key === field);
  const currentValue = record[field] ?? "";
  let inputEl;

  if (type === "date") {
    td.innerHTML = `<input type="date" class="cell-edit-input" value="${escapeHtml(currentValue)}">`;
  } else if (type === "number") {
    td.innerHTML = `<input type="number" min="0" step="0.01" class="cell-edit-input" value="${currentValue === "" ? 0 : currentValue}">`;
  } else if (type === "text-list") {
    td.innerHTML = `<input type="text" list="${fieldDef.list}" class="cell-edit-input" value="${escapeHtml(currentValue)}">`;
  } else {
    td.innerHTML = `<input type="text" class="cell-edit-input" value="${escapeHtml(currentValue)}">`;
  }
  inputEl = td.querySelector(".cell-edit-input");
  inputEl.focus();
  if (inputEl.select) inputEl.select();

  let committed = false;
  function commit(moveDir) {
    if (committed) return;
    committed = true;
    let val = inputEl.value;
    if (type === "number") {
      if (val !== "" && !isValidNumber(val)) {
        showToast(field === "amount" ? "Please enter a valid amount." : "Please enter a valid number.", "error");
        val = record[field];
      } else {
        val = toNum(val);
      }
    }
    if (field === "invNo") {
      const dupes = findDuplicateInvoiceNumbers(val, record.id, record.isRelocation);
      if (dupes.length) {
        showToast(`Invoice No. "${dupes.join(", ")}" already exists on another record. Please use a unique invoice number, or mark this record as a Relocation leg via Edit.`, "error");
        renderDispatchTable();
        return;
      }
    }
    record[field] = val;
    if (field === "amount") applySharedBultyAmount(record.bultyNo, toNum(record.amount), record.id);
    if (field === "bultyNo") {
      const match = findMatchingBultyRecord(val, record.id);
      if (false && match) { // BILTY-SEPARATE: keep the record's own amount
        record.amount = match.amount;
        showToast(`Amount auto-set to ${formatINR(match.amount)} to match other records sharing Bulty No. "${val}".`, "success");
      }
    }
    saveRecords();
    syncRecordFieldToExport(record, field);
    if (field === "bultyNo") syncRecordFieldToExport(record, "amount");
    renderMasterOptions();
    renderDispatchTable();
    renderDashboard();
    renderExportRegister();
    if (moveDir) focusCell(record.id, field, moveDir);
  }

  inputEl.addEventListener("blur", () => commit(null));
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit("down"); }
    else if (e.key === "Tab") { e.preventDefault(); commit(e.shiftKey ? "left" : "right"); }
    else if (e.key === "Escape") { e.preventDefault(); committed = true; renderDispatchTable(); }
  });
}

function focusCell(recordId, field, dir) {
  let row = document.querySelector(`#sheetBody tr[data-id="${recordId}"]`);
  if (!row) return;
  let idx = CELL_FIELD_ORDER.indexOf(field);

  if (dir === "right") {
    idx++;
    if (idx >= CELL_FIELD_ORDER.length) { idx = 0; row = row.nextElementSibling; }
  } else if (dir === "left") {
    idx--;
    if (idx < 0) { idx = CELL_FIELD_ORDER.length - 1; row = row.previousElementSibling; }
  } else if (dir === "down") {
    row = row.nextElementSibling;
  }
  if (!row) return;
  let nextField = CELL_FIELD_ORDER[idx];
  let td = row.querySelector(`td[data-field="${nextField}"]`);
  // a merged (rowspan) Amount cell is missing on grouped rows — step past it
  if (!td && (dir === "right" || dir === "left")) {
    idx += dir === "right" ? 1 : -1;
    if (idx >= CELL_FIELD_ORDER.length) idx = 0;
    if (idx < 0) idx = CELL_FIELD_ORDER.length - 1;
    nextField = CELL_FIELD_ORDER[idx];
    td = row.querySelector(`td[data-field="${nextField}"]`);
  }
  const nextRecord = APP.records.find(r => r.id === row.dataset.id);
  if (td && nextRecord) {
    const fieldDef = RECORD_FIELDS.find(f => f.key === nextField);
    startCellEdit(td, nextRecord, nextField, fieldDef.type);
  }
}


function updateSelectionInfo(rows) {
  const count = rows.filter(r => APP.selected.has(r.id)).length;
  const pageRows = paginateRows(rows);
  const onPage = pageRows.filter(r => APP.selected.has(r.id)).length;
  document.getElementById("selectionInfo").textContent = count > 0 ? `${count} selected` : "";
  document.getElementById("selectAllCheck").checked = pageRows.length > 0 && onPage === pageRows.length;
}

const PAGE_SIZES = [5, 10, 20, 50, 100, 0];

// Slices the filtered rows into pages. Rows sharing a Bulty No. are never split across pages.
function paginateRows(rows) {
  const size = APP.pageSize;
  if (!size) { APP.page = 1; APP.totalPages = 1; APP.pageStart = 0; return rows; }
  const pages = [];
  let cur = [];
  for (let i = 0; i < rows.length;) {
    const key = (rows[i].bultyNo || "").trim().toLowerCase();
    let j = i + 1;
    if (key) while (j < rows.length && (rows[j].bultyNo || "").trim().toLowerCase() === key) j++;
    if (cur.length && cur.length + (j - i) > size) { pages.push(cur); cur = []; }
    for (let k = i; k < j; k++) cur.push(rows[k]);
    i = j;
  }
  if (cur.length) pages.push(cur);
  APP.totalPages = Math.max(1, pages.length);
  APP.page = Math.min(Math.max(1, APP.page), APP.totalPages);
  APP.pageStart = pages.slice(0, APP.page - 1).reduce((s, p) => s + p.length, 0);
  return pages[APP.page - 1] || [];
}

function renderPager(total) {
  const el = document.getElementById("pager");
  if (!el) return;
  if (!total) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  const from = APP.pageStart + 1;
  const to = APP.pageStart + paginateRows(getFilteredRecords()).length;
  const cur = APP.page, last = APP.totalPages;
  const nums = [];
  for (let p = 1; p <= last; p++) if (p === 1 || p === last || Math.abs(p - cur) <= 1) nums.push(p);
  let btns = "", prev = 0;
  nums.forEach(p => {
    if (prev && p - prev > 1) btns += `<span class="pager-gap">…</span>`;
    btns += `<button type="button" class="pager-btn ${p === cur ? "active" : ""}" data-pg="${p}">${p}</button>`;
    prev = p;
  });
  el.innerHTML = `
    <span class="pager-info">Showing ${from}–${to} of ${total} records</span>
    <div class="pager-nav">
      <button type="button" class="pager-btn" data-pg="${cur - 1}" ${cur <= 1 ? "disabled" : ""}>‹ Previous</button>
      ${btns}
      <button type="button" class="pager-btn" data-pg="${cur + 1}" ${cur >= last ? "disabled" : ""}>Next ›</button>
    </div>
    <label class="pager-size">Rows per page
      <select id="pageSizeSelect">${PAGE_SIZES.map(n => `<option value="${n}" ${n === APP.pageSize ? "selected" : ""}>${n || "All"}</option>`).join("")}</select>
    </label>`;
}

function renderSummaryBar(rows) {
  const totalBundles = rows.reduce((s, r) => s + toNum(r.bundles), 0);
  const totalAmount = computeDedupedAmount(rows); // shared bilty counted once
  document.getElementById("sumRecords").textContent = formatNumber(rows.length);
  document.getElementById("sumBundles").textContent = formatNumber(totalBundles);
  document.getElementById("sumAmount").textContent = formatINR(totalAmount);
}

/* ---------- Add / Edit record modal ---------- */
function openRecordModal(id) {
  APP.editingRecordId = id;
  const record = id ? APP.records.find(r => r.id === id) : null;
  document.getElementById("modalRecordTitle").textContent = record ? `Edit Record — SRL ${record.srlNo}` : "Add Dispatch Record";

  const grid = document.getElementById("recordFormGrid");
  grid.innerHTML = RECORD_FIELDS.map(f => fieldHTML(f, record)).join("");
  document.getElementById("rf_isRelocation").checked = record ? !!record.isRelocation : APP.view === "relocation";
  setupBultyAmountLock();
  openModal("modalRecord");
  const firstInput = grid.querySelector("input, select");
  if (firstInput) setTimeout(() => firstInput.focus(), 30);
}

// A Bulty No represents one physical bilty — every record filed under the same
// Bulty No must share the same price, not a separately-typed amount each time.
function findMatchingBultyRecord(bultyNo, excludeId) {
  const key = (bultyNo || "").trim();
  if (!key) return null;
  return APP.records.find(r => r.id !== excludeId && (r.bultyNo || "").trim().toLowerCase() === key.toLowerCase()) || null;
}

function setupBultyAmountLock() {
  const bultyInput = document.getElementById("rf_bultyNo");
  const amountInput = document.getElementById("rf_amount");
  if (!bultyInput || !amountInput) return;

  function refresh() {
    const match = findMatchingBultyRecord(bultyInput.value, APP.editingRecordId);
    let hint = document.getElementById("bultyAmountHint");
    if (match) {
      if (refresh.initDone && !toNum(amountInput.value)) amountInput.value = match.amount; // only pre-fill an empty amount
      amountInput.disabled = false;
      if (!hint) {
        hint = document.createElement("p");
        hint.id = "bultyAmountHint";
        hint.className = "field-hint";
        amountInput.closest(".field").appendChild(hint);
      }
      hint.textContent = `Same Bulty No. as another record (${formatINR(match.amount)}). The amount here is for this record only.`;
    } else {
      amountInput.disabled = false;
      if (hint) hint.remove();
    }
  }
  bultyInput.addEventListener("input", refresh);
  refresh();
  refresh.initDone = true;
}

function fieldHTML(f, record) {
  const value = record ? (record[f.key] ?? "") : (f.key === "driver" ? APP.settings.defaultDriver || "" : "");
  const id = "rf_" + f.key;
  const req = f.required ? "required" : "";
  if (f.type === "date") {
    return `<div class="field"><label for="${id}">${f.label}</label><input type="date" id="${id}" ${req} value="${escapeHtml(value)}"></div>`;
  }
  if (f.type === "number") {
    return `<div class="field"><label for="${id}">${f.label}</label><input type="number" id="${id}" min="0" step="0.01" ${req} value="${escapeHtml(value)}"></div>`;
  }
  if (f.type === "text-list") {
    return `<div class="field"><label for="${id}">${f.label}</label><input type="text" id="${id}" list="${f.list}" ${req} value="${escapeHtml(value)}"></div>`;
  }
  return `<div class="field"><label for="${id}">${f.label}</label><input type="text" id="${id}" ${req} value="${escapeHtml(value)}"></div>`;
}

/* ---------- Invoice No. duplicate check ---------- */
// Invoice numbers can be comma-separated (e.g. "CB5620, CB5649"). This checks
// each individual invoice number against every other record in the system.
function getExistingInvoiceNumbers(excludeRecordId) {
  const set = new Set();
  APP.records.forEach(r => {
    if (r.id === excludeRecordId) return;
    (r.invNo || "").split(",").forEach(tok => {
      const t = tok.trim().toUpperCase();
      if (t) set.add(t);
    });
  });
  return set;
}

function findDuplicateInvoiceNumbers(invNoString, excludeRecordId, skipCheck) {
  if (skipCheck) return [];
  const existing = getExistingInvoiceNumbers(excludeRecordId);
  const tokens = (invNoString || "").split(",").map(t => t.trim()).filter(Boolean);
  const seenHere = new Set();
  const dupes = [];
  tokens.forEach(t => {
    const key = t.toUpperCase();
    if (existing.has(key) || seenHere.has(key)) dupes.push(t);
    seenHere.add(key);
  });
  return dupes;
}

function saveRecordFromModal() {
  const data = {};
  for (const f of RECORD_FIELDS) {
    const el = document.getElementById("rf_" + f.key);
    let val = el.value;
    if (f.type === "number") {
      if (val !== "" && !isValidNumber(val)) {
        showToast(f.key === "amount" ? "Please enter a valid amount." : "Please enter a valid number.", "error");
        el.focus();
        return;
      }
      val = toNum(val);
    }
    if (f.required && (val === "" || val === null)) {
      showToast(`${f.label} is required.`, "error");
      el.focus();
      return;
    }
    data[f.key] = val;
  }

  data.isRelocation = document.getElementById("rf_isRelocation").checked;

  const bultyMatch = findMatchingBultyRecord(data.bultyNo, APP.editingRecordId);
  // shared bilty: the amount typed here becomes the shared price (applied after save)

  const dupInvoices = findDuplicateInvoiceNumbers(data.invNo, APP.editingRecordId, data.isRelocation);
  if (dupInvoices.length) {
    showToast(`Invoice No. "${dupInvoices.join(", ")}" already exists on another record. Please use a unique invoice number, or check "Relocation / Local Transport leg" if this is intentional.`, "error");
    document.getElementById("rf_invNo").focus();
    return;
  }

  if (APP.editingRecordId) {
    const rec = APP.records.find(r => r.id === APP.editingRecordId);
    const before = { ...rec };
    Object.assign(rec, data);
    SYNCABLE_REPORT_FIELDS.forEach(f => {
      if (String(before[f] ?? "") !== String(rec[f] ?? "")) syncRecordFieldToExport(rec, f);
    });
    showToast(rec.exportNo ? "Changes saved. Already-exported report updated too." : "Changes saved.", "success");
  } else {
    const nextSrl = APP.records.reduce((m, r) => Math.max(m, toNum(r.srlNo)), 0) + 1;
    APP.records.push({
      id: uid("rec"),
      srlNo: nextSrl,
      exportStatus: "Not Exported",
      exportNo: null,
      ...data,
    });
    showToast("Record added successfully.", "success");
  }
  applySharedBultyAmount(data.bultyNo, data.amount, APP.editingRecordId || (APP.records[APP.records.length - 1] || {}).id);
  saveRecords();
  renderMasterOptions();
  closeModal("modalRecord");
  renderDispatchTable();
  renderDashboard();
  renderExportRegister();
}

function duplicateRecord(id) {
  const rec = APP.records.find(r => r.id === id);
  if (!rec) return;
  const nextSrl = APP.records.reduce((m, r) => Math.max(m, toNum(r.srlNo)), 0) + 1;
  const copy = { ...rec, id: uid("rec"), srlNo: nextSrl, exportStatus: "Not Exported", exportNo: null };
  APP.records.push(copy);
  saveRecords();
  renderDispatchTable();
  renderDashboard();
  showToast("Row duplicated.", "success");
}

function deleteRecord(id) {
  APP.records = APP.records.filter(r => r.id !== id);
  APP.selected.delete(id);
  saveRecords();
  renderDispatchTable();
  renderDashboard();
  renderMasterOptions();
  showToast("Record deleted.", "success");
}

/* ---------- Print (plain table) ---------- */
function printDispatchTable() {
  const rows = getFilteredRecords();
  const headers = ["SRL", "Date of Booking", "Party / School", "Area", "Inv. No.", "Bundles", "Transport", "Bulty No", "Amount", "Driver", "Status"];
  const bodyRows = rows.map(r => `
    <tr>
      <td>${r.srlNo}</td>
      <td>${escapeHtml(formatDateDMY(r.dateBooking))}</td>
      <td>${escapeHtml(r.party)}</td>
      <td>${escapeHtml(r.area)}</td>
      <td>${escapeHtml(r.invNo)}</td>
      <td>${formatNumber(r.bundles)}</td>
      <td>${escapeHtml(r.transport)}</td>
      <td>${escapeHtml(r.bultyNo)}</td>
      <td>${formatINR(r.amount)}</td>
      <td>${escapeHtml(r.driver)}</td>
      <td>${r.exportStatus}</td>
    </tr>`).join("");
  const totalAmount = computeDedupedAmount(rows); // shared bilty counted once
  const totalBundles = rows.reduce((s, r) => s + toNum(r.bundles), 0);

  document.getElementById("tablePrintArea").innerHTML = `
    <h2 style="margin:0 0 4px;">Dispatch Records</h2>
    <p style="margin:0 0 14px;font-size:12px;color:#333;">Generated ${escapeHtml(formatDateDMY(todayISO()))} — ${rows.length} records</p>
    <table class="print-table">
      <thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>
      <tbody>${bodyRows}</tbody>
      <tfoot><tr><td colspan="5"><strong>Total</strong></td><td><strong>${formatNumber(totalBundles)}</strong></td><td></td><td></td><td><strong>${formatINR(totalAmount)}</strong></td><td colspan="2"></td></tr></tfoot>
    </table>`;
  window.print();
}

/* =========================================================
   EXPORT ENGINE (₹ limit, sequential numbering, register)
   ========================================================= */
function computeExportBatch(candidateRows, limit) {
  const eligible = candidateRows.filter(r => r.exportStatus !== "Exported");
  let running = 0;
  const included = [];
  const seenBulty = new Set();
  let stoppedAt = -1;
  for (let i = 0; i < eligible.length; i++) {
    // a shared bilty's price counts once, so later records on the same bilty add 0
    const bKey = (eligible[i].bultyNo || "").trim().toLowerCase();
    const amt = toNum(eligible[i].amount); // BILTY-SEPARATE
    if (running + amt <= limit) {
      running += amt;
      if (bKey) seenBulty.add(bKey);
      included.push(eligible[i]);
    } else {
      stoppedAt = i;
      break;
    }
  }
  const excluded = stoppedAt === -1 ? [] : eligible.slice(stoppedAt);
  const excludedTotal = computeDedupedAmount(excluded);
  return {
    eligible, included, excluded,
    includedTotal: running,
    excludedTotal,
    firstRecordTooLarge: included.length === 0 && eligible.length > 0 && toNum(eligible[0].amount) > limit,
  };
}

function startExportFlow() {
  const filtered = getFilteredRecords();
  const selectedRows = filtered.filter(r => APP.selected.has(r.id));
  const usingSelection = selectedRows.length > 0;
  const candidateRows = usingSelection ? selectedRows : filtered;

  const limit = toNum(APP.settings.exportLimit) || 0;
  const batch = computeExportBatch(candidateRows, limit);
  APP.pendingExportBatch = batch;
  APP.pendingExportUsingSelection = usingSelection;

  const nextExportNo = getNextExportNo();
  const nextVoNo = getNextVoNo();

  const body = document.getElementById("exportPreviewBody");

  if (batch.eligible.length === 0) {
    body.innerHTML = `<div class="export-error">${usingSelection ? "The records you selected have already been exported." : "All filtered records have already been exported, or no records match the current filters."} Adjust your selection or filters and try again.</div>`;
    document.getElementById("btnConfirmExport").disabled = true;
    openModal("modalExportPreview");
    return;
  }

  if (batch.firstRecordTooLarge) {
    body.innerHTML = `
      <div class="export-error">
        This record cannot be included because its amount exceeds the current export limit of ${formatINR(limit)}.
        You can raise the limit in Settings if this is expected.
      </div>`;
    document.getElementById("btnConfirmExport").disabled = true;
    openModal("modalExportPreview");
    return;
  }

  document.getElementById("btnConfirmExport").disabled = false;
  const remainingCount = batch.excluded.length;

  body.innerHTML = `
    <div class="export-source-note">${usingSelection ? `Exporting <strong>${selectedRows.length} selected record(s)</strong> only.` : `No records selected — exporting from all <strong>${filtered.length} filtered record(s)</strong>.`}</div>
    <div class="export-summary-grid">
      <div class="row"><span>Export No.</span><span>${nextExportNo}</span></div>
      <div class="row"><span>VO.NO.</span><span>${nextVoNo}</span></div>
      <div class="row"><span>Maximum Amount</span><span>${formatINR(limit)}</span></div>
      <div class="row"><span>Records Available</span><span>${batch.eligible.length}</span></div>
      <div class="row"><span>Records To Export</span><span>${batch.included.length}</span></div>
      <div class="row"><span>Total Amount</span><span>${formatINR(batch.includedTotal)}</span></div>
      <div class="row"><span>Remaining Records</span><span>${remainingCount}</span></div>
      <div class="row"><span>Remaining Amount</span><span>${formatINR(batch.excludedTotal)}</span></div>
    </div>
    <div class="field">
      <label>Parking / Local Transport Charges</label>
      <div id="exChargesContainer"></div>
      <button type="button" class="btn btn-secondary btn-sm" id="btnAddCharge">+ Add Charge</button>
    </div>
    <div class="field">
      <label class="checkbox-label"><input type="checkbox" id="exRailwayChargeToggle"> Add Railway Bundle Handling Charge (loading + marking + scanning)</label>
      <div id="exRailwayChargeRow" class="railway-charge-row" hidden>
        <span>${formatNumber(batch.included.reduce((s, r) => s + toNum(r.bundles), 0))} bundles ×</span>
        <input type="number" id="exRailwayRate" min="0" step="0.01" placeholder="Rate per bundle">
        <span id="exRailwayComputedAmount">= ₹0.00</span>
      </div>
    </div>
    <div class="field">
      <label for="exMessage">Message on report (optional)</label>
      <input type="text" id="exMessage" list="chargeMessageOptions" placeholder="e.g. Local transport booking cost from publication.">
    </div>
    <div class="field">
      <label for="exComment">Comment / Remark (optional)</label>
      <textarea id="exComment" rows="2" placeholder="e.g. Driver arrived late, extra charge waived, etc."></textarea>
    </div>
    ${remainingCount > 0 ? `<div class="export-warning">Record ${escapeHtml(batch.excluded[0].party || "")} (SRL ${batch.excluded[0].srlNo}) will not be included because adding it would exceed the ${formatINR(limit)} limit.</div>` : ""}
  `;

  // Pre-fill one charge row per transport mode found in this export (e.g. Bus + Train),
  // so the user usually just needs to type in the amounts. They can add/remove rows freely.
  const modesInBatch = [...new Set(batch.included.map(r => getModeForTransportName(r.transport)).filter(Boolean))];
  if (modesInBatch.length) {
    modesInBatch.forEach(m => addChargeRow(`${m} Parking Charge`, "", DEFAULT_CHARGE_MESSAGE));
  } else {
    addChargeRow("", "", DEFAULT_CHARGE_MESSAGE);
  }
  document.getElementById("btnAddCharge").addEventListener("click", () => addChargeRow("", "", DEFAULT_CHARGE_MESSAGE));
  document.getElementById("exChargesContainer").addEventListener("click", (e) => {
    const removeBtn = e.target.closest(".charge-remove");
    if (removeBtn) removeBtn.closest(".charge-row").remove();
  });

  const railwayTotalBundles = batch.included.reduce((s, r) => s + toNum(r.bundles), 0);
  const railwayToggle = document.getElementById("exRailwayChargeToggle");
  const railwayRow = document.getElementById("exRailwayChargeRow");
  const railwayRate = document.getElementById("exRailwayRate");
  const railwayComputed = document.getElementById("exRailwayComputedAmount");
  function updateRailwayComputed() {
    railwayComputed.textContent = "= " + formatINR(railwayTotalBundles * toNum(railwayRate.value));
  }
  railwayToggle.addEventListener("change", () => { railwayRow.hidden = !railwayToggle.checked; updateRailwayComputed(); });
  railwayRate.addEventListener("input", updateRailwayComputed);

  openModal("modalExportPreview");
}

// Each charge line on a report carries its OWN message (e.g. "CHARGES OF RELOCATING FROM BHOPAL.")
const DEFAULT_CHARGE_MESSAGE = "Local transport booking cost from publication.";
const DEFAULT_RAILWAY_MESSAGE = "Booking charges from bundle publication to Railways including loading+marking+scanning charges.";

function chargeRowHTML(label, amount, message) {
  return `
    <div class="charge-row">
      <input type="text" class="charge-label" list="chargeLabelOptions" placeholder="e.g. Bus Parking Charge" value="${escapeHtml(label || "")}">
      <input type="number" class="charge-amount" min="0" step="0.01" placeholder="Amount" value="${amount === "" || amount === undefined ? "" : amount}">
      <button type="button" class="icon-btn btn-sm charge-remove" title="Remove charge">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
      </button>
    </div>`;
}

function addChargeRow(label, amount, message) {
  const container = document.getElementById("exChargesContainer");
  if (!container) return;
  container.insertAdjacentHTML("beforeend", chargeRowHTML(label, amount, message));
}

function getNextExportNo() {
  if (APP.exports.length === 0) return toNum(APP.settings.startExportNo) || 577;
  return Math.max(...APP.exports.map(e => e.exportNo)) + 1;
}
function getNextVoNo() {
  if (APP.exports.length === 0) return toNum(APP.settings.startVoNo) || 587;
  return Math.max(...APP.exports.map(e => e.voNo)) + 1;
}

function getDriverTypeLabel(name) {
  if (!name) return "—";
  const d = APP.drivers.find(d => d.name.toLowerCase() === name.toLowerCase());
  return d ? `${d.name} (${d.type.toUpperCase()})` : name;
}

// Records sharing a Bulty No represent one physical bilty with one price — count
// that shared amount once, not once per record, when totalling what to bill.
function computeDedupedAmount(rows) {
  let total = 0;
  const seenBulty = new Set();
  rows.forEach(r => {
    const key = (r.bultyNo || "").trim().toLowerCase();
    total += toNum(r.amount); // BILTY-SEPARATE: every record counts
  });
  return total;
}

function computeDriverLabel(rows) {
  const driverNames = [...new Set(rows.map(r => r.driver).filter(Boolean))];
  return driverNames.length === 1 ? getDriverTypeLabel(driverNames[0]) : (driverNames.length > 1 ? "Multiple" : "—");
}
function computeModeLabel(rows) {
  const modes = [...new Set(rows.map(r => getModeForTransportName(r.transport)).filter(Boolean))];
  return modes.length === 1 ? modes[0] : (modes.length > 1 ? "Mixed" : "—");
}

// Fields that appear on a printed Sales Expenses report — only these are worth
// pushing into an already-generated export when the source record is corrected.
const SYNCABLE_REPORT_FIELDS = ["party", "area", "invNo", "bundles", "transport", "bultyNo", "amount", "driver", "dateBooking"];

// If a record has already been exported and one of its report-visible fields is
// corrected afterwards, push that correction into the saved report snapshot too,
// and flag the field so the report visibly shows it was fixed after export.
function syncRecordFieldToExport(record, field) {
  if (!record.exportNo || !SYNCABLE_REPORT_FIELDS.includes(field)) return;
  const exp = APP.exports.find(e => e.exportNo === record.exportNo);
  if (!exp || !exp.reportData) return;
  // Exports created before this feature don't have a row.id yet — fall back to
  // matching by SRL No (still unique within one export) and backfill the id.
  let row = exp.reportData.rows.find(r => r.id === record.id);
  if (!row) row = exp.reportData.rows.find(r => !r.id && r.srlNo === record.srlNo);
  if (!row) return;
  if (!row.id) row.id = record.id;

  const newVal = (field === "bundles" || field === "amount") ? toNum(record[field]) : record[field];
  if (row[field] === newVal) return;

  row[field] = newVal;
  row.editedFields = row.editedFields || [];
  if (!row.editedFields.includes(field)) row.editedFields.push(field);

  const rd = exp.reportData;
  rd.totalBundles = rd.rows.reduce((s, r) => s + toNum(r.bundles), 0);
  rd.totalAmount = computeDedupedAmount(rd.rows);

  // A bundle edit changes any per-bundle charge (e.g. "Railway Bundle Handling Charge",
  // stored with a "count*rate" formula) — recompute those using the new bundle total,
  // keeping the same rate, then re-total the charges.
  if (field === "bundles" && Array.isArray(rd.charges)) {
    rd.charges.forEach(c => {
      if (!c.formula) return;
      const m = /^\s*[\d.]+\s*\*\s*([\d.]+)\s*$/.exec(c.formula);
      if (!m) return;
      const rate = toNum(m[1]);
      c.amount = rd.totalBundles * rate;
      c.formula = `${rd.totalBundles}*${rate}`;
    });
    rd.parCharges = rd.charges.reduce((s, c) => s + toNum(c.amount), 0);
  }

  rd.grandTotal = rd.totalAmount + toNum(rd.parCharges);
  rd.driverLabel = computeDriverLabel(rd.rows);

  exp.totalAmount = rd.totalAmount;
  exp.driver = rd.driverLabel;
  exp.transportMode = computeModeLabel(rd.rows);

  saveExports();
}

function confirmExport() {
  const batch = APP.pendingExportBatch;
  if (!batch || batch.included.length === 0) return;

  const exportNo = getNextExportNo();
  const voNo = getNextVoNo();
  const exportDate = todayISO();

  const rows = batch.included.map((r, idx) => ({
    id: r.id,
    seNo: idx + 1,
    srlNo: r.srlNo,
    party: r.party, area: r.area, invNo: r.invNo, bundles: toNum(r.bundles),
    transport: r.transport, bultyNo: r.bultyNo, amount: toNum(r.amount),
    driver: r.driver, dateBooking: r.dateBooking,
    editedFields: [],
  }));

  const totalBundles = rows.reduce((s, r) => s + r.bundles, 0);
  const totalAmount = computeDedupedAmount(rows);
  // Parking / local transport charges — one or more named line items entered at export time
  const charges = Array.from(document.querySelectorAll("#exChargesContainer .charge-row")).map(row => ({
    label: row.querySelector(".charge-label").value.trim(),
    amount: toNum(row.querySelector(".charge-amount").value),
  })).filter(c => c.label && c.amount > 0);

  const railwayToggleEl = document.getElementById("exRailwayChargeToggle");
  if (railwayToggleEl && railwayToggleEl.checked) {
    const rate = toNum(document.getElementById("exRailwayRate").value);
    if (rate > 0) {
      charges.push({
        label: "Railway Bundle Handling Charge",
        amount: totalBundles * rate,
        formula: `${totalBundles}*${rate}`,
      });
    }
  }

  const parCharges = charges.reduce((s, c) => s + c.amount, 0);
  const grandTotal = totalAmount + parCharges;
  const commentInput = document.getElementById("exComment");
  const comment = commentInput ? commentInput.value.trim() : "";

  const driverLabel = computeDriverLabel(rows);
  const modeLabel = computeModeLabel(rows);
  const bookingDates = rows.map(r => r.dateBooking).filter(Boolean).sort();
  const bookingDate = bookingDates.length ? bookingDates[0] : exportDate;

  const srlNumbers = batch.included.map(r => toNum(r.srlNo));
  const exportRecord = {
    exportNo, voNo, exportDate,
    srlFrom: Math.min(...srlNumbers), srlTo: Math.max(...srlNumbers),
    recordCount: rows.length, totalAmount, driver: driverLabel, transportMode: modeLabel,
    status: "Completed",
    reportData: {
      exportNo, voNo, exportDate, bookingDate,
      rows, totalBundles, totalAmount, parCharges, charges, grandTotal,
      driverLabel, companyName: APP.settings.companyName || "", comment,
      message: (document.getElementById("exMessage") ? document.getElementById("exMessage").value.trim() : ""),
    },
  };
  APP.exports.push(exportRecord);

  const includedIds = new Set(batch.included.map(r => r.id));
  APP.records.forEach(r => {
    if (includedIds.has(r.id)) { r.exportStatus = "Exported"; r.exportNo = exportNo; }
  });
  includedIds.forEach(id => APP.selected.delete(id));

  saveExports();
  saveRecords();
  closeModal("modalExportPreview");
  renderDispatchTable();
  renderExportRegister();
  renderDashboard();
  showToast(`Export ${exportNo} created successfully. ${rows.length} records exported. Total amount: ${formatINR(totalAmount)}.`, "success");

  viewExport(exportNo);
}

/* =========================================================
   EXPORT REGISTER PAGE
   ========================================================= */
function setupExportRegisterPage() {
  document.getElementById("selectAllExportsCheck").addEventListener("change", (e) => {
    const list = [...APP.exports];
    if (e.target.checked) list.forEach(exp => APP.selectedExports.add(exp.exportNo));
    else APP.selectedExports.clear();
    renderExportRegister();
  });
  document.getElementById("btnPrintSelectedExports").addEventListener("click", printSelectedExports);
}

function renderExportRegister() {
  const tbody = document.getElementById("exportRegisterBody");
  const empty = document.getElementById("exportsEmpty");
  const list = [...APP.exports].sort((a, b) => b.exportNo - a.exportNo);

  if (list.length === 0) {
    tbody.innerHTML = "";
    empty.hidden = false;
    document.getElementById("exportRegisterTable").style.display = "none";
    document.getElementById("exportSelectionBar").hidden = true;
    return;
  }
  document.getElementById("exportRegisterTable").style.display = "";
  document.getElementById("exportSelectionBar").hidden = false;
  empty.hidden = true;

  tbody.innerHTML = list.map(e => `
    <tr>
      <td class="col-check"><input type="checkbox" class="export-row-check" data-export="${e.exportNo}" ${APP.selectedExports.has(e.exportNo) ? "checked" : ""}></td>
      <td class="editable-cell" data-field="exportNo" data-export="${e.exportNo}" title="Click to edit"><div class="cell-inner"><strong>${e.exportNo}</strong></div></td>
      <td>${escapeHtml(formatDateDMY(e.exportDate))}</td>
      <td>${e.srlFrom}</td>
      <td>${e.srlTo}</td>
      <td class="num-cell">${e.recordCount}</td>
      <td class="num-cell">${formatINR(e.totalAmount)}</td>
      <td>${escapeHtml(e.driver)}</td>
      <td>${escapeHtml(e.transportMode)}</td>
      <td class="editable-cell" data-field="voNo" data-export="${e.exportNo}" title="Click to edit"><div class="cell-inner">${e.voNo}</div></td>
      <td><span class="badge badge-completed">${escapeHtml(e.status)}</span></td>
      <td class="col-actions">
        <div class="cell-actions">
          <button class="btn btn-secondary btn-sm" data-view="${e.exportNo}">View</button>
        </div>
      </td>
    </tr>`).join("");

  tbody.querySelectorAll("[data-view]").forEach(btn => {
    btn.addEventListener("click", () => viewExport(Number(btn.dataset.view)));
  });
  tbody.querySelectorAll(".export-row-check").forEach(chk => {
    chk.addEventListener("change", (e) => {
      const no = Number(chk.dataset.export);
      if (e.target.checked) APP.selectedExports.add(no); else APP.selectedExports.delete(no);
      updateExportSelectionInfo();
    });
  });
  tbody.querySelectorAll("td.editable-cell").forEach(td => {
    td.addEventListener("click", () => {
      if (td.querySelector(".cell-edit-input")) return;
      const exp = APP.exports.find(x => x.exportNo === Number(td.dataset.export));
      if (exp) startExportCellEdit(td, exp, td.dataset.field);
    });
  });

  updateExportSelectionInfo();
}

function updateExportSelectionInfo() {
  const count = APP.selectedExports.size;
  document.getElementById("exportSelectionInfo").textContent = count > 0 ? `${count} selected` : "";
  document.getElementById("btnPrintSelectedExports").disabled = count === 0;
  const allChecked = APP.exports.length > 0 && count === APP.exports.length;
  const selectAll = document.getElementById("selectAllExportsCheck");
  if (selectAll) selectAll.checked = allChecked;
}

function startExportCellEdit(td, exp, field) {
  const isExportNo = field === "exportNo";
  const label = isExportNo ? "Export No." : "VO.NO.";
  td.innerHTML = `<input type="number" min="1" class="cell-edit-input" value="${exp[field]}">`;
  const input = td.querySelector(".cell-edit-input");
  input.focus();
  input.select();

  let committed = false;
  function commit() {
    if (committed) return;
    committed = true;
    const newVal = toNum(input.value);
    if (!newVal || newVal <= 0) {
      showToast(`Please enter a valid ${label}`, "error");
      renderExportRegister();
      return;
    }
    if (newVal !== exp[field] && APP.exports.some(x => x[field] === newVal)) {
      showToast(`${label} ${newVal} is already used by another export.`, "error");
      renderExportRegister();
      return;
    }
    const oldVal = exp[field];
    exp[field] = newVal;
    if (exp.reportData) exp.reportData[field] = newVal;
    if (isExportNo) {
      APP.records.forEach(r => { if (r.exportNo === oldVal) r.exportNo = newVal; });
      if (APP.selectedExports.has(oldVal)) { APP.selectedExports.delete(oldVal); APP.selectedExports.add(newVal); }
      saveRecords();
    }
    saveExports();
    renderExportRegister();
    showToast(`${label} updated to ${newVal}.`, "success");
  }

  input.addEventListener("blur", commit);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    else if (e.key === "Escape") { e.preventDefault(); committed = true; renderExportRegister(); }
  });
}

function viewExport(exportNo) {
  const record = APP.exports.find(e => e.exportNo === exportNo);
  if (!record) return;
  APP.viewingExportNo = exportNo;
  document.getElementById("modalReportTitle").textContent = `Sales Expenses Report — Export ${exportNo}`;
  document.getElementById("reportPrintArea").innerHTML = buildReportHTML(record.reportData);
  document.getElementById("reportCommentInput").value = record.reportData.comment || "";
  document.getElementById("reportCommentBox").hidden = false;
  openModal("modalReport");
}

function saveReportComment() {
  if (!APP.viewingExportNo) return;
  const exp = APP.exports.find(e => e.exportNo === APP.viewingExportNo);
  if (!exp) return;
  exp.reportData.comment = document.getElementById("reportCommentInput").value.trim();
  saveExports();
  document.getElementById("reportPrintArea").innerHTML = buildReportHTML(exp.reportData);
  showToast("Comment saved.", "success");
}

function printSelectedExports() {
  const selected = APP.exports
    .filter(e => APP.selectedExports.has(e.exportNo))
    .sort((a, b) => a.exportNo - b.exportNo);
  if (!selected.length) return;
  APP.viewingExportNo = null;
  document.getElementById("reportCommentBox").hidden = true;
  document.getElementById("modalReportTitle").textContent = `Sales Expenses Report — ${selected.length} Exports Combined`;
  document.getElementById("reportPrintArea").innerHTML = selected.map(e => buildReportHTML(e.reportData)).join("");
  openModal("modalReport");
}

function invNoLines(invNo) {
  if (!invNo) return "";
  return invNo.split(",").map(s => escapeHtml(s.trim())).filter(Boolean).join("<br>");
}

function buildReportHTML(d) {
  const mark = (row, field, html) => (row.editedFields || []).includes(field)
    ? `<span class="edited-mark" title="Corrected after this report was generated">${html}</span>`
    : html;

  // When several consecutive rows share the same non-empty Bulty No (e.g. many
  // small school bundles consolidated into one Railways bilty), merge the
  // Transport / Bulty No / Amount cells into one and show the combined amount.
  const groupStartAt = {};
  const groupSkip = new Set();
  for (let i = 0; i < d.rows.length;) {
    const key = (d.rows[i].bultyNo || "").trim();
    let j = i + 1;
    if (key) while (j < d.rows.length && (d.rows[j].bultyNo || "").trim() === key) j++;
    const span = j - i;
    if (span > 1) {
      groupStartAt[i] = { span, groupAmount: d.rows.slice(i, j).reduce((s, x) => s + toNum(x.amount), 0) };
      for (let k = i + 1; k < j; k++) groupSkip.add(k);
    }
    i = j;
  }

  const rowsHTML = d.rows.map((r, idx) => {
    const rowCommon = `
      <td class="center">${r.seNo}</td>
      <td class="center">${mark(r, "dateBooking", escapeHtml(formatDateDots(r.dateBooking)))}</td>
      <td>${mark(r, "party", escapeHtml(r.party))}</td>
      <td>${mark(r, "area", escapeHtml(r.area))}</td>
      <td>${mark(r, "invNo", invNoLines(r.invNo))}</td>
      <td class="center">${mark(r, "bundles", formatNumber(r.bundles))}</td>`;

    if (groupSkip.has(idx)) return `<tr>${rowCommon}</tr>`;

    const g = groupStartAt[idx];
    if (g) {
      return `<tr>${rowCommon}
      <td rowspan="${g.span}">${mark(r, "transport", escapeHtml(r.transport))}</td>
      <td class="center" rowspan="${g.span}">${mark(r, "bultyNo", escapeHtml(r.bultyNo))}</td>
      <td class="num" rowspan="${g.span}">${formatINR(g.groupAmount).replace("₹", "")}</td>
    </tr>`;
    }
    return `<tr>${rowCommon}
      <td>${mark(r, "transport", escapeHtml(r.transport))}</td>
      <td class="center">${mark(r, "bultyNo", escapeHtml(r.bultyNo))}</td>
      <td class="num">${mark(r, "amount", formatINR(r.amount).replace("₹", ""))}</td>
    </tr>`;
  }).join("");

  const hasEdits = d.rows.some(r => (r.editedFields || []).length > 0) || (d.charges || []).some(c => c.edited) || !!d.parChargesEdited;
  const driverEdited = d.rows.some(r => (r.editedFields || []).includes("driver"));

  return `
  <div class="report-sheet">
    <table class="report-table">
      ${d.companyName ? `<tr><td colspan="9" class="report-company">${escapeHtml(d.companyName)}</td></tr>` : ""}
      <tr class="report-title-row">
        <td class="report-exno">${d.exportNo}</td>
        <td colspan="6" class="report-title">SALES EXPENSES Date ${escapeHtml(formatDateDots(d.exportDate))}</td>
        <td class="report-vo-label">VO.NO.</td>
        <td class="report-vo-value">${d.voNo}</td>
      </tr>
      <tr class="report-col-head">
        <th>SE. NO</th>
        <th>DATE</th>
        <th>PARTY / SCHOOL NAME</th>
        <th>AREA</th>
        <th>INV. NO.</th>
        <th>NO OF<br>BUNDLES</th>
        <th>TRANSPORT</th>
        <th>BULTY NO</th>
        <th>AMOUNT</th>
      </tr>
      ${rowsHTML}
      <tr class="report-totals-row">
        <td></td><td></td><td></td><td></td>
        <td class="right">TOTAL</td>
        <td class="center">${formatNumber(d.totalBundles)}</td>
        <td></td>
        <td class="right">TOTAL</td>
        <td class="num">${formatINR(d.totalAmount).replace("₹", "")}</td>
      </tr>
      ${(d.charges && d.charges.length) ? d.charges.map((c, i) => `
      <tr>
        ${d.message === undefined ? `<td colspan="7">${escapeHtml(c.description !== undefined ? c.description : (i === 0 ? "Local transport booking cost from publication." : ""))}</td>` : (i === 0 ? `<td colspan="7" rowspan="${d.charges.length}">${escapeHtml(d.message)}</td>` : "")}
        <td class="right">${c.formula ? escapeHtml(c.formula) : escapeHtml((c.label || "PAR.CHg").toUpperCase())}</td>
        <td class="num">${c.edited ? `<span class="edited-mark" title="Corrected after this report was generated">${formatINR(c.amount).replace("₹", "")}</span>` : formatINR(c.amount).replace("₹", "")}</td>
      </tr>`).join("") : `
      <tr>
        <td colspan="7">${d.message === undefined ? "Local transport booking cost from publication." : escapeHtml(d.message)}</td>
        <td class="right">PAR.CHg</td>
        <td class="num">${d.parChargesEdited ? `<span class="edited-mark" title="Corrected after this report was generated">${formatINR(d.parCharges || 0).replace("₹", "")}</span>` : formatINR(d.parCharges || 0).replace("₹", "")}</td>
      </tr>`}
      <tr>
        <td colspan="7">In words:- ${numberToWordsIndian(d.grandTotal)}</td>
        <td class="right">TOTAL AMT.</td>
        <td class="num">${formatINR(d.grandTotal).replace("₹", "")}</td>
      </tr>
      <tr>
        <td colspan="9" class="report-driver-row">Driver:- ${driverEdited ? `<span class="edited-mark" title="Corrected after this report was generated">${escapeHtml(d.driverLabel)}</span>` : escapeHtml(d.driverLabel)}</td>
      </tr>
      ${d.comment ? `<tr><td colspan="9" class="report-comment-row">Remarks:- ${escapeHtml(d.comment)}</td></tr>` : ""}
    </table>
    ${hasEdits ? `<div class="report-edit-footnote">Highlighted values were corrected in Dispatch Records after this report was first generated.</div>` : ""}
  </div>`;
}

/* =========================================================
   TRANSPORT EXPENSES PAGE
   ========================================================= */
function setupExpensePage() {
  document.getElementById("btnAddExpense").addEventListener("click", addExpenseRow);
}

function renderExpenseTable() {
  const tbody = document.getElementById("expenseBody");
  const empty = document.getElementById("expenseEmpty");
  if (APP.expenses.length === 0) {
    tbody.innerHTML = "";
    empty.hidden = false;
    document.getElementById("expenseTable").style.display = "none";
  } else {
    document.getElementById("expenseTable").style.display = "";
    empty.hidden = true;
    tbody.innerHTML = APP.expenses.map(expenseRowHTML).join("");
  }
  bindExpenseRowEvents();
  renderExpenseSummary();
}

function expenseRowHTML(e) {
  const total = toNum(e.bulty) * toNum(e.rate);
  return `
  <tr data-id="${e.id}">
    <td><input type="date" class="exp-date" value="${escapeHtml(e.date || "")}"></td>
    <td>
      <select class="exp-mode">
        ${TRANSPORT_MODES.map(m => `<option value="${escapeHtml(m)}" ${m === e.mode ? "selected" : ""}>${escapeHtml(m)}</option>`).join("")}
      </select>
    </td>
    <td><input type="text" class="exp-driver" list="driverListOptions" value="${escapeHtml(e.driver || "")}"></td>
    <td><input type="number" class="exp-bulty" min="0" step="1" value="${e.bulty ?? 0}"></td>
    <td><input type="number" class="exp-rate" min="0" step="0.01" value="${e.rate ?? 0}"></td>
    <td class="num-cell exp-total">${formatINR(total)}</td>
    <td><input type="text" class="exp-remark" value="${escapeHtml(e.remark || "")}"></td>
    <td class="col-actions">
      <div class="cell-actions">
        <button class="icon-btn btn-sm" data-action="delete-expense" title="Delete row">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
        </button>
      </div>
    </td>
  </tr>`;
}

function bindExpenseRowEvents() {
  document.querySelectorAll("#expenseBody tr").forEach(tr => {
    const id = tr.dataset.id;
    const expense = APP.expenses.find(x => x.id === id);
    const commit = () => {
      expense.date = tr.querySelector(".exp-date").value;
      expense.mode = tr.querySelector(".exp-mode").value;
      expense.driver = tr.querySelector(".exp-driver").value;

      const bultyVal = tr.querySelector(".exp-bulty").value;
      const rateVal = tr.querySelector(".exp-rate").value;
      if (!isValidNumber(bultyVal) || !isValidNumber(rateVal)) {
        showToast("Please enter a valid number.", "error");
        return;
      }
      expense.bulty = toNum(bultyVal);
      expense.rate = toNum(rateVal);
      expense.remark = tr.querySelector(".exp-remark").value;

      const total = expense.bulty * expense.rate;
      tr.querySelector(".exp-total").textContent = formatINR(total);
      saveExpenses();
      renderExpenseSummary();
    };
    tr.querySelectorAll("input, select").forEach(el => {
      el.addEventListener("change", commit);
      if (el.classList.contains("exp-bulty") || el.classList.contains("exp-rate")) {
        el.addEventListener("input", () => {
          const b = toNum(tr.querySelector(".exp-bulty").value);
          const rt = toNum(tr.querySelector(".exp-rate").value);
          tr.querySelector(".exp-total").textContent = formatINR(b * rt);
        });
      }
    });
    tr.querySelector('[data-action="delete-expense"]').addEventListener("click", () => {
      APP.pendingDeleteFn = () => {
        APP.expenses = APP.expenses.filter(x => x.id !== id);
        saveExpenses();
        renderExpenseTable();
        showToast("Expense removed.", "success");
      };
      document.getElementById("modalDeleteText").textContent = "This transport expense entry will be removed.";
      openModal("modalDelete");
    });
  });
}

function addExpenseRow() {
  APP.expenses.push({
    id: uid("exp"), date: todayISO(), mode: APP.settings.defaultMode || TRANSPORT_MODES[0],
    driver: "", bulty: 0, rate: 0, remark: "",
  });
  saveExpenses();
  renderExpenseTable();
  showToast("Expense row added.", "success");
}

function renderExpenseSummary() {
  const totalBulty = APP.expenses.reduce((s, e) => s + toNum(e.bulty), 0);
  const totalCost = APP.expenses.reduce((s, e) => s + toNum(e.bulty) * toNum(e.rate), 0);
  document.getElementById("expSumBulty").textContent = formatNumber(totalBulty);
  document.getElementById("expSumTotal").textContent = formatINR(totalCost);
}

/* =========================================================
   MASTERS PAGE — Drivers & Transporters
   ========================================================= */
function setupMastersPage() {
  document.querySelectorAll("#masterTabs .tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#masterTabs .tab").forEach(t => t.classList.remove("is-active"));
      tab.classList.add("is-active");
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("is-active"));
      document.getElementById("tab-" + tab.dataset.tab).classList.add("is-active");
    });
  });

  document.getElementById("btnAddDriver").addEventListener("click", () => openDriverModal(null));
  document.getElementById("btnSaveDriver").addEventListener("click", saveDriverFromModal);
  document.getElementById("btnAddTransporter").addEventListener("click", () => openTransporterModal(null));
  document.getElementById("btnSaveTransporter").addEventListener("click", saveTransporterFromModal);
  document.getElementById("btnAddArea").addEventListener("click", () => openAreaModal(null));
  document.getElementById("btnSaveArea").addEventListener("click", saveAreaFromModal);
}

function renderDriverTable() {
  const tbody = document.getElementById("driverBody");
  tbody.innerHTML = APP.drivers.map(d => `
    <tr>
      <td>${escapeHtml(d.name)}</td>
      <td>${escapeHtml(d.type)}</td>
      <td>${escapeHtml(d.phone || "—")}</td>
      <td>${d.status === "Active" ? '<span class="badge badge-exported">Active</span>' : '<span class="badge badge-pending">Inactive</span>'}</td>
      <td class="col-actions">
        <div class="cell-actions">
          <button class="icon-btn btn-sm" data-edit="${d.id}" title="Edit">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="icon-btn btn-sm" data-del="${d.id}" title="Delete">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--ink-500);padding:20px;">No drivers yet.</td></tr>`;

  tbody.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openDriverModal(b.dataset.edit)));
  tbody.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    APP.pendingDeleteFn = () => {
      APP.drivers = APP.drivers.filter(d => d.id !== b.dataset.del);
      saveDrivers();
      renderDriverTable();
      renderMasterOptions();
      showToast("Driver removed.", "success");
    };
    document.getElementById("modalDeleteText").textContent = "This driver will be removed from the master list.";
    openModal("modalDelete");
  }));
}

function openDriverModal(id) {
  APP.editingDriverId = id;
  const d = id ? APP.drivers.find(x => x.id === id) : null;
  document.getElementById("modalDriverTitle").textContent = d ? "Edit Driver" : "Add Driver";
  document.getElementById("drvName").value = d ? d.name : "";
  document.getElementById("drvType").value = d ? d.type : "Company Vehicle";
  document.getElementById("drvPhone").value = d ? d.phone || "" : "";
  document.getElementById("drvStatus").value = d ? d.status : "Active";
  openModal("modalDriver");
}

function saveDriverFromModal() {
  const name = document.getElementById("drvName").value.trim();
  if (!name) { showToast("Driver name is required.", "error"); return; }
  const data = {
    name, type: document.getElementById("drvType").value,
    phone: document.getElementById("drvPhone").value.trim(),
    status: document.getElementById("drvStatus").value,
  };
  if (APP.editingDriverId) {
    Object.assign(APP.drivers.find(d => d.id === APP.editingDriverId), data);
    showToast("Driver updated.", "success");
  } else {
    APP.drivers.push({ id: uid("drv"), ...data });
    showToast("Driver added.", "success");
  }
  saveDrivers();
  renderDriverTable();
  renderMasterOptions();
  closeModal("modalDriver");
}

function renderTransporterTable() {
  const tbody = document.getElementById("transporterBody");
  tbody.innerHTML = APP.transporters.map(t => `
    <tr>
      <td>${escapeHtml(t.name)}</td>
      <td>${escapeHtml(t.mode)}</td>
      <td>${escapeHtml(t.contact || "—")}</td>
      <td>${t.status === "Active" ? '<span class="badge badge-exported">Active</span>' : '<span class="badge badge-pending">Inactive</span>'}</td>
      <td class="col-actions">
        <div class="cell-actions">
          <button class="icon-btn btn-sm" data-edit="${t.id}" title="Edit">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="icon-btn btn-sm" data-del="${t.id}" title="Delete">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--ink-500);padding:20px;">No transporters yet.</td></tr>`;

  tbody.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openTransporterModal(b.dataset.edit)));
  tbody.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    APP.pendingDeleteFn = () => {
      APP.transporters = APP.transporters.filter(t => t.id !== b.dataset.del);
      saveTransporters();
      renderTransporterTable();
      renderMasterOptions();
      showToast("Transporter removed.", "success");
    };
    document.getElementById("modalDeleteText").textContent = "This transporter will be removed from the master list.";
    openModal("modalDelete");
  }));
}

function openTransporterModal(id) {
  APP.editingTransporterId = id;
  const t = id ? APP.transporters.find(x => x.id === id) : null;
  document.getElementById("modalTransporterTitle").textContent = t ? "Edit Transporter" : "Add Transporter";
  document.getElementById("trnName").value = t ? t.name : "";
  document.getElementById("trnMode").value = t ? t.mode : TRANSPORT_MODES[0];
  document.getElementById("trnContact").value = t ? t.contact || "" : "";
  document.getElementById("trnStatus").value = t ? t.status : "Active";
  openModal("modalTransporter");
}

function saveTransporterFromModal() {
  const name = document.getElementById("trnName").value.trim();
  if (!name) { showToast("Transporter name is required.", "error"); return; }
  const data = {
    name, mode: document.getElementById("trnMode").value,
    contact: document.getElementById("trnContact").value.trim(),
    status: document.getElementById("trnStatus").value,
  };
  if (APP.editingTransporterId) {
    Object.assign(APP.transporters.find(t => t.id === APP.editingTransporterId), data);
    showToast("Transporter updated.", "success");
  } else {
    APP.transporters.push({ id: uid("trn"), ...data });
    showToast("Transporter added.", "success");
  }
  saveTransporters();
  renderTransporterTable();
  renderMasterOptions();
  closeModal("modalTransporter");
}

function renderAreaTable() {
  const tbody = document.getElementById("areaBody");
  tbody.innerHTML = APP.areas.map(a => `
    <tr>
      <td>${escapeHtml(a.name)}</td>
      <td>${a.status === "Active" ? '<span class="badge badge-exported">Active</span>' : '<span class="badge badge-pending">Inactive</span>'}</td>
      <td class="col-actions">
        <div class="cell-actions">
          <button class="icon-btn btn-sm" data-edit="${a.id}" title="Edit">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="icon-btn btn-sm" data-del="${a.id}" title="Delete">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--ink-500);padding:20px;">No areas yet.</td></tr>`;

  tbody.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openAreaModal(b.dataset.edit)));
  tbody.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    APP.pendingDeleteFn = () => {
      APP.areas = APP.areas.filter(a => a.id !== b.dataset.del);
      saveAreas();
      renderAreaTable();
      renderMasterOptions();
      showToast("Area removed.", "success");
    };
    document.getElementById("modalDeleteText").textContent = "This area will be removed from the master list. Records that already use it are not affected.";
    openModal("modalDelete");
  }));
}

function openAreaModal(id) {
  APP.editingAreaId = id;
  const a = id ? APP.areas.find(x => x.id === id) : null;
  document.getElementById("modalAreaTitle").textContent = a ? "Edit Area" : "Add Area";
  document.getElementById("areaName").value = a ? a.name : "";
  document.getElementById("areaStatus").value = a ? a.status : "Active";
  openModal("modalArea");
}

function saveAreaFromModal() {
  const name = document.getElementById("areaName").value.trim().toUpperCase();
  if (!name) { showToast("Area name is required.", "error"); return; }
  const dupe = APP.areas.find(a => a.name.toUpperCase() === name && a.id !== APP.editingAreaId);
  if (dupe) { showToast(`"${name}" already exists in the areas list.`, "error"); return; }

  const data = { name, status: document.getElementById("areaStatus").value };
  if (APP.editingAreaId) {
    Object.assign(APP.areas.find(a => a.id === APP.editingAreaId), data);
    showToast("Area updated.", "success");
  } else {
    APP.areas.push({ id: uid("area"), ...data });
    showToast("Area added.", "success");
  }
  saveAreas();
  renderAreaTable();
  renderMasterOptions();
  closeModal("modalArea");
}

/* =========================================================
   SETTINGS PAGE
   ========================================================= */
function setupSettingsPage() {
  document.getElementById("btnSaveSettings").addEventListener("click", saveSettingsFromForm);
  document.getElementById("btnClearDemo").addEventListener("click", () => {
    APP.pendingDeleteFn = clearDemoData;
    document.getElementById("modalDeleteText").textContent = "This will remove the sample dispatch records that came pre-loaded with the app. Your own entries will not be affected.";
    document.getElementById("modalDeleteTitle").textContent = "Clear Demo Data?";
    openModal("modalDelete");
  });
  document.getElementById("btnResetApp").addEventListener("click", () => openModal("modalReset"));
  document.getElementById("btnConfirmReset").addEventListener("click", resetApplication);
}

function loadSettingsForm() {
  document.getElementById("setCompanyName").value = APP.settings.companyName || "";
  document.getElementById("setStartExportNo").value = APP.settings.startExportNo;
  document.getElementById("setStartVoNo").value = APP.settings.startVoNo;
  document.getElementById("setExportLimit").value = APP.settings.exportLimit;
  document.getElementById("setDefaultDriver").value = APP.settings.defaultDriver || "";
  document.getElementById("setDefaultMode").value = APP.settings.defaultMode || TRANSPORT_MODES[0];
}

function saveSettingsFromForm() {
  const startExportNo = document.getElementById("setStartExportNo").value;
  const startVoNo = document.getElementById("setStartVoNo").value;
  const exportLimit = document.getElementById("setExportLimit").value;
  if (!isValidNumber(startExportNo) || !isValidNumber(startVoNo) || !isValidNumber(exportLimit)) {
    showToast("Please enter valid numbers for the settings fields.", "error");
    return;
  }
  APP.settings.companyName = document.getElementById("setCompanyName").value.trim();
  APP.settings.startExportNo = toNum(startExportNo) || 577;
  APP.settings.startVoNo = toNum(startVoNo) || 587;
  APP.settings.exportLimit = toNum(exportLimit) || 10000;
  APP.settings.defaultDriver = document.getElementById("setDefaultDriver").value;
  APP.settings.defaultMode = document.getElementById("setDefaultMode").value;
  saveSettings();
  document.getElementById("topbarTitleText").textContent = "NAVBODH BOOK TRANSPORT & DISPATCH MANAGEMENT";
  showToast("Settings saved.", "success");
}

function clearDemoData() {
  const seedParties = new Set(SEED_DISPATCH_RECORDS.map(r => r.party));
  APP.records = APP.records.filter(r => !(seedParties.has(r.party) && !r.exportNo));
  saveRecords();
  renderDispatchTable();
  renderDashboard();
  renderMasterOptions();
  showToast("Demo data cleared.", "success");
}

function resetApplication() {
  Object.values(STORE_KEYS).forEach(k => localStorage.removeItem(k));
  closeModal("modalReset");
  location.reload();
}

/* =========================================================
   EXCEL IMPORT
   Supports two source formats, auto-detected per sheet:
   1) A flat table with one header row (our own export format, or any
      spreadsheet using recognizable column names).
   2) Stacked "SALES EXPENSES" ledger blocks (the original handwritten/
      Google Sheets report format) — one or many blocks per sheet,
      each with its own mini header row and totals/footer lines.
   All sheets in the workbook are scanned, not just the first.
   ========================================================= */
const IMPORT_COLUMN_MAP = [
  { key: "srlNo", labels: ["srl no", "srlno", "sr no", "sl no", "se. no", "se no"] },
  { key: "dateBooking", labels: ["date of booking", "booking date", "bundle booking date"] },
  { key: "dateEntry", labels: ["date of entry", "date of entry (vikry/pete)", "entry date", "expenses date"] },
  { key: "party", labels: ["party / school name", "party/school name", "party", "school name"] },
  { key: "area", labels: ["area", "location"] },
  { key: "invNo", labels: ["inv no", "inv. no.", "invoice no", "inv.no."] },
  { key: "bundles", labels: ["no of bundles", "bundles", "no of bdl"] },
  { key: "transport", labels: ["transport", "bus", "local transport"] },
  { key: "bultyNo", labels: ["bulty no", "bilty no"] },
  { key: "amount", labels: ["amount"] },
  { key: "voucherSrlNo", labels: ["voucher srl number", "voucher srl no"] },
  { key: "voucherNo", labels: ["voucher no", "vo.no.", "vo no"] },
  { key: "driver", labels: ["driver"] },
];

function normHeaderLabel(v) {
  return String(v == null ? "" : v).replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function buildColumnIndex(row) {
  const norm = (row || []).map(normHeaderLabel);
  const colIndex = {};
  IMPORT_COLUMN_MAP.forEach(col => {
    const idx = norm.findIndex(h => col.labels.includes(h));
    if (idx !== -1) colIndex[col.key] = idx;
  });
  return colIndex;
}

// Finds a dd.mm.yyyy / dd/mm/yyyy / dd-mm-yyyy date anywhere in a string.
// If several appear (e.g. a date range), the last one is used.
function normalizeImportedDate(val) {
  if (!val) return "";
  const s = String(val).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const matches = [...s.matchAll(/(\d{1,2})[.\/\-](\d{1,2})[.\/\-](\d{4})/g)];
  if (!matches.length) return "";
  const last = matches[matches.length - 1];
  return `${last[3]}-${last[2].padStart(2, "0")}-${last[1].padStart(2, "0")}`;
}

// Import sources often format numbers as "₹150.00" or "1,200" — strip that before parsing.
function toNumImport(val) {
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/[₹,\s]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}
function isValidImportNumber(val) {
  if (val === null || val === undefined || String(val).trim() === "") return false;
  const cleaned = String(val).replace(/[₹,\s]/g, "");
  return cleaned !== "" && !isNaN(parseFloat(cleaned)) && isFinite(cleaned);
}

function recordFromRow(colIndex, row, fallbackVoNo, fallbackBookingDate) {
  const get = (key) => colIndex[key] !== undefined ? row[colIndex[key]] : "";
  return {
    dateBooking: normalizeImportedDate(get("dateBooking")) || fallbackBookingDate || "",
    dateEntry: normalizeImportedDate(get("dateEntry")),
    party: String(get("party") || "").trim(),
    area: String(get("area") || "").trim(),
    invNo: String(get("invNo") || "").replace(/[\r\n]+/g, ", ").trim(),
    bundles: toNumImport(get("bundles")),
    transport: String(get("transport") || "").trim(),
    bultyNo: String(get("bultyNo") || "").trim(),
    amount: toNumImport(get("amount")),
    voucherSrlNo: String(get("voucherSrlNo") || "").trim(),
    voucherNo: String(get("voucherNo") || fallbackVoNo || "").trim(),
    driver: String(get("driver") || "").replace(/\([^)]*\)/g, "").replace(/^driver\s*-?\s*/i, "").trim(),
  };
}

// Mode 1: a single header row followed by data rows.
function parseFlatTable(matrix) {
  const colIndex = buildColumnIndex(matrix[0]);
  if (colIndex.party === undefined) return [];
  const dataRows = matrix.slice(1).filter(r => r.some(c => String(c || "").trim() !== ""));
  return dataRows.map(row => recordFromRow(colIndex, row)).filter(r => r.party && r.amount > 0);
}

// A footer/total/note line inside a ledger block — never a real record.
const LEDGER_SKIP_LINE = /booking\s*charges|publication|in\s*words|par\.?chg|^\s*total|^\s*driver/i;

// Mode 2: one or more "SALES EXPENSES ... / BUNDLE BOOKING ... / [mini header] / rows..." blocks.
function parseLedgerBlocks(matrix) {
  const out = [];
  let colIndex = null;
  let blockVoNo = "";
  let blockBookingDate = "";

  for (let i = 0; i < matrix.length; i++) {
    const row = matrix[i] || [];
    const rowText = row.map(c => (c === null || c === undefined) ? "" : String(c)).join(" ");

    if (/sales\s*expenses/i.test(rowText)) {
      colIndex = null;
      const voIdx = row.findIndex(c => normHeaderLabel(c) === "vo.no.");
      blockVoNo = voIdx !== -1 && row[voIdx + 1] != null ? String(row[voIdx + 1]).trim() : "";
      continue;
    }

    const candidate = buildColumnIndex(row);
    if (candidate.party !== undefined && candidate.amount !== undefined) {
      colIndex = candidate;
      continue;
    }

    if (/bundle\s*booking/i.test(rowText)) {
      blockBookingDate = normalizeImportedDate(rowText);
      continue;
    }

    if (!colIndex) continue;

    const partyRaw = colIndex.party !== undefined ? row[colIndex.party] : "";
    const partyVal = partyRaw == null ? "" : String(partyRaw).trim();
    if (!partyVal || LEDGER_SKIP_LINE.test(partyVal)) continue;

    const amountRaw = colIndex.amount !== undefined ? row[colIndex.amount] : "";
    if (amountRaw === undefined || amountRaw === null || String(amountRaw).trim() === "" || !isValidImportNumber(amountRaw)) continue;

    out.push(recordFromRow(colIndex, row, blockVoNo, blockBookingDate));
  }
  return out;
}

function parseMatrixForRecords(matrix) {
  if (!matrix || !matrix.length) return [];
  const looksFlat = buildColumnIndex(matrix[0]).party !== undefined;
  return looksFlat ? parseFlatTable(matrix) : parseLedgerBlocks(matrix);
}

function handleImportFile(e) {
  const file = e.target.files[0];
  if (!file) return;

  const isCSV = /\.csv$/i.test(file.name);
  const reader = new FileReader();

  reader.onload = function (evt) {
    let allRows = [];
    try {
      if (!isCSV && typeof XLSX !== "undefined") {
        const wb = XLSX.read(evt.target.result, { type: "array" });
        wb.SheetNames.forEach(name => {
          const matrix = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" });
          allRows = allRows.concat(parseMatrixForRecords(matrix));
        });
      } else {
        const text = typeof evt.target.result === "string" ? evt.target.result : new TextDecoder().decode(evt.target.result);
        allRows = parseMatrixForRecords(parseCSV(text));
      }
    } catch (err) {
      console.error(err);
      showToast("Could not read this file. Please check the format and try again.", "error");
      return;
    }

    if (!allRows.length) {
      showToast("No recognizable dispatch records were found in this file.", "error");
      return;
    }

    let nextSrl = APP.records.reduce((m, r) => Math.max(m, toNum(r.srlNo)), 0) + 1;
    const parsed = allRows.map(r => ({ srlNo: nextSrl++, ...r }));

    APP.pendingImportRows = parsed;
    renderImportPreview(parsed);
  };

  if (isCSV) reader.readAsText(file);
  else reader.readAsArrayBuffer(file);
}

function renderImportPreview(rows) {
  const wrap = document.getElementById("importPreviewWrap");
  wrap.hidden = false;
  document.getElementById("importPreviewCount").textContent = `${rows.length} record(s) ready to import — showing first 10 below.`;
  const table = document.getElementById("importPreviewTable");
  const headers = ["SRL", "Date", "Party", "Area", "Bundles", "Transport", "Amount", "Driver"];
  table.querySelector("thead").innerHTML = `<tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr>`;
  table.querySelector("tbody").innerHTML = rows.slice(0, 10).map(r => `
    <tr>
      <td>${r.srlNo}</td><td>${escapeHtml(formatDateDMY(r.dateBooking))}</td><td>${escapeHtml(r.party)}</td>
      <td>${escapeHtml(r.area)}</td><td>${formatNumber(r.bundles)}</td><td>${escapeHtml(r.transport)}</td>
      <td>${formatINR(r.amount)}</td><td>${escapeHtml(r.driver)}</td>
    </tr>`).join("");
  document.getElementById("btnConfirmImport").disabled = false;
}

function confirmImport() {
  if (!APP.pendingImportRows || !APP.pendingImportRows.length) return;

  const existing = getExistingInvoiceNumbers(null);
  const accepted = [];
  let skipped = 0;
  APP.pendingImportRows.forEach(r => {
    const tokens = (r.invNo || "").split(",").map(t => t.trim().toUpperCase()).filter(Boolean);
    const isDupe = tokens.some(t => existing.has(t));
    if (isDupe) { skipped++; return; }
    tokens.forEach(t => existing.add(t));
    accepted.push(r);
  });

  const newRecords = accepted.map(r => ({
    id: uid("rec"), exportStatus: "Not Exported", exportNo: null, ...r,
  }));
  APP.records.push(...newRecords);
  saveRecords();
  renderMasterOptions();
  renderDispatchTable();
  renderDashboard();
  closeModal("modalImport");
  if (skipped > 0) {
    showToast(`Imported ${newRecords.length} record(s). Skipped ${skipped} row(s) with invoice numbers that already exist.`, newRecords.length ? "warning" : "error");
  } else {
    showToast(`Excel imported successfully. ${newRecords.length} record(s) added.`, "success");
  }
  APP.pendingImportRows = null;
}

/* =========================================================
   EXCEL EXPORT
   ========================================================= */
function exportExcel(scope) {
  const rows = scope === "all" ? APP.records : getFilteredRecords();
  if (!rows.length) { showToast("There are no records to export.", "error"); return; }

  const data = rows.map(r => ({
    "SRL NO": r.srlNo,
    "DATE OF BOOKING": formatDateDMY(r.dateBooking),
    "DATE OF ENTRY (VIKRY/PETE)": formatDateDMY(r.dateEntry),
    "PARTY / SCHOOL NAME": r.party,
    "AREA": r.area,
    "INV. NO.": r.invNo,
    "NO OF BUNDLES": r.bundles,
    "TRANSPORT": r.transport,
    "BULTY NO": r.bultyNo,
    "AMOUNT": r.amount,
    "VOUCHER SRL NUMBER": r.voucherSrlNo,
    "VOUCHER NO": r.voucherNo,
    "DRIVER": r.driver,
    "EXPORT STATUS": r.exportStatus,
    "RELOCATION LEG": r.isRelocation ? "Yes" : "No",
  }));

  const filename = `dispatch-records-${scope}-${todayISO()}.xlsx`;

  if (typeof XLSX !== "undefined") {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dispatch Records");
    XLSX.writeFile(wb, filename);
  } else {
    // CSV fallback
    const headers = Object.keys(data[0]);
    const csv = [headers.join(",")]
      .concat(data.map(row => headers.map(h => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(",")))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename.replace(".xlsx", ".csv");
    a.click();
    URL.revokeObjectURL(url);
  }
  showToast(`${rows.length} record(s) exported to Excel.`, "success");
}

/* =========================================================
   CARGO ENTRY
   One tab per cargo company (e.g. RADHASWAMI CARGO, PRAKASH CARGO).
   Each cargo has its own entries and its own Sales Expenses report format.
   ========================================================= */
function loadCargoState() {
  const storedCargos = Store.get(STORE_KEYS.cargos, null);
  APP.cargos = Array.isArray(storedCargos) ? storedCargos : SEED_CARGOS.map(c => ({ ...c }));
  APP.cargoEntries = Store.get(STORE_KEYS.cargoEntries, []);
  APP.cargoReports = Store.get(STORE_KEYS.cargoReports, []);
  APP.activeCargoId = APP.cargos.length ? APP.cargos[0].id : null;
}
function saveCargos() { Store.set(STORE_KEYS.cargos, APP.cargos); markSaving(); }
function saveCargoEntries() { Store.set(STORE_KEYS.cargoEntries, APP.cargoEntries); markSaving(); }
function saveCargoReports() { Store.set(STORE_KEYS.cargoReports, APP.cargoReports); markSaving(); }

function getActiveCargo() { return APP.cargos.find(c => c.id === APP.activeCargoId) || null; }
function cargoRowTotal(amount, marking) { return toNum(amount) + toNum(marking); }

const CARGO_ICON_EDIT = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
const CARGO_ICON_DEL = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;

function renderCargoPage() {
  const cargo = getActiveCargo();
  document.getElementById("cargoTabs").innerHTML = APP.cargos.map(c => {
    const n = APP.cargoEntries.filter(e => e.cargoId === c.id).length;
    return `<button type="button" class="view-tab ${c.id === APP.activeCargoId ? "active" : ""}" data-cargo="${c.id}">${escapeHtml(c.name)} <span class="view-count">${n}</span></button>`;
  }).join("") + `<button type="button" class="view-tab view-tab-add" id="btnAddCargo">+ Add Cargo</button>`;

  document.getElementById("cargoNone").hidden = !!cargo;
  document.getElementById("cargoWrap").hidden = !cargo;
  if (!cargo) return;

  const entries = APP.cargoEntries.filter(e => e.cargoId === cargo.id);
  APP.cargoSelected.forEach(id => { if (!entries.some(e => e.id === id)) APP.cargoSelected.delete(id); });

  // Header — columns follow this cargo's report format
  const cols = ['<th class="col-check"><input type="checkbox" id="cargoSelectAll" title="Select all"></th>', "<th>SE. NO</th>", "<th>DATE OF BOOKING</th>", "<th>PARTY / SCHOOL NAME</th>", "<th>AREA</th>", "<th>INV. NO.</th>", "<th>NO OF BDL</th>", "<th>BILTY NO</th>", "<th>AMOUNT</th>"];
  if (cargo.hasMarking) cols.push("<th>MARKING CHARGE</th>", "<th>TOTAL AMOUNT</th>");
  cols.push("<th>REPORT STATUS</th>", '<th class="col-actions">ACTIONS</th>');
  document.getElementById("cargoHead").innerHTML = `<tr>${cols.join("")}</tr>`;

  document.getElementById("cargoRows").innerHTML = entries.map((e, i) => `
    <tr data-id="${e.id}" class="${APP.cargoSelected.has(e.id) ? "is-selected" : ""} ${e.reportNo ? "is-exported" : ""}">
      <td class="col-check"><input type="checkbox" class="cargo-check" ${APP.cargoSelected.has(e.id) ? "checked" : ""}></td>
      <td class="row-index">${i + 1}</td>
      <td>${escapeHtml(formatDateDMY(e.dateBooking))}</td>
      <td>${escapeHtml(e.party)}</td>
      <td>${escapeHtml(e.area)}</td>
      <td>${cargoInvLines(e.invNo)}</td>
      <td class="num-cell">${formatNumber(e.bundles)}</td>
      <td>${escapeHtml(e.bultyNo)}</td>
      <td class="num-cell">${formatINR(e.amount)}</td>
      ${cargo.hasMarking ? `<td class="num-cell">${formatINR(e.markingCharge)}</td><td class="num-cell">${formatINR(cargoRowTotal(e.amount, e.markingCharge))}</td>` : ""}
      <td>${e.reportNo ? `<span class="badge badge-exported">Report ${e.reportNo}</span>` : `<span class="badge badge-pending">Not Reported</span>`}</td>
      <td class="col-actions"><div class="cell-actions">
        <button class="icon-btn btn-sm" data-action="edit" title="Edit entry">${CARGO_ICON_EDIT}</button>
        <button class="icon-btn btn-sm" data-action="delete" title="Delete entry">${CARGO_ICON_DEL}</button>
      </div></td>
    </tr>`).join("");
  document.getElementById("cargoTable").style.display = entries.length ? "" : "none";
  document.getElementById("cargoEmpty").hidden = entries.length > 0;

  const selCount = entries.filter(e => APP.cargoSelected.has(e.id)).length;
  document.getElementById("cargoSelectionInfo").textContent = selCount ? `${selCount} selected` : "";
  const selAll = document.getElementById("cargoSelectAll");
  if (selAll) selAll.checked = entries.length > 0 && selCount === entries.length;

  document.getElementById("cargoSumEntries").textContent = formatNumber(entries.length);
  document.getElementById("cargoSumBundles").textContent = formatNumber(entries.reduce((s, e) => s + toNum(e.bundles), 0));
  document.getElementById("cargoSumAmount").textContent = formatINR(entries.reduce((s, e) => s + cargoRowTotal(e.amount, cargo.hasMarking ? e.markingCharge : 0), 0));

  // Saved reports for this cargo
  const reports = APP.cargoReports.filter(r => r.cargoId === cargo.id).sort((x, y) => y.no - x.no);
  document.getElementById("cargoReportsBody").innerHTML = reports.map(r => `
    <tr data-rid="${r.id}">
      <td class="row-index">${r.no}</td>
      <td>${escapeHtml(formatDateDMY(r.exportDate))}</td>
      <td>${escapeHtml(r.bookingLabel || "")}</td>
      <td class="num-cell">${r.rows.length}</td>
      <td class="num-cell">${formatINR(r.grandTotal)}</td>
      <td class="col-actions"><div class="cell-actions">
        <button class="btn btn-secondary btn-sm" data-action="view">View / Print</button>
        <button class="icon-btn btn-sm" data-action="delete-report" title="Delete report">${CARGO_ICON_DEL}</button>
      </div></td>
    </tr>`).join("");
  document.getElementById("cargoReportsEmpty").hidden = reports.length > 0;
}

function cargoInvLines(v) {
  if (!v) return "";
  return String(v).split(/[\n,]+/).map(s => escapeHtml(s.trim())).filter(Boolean).join("<br>");
}

function setupCargoPage() {
  // Tabs (incl. "+ Add Cargo")
  document.getElementById("cargoTabs").addEventListener("click", (e) => {
    if (e.target.closest("#btnAddCargo")) { openCargoModal(null); return; }
    const tab = e.target.closest("[data-cargo]");
    if (!tab) return;
    APP.activeCargoId = tab.dataset.cargo;
    APP.cargoSelected.clear();
    renderCargoPage();
  });

  document.getElementById("btnAddCargoEntry").addEventListener("click", () => openCargoEntryModal(null));
  document.getElementById("btnMakeCargoReport").addEventListener("click", openCargoReportModal);
  document.getElementById("btnEditCargo").addEventListener("click", () => { if (APP.activeCargoId) openCargoModal(APP.activeCargoId); });
  document.getElementById("btnDeleteCargo").addEventListener("click", deleteActiveCargo);
  document.getElementById("btnSaveCargo").addEventListener("click", saveCargoFromModal);
  document.getElementById("btnSaveCargoEntry").addEventListener("click", saveCargoEntryFromModal);
  document.getElementById("btnConfirmCargoReport").addEventListener("click", confirmCargoReport);
  ["ceAmount", "ceMarking"].forEach(id => document.getElementById(id).addEventListener("input", updateCargoEntryTotal));

  // Entry table: select / edit / delete
  const rows = document.getElementById("cargoRows");
  rows.addEventListener("change", (e) => {
    const cb = e.target.closest(".cargo-check");
    if (!cb) return;
    const id = cb.closest("tr").dataset.id;
    if (cb.checked) APP.cargoSelected.add(id); else APP.cargoSelected.delete(id);
    renderCargoPage();
  });
  rows.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = btn.closest("tr").dataset.id;
    if (btn.dataset.action === "edit") openCargoEntryModal(id);
    if (btn.dataset.action === "delete") {
      const entry = APP.cargoEntries.find(x => x.id === id);
      APP.pendingDeleteFn = () => {
        APP.cargoEntries = APP.cargoEntries.filter(x => x.id !== id);
        APP.cargoSelected.delete(id);
        saveCargoEntries();
        renderCargoPage();
        showToast("Entry deleted.", "success");
      };
      document.getElementById("modalDeleteText").textContent = entry && entry.reportNo
        ? `This entry is already in Report ${entry.reportNo}. Deleting it here will not change that saved report.`
        : "This entry will be removed.";
      openModal("modalDelete");
    }
  });
  document.getElementById("cargoHead").addEventListener("change", (e) => {
    if (e.target.id !== "cargoSelectAll") return;
    APP.cargoEntries.filter(x => x.cargoId === APP.activeCargoId).forEach(x => {
      if (e.target.checked) APP.cargoSelected.add(x.id); else APP.cargoSelected.delete(x.id);
    });
    renderCargoPage();
  });

  // Saved reports: view / delete
  document.getElementById("cargoReportsBody").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const rid = btn.closest("tr").dataset.rid;
    if (btn.dataset.action === "view") viewCargoReport(rid);
    if (btn.dataset.action === "delete-report") {
      const rep = APP.cargoReports.find(r => r.id === rid);
      APP.pendingDeleteFn = () => {
        APP.cargoReports = APP.cargoReports.filter(r => r.id !== rid);
        APP.cargoEntries.forEach(x => { if (x.reportId === rid) { x.reportNo = null; x.reportId = null; } });
        saveCargoReports(); saveCargoEntries();
        renderCargoPage();
        showToast("Report deleted. Its entries are available for a new report.", "success");
      };
      document.getElementById("modalDeleteText").textContent = `Report ${rep ? rep.no : ""} will be deleted and its entries will become "Not Reported" again.`;
      openModal("modalDelete");
    }
  });
}

/* ---------- Cargo add / edit ---------- */
function openCargoModal(id) {
  APP.editingCargoId = id;
  const c = id ? APP.cargos.find(x => x.id === id) : null;
  document.getElementById("modalCargoTitle").textContent = c ? "Edit Cargo" : "Add Cargo";
  document.getElementById("cgName").value = c ? c.name : "";
  document.getElementById("cgMessage").value = c ? c.message : "";
  document.getElementById("cgShowDate").checked = c ? !!c.showDateCol : false;
  document.getElementById("cgHasMarking").checked = c ? !!c.hasMarking : false;
  openModal("modalCargo");
  setTimeout(() => document.getElementById("cgName").focus(), 30);
}

function saveCargoFromModal() {
  const name = document.getElementById("cgName").value.trim().toUpperCase();
  if (!name) { showToast("Please enter the cargo name.", "error"); return; }
  const dup = APP.cargos.some(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== APP.editingCargoId);
  if (dup) { showToast("This cargo already exists.", "error"); return; }
  const message = document.getElementById("cgMessage").value.trim() || `${name} BOOKING CHARGES FROM PUBLICATION.`;
  const data = {
    name, message,
    showDateCol: document.getElementById("cgShowDate").checked,
    hasMarking: document.getElementById("cgHasMarking").checked,
  };
  if (APP.editingCargoId) {
    Object.assign(APP.cargos.find(c => c.id === APP.editingCargoId), data);
  } else {
    const c = { id: uid("cargo"), ...data };
    APP.cargos.push(c);
    APP.activeCargoId = c.id;
    APP.cargoSelected.clear();
  }
  saveCargos();
  closeModal("modalCargo");
  renderCargoPage();
  showToast("Cargo saved.", "success");
}

function deleteActiveCargo() {
  const cargo = getActiveCargo();
  if (!cargo) return;
  const hasData = APP.cargoEntries.some(e => e.cargoId === cargo.id) || APP.cargoReports.some(r => r.cargoId === cargo.id);
  if (hasData) { showToast("This cargo still has entries or reports. Delete those first.", "error"); return; }
  APP.pendingDeleteFn = () => {
    APP.cargos = APP.cargos.filter(c => c.id !== cargo.id);
    APP.activeCargoId = APP.cargos.length ? APP.cargos[0].id : null;
    saveCargos();
    renderCargoPage();
    showToast("Cargo deleted.", "success");
  };
  document.getElementById("modalDeleteText").textContent = `${cargo.name} will be removed from the Cargo Entry list.`;
  openModal("modalDelete");
}

/* ---------- Cargo entry add / edit ---------- */
function openCargoEntryModal(id) {
  const cargo = getActiveCargo();
  if (!cargo) return;
  APP.editingCargoEntryId = id;
  const e = id ? APP.cargoEntries.find(x => x.id === id) : null;
  document.getElementById("modalCargoEntryTitle").textContent = (e ? "Edit Entry — " : "Add Entry — ") + cargo.name;
  document.getElementById("ceDate").value = e ? e.dateBooking || "" : "";
  document.getElementById("ceParty").value = e ? e.party || "" : "";
  document.getElementById("ceArea").value = e ? e.area || "" : "";
  document.getElementById("ceInvNo").value = e ? e.invNo || "" : "";
  document.getElementById("ceBundles").value = e ? e.bundles : "";
  document.getElementById("ceBilty").value = e ? e.bultyNo || "" : "";
  document.getElementById("ceAmount").value = e ? e.amount : "";
  document.getElementById("ceMarking").value = e ? (e.markingCharge || "") : "";
  document.getElementById("ceMarkingField").hidden = !cargo.hasMarking;
  document.getElementById("ceTotalField").hidden = !cargo.hasMarking;
  updateCargoEntryTotal();
  openModal("modalCargoEntry");
  setTimeout(() => document.getElementById("ceDate").focus(), 30);
}

function updateCargoEntryTotal() {
  document.getElementById("ceTotal").textContent = formatINR(cargoRowTotal(document.getElementById("ceAmount").value, document.getElementById("ceMarking").value));
}

function saveCargoEntryFromModal() {
  const cargo = getActiveCargo();
  if (!cargo) return;
  const v = id => document.getElementById(id).value.trim();
  if (!v("ceParty")) { showToast("Please enter the Party / School name.", "error"); return; }
  if (!isValidNumber(v("ceBundles")) || !isValidNumber(v("ceAmount")) || !isValidNumber(v("ceMarking"))) {
    showToast("Bundles and amounts must be numbers (0 or more).", "error"); return;
  }
  const data = {
    dateBooking: v("ceDate"), party: v("ceParty"), area: v("ceArea"), invNo: v("ceInvNo"),
    bundles: toNum(v("ceBundles")), bultyNo: v("ceBilty"), amount: toNum(v("ceAmount")),
    markingCharge: cargo.hasMarking ? toNum(v("ceMarking")) : 0,
  };
  let note = "";
  if (APP.editingCargoEntryId) {
    const entry = APP.cargoEntries.find(x => x.id === APP.editingCargoEntryId);
    Object.assign(entry, data);
    if (entry.reportNo) note = ` Report ${entry.reportNo} keeps the old values.`;
  } else {
    APP.cargoEntries.push({ id: uid("ce"), cargoId: cargo.id, reportNo: null, reportId: null, ...data });
  }
  saveCargoEntries();
  closeModal("modalCargoEntry");
  renderCargoPage();
  showToast("Entry saved." + note, "success");
}

/* ---------- Make report ---------- */
function getCargoReportPool(cargo) {
  const open = APP.cargoEntries.filter(e => e.cargoId === cargo.id && !e.reportNo);
  const chosen = open.filter(e => APP.cargoSelected.has(e.id));
  return chosen.length ? chosen : open;
}

// e.g. "23.07.2026" · "15,16 & 17.09.2026" · across months: "28.08.2026, 02.09.2026"
function buildBookingDateLabel(entries) {
  const dates = [...new Set(entries.map(e => e.dateBooking).filter(Boolean))].sort();
  if (!dates.length) return "";
  if (dates.length === 1) return formatDateDots(dates[0]);
  const parts = dates.map(d => d.split("-"));
  const sameMonth = parts.every(p => p[0] === parts[0][0] && p[1] === parts[0][1]);
  if (!sameMonth) return dates.map(formatDateDots).join(", ");
  const days = parts.map(p => String(parseInt(p[2], 10)));
  const last = days.pop();
  return `${days.join(",")} & ${last}.${parts[0][1]}.${parts[0][0]}`;
}

function openCargoReportModal() {
  const cargo = getActiveCargo();
  if (!cargo) return;
  const pool = getCargoReportPool(cargo);
  if (!pool.length) { showToast("No entries to report. Add entries first (or all are already in a report).", "error"); return; }
  APP.pendingCargoPool = pool.map(e => e.id);
  const usingSel = pool.some(e => APP.cargoSelected.has(e.id));
  const totalBdl = pool.reduce((s, e) => s + toNum(e.bundles), 0);
  const grand = pool.reduce((s, e) => s + cargoRowTotal(e.amount, cargo.hasMarking ? e.markingCharge : 0), 0);
  document.getElementById("cargoReportSummary").innerHTML = `
    <div class="row"><span>Cargo</span><span>${escapeHtml(cargo.name)}</span></div>
    <div class="row"><span>Entries in report</span><span>${pool.length} ${usingSel ? "(selected)" : "(all not yet reported)"}</span></div>
    <div class="row"><span>Total Bundles</span><span>${formatNumber(totalBdl)}</span></div>
    <div class="row"><span>Total Amount</span><span>${formatINR(grand)}</span></div>`;
  document.getElementById("crDate").value = todayISO();
  document.getElementById("crBooking").value = buildBookingDateLabel(pool);
  document.getElementById("crMessage").value = cargo.message;
  openModal("modalCargoReport");
}

function confirmCargoReport() {
  const cargo = getActiveCargo();
  if (!cargo || !APP.pendingCargoPool) return;
  const pool = APP.cargoEntries.filter(e => APP.pendingCargoPool.includes(e.id));
  if (!pool.length) return;
  const no = Math.max(0, ...APP.cargoReports.filter(r => r.cargoId === cargo.id).map(r => r.no)) + 1;
  const rows = pool.map((e, i) => ({
    seNo: i + 1, dateBooking: e.dateBooking, party: e.party, area: e.area, invNo: e.invNo,
    bundles: toNum(e.bundles), bultyNo: e.bultyNo, amount: toNum(e.amount),
    markingCharge: cargo.hasMarking ? toNum(e.markingCharge) : 0,
    total: cargoRowTotal(e.amount, cargo.hasMarking ? e.markingCharge : 0),
  }));
  const rep = {
    id: uid("crep"), cargoId: cargo.id, no,
    cargoName: cargo.name, showDateCol: !!cargo.showDateCol, hasMarking: !!cargo.hasMarking,
    exportDate: document.getElementById("crDate").value || todayISO(),
    bookingLabel: document.getElementById("crBooking").value.trim(),
    message: document.getElementById("crMessage").value.trim(),
    rows,
    totalBundles: rows.reduce((s, r) => s + r.bundles, 0),
    totalAmount: rows.reduce((s, r) => s + r.amount, 0),
    totalMarking: rows.reduce((s, r) => s + r.markingCharge, 0),
    grandTotal: rows.reduce((s, r) => s + r.total, 0),
  };
  APP.cargoReports.push(rep);
  pool.forEach(e => { e.reportNo = no; e.reportId = rep.id; APP.cargoSelected.delete(e.id); });
  APP.pendingCargoPool = null;
  saveCargoReports(); saveCargoEntries();
  closeModal("modalCargoReport");
  renderCargoPage();
  viewCargoReport(rep.id);
  showToast(`Report ${no} made for ${cargo.name}.`, "success");
}

function viewCargoReport(id) {
  const rep = APP.cargoReports.find(r => r.id === id);
  if (!rep) return;
  APP.viewingExportNo = null;
  document.getElementById("modalReportTitle").textContent = `${rep.cargoName} — Sales Expenses (Report ${rep.no})`;
  document.getElementById("reportPrintArea").innerHTML = buildCargoReportHTML(rep);
  document.getElementById("reportCommentBox").hidden = true;
  openModal("modalReport");
}

// Matches the cargo ledger sheets: title, bundle-booking-date line, table, TOTAL, cargo message, In words / TOTAL AMT.
function buildCargoReportHTML(d) {
  const n = 5 + (d.showDateCol ? 1 : 0) + 1 + 1 + (d.hasMarking ? 2 : 0); // SE, PARTY, AREA, INV, BDL, [DATE], BILTY, AMOUNT, [MARKING, TOTAL]
  const head = ["SE. NO", "PARTY / SCHOOL NAME", "AREA", "INV. NO.", "NO OF<br>BDL"];
  if (d.showDateCol) head.push("BUNDLE BOOKING<br>DATE");
  head.push("BILTY NO", "AMOUNT");
  if (d.hasMarking) head.push("MARKING<br>CHARGE", "TOTAL<br>AMOUNT");

  const body = d.rows.map(r => `
      <tr>
        <td class="center">${r.seNo}</td>
        <td>${escapeHtml(r.party)}</td>
        <td>${escapeHtml(r.area)}</td>
        <td class="center">${cargoInvLines(r.invNo)}</td>
        <td class="center">${formatNumber(r.bundles)}</td>
        ${d.showDateCol ? `<td class="center">${escapeHtml(formatDateDots(r.dateBooking))}</td>` : ""}
        <td class="center">${escapeHtml(r.bultyNo)}</td>
        <td class="num">${formatINR(r.amount).replace("₹", "")}</td>
        ${d.hasMarking ? `<td class="num">${formatINR(r.markingCharge).replace("₹", "")}</td><td class="num">${formatINR(r.total).replace("₹", "")}</td>` : ""}
      </tr>`).join("");

  // Totals: the last two columns carry the label + value (BILTY NO/AMOUNT, or MARKING/TOTAL AMOUNT)
  const beforeLast = n - 2 - 5 - (d.showDateCol ? 1 : 0); // blank cells between BDL/date and the label column
  const totalsRow = `
      <tr class="report-totals-row">
        <td></td><td></td><td></td>
        <td class="right">TOTAL</td>
        <td class="center">${formatNumber(d.totalBundles)}</td>
        ${d.showDateCol ? "<td></td>" : ""}
        ${d.hasMarking ? `<td></td><td></td>` : ""}
        <td class="right">TOTAL</td>
        <td class="num">${formatINR(d.grandTotal).replace("₹", "")}</td>
      </tr>`;
  void beforeLast;

  return `
  <div class="report-sheet">
    <table class="report-table">
      <tr><td colspan="${n}" class="report-cargo-title">SALES EXPENSES Date ${escapeHtml(formatDateDots(d.exportDate))}</td></tr>
      ${d.bookingLabel ? `<tr><td colspan="${n}" class="report-cargo-sub">BUNDLE BOOKING Date ${escapeHtml(d.bookingLabel)}</td></tr>` : ""}
      <tr class="report-col-head">${head.map(h => `<th>${h}</th>`).join("")}</tr>
      ${body}
      ${totalsRow}
      <tr><td colspan="${n}" class="report-msg">${escapeHtml(d.message || "")}</td></tr>
      <tr>
        <td colspan="${n - 2}">In words:- ${numberToWordsIndian(d.grandTotal)}</td>
        <td class="right">TOTAL AMT.</td>
        <td class="num">${formatINR(d.grandTotal).replace("₹", "")}</td>
      </tr>
    </table>
  </div>`;
}


// ===== Editable charge amounts (click an amount in the Charges column) =====
function decorateChargeCells() {
  document.querySelectorAll("#sheetBody td.charges-cell").forEach(td => {
    const label = td.querySelector(".chg-export");
    if (!label) return;
    const exportNo = (label.textContent.match(/\d+/) || [""])[0];
    const exp = APP.exports.find(x => Number(x.exportNo) === Number(exportNo));
    const hasList = !!(exp && exp.reportData && (exp.reportData.charges || []).length);
    let i = 0;
    td.querySelectorAll(".chg-line:not(.chg-total)").forEach(line => {
      const amt = line.lastElementChild;
      if (!amt) return;
      amt.classList.add("chg-amt");
      amt.dataset.export = exportNo;
      amt.dataset.ci = hasList ? i : -1;
      amt.title = "Click to edit this amount";
      i++;
    });
  });
}

function onChargeAmountClick(e) {
  const el = e.target.closest(".chg-amt");
  if (el && !el.querySelector("input")) startChargeEdit(el);
}

function startChargeEdit(el) {
  const exportNo = Number(el.dataset.export);
  const idx = Number(el.dataset.ci);
  const exp = APP.exports.find(x => Number(x.exportNo) === exportNo);
  if (!exp || !exp.reportData) return;
  const rd = exp.reportData;
  if (idx >= 0 && !(rd.charges || [])[idx]) return;
  const current = idx >= 0 ? toNum(rd.charges[idx].amount) : toNum(rd.parCharges);
  el.innerHTML = `<input type="number" min="0" step="0.01" class="chg-amt-input" value="${current}">`;
  const input = el.querySelector("input");
  input.focus();
  input.select();
  let done = false;
  function finish(save) {
    if (done) return;
    done = true;
    if (!save) { renderDispatchTable(); return; }
    const raw = input.value.trim();
    if (raw === "" || !isValidNumber(raw)) { showToast("Please enter a valid amount.", "error"); renderDispatchTable(); return; }
    const val = toNum(raw);
    if (val !== current) {
      if (idx >= 0) {
        const c = rd.charges[idx];
        c.amount = val;
        c.edited = true;
        if (c.formula) { delete c.formula; showToast("This charge is now a fixed amount (no longer calculated per bundle).", "warning"); }
        rd.parCharges = rd.charges.reduce((s, x) => s + toNum(x.amount), 0);
      } else {
        rd.parCharges = val;
        rd.parChargesEdited = true;
      }
      rd.grandTotal = toNum(rd.totalAmount) + toNum(rd.parCharges);
      saveExports();
      showToast("Charge updated. Report total is now " + formatINR(rd.grandTotal) + ".", "success");
    }
    renderDispatchTable();
    renderExportRegister();
  }
  input.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
    else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
}

// Re-mark the amounts after every table draw
const __renderDispatchTableOrig = renderDispatchTable;
renderDispatchTable = function () { __renderDispatchTableOrig.apply(this, arguments); decorateChargeCells(); };
document.getElementById("sheetBody").addEventListener("click", onChargeAmountClick);


// ===== Deleting an exported record also removes it from its saved report =====
function removeRecordFromExport(rec) {
  const exp = APP.exports.find(e => Number(e.exportNo) === Number(rec.exportNo));
  if (!exp || !exp.reportData) return false;
  const rd = exp.reportData;
  let i = rd.rows.findIndex(r => r.id === rec.id);
  if (i < 0) i = rd.rows.findIndex(r => !r.id && r.srlNo === rec.srlNo); // older exports without row ids
  if (i < 0) return false;

  rd.rows.splice(i, 1);
  rd.rows.forEach((r, k) => { r.seNo = k + 1; });
  rd.totalBundles = rd.rows.reduce((s, r) => s + toNum(r.bundles), 0);
  rd.totalAmount = computeDedupedAmount(rd.rows);

  // per-bundle charges (e.g. "70*40") follow the new bundle total, same rate
  if (Array.isArray(rd.charges)) {
    rd.charges.forEach(c => {
      if (!c.formula) return;
      const m = /^\s*[\d.]+\s*\*\s*([\d.]+)\s*$/.exec(c.formula);
      if (!m) return;
      const rate = toNum(m[1]);
      c.amount = rd.totalBundles * rate;
      c.formula = `${rd.totalBundles}*${rate}`;
    });
    rd.parCharges = rd.charges.reduce((s, c) => s + toNum(c.amount), 0);
  }
  rd.grandTotal = rd.totalAmount + toNum(rd.parCharges);
  rd.driverLabel = computeDriverLabel(rd.rows);

  const srls = rd.rows.map(r => toNum(r.srlNo));
  exp.recordCount = rd.rows.length;
  exp.totalAmount = rd.totalAmount;
  exp.driver = rd.driverLabel;
  exp.transportMode = computeModeLabel(rd.rows);
  exp.srlFrom = srls.length ? Math.min(...srls) : "";
  exp.srlTo = srls.length ? Math.max(...srls) : "";
  if (!rd.rows.length) exp.status = "Empty";
  saveExports();
  return true;
}

function deleteWarningText(id) {
  const rec = APP.records.find(r => r.id === id);
  if (rec && rec.exportNo) return `This record is part of Export ${rec.exportNo}. It will also be removed from that report, and the report totals will be recalculated.`;
  return "This record will be removed from the master sheet.";
}

const __deleteRecordOrig = deleteRecord;
deleteRecord = function (id) {
  const rec = APP.records.find(r => r.id === id);
  const snap = rec ? { ...rec } : null;
  __deleteRecordOrig.apply(this, arguments);
  if (snap && snap.exportNo && removeRecordFromExport(snap)) {
    renderDispatchTable();
    renderExportRegister();
    renderDashboard();
    showToast(`Also removed from Export ${snap.exportNo} — report recalculated.`, "success");
  }
};


// ===== Pagination for Export Register + Cargo Entry tables =====
const PG = { exports: { page: 1, size: 5 }, cargo: { page: 1, size: 5 }, lastCargo: null };
const PG_CFG = {
  exports: { rows: "#exportRegisterBody tr", after: "#page-exports .sheet-panel", pager: "pagerExports", noun: "exports" },
  cargo: { rows: "#cargoRows tr", after: "#cargoWrap .sheet-panel", pager: "pagerCargo", noun: "entries" },
};

function paginateDom(key) {
  const st = PG[key], cfg = PG_CFG[key];
  const rows = [...document.querySelectorAll(cfg.rows)];
  const total = rows.length;
  const pages = st.size ? Math.max(1, Math.ceil(total / st.size)) : 1;
  st.page = Math.min(Math.max(1, st.page), pages);
  const start = st.size ? (st.page - 1) * st.size : 0;
  const end = st.size ? Math.min(start + st.size, total) : total;
  rows.forEach((tr, i) => { tr.hidden = !(i >= start && i < end); });

  const el = document.getElementById(cfg.pager);
  if (!el) return;
  if (!total) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  const cur = st.page, nums = [];
  for (let p = 1; p <= pages; p++) if (p === 1 || p === pages || Math.abs(p - cur) <= 1) nums.push(p);
  let btns = "", prev = 0;
  nums.forEach(p => {
    if (prev && p - prev > 1) btns += `<span class="pager-gap">…</span>`;
    btns += `<button type="button" class="pager-btn ${p === cur ? "active" : ""}" data-pgn="${p}">${p}</button>`;
    prev = p;
  });
  el.innerHTML = `
    <span class="pager-info">Showing ${start + 1}–${end} of ${total} ${cfg.noun}</span>
    <div class="pager-nav">
      <button type="button" class="pager-btn" data-pgn="${cur - 1}" ${cur <= 1 ? "disabled" : ""}>‹ Previous</button>
      ${btns}
      <button type="button" class="pager-btn" data-pgn="${cur + 1}" ${cur >= pages ? "disabled" : ""}>Next ›</button>
    </div>
    <label class="pager-size">Rows per page
      <select>${[5, 10, 20, 50, 100, 0].map(n => `<option value="${n}" ${n === st.size ? "selected" : ""}>${n || "All"}</option>`).join("")}</select>
    </label>`;
}

["exports", "cargo"].forEach(key => {
  const cfg = PG_CFG[key];
  const anchor = document.querySelector(cfg.after);
  if (!anchor) return;
  const el = document.createElement("div");
  el.className = "pager";
  el.id = cfg.pager;
  el.hidden = true;
  anchor.insertAdjacentElement("afterend", el);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pgn]");
    if (!b || b.disabled) return;
    PG[key].page = Number(b.dataset.pgn);
    paginateDom(key);
  });
  el.addEventListener("change", (e) => {
    if (e.target.tagName !== "SELECT") return;
    PG[key].size = Number(e.target.value);
    PG[key].page = 1;
    paginateDom(key);
  });
});

const __renderExportRegisterOrig = renderExportRegister;
renderExportRegister = function () { __renderExportRegisterOrig.apply(this, arguments); paginateDom("exports"); };

const __renderCargoPageOrig = renderCargoPage;
renderCargoPage = function () {
  if (APP.activeCargoId !== PG.lastCargo) { PG.lastCargo = APP.activeCargoId; PG.cargo.page = 1; } // new cargo tab -> page 1
  __renderCargoPageOrig.apply(this, arguments);
  paginateDom("cargo");
};


// ===== Pagination for Cargo "Saved Reports" =====
PG.reports = { page: 1, size: 5, lastCargo: null, lastCount: 0 };
PG_CFG.reports = { rows: "#cargoReportsBody tr", pager: "pagerReports", noun: "reports" };
(function () {
  const body = document.getElementById("cargoReportsBody");
  const anchor = body && body.closest(".sheet-panel");
  if (!anchor) return;
  const el = document.createElement("div");
  el.className = "pager";
  el.id = "pagerReports";
  el.hidden = true;
  anchor.insertAdjacentElement("afterend", el);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pgn]");
    if (!b || b.disabled) return;
    PG.reports.page = Number(b.dataset.pgn);
    paginateDom("reports");
  });
  el.addEventListener("change", (e) => {
    if (e.target.tagName !== "SELECT") return;
    PG.reports.size = Number(e.target.value);
    PG.reports.page = 1;
    paginateDom("reports");
  });
})();

const __renderCargoPageOrig2 = renderCargoPage;
renderCargoPage = function () {
  __renderCargoPageOrig2.apply(this, arguments);
  const n = document.querySelectorAll("#cargoReportsBody tr").length;
  if (APP.activeCargoId !== PG.reports.lastCargo || n > PG.reports.lastCount) PG.reports.page = 1; // new cargo tab or new report -> newest first
  PG.reports.lastCargo = APP.activeCargoId;
  PG.reports.lastCount = n;
  paginateDom("reports");
};


// ===== Cargo Entry: Duplicate button on each entry =====
const CARGO_ICON_DUP = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

function duplicateCargoEntry(id) {
  const i = APP.cargoEntries.findIndex(x => x.id === id);
  if (i < 0) return;
  const copy = { ...APP.cargoEntries[i], id: uid("ce"), reportNo: null, reportId: null };
  APP.cargoEntries.splice(i + 1, 0, copy); // right below the original
  saveCargoEntries();
  renderCargoPage();
  showToast("Entry duplicated.", "success");
}

const __renderCargoPageOrig3 = renderCargoPage;
renderCargoPage = function () {
  __renderCargoPageOrig3.apply(this, arguments);
  document.querySelectorAll("#cargoRows tr .cell-actions").forEach(box => {
    if (box.querySelector('[data-action="duplicate"]')) return;
    const btn = document.createElement("button");
    btn.className = "icon-btn btn-sm";
    btn.dataset.action = "duplicate";
    btn.title = "Duplicate entry";
    btn.innerHTML = CARGO_ICON_DUP;
    const del = box.querySelector('[data-action="delete"]');
    box.insertBefore(btn, del || null);
  });
};
document.getElementById("cargoRows").addEventListener("click", (e) => {
  const btn = e.target.closest('[data-action="duplicate"]');
  if (btn) duplicateCargoEntry(btn.closest("tr").dataset.id);
});


// ===== An export with no records left is removed from the Export Register =====
function dropEmptyExports() {
  const before = APP.exports.length;
  APP.exports = APP.exports.filter(e => !(e.reportData && Array.isArray(e.reportData.rows) && e.reportData.rows.length === 0));
  if (APP.exports.length === before) return false;
  const live = new Set(APP.exports.map(e => Number(e.exportNo)));
  [...APP.selectedExports].forEach(n => { if (!live.has(Number(n))) APP.selectedExports.delete(n); });
  saveExports();
  return true;
}

const __removeRecordFromExportOrig = removeRecordFromExport;
removeRecordFromExport = function (rec) {
  const ok = __removeRecordFromExportOrig.apply(this, arguments);
  if (ok && dropEmptyExports()) showToast(`Export ${rec.exportNo} had no records left, so it was removed.`, "success");
  return ok;
};

// clean up empty exports that are already saved (runs once the app has loaded)
document.addEventListener("DOMContentLoaded", () => {
  if (dropEmptyExports()) { renderExportRegister(); renderDispatchTable(); renderDashboard(); }
});


// ===== Cargo report: Comment / Remark box (same as the Export report) =====
APP.viewingCargoReportId = null;

const __buildCargoReportHTMLOrig = buildCargoReportHTML;
buildCargoReportHTML = function (d) {
  let html = __buildCargoReportHTMLOrig.apply(this, arguments);
  if (d && d.comment) {
    const n = 5 + (d.showDateCol ? 1 : 0) + 1 + 1 + (d.hasMarking ? 2 : 0);
    const row = `<tr><td colspan="${n}" class="report-comment-row">Remarks:- ${escapeHtml(d.comment)}</td></tr>`;
    const i = html.lastIndexOf("</table>");
    if (i >= 0) html = html.slice(0, i) + row + html.slice(i);
  }
  return html;
};

const __viewCargoReportOrig = viewCargoReport;
viewCargoReport = function (id) {
  __viewCargoReportOrig.apply(this, arguments);
  const rep = APP.cargoReports.find(r => r.id === id);
  if (!rep) return;
  APP.viewingCargoReportId = id;
  document.getElementById("reportCommentInput").value = rep.comment || "";
  document.getElementById("reportCommentBox").hidden = false;
};

const __viewExportOrig = viewExport;
viewExport = function () { APP.viewingCargoReportId = null; return __viewExportOrig.apply(this, arguments); };
const __printSelectedExportsOrig = printSelectedExports;
printSelectedExports = function () { APP.viewingCargoReportId = null; return __printSelectedExportsOrig.apply(this, arguments); };

const __saveReportCommentOrig = saveReportComment;
saveReportComment = function () {
  if (!APP.viewingCargoReportId) return __saveReportCommentOrig.apply(this, arguments);
  const rep = APP.cargoReports.find(r => r.id === APP.viewingCargoReportId);
  if (!rep) return;
  rep.comment = document.getElementById("reportCommentInput").value.trim();
  saveCargoReports();
  document.getElementById("reportPrintArea").innerHTML = buildCargoReportHTML(rep);
  showToast("Comment saved.", "success");
};


// ===== Cargo Entry: Import Excel / Export Excel =====
function cargoExportExcel() {
  const cargo = getActiveCargo();
  if (!cargo) return;
  const entries = APP.cargoEntries.filter(e => e.cargoId === cargo.id);
  if (!entries.length) { showToast("There are no entries to export.", "error"); return; }
  const data = entries.map((e, i) => {
    const row = {
      "SE. NO": i + 1,
      "DATE OF BOOKING": formatDateDMY(e.dateBooking),
      "PARTY / SCHOOL NAME": e.party,
      "AREA": e.area,
      "INV. NO.": e.invNo,
      "NO OF BDL": e.bundles,
      "BILTY NO": e.bultyNo,
      "AMOUNT": e.amount,
    };
    if (cargo.hasMarking) {
      row["MARKING CHARGE"] = e.markingCharge || 0;
      row["TOTAL AMOUNT"] = cargoRowTotal(e.amount, e.markingCharge);
    }
    row["REPORT STATUS"] = e.reportNo ? "Report " + e.reportNo : "";
    return row;
  });
  const safe = cargo.name.replace(/[^\w\-]+/g, "_");
  const filename = `cargo-${safe}-${todayISO()}.xlsx`;
  if (typeof XLSX !== "undefined") {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cargo Entries");
    XLSX.writeFile(wb, filename);
  } else {
    const headers = Object.keys(data[0]);
    const csv = [headers.join(",")]
      .concat(data.map(r => headers.map(h => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(",")))
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    a.download = filename.replace(".xlsx", ".csv");
    a.click();
    URL.revokeObjectURL(a.href);
  }
  showToast(`${entries.length} entr${entries.length === 1 ? "y" : "ies"} exported to Excel.`, "success");
}

function parseCargoMatrix(matrix) {
  const out = [];
  let ci = null, mk = -1;
  for (const row of matrix) {
    const cand = buildColumnIndex(row);
    if (cand.party !== undefined && cand.amount !== undefined) {
      ci = cand;
      mk = (row || []).map(normHeaderLabel).findIndex(h => h === "marking charge" || h === "marking");
      continue;
    }
    if (!ci) continue;
    const get = k => ci[k] !== undefined ? row[ci[k]] : "";
    const party = String(get("party") || "").trim();
    if (!party || LEDGER_SKIP_LINE.test(party)) continue;
    if (!isValidImportNumber(get("amount"))) continue;
    out.push({
      dateBooking: normalizeImportedDate(get("dateBooking")),
      party,
      area: String(get("area") || "").trim(),
      invNo: String(get("invNo") || "").replace(/[\r\n]+/g, ", ").trim(),
      bundles: toNumImport(get("bundles")),
      bultyNo: String(get("bultyNo") || "").trim(),
      amount: toNumImport(get("amount")),
      markingCharge: mk >= 0 ? toNumImport(row[mk]) : 0,
    });
  }
  return out;
}

function handleCargoImportFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const cargo = getActiveCargo();
  if (!cargo) return;
  const isCSV = /\.csv$/i.test(file.name);
  const reader = new FileReader();
  reader.onload = function (evt) {
    let rows = [];
    try {
      if (!isCSV && typeof XLSX !== "undefined") {
        const wb = XLSX.read(evt.target.result, { type: "array" });
        wb.SheetNames.forEach(n => {
          rows = rows.concat(parseCargoMatrix(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" })));
        });
      } else {
        const text = typeof evt.target.result === "string" ? evt.target.result : new TextDecoder().decode(evt.target.result);
        rows = parseCargoMatrix(parseCSV(text));
      }
    } catch (err) {
      console.error(err);
      showToast("Could not read this file. Please check the format and try again.", "error");
      return;
    }
    if (!rows.length) { showToast("No recognizable cargo entries were found in this file.", "error"); return; }
    const key = r => [r.party, r.invNo, r.bultyNo, r.amount].join("|").toUpperCase();
    const have = new Set(APP.cargoEntries.filter(x => x.cargoId === cargo.id).map(key));
    const fresh = rows.filter(r => { const k = key(r); if (have.has(k)) return false; have.add(k); return true; });
    const skipped = rows.length - fresh.length;
    if (!fresh.length) { showToast("All rows already exist in this cargo. Nothing imported.", "warning"); return; }
    if (!confirm(`Import ${fresh.length} entr${fresh.length === 1 ? "y" : "ies"} into ${cargo.name}?` + (skipped ? `\n(${skipped} duplicate row(s) will be skipped.)` : ""))) return;
    fresh.forEach(r => APP.cargoEntries.push({
      id: uid("ce"), cargoId: cargo.id, reportNo: null, reportId: null, ...r,
      markingCharge: cargo.hasMarking ? r.markingCharge : 0,
    }));
    saveCargoEntries();
    renderCargoPage();
    showToast(`Imported ${fresh.length} entr${fresh.length === 1 ? "y" : "ies"}.` + (skipped ? ` Skipped ${skipped} duplicate(s).` : ""), "success");
  };
  if (isCSV) reader.readAsText(file); else reader.readAsArrayBuffer(file);
}

(function setupCargoExcelButtons() {
  const bar = document.querySelector("#cargoWrap .action-bar");
  const addBtn = document.getElementById("btnAddCargoEntry");
  if (!bar || !addBtn || document.getElementById("btnCargoImport")) return;
  const mk = (id, label, svg) => {
    const b = document.createElement("button");
    b.className = "btn btn-secondary"; b.id = id;
    b.innerHTML = svg + " " + label;
    return b;
  };
  const icn = p => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const imp = mk("btnCargoImport", "Import Excel", icn('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'));
  const exp = mk("btnCargoExport", "Export Excel", icn('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'));
  const fi = document.createElement("input");
  fi.type = "file"; fi.id = "cargoImportInput"; fi.accept = ".xlsx,.xls,.csv"; fi.hidden = true;
  addBtn.insertAdjacentElement("afterend", exp);
  addBtn.insertAdjacentElement("afterend", imp);
  bar.appendChild(fi);
  imp.addEventListener("click", () => { fi.value = ""; fi.click(); });
  fi.addEventListener("change", handleCargoImportFile);
  exp.addEventListener("click", cargoExportExcel);
})();


// ===== Party / School name dropdown (suggestions from saved names) =====
(function () {
  const dl = document.createElement("datalist");
  dl.id = "partyListOptions";
  document.body.appendChild(dl);
  const pf = RECORD_FIELDS.find(f => f.key === "party");
  if (pf) { pf.type = "text-list"; pf.list = "partyListOptions"; }
  const ce = document.getElementById("ceParty");
  if (ce) ce.setAttribute("list", "partyListOptions");
})();
function refreshPartyList() {
  const seen = new Map();
  APP.records.concat(APP.cargoEntries).forEach(r => {
    const n = String(r.party || "").trim();
    if (n && !seen.has(n.toUpperCase())) seen.set(n.toUpperCase(), n);
  });
  fillDatalist("partyListOptions", [...seen.values()].sort((a, b) => a.localeCompare(b)));
}
const __openRecordModalOrig = openRecordModal;
openRecordModal = function () { refreshPartyList(); return __openRecordModalOrig.apply(this, arguments); };
const __openCargoEntryModalOrig = openCargoEntryModal;
openCargoEntryModal = function () { refreshPartyList(); return __openCargoEntryModalOrig.apply(this, arguments); };


// ===== Cargo Entry: block duplicate Inv. No. =====
function findCargoDuplicateInvoices(invNoString, excludeId) {
  const existing = new Set();
  APP.cargoEntries.forEach(e => {
    if (e.id === excludeId) return;
    String(e.invNo || "").split(",").forEach(t => { t = t.trim().toUpperCase(); if (t) existing.add(t); });
  });
  const seen = new Set(), dupes = [];
  String(invNoString || "").split(",").map(t => t.trim()).filter(Boolean).forEach(t => {
    const k = t.toUpperCase();
    if (existing.has(k) || seen.has(k)) dupes.push(t);
    seen.add(k);
  });
  return dupes;
}
const __saveCargoEntryFromModalOrig = saveCargoEntryFromModal;
saveCargoEntryFromModal = function () {
  const el = document.getElementById("ceInvNo");
  const dupes = findCargoDuplicateInvoices(el.value, APP.editingCargoEntryId);
  if (dupes.length) {
    showToast(`Invoice No. "${dupes.join(", ")}" already exists in Cargo Entry. Please use a unique invoice number.`, "error");
    el.focus();
    return;
  }
  return __saveCargoEntryFromModalOrig.apply(this, arguments);
};

// Shared bilty: one Bulty No = one price. Changing the amount on one record updates the rest.
function applySharedBultyAmount(bultyNo, amount, exceptId) {
  const key = String(bultyNo || "").trim().toLowerCase();
  if (!key) return;
  APP.records.forEach(r => {
    if (r.id === exceptId) return;
    if (String(r.bultyNo || "").trim().toLowerCase() !== key) return;
    if (toNum(r.amount) === toNum(amount)) return;
    r.amount = toNum(amount);
    syncRecordFieldToExport(r, "amount");
  });
}


// ===== Auto-save new Transport names to Masters (so they appear in the dropdown next time) =====
function autoAddTransporters() {
  const have = new Set(APP.transporters.map(t => String(t.name || "").trim().toLowerCase()));
  const mode = (APP.settings && APP.settings.defaultMode) || TRANSPORT_MODES[0];
  let added = 0;
  APP.records.forEach(r => {
    const name = String(r.transport || "").trim();
    const key = name.toLowerCase();
    if (!name || have.has(key)) return;
    have.add(key);
    APP.transporters.push({ id: uid("trn"), name, mode, contact: "", status: "Active" });
    added++;
  });
  if (added) {
    saveTransporters();
    renderMasterOptions();
    if (typeof renderTransporterTable === "function") renderTransporterTable();
  }
  return added;
}
const __saveRecordsOrig = saveRecords;
saveRecords = function () {
  const r = __saveRecordsOrig.apply(this, arguments);
  autoAddTransporters();
  return r;
};


// ===== Cargo Saved Reports: select several + "Print Selected Together" =====
APP.cargoRepSel = new Set();

function cargoRepSelectedList() {
  const cargo = getActiveCargo();
  if (!cargo) return [];
  return APP.cargoReports
    .filter(r => r.cargoId === cargo.id && APP.cargoRepSel.has(r.id))
    .sort((a, b) => a.no - b.no);
}

function updateCargoRepBar() {
  const cargo = getActiveCargo();
  const list = cargoRepSelectedList();
  const btn = document.getElementById("btnPrintSelectedCargoReports");
  const info = document.getElementById("cargoRepSelInfo");
  if (btn) btn.disabled = list.length === 0;
  if (info) info.textContent = list.length ? list.length + " selected" : "";
  const all = document.getElementById("cargoRepSelectAll");
  if (all && cargo) {
    const total = APP.cargoReports.filter(r => r.cargoId === cargo.id).length;
    all.checked = total > 0 && list.length === total;
  }
}

function printSelectedCargoReports() {
  const list = cargoRepSelectedList();
  if (!list.length) return;
  const cargo = getActiveCargo();
  APP.viewingExportNo = null;
  APP.viewingCargoReportId = null;
  document.getElementById("modalReportTitle").textContent = `${cargo.name} — ${list.length} Report${list.length === 1 ? "" : "s"} Combined`;
  document.getElementById("reportPrintArea").innerHTML = list.map(r => buildCargoReportHTML(r)).join("");
  document.getElementById("reportCommentBox").hidden = true;
  openModal("modalReport");
}

(function setupCargoPrintSelected() {
  const body = document.getElementById("cargoReportsBody");
  const head = body && body.closest("table").querySelector("thead tr");
  const h2 = document.querySelector("#cargoWrap .cargo-subhead");
  if (!body || !head || !h2 || document.getElementById("btnPrintSelectedCargoReports")) return;

  const th = document.createElement("th");
  th.className = "col-check";
  th.innerHTML = '<input type="checkbox" id="cargoRepSelectAll" title="Select all">';
  head.insertBefore(th, head.firstChild);

  const bar = document.createElement("div");
  bar.className = "action-bar";
  bar.innerHTML = '<button class="btn btn-primary" id="btnPrintSelectedCargoReports" disabled>' +
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg> Print Selected Together</button>' +
    '<div class="selection-info" id="cargoRepSelInfo"></div>';
  h2.insertAdjacentElement("afterend", bar);

  document.getElementById("btnPrintSelectedCargoReports").addEventListener("click", printSelectedCargoReports);
  document.getElementById("cargoRepSelectAll").addEventListener("change", (e) => {
    const cargo = getActiveCargo();
    if (!cargo) return;
    APP.cargoReports.filter(r => r.cargoId === cargo.id).forEach(r => {
      if (e.target.checked) APP.cargoRepSel.add(r.id); else APP.cargoRepSel.delete(r.id);
    });
    body.querySelectorAll(".crep-check").forEach(cb => { cb.checked = e.target.checked; });
    updateCargoRepBar();
  });
  body.addEventListener("change", (e) => {
    const cb = e.target.closest(".crep-check");
    if (!cb) return;
    const rid = cb.closest("tr").dataset.rid;
    if (cb.checked) APP.cargoRepSel.add(rid); else APP.cargoRepSel.delete(rid);
    updateCargoRepBar();
  });
})();

const __renderCargoPageForSel = renderCargoPage;
renderCargoPage = function () {
  const r = __renderCargoPageForSel.apply(this, arguments);
  const body = document.getElementById("cargoReportsBody");
  if (body) {
    const live = new Set(APP.cargoReports.map(x => x.id));
    [...APP.cargoRepSel].forEach(id => { if (!live.has(id)) APP.cargoRepSel.delete(id); });
    body.querySelectorAll("tr[data-rid]").forEach(tr => {
      if (tr.querySelector(".crep-check")) return;
      const td = document.createElement("td");
      td.className = "col-check";
      td.innerHTML = `<input type="checkbox" class="crep-check" ${APP.cargoRepSel.has(tr.dataset.rid) ? "checked" : ""}>`;
      tr.insertBefore(td, tr.firstChild);
    });
    updateCargoRepBar();
  }
  return r;
};


// =========================================================
// LOGIN / ROLES / PROFILE
// Data Entry: everything, but records older than 24 hrs are locked.
// Admin: everything, no lock, and can unlock Data Entry users.
// NOTE: data lives in this browser (localStorage), so this is an access
// gate for normal use — not protection against someone using DevTools.
// =========================================================
const AUTH = { USERS_KEY: "btd_users", SESSION_KEY: "btd_session", LOCK_MS: 24 * 60 * 60 * 1000, mode: "login", role: "entry" };

function authUsers() { return Store.get(AUTH.USERS_KEY, []); }
function authSaveUsers(list) { Store.set(AUTH.USERS_KEY, list); }
function authSessionId() {
  try { return sessionStorage.getItem(AUTH.SESSION_KEY) || localStorage.getItem(AUTH.SESSION_KEY); } catch (e) { return null; }
}
function authCurrent() {
  const id = authSessionId();
  return id ? (authUsers().find(u => u.id === id && u.active !== false) || null) : null;
}
function authIsAdmin() { const u = authCurrent(); return !!u && u.role === "admin"; }

function authCyrb(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
async function authHash(pw, salt, kind) {
  const s = salt + ":" + pw;
  if (kind === "s2" && window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return "s2:" + [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return "c1:" + authCyrb(s);
}
async function authMakeUser(name, username, password, role) {
  const salt = uid("s");
  const kind = (window.crypto && crypto.subtle) ? "s2" : "c1";
  return {
    id: uid("usr"), name, username: username.toLowerCase(), role, salt,
    hash: await authHash(password, salt, kind), active: true,
    canEditOld: false, unlockRequested: false, createdAt: Date.now(),
  };
}
async function authCheckPassword(user, pw) {
  const kind = String(user.hash).startsWith("s2:") ? "s2" : "c1";
  return (await authHash(pw, user.salt, kind)) === user.hash;
}

// ---------- 24-hour lock ----------
function authLocked(item) {
  const u = authCurrent();
  if (!u) return true;
  if (u.role === "admin" || u.canEditOld) return false;
  if (!item || !item.createdAt) return false;
  return Date.now() - item.createdAt > AUTH.LOCK_MS;
}
const AUTH_LOCK_MSG = "Locked — records can't be changed after 24 hours. Ask an Admin to unlock your account (Profile → Request edit access).";

function authLookup(t) {
  let tr;
  if (t.closest(".chg-amt")) {
    const el = t.closest(".chg-amt");
    return APP.exports.find(x => Number(x.exportNo) === Number(el.dataset.export)) || null;
  }
  if ((tr = t.closest("#sheetBody tr"))) {
    const a = t.closest("[data-action]");
    if (t.closest("td.editable-cell") || (a && (a.dataset.action === "edit" || a.dataset.action === "delete")))
      return APP.records.find(r => r.id === tr.dataset.id) || null;
    return null;
  }
  if ((tr = t.closest("#cargoRows tr"))) {
    const a = t.closest("[data-action]");
    if (a && (a.dataset.action === "edit" || a.dataset.action === "delete"))
      return APP.cargoEntries.find(x => x.id === tr.dataset.id) || null;
    return null;
  }
  if ((tr = t.closest("#expenseBody tr"))) {
    if (t.closest('[data-action="delete-expense"]')) return APP.expenses.find(x => x.id === tr.dataset.id) || null;
    return null;
  }
  if ((tr = t.closest("#cargoReportsBody tr"))) {
    if (t.closest('[data-action="delete-report"]')) return APP.cargoReports.find(r => r.id === tr.dataset.rid) || null;
    return null;
  }
  if (t.closest("#exportRegisterBody td.editable-cell")) {
    const td = t.closest("td.editable-cell");
    return APP.exports.find(x => x.exportNo === Number(td.dataset.export)) || null;
  }
  if (t.closest("#btnSaveReportComment")) {
    if (APP.viewingExportNo) return APP.exports.find(e => e.exportNo === APP.viewingExportNo) || null;
    if (APP.viewingCargoReportId) return APP.cargoReports.find(r => r.id === APP.viewingCargoReportId) || null;
  }
  return null;
}
document.addEventListener("click", function (e) {
  if (!e.target.closest) return;
  const item = authLookup(e.target);
  if (item && authLocked(item)) {
    e.stopImmediatePropagation();
    e.preventDefault();
    showToast(typeof authLockMsg === "function" ? authLockMsg(item) : AUTH_LOCK_MSG, "error");
  }
}, true);

function applyLockMarks() {
  document.querySelectorAll("#sheetBody tr[data-id]").forEach(tr => {
    const r = APP.records.find(x => x.id === tr.dataset.id);
    tr.classList.toggle("row-locked", !!r && authLocked(r));
  });
  document.querySelectorAll("#cargoRows tr[data-id]").forEach(tr => {
    const r = APP.cargoEntries.find(x => x.id === tr.dataset.id);
    tr.classList.toggle("row-locked", !!r && authLocked(r));
  });
  document.querySelectorAll("#expenseBody tr[data-id]").forEach(tr => {
    const r = APP.expenses.find(x => x.id === tr.dataset.id);
    const locked = !!r && authLocked(r);
    tr.classList.toggle("row-locked", locked);
    tr.querySelectorAll("input, select").forEach(el => { el.disabled = locked; });
  });
}
["renderDispatchTable", "renderCargoPage", "renderExpenseTable"].forEach(name => {
  const orig = window[name] || eval(name);
  const wrapped = function () { const r = orig.apply(this, arguments); applyLockMarks(); return r; };
  eval(name + " = wrapped");
});

// ---------- created-at stamps (needed for the 24-hour rule) ----------
function authStamp(list) { let ch = false; list.forEach(x => { if (x && !x.createdAt) { x.createdAt = Date.now(); ch = true; } }); return ch; }
const __sRec = saveRecords; saveRecords = function () { authStamp(APP.records); return __sRec.apply(this, arguments); };
const __sCE = saveCargoEntries; saveCargoEntries = function () { authStamp(APP.cargoEntries); return __sCE.apply(this, arguments); };
const __sExp = saveExpenses; saveExpenses = function () { authStamp(APP.expenses); return __sExp.apply(this, arguments); };
const __sExs = saveExports; saveExports = function () { authStamp(APP.exports); return __sExs.apply(this, arguments); };
const __sCR = saveCargoReports; saveCargoReports = function () { authStamp(APP.cargoReports); return __sCR.apply(this, arguments); };

// A duplicated row is a NEW row — it must start its own 24 hours.
function authWrapDuplicate(fnName, getList, save) {
  const orig = eval(fnName);
  const w = function () {
    const before = new Set(getList().map(x => x.id));
    const r = orig.apply(this, arguments);
    let ch = false;
    getList().forEach(x => { if (!before.has(x.id)) { x.createdAt = Date.now(); ch = true; } });
    if (ch) save();
    return r;
  };
  eval(fnName + " = w");
}
authWrapDuplicate("duplicateRecord", () => APP.records, () => saveRecords());
if (typeof duplicateCargoEntry === "function") authWrapDuplicate("duplicateCargoEntry", () => APP.cargoEntries, () => saveCargoEntries());

document.addEventListener("DOMContentLoaded", () => {
  // Existing data from before login was added: give it a fresh 24 hours once.
  const need = [APP.records, APP.cargoEntries, APP.expenses, APP.exports, APP.cargoReports].some(l => l.some(x => !x.createdAt));
  if (need) { saveRecords(); saveCargoEntries(); saveExpenses(); saveExports(); saveCargoReports(); }
  if (authCurrent()) authApplyUI(); else authShow();
});

// ---------- Login screen ----------
function authBuildOverlay() {
  const el = document.createElement("div");
  el.id = "authOverlay";
  el.className = "auth-overlay";
  el.hidden = true;
  el.innerHTML = `
  <div class="auth-card">
    <div class="auth-side">
      <span class="auth-circle auth-c1"></span><span class="auth-circle auth-c2"></span><span class="auth-circle auth-c3"></span>
      <div class="auth-welcome">
        <h2>WELCOME</h2>
        <p>Book Transport &amp; Dispatch Management</p>
        <small>Book Publication &amp; Distribution System</small>
      </div>
    </div>
    <div class="auth-main">
      <h1 id="authTitle">Sign in</h1>
      <p class="auth-sub" id="authSub">Choose your login type and enter your details.</p>
      <div class="auth-tabs" id="authTabs">
        <button type="button" data-role="entry" class="active">Data Entry Login</button>
        <button type="button" data-role="admin">Admin Login</button>
      </div>
      <form id="authForm" autocomplete="off">
        <div class="auth-field" id="authNameWrap" hidden><label for="authName">Full name</label><input id="authName" type="text"></div>
        <div class="auth-field"><label for="authUser">Username</label><input id="authUser" type="text" autocapitalize="none" spellcheck="false"></div>
        <div class="auth-field"><label for="authPass">Password</label><input id="authPass" type="password"></div>
        <div class="auth-field" id="authConfirmWrap" hidden><label for="authPass2">Confirm password</label><input id="authPass2" type="password"></div>
        <label class="auth-remember" id="authRememberWrap"><input type="checkbox" id="authRemember"> Keep me signed in on this computer</label>
        <div class="auth-error" id="authError" role="alert"></div>
        <button type="submit" class="auth-btn" id="authSubmit">Sign in</button>
      </form>
    </div>
  </div>`;
  document.body.appendChild(el);

  el.querySelector("#authTabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-role]");
    if (!b) return;
    AUTH.role = b.dataset.role;
    authRenderMode();
  });
  el.querySelector("#authForm").addEventListener("submit", authSubmit);
  return el;
}
function authRenderMode() {
  const setup = authUsers().length === 0;
  AUTH.mode = setup ? "setup" : "login";
  document.getElementById("authTitle").textContent = setup ? "Create Admin account" : "Sign in";
  document.getElementById("authSub").textContent = setup
    ? "First time here. Create the Admin account — you can add Data Entry users later from Profile."
    : (AUTH.role === "admin" ? "Admin login — full access, can unlock records." : "Data Entry login — records lock 24 hours after they are created.");
  document.getElementById("authTabs").hidden = setup;
  document.getElementById("authNameWrap").hidden = !setup;
  document.getElementById("authConfirmWrap").hidden = !setup;
  document.getElementById("authSubmit").textContent = setup ? "Create Admin & Sign in" : "Sign in";
  document.querySelectorAll("#authTabs button").forEach(b => b.classList.toggle("active", b.dataset.role === AUTH.role));
  document.getElementById("authError").textContent = "";
}
function authShow() {
  const el = document.getElementById("authOverlay") || authBuildOverlay();
  el.hidden = false;
  document.body.classList.add("auth-locked");
  authRenderMode();
  document.getElementById("authForm").reset();
  setTimeout(() => { const f = document.getElementById(AUTH.mode === "setup" ? "authName" : "authUser"); if (f) f.focus(); }, 30);
}
function authSetError(msg) { document.getElementById("authError").textContent = msg; }

async function authSubmit(e) {
  e.preventDefault();
  const username = document.getElementById("authUser").value.trim().toLowerCase();
  const pw = document.getElementById("authPass").value;
  const remember = document.getElementById("authRemember").checked;
  authSetError("");
  if (AUTH.mode === "setup") {
    const name = document.getElementById("authName").value.trim();
    const pw2 = document.getElementById("authPass2").value;
    if (!name) return authSetError("Please enter your name.");
    if (username.length < 3) return authSetError("Username must be at least 3 characters.");
    if (pw.length < 4) return authSetError("Password must be at least 4 characters.");
    if (pw !== pw2) return authSetError("Passwords do not match.");
    const admin = await authMakeUser(name, username, pw, "admin");
    authSaveUsers([admin]);
    return authFinishLogin(admin, remember);
  }
  const user = authUsers().find(u => u.username === username);
  if (!user || !(await authCheckPassword(user, pw))) return authSetError("Incorrect username or password.");
  if (user.active === false) return authSetError("This account is disabled. Please contact the Admin.");
  if (user.role !== AUTH.role) {
    return authSetError(user.role === "admin" ? "This is an Admin account — use the Admin Login tab." : "This is a Data Entry account — use the Data Entry Login tab.");
  }
  authFinishLogin(user, remember);
}
function authFinishLogin(user, remember) {
  try {
    sessionStorage.removeItem(AUTH.SESSION_KEY); localStorage.removeItem(AUTH.SESSION_KEY);
    (remember ? localStorage : sessionStorage).setItem(AUTH.SESSION_KEY, user.id);
  } catch (err) { }
  document.getElementById("authOverlay").hidden = true;
  document.body.classList.remove("auth-locked");
  authApplyUI();
  showPage("dashboard");
}
function authLogout() {
  try { sessionStorage.removeItem(AUTH.SESSION_KEY); localStorage.removeItem(AUTH.SESSION_KEY); } catch (e) { }
  location.reload();
}

// ---------- Top bar chip, nav item, role-based bits ----------
(function authBuildShell() {
  const bar = document.querySelector(".topbar");
  if (bar && !document.getElementById("userChip")) {
    const chip = document.createElement("div");
    chip.className = "user-chip"; chip.id = "userChip"; chip.hidden = true;
    chip.innerHTML = '<span class="user-chip-text" id="userChipText"></span><button type="button" class="btn btn-secondary btn-sm" id="btnLogoutTop">Logout</button>';
    bar.appendChild(chip);
    chip.querySelector("#btnLogoutTop").addEventListener("click", authLogout);
  }
  const nav = document.querySelector("#sidebar .nav");
  if (nav && !document.querySelector('.nav-item[data-page="profile"]')) {
    const b = document.createElement("button");
    b.className = "nav-item"; b.dataset.page = "profile";
    b.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span>Profile</span>';
    nav.appendChild(b);
  }
  const content = document.getElementById("content");
  if (content && !document.getElementById("page-profile")) {
    const sec = document.createElement("section");
    sec.className = "page"; sec.id = "page-profile";
    content.appendChild(sec);
    sec.addEventListener("click", authProfileClick);
  }
})();

function authApplyUI() {
  const u = authCurrent();
  if (!u) return;
  const chip = document.getElementById("userChip");
  chip.hidden = false;
  document.getElementById("userChipText").innerHTML = `${escapeHtml(u.name)} <span class="role-badge ${u.role}">${u.role === "admin" ? "Admin" : "Data Entry"}</span>`;
  const danger = document.getElementById("btnResetApp");
  if (danger) { const p = danger.closest(".panel"); if (p) p.hidden = u.role !== "admin"; }
  authRenderProfile();
  applyLockMarks();
}
const __showPageForAuth = showPage;
showPage = function (name) {
  if (!authCurrent()) return;
  const r = __showPageForAuth.apply(this, arguments);
  if (name === "profile") authRenderProfile();
  return r;
};

// ---------- Profile page ----------
function authRenderProfile() {
  const sec = document.getElementById("page-profile");
  const u = authCurrent();
  if (!sec || !u) return;
  const admin = u.role === "admin";
  let html = `
  <div class="page-head"><div><h1>Profile</h1><p class="page-desc">Your account${admin ? " and user management" : ""}.</p></div></div>
  <div class="panel settings-panel">
    <div class="profile-top">
      <div class="profile-avatar">${escapeHtml((u.name || "?").trim().charAt(0).toUpperCase())}</div>
      <div><div class="profile-name">${escapeHtml(u.name)}</div>
        <div class="profile-meta">@${escapeHtml(u.username)} · <span class="role-badge ${u.role}">${admin ? "Admin" : "Data Entry"}</span></div></div>
      <button type="button" class="btn btn-secondary profile-logout" data-act="logout">Logout</button>
    </div>
    ${admin ? `<p class="field-hint">Admin: no 24-hour lock. You can unlock Data Entry users below.</p>` :
      (u.canEditOld
        ? `<p class="field-hint"><strong>Old-record editing is unlocked</strong> for your account by an Admin.</p>`
        : `<p class="field-hint">Records you create can be edited or deleted for 24 hours. After that they are locked.</p>
           <button type="button" class="btn btn-secondary btn-sm" data-act="request" ${u.unlockRequested ? "disabled" : ""}>${u.unlockRequested ? "Request sent to Admin" : "Request edit access"}</button>`)}
    <div class="field-grid profile-form">
      <div class="field"><label for="pfName">Display name</label><input type="text" id="pfName" value="${escapeHtml(u.name)}"></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="btn btn-primary" data-act="save-name">Save name</button></div>
    </div>
    <h3 class="profile-sub">Change password</h3>
    <div class="field-grid profile-form">
      <div class="field"><label for="pfOld">Current password</label><input type="password" id="pfOld"></div>
      <div class="field"><label for="pfNew">New password</label><input type="password" id="pfNew"></div>
      <div class="field"><label for="pfNew2">Confirm new password</label><input type="password" id="pfNew2"></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="btn btn-primary" data-act="change-pw">Change password</button></div>
    </div>
  </div>`;
  if (admin) {
    const users = authUsers();
    html += `
  <div class="panel settings-panel">
    <h2 class="profile-sub" style="margin-top:0">Users</h2>
    <div class="table-scroll"><table class="sheet-table"><thead><tr>
      <th>NAME</th><th>USERNAME</th><th>ROLE</th><th>STATUS</th><th>EDIT OLD RECORDS</th><th class="col-actions">ACTIONS</th></tr></thead><tbody>
      ${users.map(x => {
        const self = x.id === u.id;
        return `<tr data-uid="${x.id}">
          <td>${escapeHtml(x.name)}${self ? " <em>(you)</em>" : ""}</td>
          <td>${escapeHtml(x.username)}</td>
          <td><span class="role-badge ${x.role}">${x.role === "admin" ? "Admin" : "Data Entry"}</span></td>
          <td>${x.active === false ? "Disabled" : "Active"}</td>
          <td>${x.role === "admin" ? "Always" : `<button type="button" class="btn btn-secondary btn-sm" data-act="toggle-old">${x.canEditOld ? "Unlocked — click to lock" : "Locked — click to unlock"}</button>${x.unlockRequested && !x.canEditOld ? ' <span class="badge-shared">requested</span>' : ""}`}</td>
          <td class="col-actions"><div class="cell-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-act="reset-pw">Reset password</button>
            ${self ? "" : `<button type="button" class="btn btn-secondary btn-sm" data-act="toggle-active">${x.active === false ? "Enable" : "Disable"}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-act="delete-user">Delete</button>`}
          </div></td></tr>`;
      }).join("")}
    </tbody></table></div>
    <h3 class="profile-sub">Add user</h3>
    <div class="field-grid profile-form">
      <div class="field"><label for="nuName">Full name</label><input type="text" id="nuName"></div>
      <div class="field"><label for="nuUser">Username</label><input type="text" id="nuUser" autocapitalize="none"></div>
      <div class="field"><label for="nuPass">Password</label><input type="password" id="nuPass"></div>
      <div class="field"><label for="nuRole">Login type</label><select id="nuRole"><option value="entry">Data Entry</option><option value="admin">Admin</option></select></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="btn btn-primary" data-act="add-user">Add user</button></div>
    </div>
  </div>`;
  }
  sec.innerHTML = html;
}

function authUpdateUser(id, fn) {
  const list = authUsers();
  const x = list.find(u => u.id === id);
  if (!x) return null;
  fn(x);
  authSaveUsers(list);
  return x;
}
async function authProfileClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act;
  const me = authCurrent();
  if (!me) return;
  const val = id => document.getElementById(id).value;
  const rowId = () => b.closest("tr") && b.closest("tr").dataset.uid;

  if (act === "logout") return authLogout();
  if (act === "request") {
    authUpdateUser(me.id, x => { x.unlockRequested = true; });
    showToast("Request sent to the Admin.", "success");
    return authRenderProfile();
  }
  if (act === "save-name") {
    const n = val("pfName").trim();
    if (!n) return showToast("Name can't be empty.", "error");
    authUpdateUser(me.id, x => { x.name = n; });
    showToast("Name updated.", "success");
    return authApplyUI();
  }
  if (act === "change-pw") {
    const o = val("pfOld"), n = val("pfNew"), n2 = val("pfNew2");
    if (!(await authCheckPassword(me, o))) return showToast("Current password is wrong.", "error");
    if (n.length < 4) return showToast("New password must be at least 4 characters.", "error");
    if (n !== n2) return showToast("New passwords do not match.", "error");
    const fresh = await authMakeUser(me.name, me.username, n, me.role);
    authUpdateUser(me.id, x => { x.salt = fresh.salt; x.hash = fresh.hash; });
    showToast("Password changed.", "success");
    return authRenderProfile();
  }
  if (!authIsAdmin()) return;
  if (act === "toggle-old") {
    authUpdateUser(rowId(), x => { x.canEditOld = !x.canEditOld; x.unlockRequested = false; });
    return authRenderProfile();
  }
  if (act === "toggle-active") {
    authUpdateUser(rowId(), x => { x.active = x.active === false; });
    return authRenderProfile();
  }
  if (act === "reset-pw") {
    const target = authUsers().find(x => x.id === rowId());
    const p = prompt(`New password for ${target.name} (min 4 characters):`);
    if (p === null) return;
    if (p.length < 4) return showToast("Password must be at least 4 characters.", "error");
    const fresh = await authMakeUser(target.name, target.username, p, target.role);
    authUpdateUser(target.id, x => { x.salt = fresh.salt; x.hash = fresh.hash; });
    return showToast("Password reset.", "success");
  }
  if (act === "delete-user") {
    const target = authUsers().find(x => x.id === rowId());
    if (!confirm(`Delete user "${target.name}"? Their records stay.`)) return;
    authSaveUsers(authUsers().filter(x => x.id !== target.id));
    return authRenderProfile();
  }
  if (act === "add-user") {
    const name = val("nuName").trim(), un = val("nuUser").trim().toLowerCase(), pw = val("nuPass"), role = val("nuRole");
    if (!name) return showToast("Enter the user's name.", "error");
    if (un.length < 3) return showToast("Username must be at least 3 characters.", "error");
    if (pw.length < 4) return showToast("Password must be at least 4 characters.", "error");
    if (authUsers().some(x => x.username === un)) return showToast("That username is already taken.", "error");
    const nu = await authMakeUser(name, un, pw, role);
    authSaveUsers(authUsers().concat(nu));
    showToast("User added.", "success");
    return authRenderProfile();
  }
}

// Show the login screen right away (before the app paints) unless already signed in.
if (!authCurrent()) { authBuildOverlay(); authShow(); }


// ===== Three logins: Super Admin / Admin / Data Entry =====
// Super Admin: everything, manages all users.
// Admin: no 24-hour lock, can unlock Data Entry users. Cannot see Super Admin, cannot add/edit/delete users.
// Data Entry: 24-hour lock.
const AUTH_ROLE_NAMES = { entry: "Data Entry", admin: "Admin", super: "Super Admin" };
function authRole() { const u = authCurrent(); return u ? u.role : null; }
function authIsSuper() { return authRole() === "super"; }
function authIsAdmin() { const r = authRole(); return r === "admin" || r === "super"; }

// Existing installs: the oldest Admin account becomes the Super Admin (change roles later in Profile).
(function authMigrateSuper() {
  const list = authUsers();
  if (!list.length || list.some(u => u.role === "super")) return;
  const first = list.filter(u => u.role === "admin").sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];
  if (first) { first.role = "super"; authSaveUsers(list); }
})();

authLocked = function (item) {
  const u = authCurrent();
  if (!u) return true;
  if (u.role === "admin" || u.role === "super" || u.canEditOld) return false;
  if (!item || !item.createdAt) return false;
  return Date.now() - item.createdAt > AUTH.LOCK_MS;
};

authRenderMode = function () {
  const setup = authUsers().length === 0;
  AUTH.mode = setup ? "setup" : "login";
  const tabs = document.getElementById("authTabs");
  if (tabs && !tabs.querySelector('[data-role="super"]')) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.role = "super"; b.textContent = "Super Admin";
    tabs.appendChild(b);
  }
  const tb = tabs.querySelectorAll("button");
  if (tb[0]) tb[0].textContent = "Data Entry";
  if (tb[1]) tb[1].textContent = "Admin";
  document.getElementById("authTitle").textContent = setup ? "Create Super Admin account" : "Sign in";
  const subs = {
    entry: "Data Entry login — records lock 24 hours after they are created.",
    admin: "Admin login — no lock, can give Data Entry users edit access.",
    super: "Super Admin login — full access and user management.",
  };
  document.getElementById("authSub").textContent = setup
    ? "First time here. Create the Super Admin account — you can add other users later from Profile."
    : subs[AUTH.role];
  tabs.hidden = setup;
  document.getElementById("authNameWrap").hidden = !setup;
  document.getElementById("authConfirmWrap").hidden = !setup;
  document.getElementById("authSubmit").textContent = setup ? "Create Super Admin & Sign in" : "Sign in";
  tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.role === AUTH.role));
  document.getElementById("authError").textContent = "";
};

async function authSubmitV2(e) {
  const username = document.getElementById("authUser").value.trim().toLowerCase();
  const pw = document.getElementById("authPass").value;
  const remember = document.getElementById("authRemember").checked;
  authSetError("");
  if (AUTH.mode === "setup") {
    const name = document.getElementById("authName").value.trim();
    const pw2 = document.getElementById("authPass2").value;
    if (!name) return authSetError("Please enter your name.");
    if (username.length < 3) return authSetError("Username must be at least 3 characters.");
    if (pw.length < 4) return authSetError("Password must be at least 4 characters.");
    if (pw !== pw2) return authSetError("Passwords do not match.");
    const boss = await authMakeUser(name, username, pw, "super");
    authSaveUsers([boss]);
    return authFinishLogin(boss, remember);
  }
  const user = authUsers().find(u => u.username === username);
  if (!user || !(await authCheckPassword(user, pw))) return authSetError("Incorrect username or password.");
  if (user.active === false) return authSetError("This account is disabled. Please contact the Super Admin.");
  if (user.role !== AUTH.role) {
    const n = AUTH_ROLE_NAMES[user.role];
    return authSetError(`This is a ${n} account — use the ${n} tab.`);
  }
  authFinishLogin(user, remember);
}
document.addEventListener("submit", function (e) {
  if (e.target && e.target.id === "authForm") {
    e.stopImmediatePropagation();
    e.preventDefault();
    authSubmitV2(e);
  }
}, true);

authApplyUI = function () {
  const u = authCurrent();
  if (!u) return;
  document.getElementById("userChip").hidden = false;
  document.getElementById("userChipText").innerHTML = `${escapeHtml(u.name)} <span class="role-badge ${u.role}">${AUTH_ROLE_NAMES[u.role]}</span>`;
  const danger = document.getElementById("btnResetApp");
  if (danger) { const p = danger.closest(".panel"); if (p) p.hidden = u.role !== "super"; }
  authRenderProfile();
  applyLockMarks();
};

authRenderProfile = function () {
  const sec = document.getElementById("page-profile");
  const u = authCurrent();
  if (!sec || !u) return;
  const staff = u.role !== "entry";
  const sup = u.role === "super";
  const badge = r => `<span class="role-badge ${r}">${AUTH_ROLE_NAMES[r]}</span>`;
  let html = `
  <div class="page-head"><div><h1>Profile</h1><p class="page-desc">Your account${staff ? " and access control" : ""}.</p></div></div>
  <div class="panel settings-panel">
    <div class="profile-top">
      <div class="profile-avatar">${escapeHtml((u.name || "?").trim().charAt(0).toUpperCase())}</div>
      <div><div class="profile-name">${escapeHtml(u.name)}</div>
        <div class="profile-meta">@${escapeHtml(u.username)} · ${badge(u.role)}</div></div>
      <button type="button" class="btn btn-secondary profile-logout" data-act="logout">Logout</button>
    </div>
    ${staff ? `<p class="field-hint">${sup ? "Super Admin: full access, no 24-hour lock, manages all users." : "Admin: no 24-hour lock. You can give Data Entry users access to edit old records."}</p>` :
      (u.canEditOld
        ? `<p class="field-hint"><strong>Old-record editing is unlocked</strong> for your account.</p>`
        : `<p class="field-hint">Records you create can be edited or deleted for 24 hours. After that they are locked.</p>
           <button type="button" class="btn btn-secondary btn-sm" data-act="request" ${u.unlockRequested ? "disabled" : ""}>${u.unlockRequested ? "Request sent" : "Request edit access"}</button>`)}
    <div class="field-grid profile-form">
      <div class="field"><label for="pfName">Display name</label><input type="text" id="pfName" value="${escapeHtml(u.name)}"></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="btn btn-primary" data-act="save-name">Save name</button></div>
    </div>
    <h3 class="profile-sub">Change password</h3>
    <div class="field-grid profile-form">
      <div class="field"><label for="pfOld">Current password</label><input type="password" id="pfOld"></div>
      <div class="field"><label for="pfNew">New password</label><input type="password" id="pfNew"></div>
      <div class="field"><label for="pfNew2">Confirm new password</label><input type="password" id="pfNew2"></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="btn btn-primary" data-act="change-pw">Change password</button></div>
    </div>
  </div>`;
  const oldCell = x => x.role !== "entry" ? "Always" :
    `<button type="button" class="btn btn-secondary btn-sm" data-act="toggle-old">${x.canEditOld ? "Unlocked — click to lock" : "Locked — click to unlock"}</button>${x.unlockRequested && !x.canEditOld ? ' <span class="badge-shared">requested</span>' : ""}`;
  if (sup) {
    const users = authUsers();
    html += `
  <div class="panel settings-panel">
    <h2 class="profile-sub" style="margin-top:0">Users</h2>
    <div class="table-scroll"><table class="sheet-table"><thead><tr>
      <th>NAME</th><th>USERNAME</th><th>ROLE</th><th>STATUS</th><th>EDIT OLD RECORDS</th><th class="col-actions">ACTIONS</th></tr></thead><tbody>
      ${users.map(x => {
        const self = x.id === u.id;
        return `<tr data-uid="${x.id}">
          <td>${escapeHtml(x.name)}${self ? " <em>(you)</em>" : ""}</td>
          <td>${escapeHtml(x.username)}</td>
          <td>${self ? badge(x.role) : `<select data-act="set-role">${["entry", "admin", "super"].map(r => `<option value="${r}" ${x.role === r ? "selected" : ""}>${AUTH_ROLE_NAMES[r]}</option>`).join("")}</select>`}</td>
          <td>${x.active === false ? "Disabled" : "Active"}</td>
          <td>${oldCell(x)}</td>
          <td class="col-actions"><div class="cell-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-act="reset-pw">Reset password</button>
            ${self ? "" : `<button type="button" class="btn btn-secondary btn-sm" data-act="toggle-active">${x.active === false ? "Enable" : "Disable"}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-act="delete-user">Delete</button>`}
          </div></td></tr>`;
      }).join("")}
    </tbody></table></div>
    <h3 class="profile-sub">Add user</h3>
    <div class="field-grid profile-form">
      <div class="field"><label for="nuName">Full name</label><input type="text" id="nuName"></div>
      <div class="field"><label for="nuUser">Username</label><input type="text" id="nuUser" autocapitalize="none"></div>
      <div class="field"><label for="nuPass">Password</label><input type="password" id="nuPass"></div>
      <div class="field"><label for="nuRole">Login type</label><select id="nuRole"><option value="entry">Data Entry</option><option value="admin">Admin</option><option value="super">Super Admin</option></select></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="btn btn-primary" data-act="add-user">Add user</button></div>
    </div>
  </div>`;
  } else if (u.role === "admin") {
    const users = authUsers().filter(x => x.role === "entry");
    html += `
  <div class="panel settings-panel">
    <h2 class="profile-sub" style="margin-top:0">Data Entry access</h2>
    <p class="field-hint">Unlock a Data Entry user so they can edit or delete records older than 24 hours.</p>
    <div class="table-scroll"><table class="sheet-table"><thead><tr>
      <th>NAME</th><th>USERNAME</th><th>STATUS</th><th>EDIT OLD RECORDS</th></tr></thead><tbody>
      ${users.map(x => `<tr data-uid="${x.id}"><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.username)}</td><td>${x.active === false ? "Disabled" : "Active"}</td><td>${oldCell(x)}</td></tr>`).join("")
        || '<tr><td colspan="4">No Data Entry users yet.</td></tr>'}
    </tbody></table></div>
  </div>`;
  }
  sec.innerHTML = html;
};

async function authProfileClickV2(e) {
  const b = e.target.closest("[data-act]");
  if (!b || b.tagName === "SELECT") return;
  const act = b.dataset.act;
  const me = authCurrent();
  if (!me) return;
  const val = id => document.getElementById(id).value;
  const rowId = () => b.closest("tr") && b.closest("tr").dataset.uid;

  if (act === "logout") return authLogout();
  if (act === "request") {
    authUpdateUser(me.id, x => { x.unlockRequested = true; });
    showToast("Request sent.", "success");
    return authRenderProfile();
  }
  if (act === "save-name") {
    const n = val("pfName").trim();
    if (!n) return showToast("Name can't be empty.", "error");
    authUpdateUser(me.id, x => { x.name = n; });
    showToast("Name updated.", "success");
    return authApplyUI();
  }
  if (act === "change-pw") {
    const o = val("pfOld"), n = val("pfNew"), n2 = val("pfNew2");
    if (!(await authCheckPassword(me, o))) return showToast("Current password is wrong.", "error");
    if (n.length < 4) return showToast("New password must be at least 4 characters.", "error");
    if (n !== n2) return showToast("New passwords do not match.", "error");
    const fresh = await authMakeUser(me.name, me.username, n, me.role);
    authUpdateUser(me.id, x => { x.salt = fresh.salt; x.hash = fresh.hash; });
    showToast("Password changed.", "success");
    return authRenderProfile();
  }
  // Admin AND Super Admin: give / take back access for Data Entry users
  if (act === "toggle-old") {
    if (!authIsAdmin()) return;
    const target = authUsers().find(x => x.id === rowId());
    if (!target || target.role !== "entry") return;
    authUpdateUser(target.id, x => { x.canEditOld = !x.canEditOld; x.unlockRequested = false; });
    return authRenderProfile();
  }
  // Everything below: Super Admin only
  if (!authIsSuper()) return;
  if (act === "toggle-active") {
    if (rowId() === me.id) return;
    authUpdateUser(rowId(), x => { x.active = x.active === false; });
    return authRenderProfile();
  }
  if (act === "reset-pw") {
    const target = authUsers().find(x => x.id === rowId());
    const p = prompt(`New password for ${target.name} (min 4 characters):`);
    if (p === null) return;
    if (p.length < 4) return showToast("Password must be at least 4 characters.", "error");
    const fresh = await authMakeUser(target.name, target.username, p, target.role);
    authUpdateUser(target.id, x => { x.salt = fresh.salt; x.hash = fresh.hash; });
    return showToast("Password reset.", "success");
  }
  if (act === "delete-user") {
    const target = authUsers().find(x => x.id === rowId());
    if (!target || target.id === me.id) return;
    if (!confirm(`Delete user "${target.name}"? Their records stay.`)) return;
    authSaveUsers(authUsers().filter(x => x.id !== target.id));
    return authRenderProfile();
  }
  if (act === "add-user") {
    const name = val("nuName").trim(), un = val("nuUser").trim().toLowerCase(), pw = val("nuPass"), role = val("nuRole");
    if (!name) return showToast("Enter the user's name.", "error");
    if (un.length < 3) return showToast("Username must be at least 3 characters.", "error");
    if (pw.length < 4) return showToast("Password must be at least 4 characters.", "error");
    if (authUsers().some(x => x.username === un)) return showToast("That username is already taken.", "error");
    const nu = await authMakeUser(name, un, pw, role);
    authSaveUsers(authUsers().concat(nu));
    showToast("User added.", "success");
    return authRenderProfile();
  }
}
(function authHookProfileV2() {
  const sec = document.getElementById("page-profile");
  if (!sec || sec.dataset.v2) return;
  sec.dataset.v2 = "1";
  // runs before the older click handler and replaces it
  sec.addEventListener("click", function (e) {
    if (e.target.closest("[data-act]")) { e.stopImmediatePropagation(); authProfileClickV2(e); }
  }, true);
  sec.addEventListener("change", function (e) {
    const s = e.target.closest('select[data-act="set-role"]');
    if (!s || !authIsSuper()) return;
    const id = s.closest("tr").dataset.uid;
    const me = authCurrent();
    if (!id || id === me.id) return authRenderProfile();
    authUpdateUser(id, x => { x.role = s.value; if (s.value !== "entry") { x.canEditOld = false; x.unlockRequested = false; } });
    showToast("Role updated.", "success");
    authRenderProfile();
  });
})();

// refresh the screen for an already signed-in user
if (authCurrent()) { try { authApplyUI(); } catch (err) { } }


// ===== User card at the bottom of the sidebar (replaces the top-right name + Logout) =====
(function sidebarUserCard() {
  const foot = document.querySelector(".sidebar-foot");
  if (!foot || document.getElementById("sidebarUser")) return;
  const card = document.createElement("div");
  card.id = "sidebarUser"; card.className = "sb-user"; card.hidden = true;
  card.innerHTML =
    '<button type="button" class="sb-user-main" id="sbUserMain" title="Open profile">' +
      '<span class="sb-avatar" id="sbAvatar"></span>' +
      '<span class="sb-user-text"><span class="sb-user-name" id="sbName"></span><span class="sb-user-role" id="sbRole"></span></span>' +
    '</button>' +
    '<button type="button" class="sb-logout" id="sbLogout" title="Logout" aria-label="Logout">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>' +
    '</button>';
  foot.insertBefore(card, foot.firstChild);
  card.querySelector("#sbUserMain").addEventListener("click", () => showPage("profile"));
  card.querySelector("#sbLogout").addEventListener("click", () => authLogout());

  const bar = document.querySelector(".topbar");
  if (bar && !document.getElementById("topDate")) {
    const d = document.createElement("div");
    d.id = "topDate"; d.className = "topbar-date";
    d.textContent = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    bar.appendChild(d);
  }
})();

const __applyUIForSidebar = authApplyUI;
authApplyUI = function () {
  const r = __applyUIForSidebar.apply(this, arguments);
  const u = authCurrent();
  const card = document.getElementById("sidebarUser");
  if (u && card) {
    const names = (typeof AUTH_ROLE_NAMES !== "undefined") ? AUTH_ROLE_NAMES : { admin: "Admin", entry: "Data Entry", super: "Super Admin" };
    document.getElementById("sbAvatar").textContent = (u.name || "?").trim().charAt(0).toUpperCase();
    document.getElementById("sbName").textContent = u.name;
    document.getElementById("sbRole").textContent = names[u.role] || u.role;
    card.hidden = false;
  }
  return r;
};
if (authCurrent()) authApplyUI();

// BILTY-SEPARATE: changing one record's amount never changes another record.
applySharedBultyAmount = function () { /* no propagation */ };


// ===== REMEMBER-TYPED: typed values are remembered and shown in dropdowns =====
(function rememberTyped() {
  const KEY = "btdm_suggest";
  const MAP = [
    { sel: "#exMessage", key: "exMessage", list: "chargeMessageOptions" },
    { sel: ".charge-label", key: "chargeLabel", list: "chargeLabelOptions" },
    { sel: "#cgName", key: "cargoName" },
    { sel: "#cgMessage, #crMessage", key: "cargoMessage" },
    { sel: "#crBooking", key: "cargoBooking" },
    { sel: ".exp-remark", key: "expRemark" },
  ];
  const baseOpts = {};
  const load = () => { const v = Store.get(KEY, {}); return v && typeof v === "object" ? v : {}; };

  function derived(key) {
    const out = [];
    try {
      if (key === "exMessage") APP.exports.forEach(e => out.push((e.reportData || {}).message));
      if (key === "chargeLabel") APP.exports.forEach(e => ((e.reportData || {}).charges || []).forEach(c => out.push(c.label)));
      if (key === "cargoName") APP.cargos.forEach(c => out.push(c.name));
      if (key === "cargoMessage") { APP.cargos.forEach(c => out.push(c.message)); (APP.cargoReports || []).forEach(r => out.push(r.message)); }
      if (key === "cargoBooking") (APP.cargoReports || []).forEach(r => out.push(r.bookingLabel));
      if (key === "expRemark") APP.expenses.forEach(e => out.push(e.remark));
    } catch (err) { }
    return out;
  }

  function values(entry) {
    const dl = document.getElementById(entry.list || ("sg_" + entry.key));
    if (dl && baseOpts[entry.key] === undefined) baseOpts[entry.key] = [...dl.querySelectorAll("option")].map(o => o.value);
    const all = [].concat(baseOpts[entry.key] || [], load()[entry.key] || [], derived(entry.key));
    const seen = new Set(), res = [];
    all.forEach(v => {
      const s = String(v || "").trim();
      const k = s.toLowerCase();
      if (!s || seen.has(k)) return;
      seen.add(k); res.push(s);
    });
    return res;
  }

  function refresh(entry) {
    const id = entry.list || ("sg_" + entry.key);
    let dl = document.getElementById(id);
    if (!dl) { dl = document.createElement("datalist"); dl.id = id; document.body.appendChild(dl); }
    const vals = values(entry);
    dl.innerHTML = vals.map(v => '<option value="' + escapeHtml(v) + '"></option>').join("");
  }

  function entryFor(el) {
    return el && el.matches ? MAP.find(m => el.matches(m.sel)) : null;
  }

  document.addEventListener("focusin", e => {
    const entry = entryFor(e.target);
    if (!entry) return;
    refresh(entry);
    if (!e.target.getAttribute("list")) e.target.setAttribute("list", entry.list || ("sg_" + entry.key));
  });

  document.addEventListener("change", e => {
    const entry = entryFor(e.target);
    if (!entry) return;
    const v = String(e.target.value || "").trim();
    if (!v || v.length > 200) return;
    const mem = load();
    const arr = (mem[entry.key] || []).filter(x => String(x).toLowerCase() !== v.toLowerCase());
    arr.unshift(v);
    mem[entry.key] = arr.slice(0, 100);
    Store.set(KEY, mem);
  });

  document.addEventListener("DOMContentLoaded", () => {
    MAP.forEach(entry => {
      refresh(entry);
      document.querySelectorAll(entry.sel).forEach(el => { if (!el.getAttribute("list")) el.setAttribute("list", entry.list || ("sg_" + entry.key)); });
    });
  });
})();

// ===== New Area / Driver names typed anywhere are saved to Masters =====
function autoAddAreasAndDrivers() {
  const haveA = new Set(APP.areas.map(a => String(a.name || "").trim().toLowerCase()));
  let addedA = 0;
  const addArea = raw => {
    const name = String(raw || "").trim().toUpperCase();
    if (!name || haveA.has(name.toLowerCase())) return;
    haveA.add(name.toLowerCase());
    APP.areas.push({ id: uid("area"), name, status: "Active" });
    addedA++;
  };
  APP.records.forEach(r => addArea(r.area));
  (APP.cargoEntries || []).forEach(e => addArea(e.area));

  const haveD = new Set(APP.drivers.map(d => String(d.name || "").trim().toLowerCase()));
  let addedD = 0;
  const addDriver = raw => {
    const name = String(raw || "").trim();
    if (!name || haveD.has(name.toLowerCase())) return;
    haveD.add(name.toLowerCase());
    APP.drivers.push({ id: uid("drv"), name, type: "Transport Driver", phone: "", status: "Active" });
    addedD++;
  };
  APP.records.forEach(r => addDriver(r.driver));
  APP.expenses.forEach(e => addDriver(e.driver));

  if (addedA) { saveAreas(); if (typeof renderAreaTable === "function") renderAreaTable(); }
  if (addedD) { saveDrivers(); if (typeof renderDriverTable === "function") renderDriverTable(); }
  if (addedA || addedD) renderMasterOptions();
}
const __srAuto = saveRecords;
saveRecords = function () { const r = __srAuto.apply(this, arguments); autoAddAreasAndDrivers(); return r; };
const __sceAuto = saveCargoEntries;
saveCargoEntries = function () { const r = __sceAuto.apply(this, arguments); autoAddAreasAndDrivers(); return r; };
const __seAuto = saveExpenses;
saveExpenses = function () { const r = __seAuto.apply(this, arguments); autoAddAreasAndDrivers(); return r; };


// ===== CARGO FILTERS (same style as Dispatch Records) =====
APP.cargoFilters = { from: "", to: "", area: "", party: "", status: "", q: "" };
let __cfLastCargo = null;

(function buildCargoFilterBar() {
  const bar = document.querySelector("#cargoWrap .action-bar");
  if (!bar || document.getElementById("cargoFilterPanel")) return;
  const panel = document.createElement("div");
  panel.className = "panel filter-panel";
  panel.id = "cargoFilterPanel";
  panel.innerHTML =
    '<div class="filter-grid">' +
    '<div class="field"><label for="cfFrom">From Date</label><input type="date" id="cfFrom"></div>' +
    '<div class="field"><label for="cfTo">To Date</label><input type="date" id="cfTo"></div>' +
    '<div class="field"><label for="cfArea">Area / City</label><select id="cfArea"><option value="">All Areas</option></select></div>' +
    '<div class="field"><label for="cfParty">Party / School</label><select id="cfParty"><option value="">All Parties</option></select></div>' +
    '<div class="field"><label for="cfStatus">Report Status</label><select id="cfStatus"><option value="">All</option><option value="pending">Not Reported</option><option value="reported">Reported</option></select></div>' +
    '<div class="field field-search"><label for="cfSearch">Search</label><input type="text" id="cfSearch" placeholder="Search Party / Invoice / Bilty..."></div>' +
    '</div>' +
    '<div class="filter-actions">' +
    '<button class="btn btn-primary" id="btnCfApply">Apply Filter</button>' +
    '<button class="btn btn-secondary" id="btnCfReset">Reset Filters</button>' +
    '<span class="filter-result-count" id="cfResultCount"></span>' +
    '</div>';
  bar.insertAdjacentElement("beforebegin", panel);

  const apply = () => {
    const v = id => document.getElementById(id).value;
    APP.cargoFilters = { from: v("cfFrom"), to: v("cfTo"), area: v("cfArea"), party: v("cfParty"), status: v("cfStatus"), q: v("cfSearch").trim() };
    if (typeof PG !== "undefined" && PG.cargo) PG.cargo.page = 1;
    renderCargoPage();
  };
  const reset = () => {
    ["cfFrom", "cfTo", "cfArea", "cfParty", "cfStatus", "cfSearch"].forEach(id => { document.getElementById(id).value = ""; });
    apply();
  };
  document.getElementById("btnCfApply").addEventListener("click", apply);
  document.getElementById("btnCfReset").addEventListener("click", reset);
  ["cfFrom", "cfTo", "cfArea", "cfParty", "cfStatus"].forEach(id => document.getElementById(id).addEventListener("change", apply));
  document.getElementById("cfSearch").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
  window.__cfReset = reset;
})();

function cargoPassesFilter(e, f) {
  const d = String(e.dateBooking || "");
  if (f.from && d < f.from) return false;
  if (f.to && d > f.to) return false;
  if (f.area && String(e.area || "").trim().toLowerCase() !== f.area.toLowerCase()) return false;
  if (f.party && String(e.party || "").trim().toLowerCase() !== f.party.toLowerCase()) return false;
  if (f.status === "pending" && e.reportNo) return false;
  if (f.status === "reported" && !e.reportNo) return false;
  if (f.q) {
    const hay = [e.party, e.area, e.invNo, e.bultyNo].join(" ").toLowerCase();
    if (!hay.includes(f.q.toLowerCase())) return false;
  }
  return true;
}
function cargoFilterActive() {
  const f = APP.cargoFilters;
  return !!(f.from || f.to || f.area || f.party || f.status || f.q);
}
// Run fn with only the filtered entries of the open cargo visible to the table code
function withCargoFilter(fn) {
  const all = APP.cargoEntries;
  const f = APP.cargoFilters;
  APP.cargoEntries = all.filter(e => e.cargoId !== APP.activeCargoId || cargoPassesFilter(e, f));
  try { return fn(); } finally { APP.cargoEntries = all; }
}
function cargoFillSelect(id, values, label) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const cur = sel.value;
  const uniq = [...new Set(values.map(v => String(v || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (cur && !uniq.some(v => v.toLowerCase() === cur.toLowerCase())) uniq.push(cur);
  sel.innerHTML = '<option value="">' + label + '</option>' + uniq.map(v => '<option value="' + escapeHtml(v) + '">' + escapeHtml(v) + '</option>').join("");
  sel.value = cur;
}

const __renderCargoPageFilterOrig = renderCargoPage;
renderCargoPage = function () {
  if (APP.activeCargoId !== __cfLastCargo) {          // new cargo tab -> clean filters
    __cfLastCargo = APP.activeCargoId;
    if (cargoFilterActive() && window.__cfReset) {
      APP.cargoFilters = { from: "", to: "", area: "", party: "", status: "", q: "" };
      ["cfFrom", "cfTo", "cfArea", "cfParty", "cfStatus", "cfSearch"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
    }
  }
  const mine = APP.cargoEntries.filter(e => e.cargoId === APP.activeCargoId);
  cargoFillSelect("cfArea", mine.map(e => e.area), "All Areas");
  cargoFillSelect("cfParty", mine.map(e => e.party), "All Parties");
  const res = withCargoFilter(() => __renderCargoPageFilterOrig.apply(this, arguments));
  // the tab badge always shows the real total
  const tab = document.querySelector('#cargoTabs [data-cargo="' + APP.activeCargoId + '"] .view-count');
  if (tab) tab.textContent = mine.length;
  const info = document.getElementById("cfResultCount");
  if (info) {
    const shown = mine.filter(e => cargoPassesFilter(e, APP.cargoFilters)).length;
    info.textContent = mine.length ? "Showing " + shown + " of " + mine.length + " entries" : "";
  }
  return res;
};

// Export Excel follows the filters too (like Dispatch Records)
if (typeof cargoExportExcel === "function") {
  const __cargoExportOrig = cargoExportExcel;
  cargoExportExcel = function () { const a = arguments, self = this; return withCargoFilter(() => __cargoExportOrig.apply(self, a)); };
}

// ===== PASSWORD EYE =====
(function () {
  if (window.__pwEye) return; window.__pwEye = true;
  var st = document.createElement("style");
  st.textContent = ".pw-eye-wrap{position:relative;display:block;width:100%}.pw-eye-wrap>input{padding-right:42px!important;width:100%;box-sizing:border-box}" +
    ".pw-eye-btn{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:0;background:transparent;cursor:pointer;color:#64748b;display:flex;align-items:center;justify-content:center;border-radius:8px;padding:0}" +
    ".pw-eye-btn:hover{color:#0f172a;background:rgba(100,116,139,.12)}.pw-eye-btn svg{width:20px;height:20px;pointer-events:none}";
  document.head.appendChild(st);
  var OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  var SHUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  function add(inp) {
    if (inp.__eye || !inp.parentNode) return; inp.__eye = true;
    var w = document.createElement("span"); w.className = "pw-eye-wrap";
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    var b = document.createElement("button"); b.type = "button"; b.className = "pw-eye-btn"; b.tabIndex = -1;
    b.title = "Show password"; b.setAttribute("aria-label", "Show password"); b.innerHTML = OPEN;
    b.addEventListener("mousedown", function (e) { e.preventDefault(); });
    b.addEventListener("click", function () {
      var show = inp.type === "password"; inp.type = show ? "text" : "password";
      b.innerHTML = show ? SHUT : OPEN; b.title = show ? "Hide password" : "Show password"; inp.focus();
    });
    w.appendChild(b);
  }
  function scan() { var l = document.querySelectorAll("input[type=password]"); for (var i = 0; i < l.length; i++) add(l[i]); }
  scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();

// ===== OWNERSHIP + VOUCHER =====
function authLockMsg(item) {
  const u = authCurrent();
  const why = u ? __lockReason(item, u) : "";
  if (why === "voucher") {
    const ex = __exOf(item);
    return "Voucher is already prepared" + (ex ? " for Export No. " + ex.exportNo : "") + " - this is now view only. Only an Admin or Super Admin can change it.";
  }
  if (why === "owner") {
    const n = __ownerName(item);
    return "This entry was made by " + n + ". Only " + n + ", an Admin or a Super Admin can change it.";
  }
  return AUTH_LOCK_MSG;
}
function __ownerName(item) {
  const u = item && item.createdBy ? authUsers().find(function (x) { return x.id === item.createdBy; }) : null;
  return (u && u.name) || (item && item.createdByName) || "another user";
}
function __exOf(item) {
  if (!item) return null;
  if (item.voNo !== undefined && item.recordCount !== undefined) return item;
  if (item.exportStatus === "Exported" && item.exportNo !== null && item.exportNo !== undefined && item.exportNo !== "")
    return APP.exports.find(function (e) { return Number(e.exportNo) === Number(item.exportNo); }) || null;
  return null;
}
function __lockReason(item, u) {
  if (!item || !u) return "";
  if (u.role === "admin" || u.role === "super") return "";
  const ex = __exOf(item);
  if (ex && ex.voucherDone) return "voucher";
  if (item.createdBy && item.createdBy !== u.id) return "owner";
  return "";
}

(function () {
  if (window.__ownerPatch) return; window.__ownerPatch = true;

  // ---- lock rule: owner + voucher (on top of the 24-hour rule) ----
  const __prevLocked = authLocked;
  authLocked = function (item) {
    const u = authCurrent();
    if (!u) return true;
    if (__lockReason(item, u)) return true;
    return __prevLocked.apply(this, arguments);
  };

  // ---- remember WHO created a new row ----
  const __prevStamp = authStamp;
  authStamp = function (list) {
    const u = authCurrent();
    const fresh = u ? list.filter(function (x) { return x && !x.createdAt && !x.createdBy; }) : [];
    const ch = __prevStamp.apply(this, arguments);
    fresh.forEach(function (x) { x.createdBy = u.id; x.createdByName = u.name; });
    return ch || fresh.length > 0;
  };
  function wrapDup(name, getList, save) {
    let orig; try { orig = eval(name); } catch (e) { return; }
    if (typeof orig !== "function") return;
    const w = function () {
      const before = new Set(getList().map(function (x) { return x.id; }));
      const r = orig.apply(this, arguments);
      const u = authCurrent(); let ch = false;
      getList().forEach(function (x) { if (!before.has(x.id) && u) { x.createdBy = u.id; x.createdByName = u.name; ch = true; } });
      if (ch) save();
      return r;
    };
    eval(name + " = w");
  }
  wrapDup("duplicateRecord", function () { return APP.records; }, function () { saveRecords(); });
  wrapDup("duplicateCargoEntry", function () { return APP.cargoEntries; }, function () { saveCargoEntries(); });

  // ---- hard guards (keyboard Tab/Enter moves, modal save, delete) ----
  function guard(name, getItem) {
    let orig; try { orig = eval(name); } catch (e) { return; }
    if (typeof orig !== "function") return;
    const w = function () {
      const item = getItem.apply(this, arguments);
      if (item && authLocked(item)) { showToast(authLockMsg(item), "error"); return; }
      return orig.apply(this, arguments);
    };
    eval(name + " = w");
  }
  guard("startCellEdit", function (td, record) { return record; });
  guard("openRecordModal", function (id) { return id ? APP.records.find(function (r) { return r.id === id; }) : null; });
  guard("deleteRecord", function (id) { return APP.records.find(function (r) { return r.id === id; }); });
  guard("saveRecordFromModal", function () { return APP.editingRecordId ? APP.records.find(function (r) { return r.id === APP.editingRecordId; }) : null; });

  // ---- styles ----
  const st = document.createElement("style");
  st.textContent =
    ".by-tag{display:inline-block;margin-top:3px;padding:1px 8px;border-radius:999px;font-size:10.5px;font-weight:700;line-height:1.5;white-space:nowrap;max-width:92px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}" +
    ".by-tag.me{outline:1.5px solid currentColor}" +
    "#exportRegisterBody tr.voucher-done>td{background:rgba(16,185,129,.14)!important}" +
    "#exportRegisterBody tr.voucher-done>td:first-child{box-shadow:inset 4px 0 0 #10b981}" +
    ".vch{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;white-space:nowrap}" +
    ".vch input{width:17px;height:17px;accent-color:#10b981;cursor:pointer}.vch input:disabled{cursor:not-allowed}" +
    ".vch-ok{color:#047857}.vch-no{color:#94a3b8;font-weight:600}.vch-by{font-size:10.5px;color:#047857;margin-top:2px;white-space:nowrap}";
  document.head.appendChild(st);

  // ---- name tags ----
  function hue(s) { let h = 0; s = String(s || "?"); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function tagHTML(item) {
    if (!item || !item.createdBy) return "";
    const full = __ownerName(item), first = String(full).trim().split(/\s+/)[0] || full, h = hue(item.createdBy);
    const me = authCurrent() && authCurrent().id === item.createdBy;
    return '<div><span class="by-tag' + (me ? " me" : "") + '" title="Entered by ' + escapeHtml(full) + '" style="background:hsl(' + h + ' 75% 92%);color:hsl(' + h + ' 60% 26%)">' + escapeHtml(first) + "</span></div>";
  }
  function decorateTags() {
    function put(sel, list, cellSel) {
      document.querySelectorAll(sel).forEach(function (tr) {
        const it = list.find(function (x) { return x.id === tr.dataset.id; });
        const td = tr.querySelector(cellSel); if (!td) return;
        const old = td.querySelector(".by-tag"); if (old) old.parentNode.remove();
        if (it) td.insertAdjacentHTML("beforeend", tagHTML(it));
      });
    }
    put("#sheetBody tr[data-id]", APP.records, "td.row-index");
    put("#cargoRows tr[data-id]", APP.cargoEntries, "td.row-index");
    put("#expenseBody tr[data-id]", APP.expenses, "td:first-child");
  }
  ["renderDispatchTable", "renderCargoPage", "renderExpenseTable"].forEach(function (n) {
    let o; try { o = eval(n); } catch (e) { return; }
    if (typeof o !== "function") return;
    eval(n + " = function () { const r = o.apply(this, arguments); decorateTags(); return r; }");
  });

  // ---- Export Register: voucher tick ----
  function canTick(ex) { return authIsAdmin() || (!!authCurrent() && !(ex && ex.voucherDone)); }
  function fmtTs(ts) { try { return new Date(ts).toLocaleDateString("en-GB"); } catch (e) { return ""; } }
  function decorateVoucher() {
    const table = document.getElementById("exportRegisterTable"); if (!table) return;
    const hr = table.querySelector("thead tr");
    if (hr && !hr.querySelector("th.vch-th")) {
      const ths = Array.prototype.slice.call(hr.children);
      const st2 = ths.find(function (t) { return /status/i.test(t.textContent); });
      const th = document.createElement("th"); th.className = "vch-th"; th.textContent = "VOUCHER DONE";
      if (st2) hr.insertBefore(th, st2); else hr.appendChild(th);
    }
    document.querySelectorAll("#exportRegisterBody tr").forEach(function (tr) {
      const chk = tr.querySelector(".export-row-check"); if (!chk) return;
      const no = Number(chk.dataset.export);
      const ex = APP.exports.find(function (e) { return Number(e.exportNo) === no; }); if (!ex) return;
      let td = tr.querySelector("td.vch-td");
      if (!td) {
        td = document.createElement("td"); td.className = "vch-td";
        const tds = Array.prototype.slice.call(tr.children);
        const stTd = tds.find(function (t) { return t.querySelector(".badge"); });
        if (stTd) tr.insertBefore(td, stTd); else tr.appendChild(td);
      }
      const done = !!ex.voucherDone, can = canTick(ex);
      td.innerHTML = '<label class="vch" title="' + (can ? "Tick when voucher preparation is done" : "Voucher is done - only Admin / Super Admin can change this") + '">' +
        '<input type="checkbox" class="voucher-check" data-export="' + no + '"' + (done ? " checked" : "") + (can ? "" : " disabled") + ">" +
        (done ? '<span class="vch-ok">Done</span>' : '<span class="vch-no">Pending</span>') + "</label>" +
        (done ? '<div class="vch-by">' + escapeHtml(ex.voucherByName || "") + (ex.voucherAt ? " - " + fmtTs(ex.voucherAt) : "") + "</div>" : "");
      tr.classList.toggle("voucher-done", done);
    });
  }
  let o2; try { o2 = eval("renderExportRegister"); } catch (e) {}
  if (typeof o2 === "function") eval("renderExportRegister = function () { const r = o2.apply(this, arguments); decorateVoucher(); return r; }");

  document.addEventListener("change", function (e) {
    const c = e.target && e.target.closest ? e.target.closest(".voucher-check") : null;
    if (!c) return;
    const ex = APP.exports.find(function (x) { return Number(x.exportNo) === Number(c.dataset.export); });
    if (!ex) return;
    if (!canTick(ex)) { c.checked = !!ex.voucherDone; showToast("Voucher is already done - only an Admin or Super Admin can change it.", "error"); return; }
    if (!c.checked && !confirm("Remove the 'Voucher done' mark from Export No. " + ex.exportNo + "?")) { c.checked = true; return; }
    const u = authCurrent();
    if (c.checked) { ex.voucherDone = true; ex.voucherBy = u.id; ex.voucherByName = u.name; ex.voucherAt = Date.now(); }
    else { ex.voucherDone = false; ex.voucherBy = null; ex.voucherByName = null; ex.voucherAt = null; }
    saveExports();
    renderExportRegister();
    renderDispatchTable();
    showToast(c.checked ? "Voucher marked done for Export No. " + ex.exportNo + "." : "Voucher mark removed.", "success");
  });

  // login / logout switch the user: refresh locks and ticks
  const __prevUI = authApplyUI;
  authApplyUI = function () { const r = __prevUI.apply(this, arguments); try { renderExportRegister(); decorateTags(); applyLockMarks(); } catch (e) {} return r; };

  try { renderDispatchTable(); renderExportRegister(); if (typeof renderCargoPage === "function") renderCargoPage(); if (typeof renderExpenseTable === "function") renderExpenseTable(); } catch (e) {}
})();
