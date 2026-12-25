# Database updates

One numbered file per change. Every shop runs the same files, in order.

1. Add the next number, for example `0004_add_barcode.sql`. Never edit a file that a shop has already run.
2. Write it so it is safe to run twice (`if not exists`, `create or replace`).
3. Run `supabase/tests/run.sh`.
4. Run the new file on each shop's Supabase, then note it in the table below.

| Shop | Last file run |
| --- | --- |
| maxcyn (Supabase project `white`) | 0008 (0009 waiting) |

While the old HTML app is still live on the same database, changes must keep it working.
