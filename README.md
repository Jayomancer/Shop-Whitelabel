# Shop (white label) — TypeScript

Point of sale and inventory for one shop per deployment. Name, logo, color, currency, categories and features are settings, not code.

## What is in stage 1

Staff sign in, Dashboard, Inventory, Sell (POS), Sales history, branding settings and feature switches.

Not ported yet: online storefront and orders, landing page builder, customers, expenses, reports, consignment settlements, money tracker, referrals, trade offers, barcodes, imports and exports.

## Set up a new shop

1. Create a **new** Supabase project.
2. SQL Editor: run `supabase/schema.sql`.
3. Authentication: turn off new user sign-ups, then add your user.
4. SQL Editor: edit the email in `supabase/first-admin.sql` and run it.
5. Copy `.env.example` to `.env.local` and fill in the URL and anon key.
6. `npm install`, then `npm run dev`.

To deploy on Vercel, import the repo and add the same two environment variables.

## Roles

| Role | Can do |
| --- | --- |
| staff | Sell, add and edit items, mark sales as paid |
| admin | Also delete items, void sales, change branding |
| superadmin | Also switch features on and off |

## Rules for new work

- Every feature gets a flag in `src/lib/features.ts` and is enforced in the database where it writes data.
- Nothing shop-specific is hardcoded; add it to `Brand` in `src/lib/brand.ts`.
- Use only the type sizes in `src/styles.css`.

## Checks

`npm test`, `npm run build`, and `supabase/tests/run.sh` (needs a local Postgres).
