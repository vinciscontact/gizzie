# Gizze · backend setup (one time, ~10 minutes)

The site runs without a database: rates and the booking form work, and bookings
go to WhatsApp. These steps switch on live slots, the store and the Arena.

## 1. Free Supabase project
Supabase dashboard → avatar → **New organization** → name "Gizze", plan **Free**.
Then **New project** in that org, region **Mumbai (ap-south-1)**.

## 2. Database
SQL Editor → paste all of `sql/schema.sql` → Run. It creates every table, the
row policies, the `products` image bucket, 6 stations, the Dec 2026 rate card
and 4 categories. Safe to run again.

## 3. Owner login
SQL Editor:
```sql
insert into staff (email, name, role) values ('owner@example.com', 'Owner', 'owner');
```
Then open `/arena/`, tap **First time? Set a password**, and confirm the email.
(Or Authentication → Users → Add user, with **Auto Confirm User** ticked.)

Authentication → URL Configuration → Site URL = the live site address, so the
confirmation and reset links come back to it.

## 4. Connect the site
Project Settings → API → copy the **Project URL** and the **publishable** key
into `js/config.js` (`SUPA_URL`, `SUPA_KEY`). Never paste the service_role key.

## 5. In the Arena → Settings
- Opening hours (default 10 AM – 11 PM)
- Stations: rename / add / switch off (default 2 PS5, 2 PS4 Pro, 1 PS2, 1 VR)
- UPI ID, so UPI orders show a QR code
- Delivery fee
- Add staff emails

## What staff can do in the Arena
Dashboard · bookings by day with a station timeline, walk-ins, check-in / done /
no-show · orders with status, paid flag, notes · products with photos ·
categories · inventory with add / remove and a full history · settings.

## Rules the database enforces (not just the browser)
- Prices and stock are read from the tables at checkout; the browser's numbers are ignored.
- A station can't be double booked (exclusion constraint).
- Bookings only inside opening hours, up to 14 days ahead, max 3 upcoming per phone.
- Cancelling an order puts its stock back.
- The public can never read orders, bookings or phone numbers.
