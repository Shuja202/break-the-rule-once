-- Break the rule once: database setup
-- Run this whole file once in Supabase: SQL Editor > New query > paste > Run.
-- Before running, change the admin email at the bottom to the email you log in with.

-- 1. Orders --------------------------------------------------------------

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),

  payer_name text not null check (char_length(payer_name) between 1 and 80),
  payer_whatsapp text not null check (char_length(payer_whatsapp) between 7 and 20),

  celebrant_name text not null check (char_length(celebrant_name) between 1 and 80),
  celebrant_relation text not null
    check (celebrant_relation in ('me', 'my_child', 'another_parent', 'someone_else')),
  birthday_day smallint not null check (birthday_day between 1 and 31),
  birthday_month smallint not null check (birthday_month between 1 and 12),
  message_note text check (char_length(message_note) <= 500), -- older orders only
  compliment text check (char_length(compliment) <= 300),     -- latte and behind the scenes
  quiet_help text check (char_length(quiet_help) <= 500),     -- behind the scenes

  tier text not null check (tier in ('chai', 'latte', 'behind_the_scenes')),
  amount_pkr integer not null check (amount_pkr > 0),
  payment_method text not null check (payment_method in ('easypaisa', 'jazzcash', 'nayapay')),
  transaction_id text check (char_length(transaction_id) <= 40),
  screenshot_path text not null,

  status text not null default 'pending'
    check (status in ('pending', 'verified', 'announced', 'rejected')),
  admin_note text
);

-- If you created the table before these two questions existed, this adds them.
alter table public.orders add column if not exists compliment text check (char_length(compliment) <= 300);
alter table public.orders add column if not exists quiet_help text check (char_length(quiet_help) <= 500);
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('easypaisa', 'jazzcash', 'nayapay'));

alter table public.orders enable row level security;

-- 2. Who counts as an admin ---------------------------------------------

create table if not exists public.admins (
  email text primary key
);

-- No policies on this table, so nobody can read it from the website.
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

-- 3. Rules for the orders table -----------------------------------------

drop policy if exists "Visitors can place an order" on public.orders;
create policy "Visitors can place an order"
  on public.orders for insert
  to anon, authenticated
  with check (status = 'pending' and admin_note is null);

drop policy if exists "Admins can read orders" on public.orders;
create policy "Admins can read orders"
  on public.orders for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
  on public.orders for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Newer Supabase projects don't let the website use tables made in SQL until
-- access is granted. The policies above still decide which rows anyone can touch:
-- visitors can only add an order, and only admins can read or update them.
grant insert on public.orders to anon, authenticated;
grant select, update on public.orders to authenticated;

-- 4. Private bucket for payment screenshots ------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-screenshots',
  'payment-screenshots',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

drop policy if exists "Visitors can upload a payment screenshot" on storage.objects;
create policy "Visitors can upload a payment screenshot"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'payment-screenshots');

drop policy if exists "Admins can view payment screenshots" on storage.objects;
create policy "Admins can view payment screenshots"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'payment-screenshots' and public.is_admin());

-- 5. Your admin email ----------------------------------------------------
-- Replace the address below with the one you will log in with, then run.
-- (Keep your real email out of the GitHub copy of this file.)

insert into public.admins (email)
values ('shuja@thestemeducators.com')
on conflict (email) do nothing;
