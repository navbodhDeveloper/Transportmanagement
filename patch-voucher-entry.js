// Data Entry users can now TICK "Voucher done". After it is ticked, only Admin / Super Admin can untick or edit. Safe to run twice.
const fs = require("fs");
const raw = fs.readFileSync("app.js", "utf8"), crlf = raw.includes("\r\n");
let t = raw.replace(/\r\n/g, "\n");
if (t.includes("function canTick(ex)")) { console.log("Already patched - skipped."); process.exit(0); }
if (!t.includes("OWNERSHIP + VOUCHER")) { console.error("STOPPED: run patch-ownership.js first."); process.exit(1); }
const R = [
  ["function canTick() { return authIsAdmin(); }", "function canTick(ex) { return authIsAdmin() || (!!authCurrent() && !(ex && ex.voucherDone)); }"],
  ["const done = !!ex.voucherDone, can = canTick();", "const done = !!ex.voucherDone, can = canTick(ex);"],
  ["(can ? \"Tick when voucher preparation is done\" : \"Only Admin / Super Admin can change this\")", "(can ? \"Tick when voucher preparation is done\" : \"Voucher is done - only Admin / Super Admin can change this\")"],
  ["if (!canTick()) { c.checked = !!ex.voucherDone; showToast(\"Only an Admin or Super Admin can mark voucher done.\", \"error\"); return; }", "if (!canTick(ex)) { c.checked = !!ex.voucherDone; showToast(\"Voucher is already done - only an Admin or Super Admin can change it.\", \"error\"); return; }"]
];
for (const [a] of R) if (t.split(a).length !== 2) { console.error("STOPPED: expected text not found exactly once:\n" + a.slice(0, 70)); process.exit(1); }
fs.copyFileSync("app.js", "app.js.vchentry.bak");
for (const [a, b] of R) t = t.replace(a, () => b);
fs.writeFileSync("app.js", crlf ? t.replace(/\n/g, "\r\n") : t);
console.log("app.js patched (backup: app.js.vchentry.bak). Refresh with Ctrl+F5.");