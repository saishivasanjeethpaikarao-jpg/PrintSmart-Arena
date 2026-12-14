# Project Brief — PrintSmart Arena

## Mission
Remove file-hunting, guessed prices and manual printing from small Indian print/Xerox shops — in a way that a non-technical shop owner can use in 2 minutes.

## Goals
1. **Make the counter one-handed:** scan → upload → approve → print.
2. **Make pricing transparent and shop-owned:** shop sets per-page rates; customer sees the exact price instantly.
3. **Never lose an order:** atomic persistence + print-failure recovery with Retry.
4. **Privacy by default:** files auto-delete after print; customer phone number stays hidden.
5. **Old PCs first:** shop PCs are often old/low-RAM — keep the app light and the flow simple.

## What we solve (per segment)
| Segment | Before | After |
|---|---|---|
| Customer | Sends files over WhatsApp, guesses | QR → file → price → token number → status page |
| Shop owner | WhatsApp hunting, paper queue, manual pricing | One-tap queue → Approve = Print; daily token numbers |
| Shop keeper | No idea what's paid | ₹ collected today + status badges |
| Owner (you) | Manual selling | 30-day trial → paid monthly, offline-friendly, easy deploys |

## What we are NOT
- Not a WhatsApp bot.
- Not a payments gateway in P0.
- Not a multi-branch SaaS — that arrives at P1/P5.

## Target shops (first)
- Stationary / print shops around Parul University (and colleges/hostels).
- English/Hindi bilingual shops.
- Demo in the shop in 5 minutes — scan, upload, print. Leave the QR poster, follow up.

## Success criteria (pilot phase)
- 1 friendly shop pays nothing for 7 days; first 20 orders watched; top 3 confusions fixed before charging.
- First 5 paying shops by end of January 2027.
