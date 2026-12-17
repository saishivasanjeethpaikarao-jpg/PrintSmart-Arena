# PrintSmart Arena — Supabase Backend (P1–P5)

## 1. Apply Database Migrations
Run the migrations in order against your Supabase project (`mehvmxjpwxhechmcqixu`):
1. `supabase/migrations/001_p1_init.sql`
2. `supabase/migrations/002_p2_print_options.sql`
3. `supabase/migrations/003_p5_licensing.sql`

```bash
supabase link --project-ref mehvmxjpwxhechmcqixu
supabase db push
```

Or paste each SQL file in order into the Supabase Dashboard **SQL Editor** and run it.

## 2. Configure Edge Function Secrets
Set the Ed25519 PKCS#8 private key (corresponding to the public key embedded in `app/electron/license.js`) and optional `SWEEP_SECRET`:

```bash
supabase secrets set ED25519_PRIVATE_PKCS8="$(cat /path/to/ed25519-private.pkcs8.pem)"
supabase secrets set SWEEP_SECRET="<random-32-byte-hex>"
```

*(Never commit any private key, `sbp_`, or `service_role` key to the repository.)*

## 3. Deploy Edge Functions
Customer endpoints (`create-order`, `confirm-order`, `get-order`) and licensing endpoints (`lease`, `ping`) perform their own validation (branch/order token checks, optional owner JWT inspection via `supabase.auth.getUser`, or read-only health check), so deploy them with `--no-verify-jwt`. Keep `sweep-files` protected:

```bash
supabase functions deploy create-order --no-verify-jwt
supabase functions deploy confirm-order --no-verify-jwt
supabase functions deploy get-order --no-verify-jwt
supabase functions deploy lease --no-verify-jwt
supabase functions deploy ping --no-verify-jwt
supabase functions deploy sweep-files
```

## 4. Google OAuth Setup (Supabase Dashboard -> Authentication -> Providers -> Google)
1. Enable **Google** provider and enter your Google OAuth Client ID & Client Secret.
2. Under **Authentication -> URL Configuration -> Redirect URLs**, add:
   - `http://127.0.0.1:*`
   - `http://localhost:*`
   - `https://print.arenaai.in/**`
3. In Google Cloud Console OAuth 2.0 Client **Authorized redirect URIs**, include:
   - `https://mehvmxjpwxhechmcqixu.supabase.co/auth/v1/callback`

*(The desktop Electron app opens a temporary `127.0.0.1:<ephemeral_port>` listener and exchanges the PKCE `?code=` via `exchangeCodeForSession`.)*

## 5. Free-Tier Keepalive (Cloudflare Cron Worker — Zero Cost)
Supabase free-tier projects pause after 7 days of inactivity. Deploy `infra/keepalive-worker/` to Cloudflare Workers (free plan) to ping `ping` every 2 days at `06:00 UTC` (`0 6 */2 * *`):

```bash
cd infra/keepalive-worker
npx wrangler deploy
npx wrangler secret put PING_URL       # https://mehvmxjpwxhechmcqixu.supabase.co/functions/v1/ping
npx wrangler secret put SWEEP_URL      # (optional) https://mehvmxjpwxhechmcqixu.supabase.co/functions/v1/sweep-files
npx wrangler secret put SWEEP_SECRET   # (optional) same value as Supabase SWEEP_SECRET
```

## 6. Scheduled File Auto-Delete (`pg_cron` + `pg_net`)
Files are deleted **1 hour** after `Printed` / `Rejected` / `Done` (`finished_at`) and **24 hours** after `Uploading` / `Pending` (`created_at`). `Approved` and `PrintFailed` files are never deleted.

Enable `pg_net` in **Database -> Extensions**, then schedule `sweep-files` every 15 minutes via **SQL Editor** (replace `<SERVICE_ROLE_KEY>` with your project's service role key or Vault secret):

```sql
select cron.schedule(
  'printsmart-sweep-files',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://mehvmxjpwxhechmcqixu.supabase.co/functions/v1/sweep-files',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SERVICE_ROLE_KEY>'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

## 7. Owner License Issuance & Weekly Backups (`app/scripts/issue-license.js`)
Issue `PSA1.<payloadB64Url>.<sigB64Url>` offline activation keys (sent over WhatsApp) and optionally update `public.subscriptions` or export CSV backups:

```bash
# Issue a 1-year offline key for a shop's Machine Code (12-char or 64-hex)
node app/scripts/issue-license.js --machine A1B2C3D4E5F6 --plan 1y --priv-file /path/to/ed25519-private.pkcs8.pem

# Issue a Lifetime Offline key + 365-day Cloud QR add-on and update Supabase DB
node app/scripts/issue-license.js --shop <shop-uuid> --machine <hash> --plan lifetime_offline --cloud-days 365 --apply

# Weekly free-tier CSV backup (requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
node app/scripts/issue-license.js --export-csv --out ./backups/$(date +%F)
```

## 8. Endpoint & RPC Summary
- **RPC `bootstrap_shop(p_shop_name, p_bw_rate, p_colour_rate, p_upi_id, p_phone default '')`** *(authenticated)*: idempotently creates shop + `Main Counter` branch + 30-day `trialing` subscription and stores owner `phone`.
- **RPC `get_public_branch(p_branch_id)`** *(anon, authenticated)*: returns `{ id, shop_id, shop_name, branch_name, bw, colour, upiId, theme, dark, plan, cloudPlanRequired, trialActive }`. `lifetime_offline` keeps offline printing forever while Cloud QR requires active `cloud_until`.
- **POST `lease`**: `{ machineHash, phone? }` (+ optional `Authorization: Bearer <jwt>`) -> enforces `trial_machines` dual anti-farming (machine hash + phone + earliest `trial_ends_at`), paid `device_resets < 3` transfer limit, `revoked` block, and returns Ed25519-signed `{ payload, sig }` (`14d` trial lease / `30d` paid lease).
- **GET/POST `ping`**: runs `select count(*)` against `public.trial_machines` and returns `{ ok: true, ts, machines }`.
- **GET `create-order?branchId=...`** or **GET `get-order?branchId=...`**: returns public branch info.
- **POST `create-order`**: `{ branchId, customer, phone, items: [{ name, size, copies, pages, colour, pageRange?, duplex?, pagesPerSheet?, fitA4?, detectedPages? }] }` -> `201 { orderId, token, tokenNo, price, items, uploads, supabaseUrl }` (`402` with `TRIAL_EXPIRED` or `CLOUD_PLAN_REQUIRED` when `!branch.trialActive`, `400` on invalid `pageRange`/`pagesPerSheet`).
- **POST `confirm-order`**: `{ orderId, token }` -> moves `Uploading` -> `Pending`, returns full order + `items`.
- **GET `get-order?orderId=...&token=...`**: returns safe order status + `items`.
- **POST `sweep-files`**: deletes expired objects from `print-files` bucket via `get_expired_storage_paths()`.
