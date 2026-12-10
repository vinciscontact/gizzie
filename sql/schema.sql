-- =====================================================================
-- GIZZE GAMING ARENA · database (Supabase / Postgres)
-- ---------------------------------------------------------------------
-- Run once in a fresh Supabase project: SQL Editor → paste → Run.
-- Safe to re-run: every object is created with IF NOT EXISTS / OR REPLACE.
--
-- Who can do what
--   public (anon)  read active products, categories, rates, settings
--                  place_order(), book_slot(), slot_grid(), track()
--   staff          everything, through the Arena (/arena/)
-- Orders and bookings hold names and phone numbers, so the public can
-- never select them directly: only the security-definer functions below
-- touch those tables on a customer's behalf.
-- =====================================================================

-- ---------------------------------------------------------------- staff
create table if not exists staff (
  email      text primary key check (email = lower(email)),
  name       text not null default '',
  role       text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where email = lower(coalesce(auth.jwt() ->> 'email', '')) and role = 'owner');
$$;

-- ------------------------------------------------------------- settings
create table if not exists settings (
  key   text primary key,
  value jsonb not null
);
insert into settings (key, value) values
  ('open_time',     '"10:00"'),
  ('close_time',    '"23:00"'),
  ('slot_step',     '30'),
  ('delivery_fee',  '0'),
  ('delivery_note', '"Delivery inside Chennai. We confirm the charge on WhatsApp if it applies."'),
  ('upi_id',        '""'),
  ('upi_name',      '"Gizze Gaming Arena"'),
  ('whatsapp',      '"917397349924"'),
  ('phone',         '"918939307821"'),
  ('bookings_open', 'true'),
  ('game_on',       'false'),
  ('game_offer',    '""'),
  ('game_code',     '""'),
  ('game_target',   '200')
on conflict (key) do nothing;

