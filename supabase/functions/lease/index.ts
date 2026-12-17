import {
  createServiceClient,
  errorResponse,
  handleCors,
  jsonResponse,
  readJsonBody,
  sanitizeText,
} from '../_shared/cors.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = 30;
const TRIAL_LEASE_DAYS = 14;
const PAID_LEASE_DAYS = 30;
const MAX_DEVICE_RESETS = 3;
const HEX64_RE = /^[0-9a-f]{64}$/;

interface SubscriptionRow {
  id: string;
  shop_id: string;
  plan: string;
  status: string;
  trial_ends_at: string;
  current_period_end: string | null;
  paid_until: string | null;
  cloud_until: string | null;
  revoked: boolean;
  last_machine_hash: string | null;
  device_resets: number;
  phone: string;
}

interface TrialMachineRow {
  machine_hash: string;
  first_shop_id: string | null;
  phone: string;
  trial_started_at: string;
  trial_ends_at: string;
  revoked: boolean;
  last_seen_at: string | null;
}

function normalizePhone(raw: unknown): string {
  const cleaned = sanitizeText(raw, 32);
  const digits = cleaned.replace(/\D+/g, '');
  if (digits.length < 7) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function importEd25519PrivateKey(rawSecret: string): Promise<CryptoKey> {
  const normalized = rawSecret
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  if (!normalized) {
    throw new Error('Empty ED25519_PRIVATE_PKCS8');
  }
  const der = base64ToBytes(normalized);
  return await crypto.subtle.importKey(
    'pkcs8',
    der.buffer as ArrayBuffer,
    { name: 'Ed25519' },
    false,
    ['sign'],
  );
}

async function signLeasePayload(
  payload: Record<string, unknown>,
  privateKey: CryptoKey,
): Promise<{ payload: string; sig: string }> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const sigBuf = await crypto.subtle.sign('Ed25519', privateKey, jsonBytes);
  return {
    payload: bytesToBase64(jsonBytes),
    sig: bytesToBase64(new Uint8Array(sigBuf)),
  };
}

