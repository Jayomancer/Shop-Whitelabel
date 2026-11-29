# Shop (white label)

One TypeScript app (React and Vite) used by every shop. This branch will become `main`.

## Shared and separate

| Shared by all shops | Separate for each shop |
| --- | --- |
| `src/` app code | `shops/<id>/shop.ts`: name, colors, font, currency, categories (in `shop.json`) |
| `supabase/migrations/` database updates | `shops/<id>/public/`: logo and pictures |
| | Its own Supabase project and Vercel project |

Never copy the code for a new shop.

## Add a shop

1. Copy `shops/maxcyn` to `shops/<id>`, edit `shop.json` and add the shop to `api/_shop.js`. `npm test` checks the settings and that text is readable.
2. Create a Supabase project, run `supabase/migrations/*.sql` in number order, turn off new sign-ups, add your login, then run `supabase/first-admin.sql` with that email.
3. Create a Vercel project from this repo and set `VITE_SHOP=<id>`. For online orders add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` there (never in this repo). Email alerts also need `RESEND_API_KEY` and `ALERT_EMAIL_TO`.

`VITE_SHOP_SUPABASE_URL` and `VITE_SHOP_SUPABASE_KEY` optionally point a deployment at a test database. Use public keys only.

## Progress

| Step | Content | State |
| --- | --- | --- |
| 1 | Shop settings, branding, feature switches, numbered database updates, sign-in, inventory list (view only) | Done |
| 2 | Inventory editing and photos, POS, sales, receipts, barcode labels. (bulk actions, CSV and bundles came in 4c) | Done, being tested |
| 3a | Online store, checkout, order tracking and changes, wishlist, closed-store page, Orders screen, server functions (`api/`) | Done, being tested |
| 3b | Landing page, page designer with preview, drafts and earlier versions, visit counts, custom store sections, announcements, footer. (wording, color presets, payment info and live page came later) | Done, being tested |
| 4a | Customers, expenses, monthly reports, money tracker | Done, being tested |
| 4b | Consignment, referrals, trade offers, live selling | Done, being tested |
| 4c | Admin settings, smart hints, remaining extras (bulk actions, CSV, bundles, wording, color presets, payment info) | Done, being tested |
| 4d | Home dashboard with reminders and sales trend, new-order alerts inside the app, stock filter | Done, being tested |
| 4e | Inventory filters, sorting, saved view, stock value totals, table editing, extra categories, separate codes, photo viewer, photo shrinking on upload | Done, being tested |
| 4f | Reports with date ranges and comparison, chart, breakdowns, unpaid, consignor and stock reports, Excel download, print or save as PDF | Done, being tested |
| 4g | Expense profit cards, period and category filters, where the money went; customer cards, filters and tap to call; your own money accounts and categories | Done, being tested |
| 4h | Invoice picture or PDF, item popup, consignment split, undo cart removal | Done, being tested |
| 4i | Online store: photo zoom, suggestions, recently viewed, price filter, remembered details | Done, being tested |
| 4j | Excel import, arrange menu, dark mode, phone bottom bar, shrink uploaded photos, offline notice | Done, being tested |
| 4k | Page designer: drag to reorder, copy, undo and redo, product picker, scroll statistics, fill with shop info | Done, being tested |
| 4l | Downloads, consignor list, certificate pictures, space used, Books & Sales and Tax (beta, off by default) | Done, being tested |
| 5 | This version replaces the old app on the main address | Waiting for approval |

Known differences from the old app:

- Page designer: no clicking a section in the preview to edit it.
- Books & Sales has no number badge on the menu.
- Downloads are on the Inventory, Sales and Customers screens; there is no single "download all" button.
- Shrinking old photos keeps the originals, so it does not free storage space.

The old HTML app (branch `jawnathan-base`) stays live until this version replaces it. It is the reference for how each screen should look and work. Both use the same database.

## Rules for new work

- Every feature is listed in `src/core/features.ts` and has a switch.
- Nothing shop-specific is written in `src/`; add it to `ShopConfig`.
- Use only the type sizes defined in `src/styles.css`.
- Database changes follow `supabase/migrations/README.md`.

## Checks

`npm test`, `npm run build`, `supabase/tests/run.sh` (needs a local Postgres).