create or replace function setting(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select value from settings where key = k;
$$;

-- ----------------------------------------------------------- catalogue
create table if not exists categories (
  id     text primary key check (id ~ '^[a-z0-9-]+$'),
  name   text not null,
  sort   int  not null default 0,
  active boolean not null default true
);

create table if not exists products (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  category_id text references categories(id) on update cascade on delete set null,
  variant     text not null default '',
  description text not null default '',
  price       int  not null check (price >= 0),
  mrp         int  check (mrp is null or mrp >= 0),
  stock       int  not null default 0 check (stock >= 0),
  low_stock   int  not null default 3,
  images      text[] not null default '{}',
  tags        text[] not null default '{}',
  arena_only  boolean not null default false,
  active      boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists products_cat_idx on products (category_id);

create table if not exists stock_moves (
  id         bigserial primary key,
  product_id uuid not null references products(id) on delete cascade,
  delta      int  not null,
  reason     text not null check (reason in ('restock', 'sale', 'cancel', 'adjust')),
  ref        text not null default '',
  by_email   text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists stock_moves_product_idx on stock_moves (product_id, created_at desc);

create or replace function touch_updated() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists products_touch on products;
create trigger products_touch before update on products for each row execute function touch_updated();

-- staff stock changes from the Arena go through here so the log never misses one
create or replace function adjust_stock(p_product uuid, p_delta int, p_reason text, p_ref text default '')
returns int language plpgsql security definer set search_path = public as $$
declare v_stock int;
begin
  if not is_staff() then raise exception 'not allowed'; end if;
  update products set stock = stock + p_delta where id = p_product returning stock into v_stock;
  if v_stock is null then raise exception 'product not found'; end if;
  insert into stock_moves (product_id, delta, reason, ref, by_email)
  values (p_product, p_delta, p_reason, coalesce(p_ref, ''), lower(coalesce(auth.jwt() ->> 'email', '')));
  return v_stock;
end $$;

-- --------------------------------------------------------------- orders
create table if not exists orders (
  id             text primary key,
  created_at     timestamptz not null default now(),
  status         text not null default 'new'
                 check (status in ('new', 'confirmed', 'packed', 'out', 'done', 'cancelled')),
  fulfilment     text not null check (fulfilment in ('delivery', 'pickup')),
  payment_method text not null check (payment_method in ('upi', 'cod')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid')),
  utr            text not null default '',
  name           text not null,
  phone          text not null,
  address        text not null default '',
  pincode        text not null default '',
  notes          text not null default '',
  items          jsonb not null,
  subtotal       int not null,
  delivery_fee   int not null default 0,
  total          int not null,
  staff_note     text not null default ''
);
create index if not exists orders_created_idx on orders (created_at desc);

create or replace function new_ref(prefix text) returns text language sql volatile as $$
  select prefix || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
         upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
$$;

-- p = { name, phone, fulfilment, payment_method, address, pincode, notes,
--       items: [{ id, qty }] }   prices always come from the table, never the browser
create or replace function place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id text := new_ref('GZ');
  v_items jsonb := '[]';
  v_sub int := 0;
  v_fee int := 0;
  v_ful text := p ->> 'fulfilment';
  v_pay text := p ->> 'payment_method';
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_arena boolean := false;
  r record;
  it jsonb;
  q int;
begin
  if length(v_phone) = 12 and v_phone like '91%' then v_phone := substr(v_phone, 3); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if length(trim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Enter your name'; end if;
  if v_ful not in ('delivery', 'pickup') or v_pay not in ('upi', 'cod') then raise exception 'Bad order'; end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]')) = 0 then raise exception 'Your cart is empty'; end if;
  if (select count(*) from orders where phone = v_phone and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Too many orders from this number. Please call us.';
  end if;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    q := greatest(1, least(20, coalesce((it ->> 'qty')::int, 1)));
    select * into r from products where id = (it ->> 'id')::uuid and active for update;
    if not found then raise exception 'An item in your cart is no longer available'; end if;
    if r.stock < q then raise exception '% has only % left', r.name, r.stock; end if;
    update products set stock = stock - q where id = r.id;
    insert into stock_moves (product_id, delta, reason, ref) values (r.id, -q, 'sale', v_id);
    v_arena := v_arena or r.arena_only;
    v_sub := v_sub + r.price * q;
    v_items := v_items || jsonb_build_object('id', r.id, 'name', r.name, 'variant', r.variant, 'price', r.price, 'qty', q);
  end loop;

  if v_arena then v_ful := 'pickup'; end if;
  if v_ful = 'delivery' then
    if length(trim(coalesce(p ->> 'address', ''))) < 8 then raise exception 'Enter your full address'; end if;
    if coalesce(p ->> 'pincode', '') !~ '^[1-9][0-9]{5}$' then raise exception 'Enter a valid pincode'; end if;
    v_fee := coalesce((setting('delivery_fee'))::int, 0);
  end if;

  insert into orders (id, fulfilment, payment_method, name, phone, address, pincode, notes, items, subtotal, delivery_fee, total)
  values (v_id, v_ful, v_pay, trim(p ->> 'name'), v_phone,
          case when v_ful = 'delivery' then trim(p ->> 'address') else '' end,
          case when v_ful = 'delivery' then p ->> 'pincode' else '' end,
          left(coalesce(p ->> 'notes', ''), 500), v_items, v_sub, v_fee, v_sub + v_fee);

  return jsonb_build_object('id', v_id, 'items', v_items, 'subtotal', v_sub, 'delivery_fee', v_fee,
                            'total', v_sub + v_fee, 'fulfilment', v_ful, 'payment_method', v_pay);
end $$;

-- customer adds their UPI reference after paying (needs the phone they ordered with)
create or replace function add_utr(p_id text, p_phone text, p_utr text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_utr !~ '^[0-9A-Za-z]{6,30}$' then raise exception 'Enter the UPI reference number'; end if;
  update orders set utr = p_utr
   where id = p_id and phone = right(regexp_replace(p_phone, '\D', '', 'g'), 10) and payment_method = 'upi';
  return found;
end $$;

-- staff cancelling an order puts the stock back
create or replace function cancel_restock() returns trigger
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    for it in select * from jsonb_array_elements(old.items) loop
      update products set stock = stock + (it ->> 'qty')::int where id = (it ->> 'id')::uuid;
      if found then
        insert into stock_moves (product_id, delta, reason, ref, by_email)
        values ((it ->> 'id')::uuid, (it ->> 'qty')::int, 'cancel', old.id, lower(coalesce(auth.jwt() ->> 'email', '')));
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists orders_cancel_restock on orders;
create trigger orders_cancel_restock after update of status on orders for each row execute function cancel_restock();

-- ---------------------------------------------------------- slot booking
create table if not exists stations (
  id      serial primary key,
  console text not null check (console in ('ps5', 'ps4pro', 'ps2', 'vr')),
  name    text not null,
  active  boolean not null default true,
  sort    int not null default 0
);

create table if not exists rates (
  console text not null check (console in ('ps5', 'ps4pro', 'ps2', 'vr')),
  minutes int  not null,
  players int  not null,
  amount  int  not null,
  bonus   int  not null default 0,   -- free minutes added on top (PS4 Pro)
  primary key (console, minutes, players)
);

create table if not exists bookings (
  id           text primary key,
  created_at   timestamptz not null default now(),
  console      text not null,
  station_id   int  not null references stations(id),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  minutes      int  not null,
  players      int  not null,
  amount       int  not null,
  name         text not null,
  phone        text not null,
  notes        text not null default '',
  status       text not null default 'booked'
               check (status in ('booked', 'checked_in', 'done', 'no_show', 'cancelled')),
  source       text not null default 'web' check (source in ('web', 'walkin', 'phone')),
  constraint bookings_no_overlap exclude using gist
    (int4range(station_id, station_id, '[]') with &&, tstzrange(starts_at, ends_at) with &&)
    where (status in ('booked', 'checked_in'))
);
create index if not exists bookings_day_idx on bookings (starts_at);

-- free stations for every start time on a day, for a session of p_minutes
create or replace function slot_grid(p_console text, p_date date, p_minutes int)
returns table (starts_at timestamptz, free int, total int)
language plpgsql stable security definer set search_path = public as $$
declare
  v_open time := (setting('open_time') #>> '{}')::time;
  v_close time := (setting('close_time') #>> '{}')::time;
  v_step int := coalesce((setting('slot_step'))::int, 30);
  v_play int;
  v_total int;
begin
  select p_minutes + coalesce(max(bonus), 0) into v_play from rates where console = p_console and minutes = p_minutes;
  if v_play is null then return; end if;
  select count(*) into v_total from stations where console = p_console and active;
  return query
  with starts as (
    select ((p_date + v_open) at time zone 'Asia/Kolkata') + make_interval(mins => g * v_step) as s
    from generate_series(0, 200) g
  )
  select st.s, (
           select count(*)::int from stations x
           where x.console = p_console and x.active
             and not exists (select 1 from bookings b
                             where b.station_id = x.id and b.status in ('booked', 'checked_in')
                               and tstzrange(b.starts_at, b.ends_at) && tstzrange(st.s, st.s + make_interval(mins => v_play)))
         ), v_total
  from starts st
  where st.s + make_interval(mins => p_minutes) <= ((p_date + v_close) at time zone 'Asia/Kolkata')
    and st.s > now() + interval '10 minutes'
  order by st.s;
end $$;

-- p = { console, starts_at, minutes, players, name, phone, notes }
create or replace function book_slot(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_console text := p ->> 'console';
  v_start timestamptz := (p ->> 'starts_at')::timestamptz;
  v_min int := (p ->> 'minutes')::int;
  v_players int := (p ->> 'players')::int;
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_rate rates%rowtype;
  v_id text := new_ref('GB');
  v_end timestamptz;
  v_open time := (setting('open_time') #>> '{}')::time;
  v_close time := (setting('close_time') #>> '{}')::time;
  v_local timestamp;
  st record;
begin
  if not coalesce((setting('bookings_open'))::boolean, true) then
    raise exception 'Online booking is paused right now. Please WhatsApp us.';
  end if;
  if length(v_phone) = 12 and v_phone like '91%' then v_phone := substr(v_phone, 3); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if length(trim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Enter your name'; end if;

  select * into v_rate from rates where console = v_console and minutes = v_min and players = v_players;
  if not found then raise exception 'That combination is not on the rate card'; end if;

  v_local := v_start at time zone 'Asia/Kolkata';
  if v_start < now() + interval '10 minutes' then raise exception 'That slot has already started'; end if;
  if v_start > now() + interval '15 days' then raise exception 'You can book up to 14 days ahead'; end if;
  if v_local::time < v_open or v_local + make_interval(mins => v_min) > v_local::date + v_close then
    raise exception 'That time is outside opening hours';
  end if;
  if (select count(*) from bookings where phone = v_phone and status = 'booked' and starts_at > now()) >= 3 then
    raise exception 'You already have 3 upcoming bookings. Call us to book more.';
  end if;

  v_end := v_start + make_interval(mins => v_min + v_rate.bonus);

  for st in select id, name from stations where console = v_console and active order by sort, id loop
    begin
      insert into bookings (id, console, station_id, starts_at, ends_at, minutes, players, amount, name, phone, notes)
      values (v_id, v_console, st.id, v_start, v_end, v_min, v_players, v_rate.amount,
              trim(p ->> 'name'), v_phone, left(coalesce(p ->> 'notes', ''), 300));
      return jsonb_build_object('id', v_id, 'station', st.name, 'starts_at', v_start, 'ends_at', v_end,
                                'amount', v_rate.amount, 'bonus', v_rate.bonus);
    exception when exclusion_violation then
      -- that station is taken, try the next one
    end;
  end loop;
  raise exception 'Sorry, that slot just filled up. Pick another time.';
end $$;

-- customer looks up an order or booking with the phone number used
create or replace function track(p_ref text, p_phone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('kind', 'order', 'id', id, 'status', status, 'total', total,
                               'payment_status', payment_status, 'created_at', created_at)
       from orders where id = upper(trim(p_ref)) and phone = right(regexp_replace(p_phone, '\D', '', 'g'), 10)),
    (select jsonb_build_object('kind', 'booking', 'id', id, 'status', status, 'amount', amount,
                               'starts_at', starts_at, 'console', console)
       from bookings where id = upper(trim(p_ref)) and phone = right(regexp_replace(p_phone, '\D', '', 'g'), 10)));
$$;

-- ------------------------------------------------------------------ RLS
alter table staff       enable row level security;
alter table settings    enable row level security;
alter table categories  enable row level security;
alter table products    enable row level security;
alter table stock_moves enable row level security;
alter table orders      enable row level security;
alter table stations    enable row level security;
alter table rates       enable row level security;
alter table bookings    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['settings','categories','products','stock_moves','orders','stations','rates','bookings'] loop
    execute format('drop policy if exists staff_all on %I', t);
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

drop policy if exists public_read on settings;
create policy public_read on settings for select to anon, authenticated using (true);
drop policy if exists public_read on categories;
create policy public_read on categories for select to anon, authenticated using (active);
drop policy if exists public_read on products;
create policy public_read on products for select to anon, authenticated using (active);
drop policy if exists public_read on rates;
create policy public_read on rates for select to anon, authenticated using (true);

drop policy if exists staff_read on staff;
create policy staff_read on staff for select to authenticated using (is_staff());
drop policy if exists owner_write on staff;
create policy owner_write on staff for all to authenticated using (is_owner()) with check (is_owner());

revoke all on function adjust_stock(uuid, int, text, text) from anon;
grant execute on function place_order(jsonb), book_slot(jsonb), slot_grid(text, date, int),
                          add_utr(text, text, text), track(text, text) to anon, authenticated;

-- -------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "products staff write" on storage.objects;
create policy "products staff write" on storage.objects for insert to authenticated
  with check (bucket_id = 'products' and is_staff());
drop policy if exists "products staff update" on storage.objects;
create policy "products staff update" on storage.objects for update to authenticated
  using (bucket_id = 'products' and is_staff());
drop policy if exists "products staff delete" on storage.objects;
create policy "products staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'products' and is_staff());

-- ----------------------------------------------------------------- seed
insert into stations (console, name, sort)
select * from (values ('ps5', 'PS5 · 1', 1), ('ps5', 'PS5 · 2', 2),
                      ('ps4pro', 'PS4 Pro · 1', 3), ('ps4pro', 'PS4 Pro · 2', 4),
                      ('ps2', 'PS2 · 1', 5), ('vr', 'VR · 1', 6)) s
where not exists (select 1 from stations);

-- PS5 / PS4 Pro rate card (Dec 2026 poster): total for the whole group
insert into rates (console, minutes, players, amount, bonus)
select c, m, pl, amt, case when c = 'ps4pro' then (case m when 60 then 10 when 120 then 15 when 180 then 20 else 0 end) else 0 end
from (values ('ps5'), ('ps4pro')) cs(c)
cross join (values
  (30, 1, 60),  (30, 2, 100), (30, 3, 120), (30, 4, 120),
  (60, 1, 100), (60, 2, 150), (60, 3, 210), (60, 4, 240),
  (120, 1, 200), (120, 2, 300), (120, 3, 420), (120, 4, 480),
  (180, 1, 299), (180, 2, 400), (180, 3, 540), (180, 4, 599)
) r(m, pl, amt)
on conflict do nothing;
-- PS2: ₹69 per controller per hour
insert into rates (console, minutes, players, amount)
select 'ps2', m, pl, 69 * pl * (m / 60)
from (values (60), (120), (180)) a(m) cross join generate_series(1, 4) pl
on conflict do nothing;
-- VR: one headset
insert into rates (console, minutes, players, amount) values
  ('vr', 15, 1, 150), ('vr', 30, 1, 249), ('vr', 45, 1, 349)
on conflict do nothing;

insert into categories (id, name, sort) values
  ('controllers', 'Controllers', 1), ('headsets', 'Headsets', 2),
  ('accessories', 'Accessories', 3), ('snacks', 'Snacks & drinks', 4)
on conflict do nothing;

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
