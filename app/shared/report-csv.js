// Reconciliation (drawer-tally) columns for the History report CSV export.
// Lives in shared/ so plain node tests can verify the exact columns that
// electron/main.js appends to the summary block.
'use strict';

const RECON_COLUMNS = Object.freeze(['cash', 'upi', 'khataAdded', 'khataCollected', 'refunds', 'net']);
const FINISHING_CSV_COLUMNS = Object.freeze(['finishingOrders', 'finishingTotal']);

function round2(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

/** Values for RECON_COLUMNS, in order, from a /api/reports `payments` object. */
function reconValues(report = {}) {
  const pay = (report && report.payments) || {};
  return RECON_COLUMNS.map((key) => round2(pay[key]));
}

/** Count and total INR of finishing add-ons across non-rejected orders. */
function finishingSummary(orders = []) {
  if (!Array.isArray(orders)) return { finishingOrders: 0, finishingTotal: 0 };
  let finishingOrders = 0;
  let finishingTotal = 0;
  for (const o of orders) {
    if (!o || o.status === 'Rejected') continue;
    const itemSum = Array.isArray(o.finishing)
      ? o.finishing.reduce((s, f) => s + (Number(f && f.price) || 0), 0)
      : 0;
    const fp = Number(o.finishingPrice) > 0 ? Number(o.finishingPrice) : itemSum;
    const hasFinishing = fp > 0 || (Array.isArray(o.finishing) && o.finishing.length > 0);
    if (hasFinishing) {
      finishingOrders += 1;
      finishingTotal += fp;
    }
  }
  return { finishingOrders, finishingTotal: round2(finishingTotal) };
}

module.exports = { RECON_COLUMNS, reconValues, FINISHING_CSV_COLUMNS, finishingSummary };
