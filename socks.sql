-- Safe to run more than once
create table if not exists public.free_socks (
  id bigint generated always as identity primary key,
  value text not null, created_at timestamptz not null default now()
);
alter table public.free_socks
  add column if not exists country text, add column if not exists state text,
  add column if not exists city text, add column if not exists online boolean,
  add column if not exists checked_at timestamptz;
alter table public.free_socks enable row level security;
grant all on public.free_socks to service_role;
