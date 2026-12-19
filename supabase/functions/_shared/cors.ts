import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sweep-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

// Matches app/shared/constants.js
export const LIMITS = {
  MAX_FILE_BYTES: 100 * 1024 * 1024, // 100 MB per customer file on Cloud / 4G route
  MAX_FILES_PER_ORDER: 20, // max files in one QR upload order
  MAX_COPIES: 500,
  MAX_PAGES: 2000,
  MAX_JSON_BODY_BYTES: 64 * 1024,
} as const;

export const ALLOWED_EXT = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
  '.gif',
  '.ppt',
  '.pptx',
  '.doc',
  '.docx',
] as const;

export const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.gif': 'image/gif',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }
  return null;
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function errorResponse(
  message: string,
  status = 400,
  extra?: Record<string, unknown>,
): Response {
  return jsonResponse({ error: message, ...(extra || {}) }, status);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function sanitizeText(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}

export function sanitizeFileName(value: unknown, max = 120): string {
  const base = String(value ?? '').split(/[/\\]/).pop() || '';
  return sanitizeText(base, max);
}

export function getExt(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0) return '';
  return fileName.slice(idx).toLowerCase();
}

export function isAllowedExt(ext: string): boolean {
  return (ALLOWED_EXT as readonly string[]).includes(ext.toLowerCase());
}

export const PAGES_PER_SHEET_OPTIONS = [1, 2, 4] as const;

function toInt(value: unknown, fallback: number): number {
  const n = parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type PageRangeParseResult =
  | { ok: true; pages: number[] | null; normalized: string }
  | { ok: false; error: string };

/**
 * Parse a customer page range string (e.g. "", "all", "1-5, 8") against totalPages.
 * Empty or "all" returns { ok: true, pages: null, normalized: "" }.
 */
export function parsePageRange(rangeStr: unknown, totalPages: number): PageRangeParseResult {
  const maxPages = Math.floor(Number(totalPages));
  if (!Number.isFinite(maxPages) || maxPages < 1 || maxPages > LIMITS.MAX_PAGES) {
    return { ok: false, error: `Total pages must be between 1 and ${LIMITS.MAX_PAGES}` };
  }

  const raw = String(rangeStr ?? '').trim();
  if (!raw || raw.toLowerCase() === 'all') {
    return { ok: true, pages: null, normalized: '' };
  }

  const parts = raw.split(',');
  const selected = new Set<number>();

  for (const partRaw of parts) {
    const part = partRaw.trim();
    if (!part) {
      return { ok: false, error: 'Invalid page range format (example: 1-5, 8)' };
    }
    const single = /^(\d+)$/.exec(part);
    if (single) {
      const p = Number(single[1]);
      if (!Number.isInteger(p) || p < 1 || p > maxPages) {
        return { ok: false, error: `Page range must be within 1-${maxPages}` };
      }
      selected.add(p);
      continue;
    }

    const span = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (span) {
      const start = Number(span[1]);
      const end = Number(span[2]);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > maxPages) {
        return { ok: false, error: `Page range must be within 1-${maxPages}` };
      }
      if (start > end) {
        return { ok: false, error: `Invalid page range ${start}-${end}: start exceeds end` };
      }
      for (let p = start; p <= end; p += 1) {
        selected.add(p);
      }
      continue;
    }

    return { ok: false, error: 'Invalid page range format (example: 1-5, 8)' };
  }

  if (selected.size === 0) {
    return { ok: false, error: 'Page range must select at least 1 page' };
  }

  const pages = Array.from(selected).sort((a, b) => a - b);
  return { ok: true, pages, normalized: raw };
}

// Matches app/server/pricing.js calculatePrice (including P2 pageRange & pagesPerSheet + P8 tiers)
export function calculatePrice(opts: {
  copies: unknown;
  pages: unknown;
  pageRange?: unknown;
  pagesPerSheet?: unknown;
  duplex?: unknown;
  colour: boolean;
  bwRate: number;
  colourRate: number;
  tierAfter?: unknown;
  tierBwRate?: unknown;
  tierColourRate?: unknown;
}): {
  copies: number;
  pages: number;
  selectedPages: number;
  billablePages: number;
  pageRange: string;
  pagesPerSheet: 1 | 2 | 4;
  duplex: boolean;
  rate: number;
  tierApplied: boolean;
  total: number;
} {
  const c = clamp(toInt(opts.copies, 1), 1, LIMITS.MAX_COPIES);
  const p = clamp(toInt(opts.pages, 1), 1, LIMITS.MAX_PAGES);
  const rawPps = toInt(opts.pagesPerSheet, 1);
  const pps = ((rawPps === 2 || rawPps === 4) ? rawPps : 1) as 1 | 2 | 4;
  const parsed = parsePageRange(opts.pageRange, p);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  const selectedPages = parsed.pages ? parsed.pages.length : p;
  const billablePages = Math.ceil(selectedPages / pps);
  const duplex = opts.duplex === true || String(opts.duplex ?? '').toLowerCase() === 'true';
  const rate = opts.colour
    ? Math.max(0, Number(opts.colourRate) || 0)
    : Math.max(0, Number(opts.bwRate) || 0);
  const tierRate = opts.colour
    ? Math.max(0, Number(opts.tierColourRate) || 0)
    : Math.max(0, Number(opts.tierBwRate) || 0);
  const tierLimit = Math.max(0, toInt(opts.tierAfter, 0));
  const perCopy = tierLimit > 0 && tierRate > 0 && billablePages > tierLimit
    ? tierLimit * rate + (billablePages - tierLimit) * tierRate
    : billablePages * rate;
  return {
    copies: c,
    pages: p,
    selectedPages,
    billablePages,
    pageRange: parsed.normalized,
    pagesPerSheet: pps,
    duplex,
    rate,
    tierApplied: perCopy < billablePages * rate,
    total: Math.round(c * perCopy * 100) / 100,
  };
}

