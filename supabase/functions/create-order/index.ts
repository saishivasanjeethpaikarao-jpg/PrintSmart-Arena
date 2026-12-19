import {
  calculatePrice,
  createServiceClient,
  errorResponse,
  EXT_TO_MIME,
  getExt,
  getSupabaseUrl,
  handleCors,
  isAllowedExt,
  isUuid,
  jsonResponse,
  LIMITS,
  PAGES_PER_SHEET_OPTIONS,
  parsePageRange,
  randomTokenHex,
  readJsonBody,
  sanitizeFileName,
  sanitizeText,
  sha256Hex,
  splitColourPages,
} from '../_shared/cors.ts';

interface PublicBranch {
  id: string;
  shop_id: string;
  shop_name: string;
  branch_name: string;
  counterLabel?: string;
  bw: number;
  colour: number;
  upiId: string;
  theme: string;
  dark: boolean;
  trialActive: boolean;
  plan?: string;
  cloudPlanRequired?: boolean;
  finishing?: {
    binding?: number;
    lamination?: number;
    staple?: number;
    photoPaper?: number;
  };
  tiers?: {
    after?: number;
    bw?: number;
    colour?: number;
  };
}

interface RawItemInput {
  name?: unknown;
  file?: unknown;
  fileName?: unknown;
  size?: unknown;
  sizeBytes?: unknown;
  copies?: unknown;
  pages?: unknown;
  colour?: unknown;
  colourPages?: unknown;
  pageRange?: unknown;
  duplex?: unknown;
  pagesPerSheet?: unknown;
  fitA4?: unknown;
  detectedPages?: unknown;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const supabase = createServiceClient();

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const branchId = (url.searchParams.get('branchId') || '').trim();
      if (!isUuid(branchId)) {
        return errorResponse('Valid branchId is required', 400);
      }
      const { data: branch, error } = await supabase.rpc('get_public_branch', {
        p_branch_id: branchId,
      });
      if (error) {
        console.error('[create-order] get_public_branch error:', error);
        return errorResponse('Could not load shop details', 500);
      }
      if (!branch) {
        return errorResponse('Shop branch not found', 404);
      }
      return jsonResponse(branch, 200);
    }

    if (req.method !== 'POST') {
      return errorResponse('Method not allowed', 405);
    }

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;

    const branchId = String(body.branchId || '').trim();
    if (!isUuid(branchId)) {
      return errorResponse('Valid branchId is required', 400);
    }

    const rawItems = body.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return errorResponse('Please choose at least one file', 400);
    }
    if (rawItems.length > LIMITS.MAX_FILES_PER_ORDER) {
      return errorResponse(`Too many files (max ${LIMITS.MAX_FILES_PER_ORDER} per order)`, 400);
    }

    const { data: branchData, error: branchErr } = await supabase.rpc('get_public_branch', {
      p_branch_id: branchId,
    });
    if (branchErr) {
      console.error('[create-order] branch lookup failed:', branchErr);
      return errorResponse('Could not verify shop branch', 500);
    }
    if (!branchData) {
      return errorResponse('Shop branch not found', 404);
    }
    const branch = branchData as PublicBranch;

    if (!branch.trialActive) {
      const needsCloudPlan =
        branch.cloudPlanRequired === true || branch.plan === 'lifetime_offline';
      return errorResponse(
        needsCloudPlan
          ? 'Is shop par Cloud QR add-on active nahi hai. Counter par contact karo.'
          : 'Shop ka plan khatam hai. Counter par contact karo.',
        402,
        { code: needsCloudPlan ? 'CLOUD_PLAN_REQUIRED' : 'TRIAL_EXPIRED' },
      );
    }

    const orderId = crypto.randomUUID();
    const token = randomTokenHex(16);
    const tokenHash = await sha256Hex(token);

    const bwRate = Number(branch.bw) || 0;
    const colourRate = Number(branch.colour) || 0;
    const tierAfter = Number(branch.tiers?.after) || 0;
    const tierBwRate = Number(branch.tiers?.bw) || 0;
    const tierColourRate = Number(branch.tiers?.colour) || 0;

    const validatedItems: Array<{
      item_index: number;
      file_name: string;
      storage_path: string;
      mime: string;
      size_bytes: number;
      copies: number;
      pages: number;
      selected_pages: number;
      billable_pages: number;
      page_range: string;
      duplex: boolean;
      pages_per_sheet: 1 | 2 | 4;
      fit_a4: boolean;
      detected_pages: number | null;
      colour: 'B/W' | 'Colour';
      unit_rate: number;
      item_price: number;
      colour_pages: string;
      tier_applied: boolean;
      split_group: string;
    }> = [];

    const uploadTargets: Array<{ index: number; storage_path: string }> = [];
    let firstFileName = '';

    for (let i = 0; i < rawItems.length; i += 1) {
      const it = (rawItems[i] || {}) as RawItemInput;
      const rawName = sanitizeFileName(it.name ?? it.fileName ?? it.file, 120);
      const ext = getExt(rawName);
      if (!rawName || !ext || !isAllowedExt(ext)) {
        return errorResponse(
          'Only PDF, PPT, PPTX, DOC, DOCX or image files are allowed',
          400,
        );
      }

      const sizeVal = Number(it.size ?? it.sizeBytes ?? 0);
      if (!Number.isFinite(sizeVal) || sizeVal <= 0) {
        return errorResponse('Please choose a non-empty file', 400);
      }
      if (sizeVal > LIMITS.MAX_FILE_BYTES) {
        return errorResponse(
          'File is over 100 MB. Connect to Shop Wi-Fi and scan the counter QR for large books or theses.',
          413,
          { code: 'FILE_TOO_LARGE_CLOUD', maxBytes: LIMITS.MAX_FILE_BYTES },
        );
      }

      let detectedPages: number | null = null;
      if (it.detectedPages !== undefined && it.detectedPages !== null && it.detectedPages !== '') {
        const dp = Number(it.detectedPages);
        if (!Number.isInteger(dp) || dp < 1 || dp > LIMITS.MAX_PAGES) {
          return errorResponse(`detectedPages must be an integer between 1 and ${LIMITS.MAX_PAGES}`, 400);
        }
        detectedPages = dp;
      }

      let pagesPerSheet: 1 | 2 | 4 = 1;
      if (it.pagesPerSheet !== undefined && it.pagesPerSheet !== null && it.pagesPerSheet !== '') {
        const pps = Number(it.pagesPerSheet);
        if (!Number.isInteger(pps) || !(PAGES_PER_SHEET_OPTIONS as readonly number[]).includes(pps)) {
          return errorResponse('pagesPerSheet must be 1, 2, or 4', 400);
        }
        pagesPerSheet = pps as 1 | 2 | 4;
      }

      const rawPagesInput = it.pages !== undefined && it.pages !== null && it.pages !== ''
        ? it.pages
        : (detectedPages ?? 1);
      const parsedPages = parseInt(String(rawPagesInput), 10);
      const effectivePages = Math.min(
        LIMITS.MAX_PAGES,
        Math.max(1, Number.isFinite(parsedPages) ? parsedPages : 1),
      );

      const rangeCheck = parsePageRange(it.pageRange, effectivePages);
      if (!rangeCheck.ok) {
        return errorResponse(rangeCheck.error, 400);
      }

      const duplex = it.duplex === true || String(it.duplex ?? '').trim().toLowerCase() === 'true';
      const fitA4 = it.fitA4 === undefined || it.fitA4 === null
        ? true
        : !(it.fitA4 === false || String(it.fitA4).trim().toLowerCase() === 'false');

      const colourRaw = String(it.colour ?? '').trim().toLowerCase();
      const isColour = colourRaw === 'colour' || colourRaw === 'color' || it.colour === true;

      const basePricing = calculatePrice({
        copies: it.copies,
        pages: effectivePages,
        pageRange: rangeCheck.normalized,
        pagesPerSheet,
        duplex,
        colour: isColour,
        bwRate,
        colourRate,
        tierAfter,
        tierBwRate,
        tierColourRate,
      });

      const colourPagesRaw = sanitizeText(it.colourPages ?? '', 200);
      let parts: Array<ReturnType<typeof calculatePrice> & { isColour: boolean }> | null = null;
      if (colourPagesRaw && ext === '.pdf' && !isColour) {
        try {
          parts = splitColourPages({
            copies: basePricing.copies,
            pages: basePricing.pages,
            pageRange: basePricing.pageRange,
            colourPages: colourPagesRaw,
            pagesPerSheet: basePricing.pagesPerSheet,
            duplex: basePricing.duplex,
            bwRate,
            colourRate,
            tierAfter,
            tierBwRate,
            tierColourRate,
          });
        } catch (splitErr) {
          return errorResponse(
            splitErr instanceof Error ? splitErr.message : 'Invalid colour page range',
            400,
          );
        }
      }

      const storagePath = `${branch.shop_id}/${orderId}/${i}${ext}`;
      uploadTargets.push({ index: i, storage_path: storagePath });
      if (!firstFileName) firstFileName = rawName;

      const partList = Array.isArray(parts) && parts.length
        ? parts
        : [{ ...basePricing, isColour }];
      const splitGroup = partList.length > 1 ? `split-${i}` : '';
      const mime = EXT_TO_MIME[ext] || 'application/octet-stream';
      const sizeBytes = Math.floor(sizeVal);

      for (const part of partList) {
        validatedItems.push({
          item_index: validatedItems.length,
          file_name: rawName,
          storage_path: storagePath,
          mime,
          size_bytes: sizeBytes,
          copies: part.copies,
          pages: part.pages,
          selected_pages: part.selectedPages,
          billable_pages: part.billablePages,
          page_range: part.pageRange,
          duplex: part.duplex,
          pages_per_sheet: part.pagesPerSheet,
          fit_a4: fitA4,
          detected_pages: detectedPages,
          colour: part.isColour ? 'Colour' : 'B/W',
          unit_rate: part.rate,
          item_price: part.total,
          colour_pages: splitGroup ? colourPagesRaw : (part.isColour && colourPagesRaw ? colourPagesRaw : ''),
          tier_applied: part.tierApplied,
          split_group: splitGroup,
        });
      }
    }

    // Finishing add-ons validated strictly against branch rates
    const finishPrices: Record<string, number> = {
      binding: Math.max(0, Number(branch.finishing?.binding) || 0),
      lamination: Math.max(0, Number(branch.finishing?.lamination) || 0),
      staple: Math.max(0, Number(branch.finishing?.staple) || 0),
      photoPaper: Math.max(0, Number(branch.finishing?.photoPaper) || 0),
    };
    const rawFinishing = Array.isArray(body.finishing) ? body.finishing : [];
    const finishing = [...new Set(rawFinishing.map((v) => String(v || '').trim()))]
      .filter((fid) => finishPrices[fid] > 0)
      .map((fid) => ({ id: fid, price: Math.round(finishPrices[fid] * 100) / 100 }));
    const finishingPrice = Math.round(finishing.reduce((s, f) => s + f.price, 0) * 100) / 100;

    // Generate atomic daily token for this branch
    const { data: tokenRows, error: tokenErr } = await supabase.rpc('next_daily_token', {
      p_branch_id: branchId,
    });
    if (tokenErr || !Array.isArray(tokenRows) || tokenRows.length === 0) {
      console.error('[create-order] next_daily_token failed:', tokenErr);
      return errorResponse('Could not generate token number', 500);
    }
    const tokenNo = Number(tokenRows[0].token_no);
    const tokenDate = String(tokenRows[0].token_date);

    const uniqueFileCount = uploadTargets.length;
    const fileSummary = uniqueFileCount === 1
      ? firstFileName
      : `${firstFileName} (+${uniqueFileCount - 1} more)`;
    const itemsTotal = Math.round(
      validatedItems.reduce((sum, it) => sum + it.item_price, 0) * 100,
    ) / 100;
    const totalPrice = Math.round((itemsTotal + finishingPrice) * 100) / 100;

    const customerName = sanitizeText(body.customer, 60) || 'Walk-in';
    const customerPhone = sanitizeText(body.phone, 20);
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000).toISOString();

    const { error: orderErr } = await supabase.from('orders').insert({
      id: orderId,
      shop_id: branch.shop_id,
      branch_id: branch.id,
      token_no: tokenNo,
      token_date: tokenDate,
      customer_name: customerName,
      customer_phone: customerPhone,
      file_summary: fileSummary,
      file_count: uniqueFileCount,
      total_price: totalPrice,
      finishing,
      finishing_price: finishingPrice,
      status: 'Uploading',
      order_token_hash: tokenHash,
      source: 'cloud',
      created_at: createdAt.toISOString(),
    });

    if (orderErr) {
      console.error('[create-order] insert orders failed:', orderErr);
      return errorResponse('Could not create order', 500);
    }

    const { error: itemsErr } = await supabase.from('order_items').insert(
      validatedItems.map((it) => ({
        order_id: orderId,
        shop_id: branch.shop_id,
        item_index: it.item_index,
        file_name: it.file_name,
        storage_path: it.storage_path,
        mime: it.mime,
        size_bytes: it.size_bytes,
        copies: it.copies,
        pages: it.pages,
        page_range: it.page_range,
        duplex: it.duplex,
        pages_per_sheet: it.pages_per_sheet,
        fit_a4: it.fit_a4,
        detected_pages: it.detected_pages,
        colour: it.colour,
        unit_rate: it.unit_rate,
        item_price: it.item_price,
        colour_pages: it.colour_pages,
        tier_applied: it.tier_applied,
        split_group: it.split_group,
      })),
    );

    if (itemsErr) {
      console.error('[create-order] insert order_items failed:', itemsErr);
      await supabase.from('orders').delete().eq('id', orderId);
      return errorResponse('Could not save order items', 500);
    }

    const uploads: Array<{
      index: number;
      path: string;
      signedUrl: string;
      token: string;
    }> = [];

    for (const target of uploadTargets) {
      const { data: signed, error: signErr } = await supabase.storage
        .from('print-files')
        .createSignedUploadUrl(target.storage_path);
      if (signErr || !signed) {
        console.error('[create-order] createSignedUploadUrl failed:', signErr);
        await supabase.from('orders').delete().eq('id', orderId);
        return errorResponse('Could not prepare file upload link', 500);
      }
      uploads.push({
        index: target.index,
        path: signed.path,
        signedUrl: signed.signedUrl,
        token: signed.token,
      });
    }

    return jsonResponse(
      {
        orderId,
        token,
        tokenNo,
        tokenDate,
        price: totalPrice,
        finishing,
        finishingPrice,
        status: 'Uploading',
        shopName: branch.shop_name,
        branchName: branch.branch_name,
        counterLabel: branch.counterLabel || 'Main Counter',
        upiId: branch.upiId,
        file: fileSummary,
        fileCount: uniqueFileCount,
        created: createdAt.toISOString(),
        expiresAt,
        items: validatedItems.map((it) => ({
          index: it.item_index,
          file: it.file_name,
          copies: it.copies,
          pages: it.pages,
          selectedPages: it.selected_pages,
          billablePages: it.billable_pages,
          pageRange: it.page_range,
          duplex: it.duplex,
          pagesPerSheet: it.pages_per_sheet,
          fitA4: it.fit_a4,
          detectedPages: it.detected_pages,
          colour: it.colour,
          rate: it.unit_rate,
          price: it.item_price,
          colourPages: it.colour_pages,
          tierApplied: it.tier_applied,
          splitGroup: it.split_group,
          mime: it.mime,
          size: it.size_bytes,
        })),
        uploads,
        supabaseUrl: getSupabaseUrl(),
      },
      201,
    );
  } catch (err) {
    console.error('[create-order] unhandled:', err);
    return errorResponse('Something went wrong. Please try again.', 500);
  }
});
