// 1) Every record shows WHO entered it (name tag). Only that user, Admin and Super Admin can edit/delete it.
// 2) Export Register: "Voucher done" tick (Admin / Super Admin). Ticked rows are highlighted and become view-only for Data Entry.
// Safe to run twice. Run it last (after all your other patches).
const fs = require("fs");
const S = f => { const m = f.toString(); return m.slice(m.indexOf("/*") + 2, m.lastIndexOf("*/")); };
const APPEND = S(function () {/*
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
  function canTick() { return authIsAdmin(); }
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
      const done = !!ex.voucherDone, can = canTick();
      td.innerHTML = '<label class="vch" title="' + (can ? "Tick when voucher preparation is done" : "Only Admin / Super Admin can change this") + '">' +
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
    if (!canTick()) { c.checked = !!ex.voucherDone; showToast("Only an Admin or Super Admin can mark voucher done.", "error"); return; }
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
*/});

let raw = fs.readFileSync("app.js", "utf8");
const crlf = raw.includes("\r\n");
let t = raw.replace(/\r\n/g, "\n");
if (t.includes("OWNERSHIP + VOUCHER")) { console.log("Already patched - skipped."); process.exit(0); }
for (const need of ["function authLocked", "function authStamp", "function applyLockMarks", "function renderExportRegister", "function saveExports"]) {
  if (!t.includes(need) && !t.includes(need.replace("function ", "") + " = function")) { console.error("STOPPED: '" + need + "' not found - run patch-login.js and patch-super-admin.js first."); process.exit(1); }
}
const OLD = 'showToast(AUTH_LOCK_MSG, "error");';
if (t.split(OLD).length !== 2) { console.error("STOPPED: lock message line not found exactly once - wrong app.js?"); process.exit(1); }
fs.copyFileSync("app.js", "app.js.owner.bak");
t = t.replace(OLD, 'showToast(typeof authLockMsg === "function" ? authLockMsg(item) : AUTH_LOCK_MSG, "error");');
t = t.replace(/\s*$/, "\n") + APPEND;
fs.writeFileSync("app.js", crlf ? t.replace(/\n/g, "\r\n") : t);
console.log("app.js patched (backup: app.js.owner.bak). Refresh with Ctrl+F5.");