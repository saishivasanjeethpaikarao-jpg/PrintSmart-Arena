# Deploy Review — Supabase 004 + Edge Functions (lease / ping / create-order)

**Status:** PREPARED FOR REVIEW — **NOT DEPLOYED**. Shiv's explicit YES is required before any production command runs.
**Date:** 2026-12-16 · **Project:** `mehvmxjpwxhechmcqixu`

---

## 1. Migration `004_p7_large_files.sql`

```sql
-- PrintSmart Arena P7: Raise Cloud / 4G storage bucket limit to 100 MB (104,857,600 bytes)
update storage.buckets
set file_size_limit = 104857600
where id = 'print-files';
```

**Review:** 4 lines, idempotent (`update ... where id`). Raises the `print-files` bucket object cap from the previous value to 100 MB.

**Caveat (honest):** Supabase **Free plan** still enforces a **50 MB per-object** platform cap downstream. This migration only unlocks 50–100 MB after a Pro upgrade (or by moving signed uploads to Cloudflare R2). The customer page already converts upstream `413` into the EN/HI/TE "Shop Wi-Fi + counter QR" prompt.

**Commands (owner runs, not the agent):**
```bash
cd D:/Kaveri\ Files/Desktop/PrintSMART-ARENA
npx supabase link --project-ref mehvmxjpwxhechmcqixu   # once
npx supabase db push                                  # applies pending 004
```
Or paste the SQL into Dashboard → SQL Editor → Run.

**Verify after:**
```sql
select id, file_size_limit from storage.buckets where id = 'print-files';
-- expect 104857600
```

**Rollback:** `update storage.buckets set file_size_limit = 52428800 where id = 'print-files';`

---

## 2. Edge Functions to (re)deploy

| Function | File | What it does |
|---|---|---|
| `lease` | `supabase/functions/lease/index.ts` | Ed25519 license lease issuer. Validates 64-hex machine hash, binds machine ↔ shop, max **3** device resets (`DEVICE_LIMIT`), anti-trial-farming across machine hash + phone + earliest `trial_ends_at`, blocks `REVOKED`, returns signed `{ payload, sig }` (14-day trial lease / 30-day paid lease, `lifetime_offline` supported, `cloudUntil` for Cloud QR gating). |
| `ping` | `supabase/functions/ping/index.ts` | Read-only health check: counts `trial_machines` rows, returns `{ ok, ts, machines }`. Used by the Cloudflare keepalive cron. |
| `create-order` | `supabase/functions/create-order/index.ts` | `GET ?branchId=` → public branch info. `POST` → validates branch/items (`LIMITS`, `pageRange`, `duplex`, `pagesPerSheet`, `fitA4`, `detectedPages`), returns `402` `TRIAL_EXPIRED` / `CLOUD_PLAN_REQUIRED`, then `201 { orderId, token, tokenNo, price, items, uploads }`. |

**Required secrets:**
```bash
# PKCS#8 Ed25519 private key matching PUBLIC_KEY_PEM in app/electron/license.js
npx supabase secrets set ED25519_PRIVATE_PKCS8="$(cat /path/to/ed25519-private.pkcs8.pem)"
# only needed if sweep-files is deployed/cron'd
npx supabase secrets set SWEEP_SECRET="<random-32-byte-hex>"
```

**Deploy commands (owner runs):**
```bash
npx supabase functions deploy lease --no-verify-jwt
npx supabase functions deploy ping --no-verify-jwt
npx supabase functions deploy create-order --no-verify-jwt
```

**Verify after deploy:**
```bash
curl -s https://mehvmxjpwxhechmcqixu.supabase.co/functions/v1/ping
# {"ok":true,"ts":"...","machines":N}

curl -s "https://mehvmxjpwxhechmcqixu.supabase.co/functions/v1/create-order?branchId=<real-branch-uuid>"
# public branch JSON (no tokens)

curl -s -X POST https://mehvmxjpwxhechmcqixu.supabase.co/functions/v1/lease \
  -H "Content-Type: application/json" -d '{"machineHash":"<64-hex>"}'
# {"payload":"...","sig":"..."}
```

---

## 3. Safety rules for this deploy

- **Never commit** the `sbp_` access token, `service_role` key, or the Ed25519 private key. Use the token only in the owner's own terminal (`set SUPABASE_ACCESS_TOKEN=...` locally, never in repo files).
- `lease` writes to `subscriptions` / `trial_machines`; test with one real machine hash first.
- `create-order` redeploy changes the live customer upload path on `print.arenaai.in` `/s/` pages (if deployed) — re-run the two-shop isolation check after.
- Rollback for functions: re-deploy the previous version from the previous commit (`git show <old-commit>:supabase/functions/lease/index.ts` → deploy from a temp copy), or roll back via Dashboard → Edge Functions.

## 4. Approval checklist

- [ ] Shiv confirms migration 004 may run
- [ ] Shiv confirms `ED25519_PRIVATE_PKCS8` is set (or will be set)
- [ ] Shiv confirms `lease` / `ping` / `create-order` redeploy
- [ ] Post-deploy: `ping` 200, `create-order?branchId` 200, `lease` returns a signed payload
- [ ] Update `docs/CURRENT-STATE.md` with results
