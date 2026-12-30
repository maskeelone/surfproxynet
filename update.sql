-- Safe to run more than once. Run after wallet.sql and upgrade.sql.
create table if not exists public.visits (
  day date not null, visitor uuid not null, user_id uuid, views integer not null default 1,
  primary key (day, visitor)
);
create table if not exists public.free_socks (
  id bigint generated always as identity primary key,
  value text not null, created_at timestamptz not null default now()
);
alter table public.visits enable row level security;
alter table public.free_socks enable row level security;
grant all on public.visits, public.free_socks to service_role;

create or replace function public.log_visit(p_visitor uuid, p_user uuid) returns void
language sql set search_path = '' as $$
  insert into public.visits (day, visitor, user_id)
  values ((now() at time zone 'Africa/Lagos')::date, p_visitor, p_user)
  on conflict (day, visitor) do update
    set views = public.visits.views + 1, user_id = coalesce(excluded.user_id, public.visits.user_id)
$$;

create or replace function public.traffic()
returns table (day date, visitors bigint, views bigint, signed_in bigint, signups bigint, orders bigint, sales bigint)
language sql stable security definer set search_path = '' as $$
  select d::date,
    (select count(*) from public.visits v where v.day = d::date),
    (select coalesce(sum(v.views),0)::bigint from public.visits v where v.day = d::date),
    (select count(distinct v.user_id) from public.visits v where v.day = d::date),
    (select count(*) from auth.users u where (u.created_at at time zone 'Africa/Lagos')::date = d::date),
    (select count(*) from public.orders o where o.status = 'delivered' and (o.created_at at time zone 'Africa/Lagos')::date = d::date),
    (select coalesce(sum(o.amount),0)::bigint from public.orders o where o.status = 'delivered' and (o.created_at at time zone 'Africa/Lagos')::date = d::date)
  from generate_series((now() at time zone 'Africa/Lagos')::date - 13, (now() at time zone 'Africa/Lagos')::date, interval '1 day') d
  order by 1 desc
$$;
revoke execute on function public.log_visit(uuid,uuid), public.traffic() from public, anon, authenticated;
grant execute on function public.log_visit(uuid,uuid), public.traffic() to service_role;
