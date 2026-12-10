-- Gizze · API access (run after schema.sql)
-- New Supabase projects don't expose new tables to the website automatically.
-- These grants open the doors; the row-level policies in schema.sql still decide
-- who sees which rows (public: settings, active categories/products, rates only).

grant usage on schema public to anon, authenticated;

-- public read (rows filtered by policies)
grant select on settings, categories, products, rates to anon;

-- staff (signed in). Policies limit every row to people listed in `staff`.
grant select, insert, update, delete on
  staff, settings, categories, products, stock_moves, orders, stations, rates, bookings
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function is_staff(), is_owner(), setting(text) to anon, authenticated;
grant execute on function adjust_stock(uuid, int, text, text) to authenticated;

-- tell the API to reload its table list
notify pgrst, 'reload schema';
