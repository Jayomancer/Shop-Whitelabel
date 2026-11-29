# Shop (white label) — based on Jawnathan 2.0

A copy of the Jawnathan 2.0 app with the shop's identity moved into one file.

## Set up a shop

1. Edit `shop.config.js` (name, logo, contacts, Supabase URL and anon key).
2. Put the logo in `assets/` or use an https link. Replace `assets/photo.svg` with real photos from the landing page builder.
3. Deploy on Vercel. `vercel.json` runs `node build.mjs`, which writes the site to `public/`.

Server features (online orders, alerts) also need `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in Vercel. Never put the secret key in `shop.config.js`.

## Database

Run these in the Supabase SQL Editor, in this order:

1. `supabase/stage1-core.sql`
2. `supabase/storage.sql`
3. Create your login in Authentication > Users, put its email in `supabase/first-admin.sql`, then run it.

Turn off new sign-ups in the Supabase Authentication settings. Sign in with the full email, or with a username that gets `usernameDomain` added.

Stage 1 covers sign-in, inventory, POS, sales, customers, settings and feature switches. Expenses, reports, consignment, money and the online store are not set up yet; their feature switches start off.

Test the database rules locally with `supabase/tests/run.sh` (needs PostgreSQL).

## Still to do for white label

- The default colors and the sign-in screen style are still the original ones.
- Money amounts are in Philippine pesos.
- Some default wording is about toys and collectibles.
