# Shop (white label) — based on Jawnathan 2.0

A copy of the Jawnathan 2.0 app with the shop's identity moved into one file.

## Set up a shop

1. Edit `shop.config.js` (name, logo, contacts, Supabase URL and anon key).
2. Put the logo in `assets/` or use an https link. Replace `assets/photo.svg` with real photos from the landing page builder.
3. Deploy on Vercel. `vercel.json` runs `node build.mjs`, which writes the site to `public/`.

Server features (online orders, alerts) also need `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in Vercel. Never put the secret key in `shop.config.js`.

## Database: not set up yet

The app expects Jawnathan's full database (tables, functions, security rules and storage buckets). Only `trade-offers-migration.sql` is included.
The smaller schema from the TypeScript version on `main` does **not** work with this app.

## Still to do for white label

- The default colors and the sign-in screen style are still the original ones.
- Money amounts are in Philippine pesos.
- Some default wording is about toys and collectibles.