export function compressRanges(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const start = sorted[i];
    let end = start;
    while (i + 1 < sorted.length && sorted[i + 1] === end + 1) {
      end = sorted[i + 1];
      i += 1;
    }
    out.push(start === end ? String(start) : `${start}-${end}`);
  }
  return out.join(',');
}

export function splitColourPages(opts: {
  copies: unknown;
  pages: unknown;
  pageRange?: unknown;
  colourPages?: unknown;
  pagesPerSheet?: unknown;
  duplex?: unknown;
  bwRate: number;
  colourRate: number;
  tierAfter?: unknown;
  tierBwRate?: unknown;
  tierColourRate?: unknown;
}): Array<ReturnType<typeof calculatePrice> & { isColour: boolean }> | null {
  const base = calculatePrice({
    copies: opts.copies,
    pages: opts.pages,
    pageRange: opts.pageRange,
    pagesPerSheet: opts.pagesPerSheet,
    duplex: opts.duplex,
    colour: false,
    bwRate: opts.bwRate,
    colourRate: opts.colourRate,
    tierAfter: opts.tierAfter,
    tierBwRate: opts.tierBwRate,
    tierColourRate: opts.tierColourRate,
  });
  const baseParsed = parsePageRange(base.pageRange, base.pages);
  if (!baseParsed.ok) {
    throw new Error(baseParsed.error);
  }
  const baseList = baseParsed.pages
    ? baseParsed.pages
    : Array.from({ length: base.pages }, (_, k) => k + 1);
  const baseSet = new Set(baseList);

  const colourParsed = parsePageRange(opts.colourPages, base.pages);
  if (!colourParsed.ok) {
    throw new Error(colourParsed.error);
  }
  const colourList = colourParsed.pages || [];
  if (colourList.some((pg) => !baseSet.has(pg))) {
    throw new Error('Colour pages must be within the selected page range');
  }

  const colourSet = new Set(colourList);
  const bwList = baseList.filter((pg) => !colourSet.has(pg));
  const colourInBase = baseList.filter((pg) => colourSet.has(pg));

  const parts: Array<ReturnType<typeof calculatePrice> & { isColour: boolean }> = [];
  if (bwList.length) {
    parts.push({
      ...calculatePrice({
        copies: opts.copies,
        pages: opts.pages,
        pageRange: compressRanges(bwList),
        pagesPerSheet: opts.pagesPerSheet,
        duplex: opts.duplex,
        colour: false,
        bwRate: opts.bwRate,
        colourRate: opts.colourRate,
        tierAfter: opts.tierAfter,
        tierBwRate: opts.tierBwRate,
        tierColourRate: opts.tierColourRate,
      }),
      isColour: false,
    });
  }
  if (colourInBase.length) {
    parts.push({
      ...calculatePrice({
        copies: opts.copies,
        pages: opts.pages,
        pageRange: compressRanges(colourInBase),
        pagesPerSheet: opts.pagesPerSheet,
        duplex: opts.duplex,
        colour: true,
        bwRate: opts.bwRate,
        colourRate: opts.colourRate,
        tierAfter: opts.tierAfter,
        tierBwRate: opts.tierBwRate,
        tierColourRate: opts.tierColourRate,
      }),
      isColour: true,
    });
  }
  return parts.length ? parts : null;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomTokenHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i += 1) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export async function readJsonBody(
  req: Request,
  maxBytes = LIMITS.MAX_JSON_BODY_BYTES,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  const raw = await req.text();
  const byteLen = new TextEncoder().encode(raw).byteLength;
  if (byteLen > maxBytes) {
    return { ok: false, response: errorResponse('Payload too large', 413) };
  }
  try {
    const parsed = JSON.parse(raw || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, response: errorResponse('Invalid JSON object', 400) };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: errorResponse('Invalid JSON payload', 400) };
  }
}

export function getSupabaseUrl(): string {
  const url = Deno.env.get('SUPABASE_URL') || '';
  if (!url) throw new Error('Missing SUPABASE_URL');
  return url.replace(/\/+$/, '');
}

export function createServiceClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!serviceKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