function parseMs(iso: string | null | undefined): number {
  if (!iso) return NaN;
  return Date.parse(iso);
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;

    const machineHash = String(body.machineHash || '').trim().toLowerCase();
    if (!HEX64_RE.test(machineHash)) {
      return errorResponse('Valid 64-hex machineHash is required', 400, {
        code: 'INVALID_MACHINE',
      });
    }

    const privatePem = Deno.env.get('ED25519_PRIVATE_PKCS8') || '';
    if (!privatePem.trim()) {
      console.error('[lease] Missing ED25519_PRIVATE_PKCS8 secret');
      return errorResponse('Licensing signer is not configured', 500);
    }

    const supabase = createServiceClient();
    const privateKey = await importEd25519PrivateKey(privatePem);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    let normPhone = normalizePhone(body.phone);

    // Optional owner JWT identification
    let shopId: string | null = null;
    let sub: SubscriptionRow | null = null;

    const authHeader = req.headers.get('authorization') || '';
    const jwt = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (jwt) {
      const { data: userData, error: userErr } = await supabase.auth.getUser(jwt);
      if (!userErr && userData?.user?.id) {
        const { data: shopRow, error: shopErr } = await supabase
          .from('shops')
          .select('id')
          .eq('owner_user_id', userData.user.id)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (shopErr) {
          console.error('[lease] shop lookup failed:', shopErr);
          return errorResponse('Could not load shop record', 500);
        }

        if (shopRow?.id) {
          shopId = shopRow.id as string;
          const { data: subRow, error: subErr } = await supabase
            .from('subscriptions')
            .select(
              'id, shop_id, plan, status, trial_ends_at, current_period_end, paid_until, cloud_until, revoked, last_machine_hash, device_resets, phone',
            )
            .eq('shop_id', shopId)
            .maybeSingle();

          if (subErr) {
            console.error('[lease] subscription lookup failed:', subErr);
            return errorResponse('Could not load subscription record', 500);
          }
          sub = (subRow as SubscriptionRow | null) ?? null;
          if (!normPhone && sub?.phone) {
            normPhone = normalizePhone(sub.phone);
          }
        }
      }
    }

    // Lookup machine row in trial_machines
    const { data: machineData, error: machineErr } = await supabase
      .from('trial_machines')
      .select('machine_hash, first_shop_id, phone, trial_started_at, trial_ends_at, revoked, last_seen_at')
      .eq('machine_hash', machineHash)
      .maybeSingle();

    if (machineErr) {
      console.error('[lease] trial_machines lookup failed:', machineErr);
      return errorResponse('Could not check machine status', 500);
    }
    const machineRow = (machineData as TrialMachineRow | null) ?? null;

    // Lookup phone matches in trial_machines & subscriptions for anti-trial-farming
    let phoneRows: TrialMachineRow[] = [];
    let phoneSubRows: Array<{ trial_ends_at: string; revoked: boolean }> = [];
    if (normPhone) {
      const { data: pMachines, error: pMachErr } = await supabase
        .from('trial_machines')
        .select('machine_hash, first_shop_id, phone, trial_started_at, trial_ends_at, revoked, last_seen_at')
        .eq('phone', normPhone)
        .order('trial_ends_at', { ascending: true })
        .limit(10);

      if (pMachErr) {
        console.error('[lease] phone trial_machines lookup failed:', pMachErr);
        return errorResponse('Could not verify phone trial record', 500);
      }
      phoneRows = (pMachines || []) as TrialMachineRow[];

      const { data: pSubs, error: pSubErr } = await supabase
        .from('subscriptions')
        .select('trial_ends_at, revoked')
        .eq('phone', normPhone)
        .order('trial_ends_at', { ascending: true })
        .limit(10);

      if (!pSubErr && Array.isArray(pSubs)) {
        phoneSubRows = pSubs as Array<{ trial_ends_at: string; revoked: boolean }>;
      }
    }

    const phoneRevoked =
      phoneRows.some((r) => r.revoked) || phoneSubRows.some((r) => r.revoked);

    if (sub?.revoked || machineRow?.revoked || phoneRevoked) {
      return errorResponse('License revoked', 403, { code: 'REVOKED' });
    }

    // Check if subscription is paid & active
    const paidUntilIso = sub ? sub.paid_until || sub.current_period_end || null : null;
    const paidUntilMs = parseMs(paidUntilIso);
    const isPaidActive = Boolean(
      sub &&
        sub.status === 'active' &&
        !sub.revoked &&
        (sub.plan === 'lifetime_offline' ||
          (Number.isFinite(paidUntilMs) && paidUntilMs > nowMs)),
    );

    if (isPaidActive && sub && shopId) {
      // Device transfer / lock enforcement
      if (sub.last_machine_hash && sub.last_machine_hash !== machineHash) {
        const resets = Number(sub.device_resets || 0);
        if (resets >= MAX_DEVICE_RESETS) {
          return errorResponse('Device limit reached — contact support', 403, {
            code: 'DEVICE_LIMIT',
          });
        }
        const { error: resetErr } = await supabase
          .from('subscriptions')
          .update({
            device_resets: resets + 1,
            last_machine_hash: machineHash,
            ...(normPhone && !sub.phone ? { phone: normPhone } : {}),
          })
          .eq('id', sub.id);

        if (resetErr) {
          console.error('[lease] device transfer update failed:', resetErr);
          return errorResponse('Could not register device transfer', 500);
        }
      } else if (!sub.last_machine_hash || (normPhone && !sub.phone)) {
        const { error: bindErr } = await supabase
          .from('subscriptions')
          .update({
            last_machine_hash: machineHash,
            ...(normPhone && !sub.phone ? { phone: normPhone } : {}),
          })
          .eq('id', sub.id);
        if (bindErr) {
          console.error('[lease] bind machine failed:', bindErr);
        }
      }

      // Update machine last_seen_at without extending trial_ends_at
      if (machineRow) {
        await supabase
          .from('trial_machines')
          .update({
            last_seen_at: nowIso,
            ...(normPhone && !machineRow.phone ? { phone: normPhone } : {}),
          })
          .eq('machine_hash', machineHash);
      } else {
        await supabase.from('trial_machines').insert({
          machine_hash: machineHash,
          first_shop_id: shopId,
          phone: normPhone || '',
          trial_started_at: nowIso,
          trial_ends_at: sub.trial_ends_at || nowIso,
          last_seen_at: nowIso,
        });
      }

      const maxLeaseMs = nowMs + PAID_LEASE_DAYS * DAY_MS;
      const leaseEndsMs =
        sub.plan !== 'lifetime_offline' && Number.isFinite(paidUntilMs)
          ? Math.min(maxLeaseMs, paidUntilMs)
          : maxLeaseMs;

      const cloudUntilIso =
        sub.cloud_until ||
        (sub.plan === 'lifetime_offline' ? null : paidUntilIso);

      const signed = await signLeasePayload(
        {
          v: 1,
          m: machineHash,
          shopId,
          plan: sub.plan,
          paid: true,
          trialEnds: sub.trial_ends_at || null,
          paidUntil: paidUntilIso,
          cloudUntil: cloudUntilIso,
          issuedAt: nowIso,
          leaseEnds: new Date(leaseEndsMs).toISOString(),
        },
        privateKey,
      );

      return jsonResponse(signed, 200);
    }

    // Trialing (or unauthenticated / expired paid sub): enforce earliest trial_ends_at across machine, sub, and phone
    const candidateMs: number[] = [];
    for (const rawTs of [
      machineRow?.trial_ends_at,
      sub?.trial_ends_at,
      phoneRows[0]?.trial_ends_at,
      phoneSubRows[0]?.trial_ends_at,
    ]) {
      const ms = parseMs(rawTs);
      if (Number.isFinite(ms)) candidateMs.push(ms);
    }

    // If a previous paid plan expired, do not grant an old unused trial window
    if (sub && sub.plan !== 'trial' && Number.isFinite(paidUntilMs) && paidUntilMs <= nowMs) {
      candidateMs.push(paidUntilMs);
    }

    const effectiveTrialEndsMs =
      candidateMs.length > 0
        ? Math.min(...candidateMs)
        : nowMs + TRIAL_DAYS * DAY_MS;
    const effectiveTrialEndsIso = new Date(effectiveTrialEndsMs).toISOString();

    const { error: upsertErr } = await supabase.from('trial_machines').upsert(
      {
        machine_hash: machineHash,
        first_shop_id: machineRow?.first_shop_id || shopId || null,
        phone: normPhone || machineRow?.phone || '',
        trial_started_at: machineRow?.trial_started_at || nowIso,
        trial_ends_at: effectiveTrialEndsIso,
        last_seen_at: nowIso,
      },
      { onConflict: 'machine_hash' },
    );

    if (upsertErr) {
      console.error('[lease] trial_machines upsert failed:', upsertErr);
      return errorResponse('Could not record trial machine', 500);
    }

    if (sub) {
      const subTrialMs = parseMs(sub.trial_ends_at);
      const subNeedsSync =
        !Number.isFinite(subTrialMs) ||
        effectiveTrialEndsMs < subTrialMs ||
        sub.last_machine_hash !== machineHash ||
        (normPhone && !sub.phone);

      if (subNeedsSync) {
        const patch: Record<string, unknown> = {
          last_machine_hash: machineHash,
        };
        if (!Number.isFinite(subTrialMs) || effectiveTrialEndsMs < subTrialMs) {
          patch.trial_ends_at = effectiveTrialEndsIso;
        }
        if (normPhone && !sub.phone) {
          patch.phone = normPhone;
        }
        if (effectiveTrialEndsMs <= nowMs && sub.status === 'trialing') {
          patch.status = 'expired';
        }
        const { error: subSyncErr } = await supabase
          .from('subscriptions')
          .update(patch)
          .eq('id', sub.id);
        if (subSyncErr) {
          console.error('[lease] subscription trial sync failed:', subSyncErr);
        }
      }
    }

    const leaseEndsIso = new Date(nowMs + TRIAL_LEASE_DAYS * DAY_MS).toISOString();
    const signed = await signLeasePayload(
      {
        v: 1,
        m: machineHash,
        shopId: shopId || null,
        plan: 'trial',
        paid: false,
        trialEnds: effectiveTrialEndsIso,
        paidUntil: null,
        cloudUntil: effectiveTrialEndsIso,
        issuedAt: nowIso,
        leaseEnds: leaseEndsIso,
      },
      privateKey,
    );

    return jsonResponse(signed, 200);
  } catch (err) {
    console.error('[lease] unhandled:', err);
    return errorResponse('Could not issue license lease', 500);
  }
});
