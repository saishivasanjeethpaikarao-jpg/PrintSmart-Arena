// Pure pricing logic. Every rupee the customer sees must come from here,
// and the shop's own rates must flow in from the shop settings.
'use strict';

const { LIMITS, PAGES_PER_SHEET_OPTIONS } = require('../shared/constants');

function toInt(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Parse a page range string (e.g. "1-5, 8") against totalPages.
 * Returns null for empty / "all", or a sorted array of unique 1-based page numbers.
 * Throws an Error on malformed or out-of-bounds ranges.
 */
function parsePageRange(rangeStr, totalPages) {
  const maxPages = toInt(totalPages, 0);
  if (!Number.isInteger(maxPages) || maxPages < 1) {
    throw new Error('Total pages must be at least 1');
  }
  const raw = String(rangeStr ?? '').trim();
  if (!raw || raw.toLowerCase() === 'all') return null;
  if (raw.length > 200) throw new Error('Page range is too long');

  const parts = raw.split(',');
  const selected = new Set();
  for (const partRaw of parts) {
    const part = partRaw.trim();
    if (!part) throw new Error('Invalid page range');
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!match) throw new Error(`Invalid page range token: "${part}"`);
    const start = Number(match[1]);
    const end = match[2] !== undefined ? Number(match[2]) : start;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1 || start > end || end > maxPages) {
      throw new Error(`Page range must be between 1 and ${maxPages}`);
    }
    for (let p = start; p <= end; p += 1) {
      selected.add(p);
    }
  }
  if (!selected.size) throw new Error('Invalid page range');
  return [...selected].sort((a, b) => a - b);
}

/**
 * Price = copies x billablePages x rate.
 * billablePages = ceil(selectedPages / pagesPerSheet).
 * Rates are per printed sheet side in rupees, exactly what the shop typed in.
 */
function calculatePrice({
  copies,
  pages,
  pageRange = '',
  pagesPerSheet = 1,
  duplex = false,
  colour,
  bwRate,
  colourRate,
  tierAfter = 0,
  tierBwRate = 0,
  tierColourRate = 0,
}) {
  const c = clamp(toInt(copies, 1), 1, LIMITS.MAX_COPIES);
  const p = clamp(toInt(pages, 1), 1, LIMITS.MAX_PAGES);
  const parsed = parsePageRange(pageRange, p);
  const ppsRaw = toInt(pagesPerSheet, 1);
  const pps = PAGES_PER_SHEET_OPTIONS.includes(ppsRaw) ? ppsRaw : 1;
  const isDuplex = !!duplex;
  const selectedPages = parsed ? parsed.length : p;
  const billablePages = Math.ceil(selectedPages / pps);
  const rate = colour ? Math.max(0, Number(colourRate) || 0) : Math.max(0, Number(bwRate) || 0);
  const tierRate = colour ? Math.max(0, Number(tierColourRate) || 0) : Math.max(0, Number(tierBwRate) || 0);
  const tierLimit = Math.max(0, toInt(tierAfter, 0));
  const perCopy = tierLimit > 0 && tierRate > 0 && billablePages > tierLimit
    ? tierLimit * rate + (billablePages - tierLimit) * tierRate
    : billablePages * rate;
  const normalizedRange = parsed ? String(pageRange).trim() : '';
  return {
    copies: c,
    pages: p,
    selectedPages,
    billablePages,
    pageRange: normalizedRange,
    pagesPerSheet: pps,
    duplex: isDuplex,
    rate,
    tierApplied: perCopy < billablePages * rate,
    total: Math.round(c * perCopy * 100) / 100,
  };
}

function compressRanges(pages) {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const start = sorted[i];
    let end = start;
    while (i + 1 < sorted.length && sorted[i + 1] === end + 1) { end = sorted[i + 1]; i += 1; }
    out.push(start === end ? String(start) : `${start}-${end}`);
  }
  return out.join(',');
}

/**
 * Split one PDF item into a B/W part and a Colour part.
 * colourPages is a range string ("2, 5-6") inside the item's own pageRange.
 * Returns [{ ...calculatePrice result, isColour }] or null when nothing is left to split.
 * Note: pagesPerSheet rounds up per part, so a split can cost 1 extra sheet
 * when a part has an odd page count at 2-up/4-up.
 */
function splitColourPages({ copies, pages, pageRange = '', colourPages = '', pagesPerSheet = 1, duplex = false, bwRate, colourRate, tierAfter = 0, tierBwRate = 0, tierColourRate = 0 }) {
  const base = calculatePrice({ copies, pages, pageRange, pagesPerSheet, duplex, colour: false, bwRate, colourRate, tierAfter, tierBwRate, tierColourRate });
  const baseList = base.pageRange
    ? parsePageRange(base.pageRange, base.pages)
    : Array.from({ length: base.pages }, (_, k) => k + 1);
  const baseSet = new Set(baseList);
  const colourList = parsePageRange(colourPages, base.pages) || [];
  if (colourList.some((pg) => !baseSet.has(pg))) {
    throw new Error('Colour pages order ke page range ke andar honi chahiye');
  }
  const colourSet = new Set(colourList);
  const bwList = baseList.filter((pg) => !colourSet.has(pg));
  const colourInBase = baseList.filter((pg) => colourSet.has(pg));
  const opts = { copies, pages, pagesPerSheet, duplex, bwRate, colourRate, tierAfter, tierBwRate, tierColourRate };
  const parts = [];
  if (bwList.length) parts.push({ ...calculatePrice({ ...opts, pageRange: compressRanges(bwList), colour: false }), isColour: false });
  if (colourInBase.length) parts.push({ ...calculatePrice({ ...opts, pageRange: compressRanges(colourInBase), colour: true }), isColour: true });
  return parts.length ? parts : null;
}

module.exports = { calculatePrice, parsePageRange, splitColourPages, compressRanges, toInt, clamp };
