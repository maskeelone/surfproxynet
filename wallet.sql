create table public.deposits (
  tx_ref text primary key,
  user_id uuid not null references auth.users(id),
  amount integer not null check (amount > 0),
  status text not null default 'pending',
  flw_id text,
  created_at timestamptz not null default now()
);
alter table public.deposits enable row level security;  -- server access only
grant all on public.deposits to service_role;

create function public.wallet_balance(uid uuid) returns bigint
language sql stable set search_path = '' as
$$ select coalesce(sum(amount),0) from public.deposits where user_id = uid and status = 'successful' $$;
revoke execute on function public.wallet_balance(uuid) from public, anon, authenticated;
grant execute on function public.wallet_balance(uuid) to service_role;
