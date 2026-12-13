// Pure pricing logic. Every rupee the customer sees must come from here,
// and the shop's own rates must flow in from the shop settings.
'use strict';

const { LIMITS } = require('../shared/constants');

function toInt(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Price = copies x pages x rate. Rate depends on colour mode.
 * Rates are per side (page) in rupees, exactly what the shop typed in.
 */
function calculatePrice({ copies, pages, colour, bwRate, colourRate }) {
  const c = clamp(toInt(copies, 1), 1, LIMITS.MAX_COPIES);
  const p = clamp(toInt(pages, 1), 1, LIMITS.MAX_PAGES);
  const rate = colour ? Math.max(0, Number(colourRate) || 0) : Math.max(0, Number(bwRate) || 0);
  return {
    copies: c,
    pages: p,
    rate,
    total: Math.round(c * p * rate * 100) / 100,
  };
}

module.exports = { calculatePrice, toInt, clamp };
