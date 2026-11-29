# Shop (white label) — based on Jawnathan 2.0

A copy of the Jawnathan 2.0 app with the shop's identity moved into one file.

## Set up a shop

1. Edit `shop.config.js` (name, tagline, contacts, Supabase URL and anon key).
2. Brand it in the same file:
   - `theme`: five colors that recolor the whole app (see `theme.mjs`).
   - `logo` (square, 320px), `appIcon` (192px) and `heroImage`: put the files in `assets/`.
   - `headingFont` (a rounded Google Font) and `categories` (starting product categories).
   - Extra styling lives in `brand.css`.
3. Deploy on Vercel. `vercel.json` runs `node build.mjs`, which writes the site to `public/`.

Server features (online orders, alerts) also need `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in Vercel. Never put the secret key in `shop.config.js`.

## Database

Run these in the Supabase SQL Editor, in this order:

1. `supabase/stage1-core.sql`
2. `supabase/storage.sql`
3. Create your login in Authentication > Users, put its email in `supabase/first-admin.sql`, then run it.
4. `supabase/stage2-all-features.sql` (expenses, consignment, money, online store, landing page, referrals, trade offers).

Turn off new sign-ups in the Supabase Authentication settings. Sign in with the full email, or with a username that gets `usernameDomain` added.

Stage 1 covers sign-in, inventory, POS, sales, customers, settings and feature switches. Stage 2 adds the rest and switches those features on.

Test the database rules locally with `supabase/tests/run.sh` (needs PostgreSQL).

## Still to do for white label

- Money amounts are in Philippine pesos.
- The product auto-tagging rules still know mostly toy and collectible types.
