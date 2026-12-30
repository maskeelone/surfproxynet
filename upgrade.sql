-- Run once, after wallet.sql
alter table public.products
  add column source text not null default 'provider',
  add column on_sale boolean not null default false,
  add column old_price_ngn integer;

create sequence public.own_product_id start 1000000;

create table public.orders (
  ref text primary key,
  user_id uuid not null references auth.users(id),
  product_id bigint not null references public.products(id),
  title text not null,
  amount integer not null check (amount > 0),
  status text not null default 'processing',   -- processing | delivered | refunded
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create table public.product_codes (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id),
  code text not null,
  order_ref text
);
alter table public.orders enable row level security;
alter table public.product_codes enable row level security;
grant all on public.orders, public.product_codes to service_role;
grant usage on sequence public.own_product_id to service_role;

create or replace function public.wallet_balance(uid uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce((select sum(amount) from public.deposits where user_id = uid and status = 'successful'),0)
       - coalesce((select sum(amount) from public.orders where user_id = uid and status <> 'refunded'),0)
$$;

create function public.add_own_product(p_brand text, p_name text, p_price integer) returns bigint
language sql set search_path = '' as $$
  insert into public.products (id, brand, name, price_ngn, source, visible)
  values (nextval('public.own_product_id'), p_brand, p_name, p_price, 'own', true)
  returning id
$$;

create function public.add_codes(p_id bigint, p_codes text[]) returns integer
language plpgsql set search_path = '' as $$
declare n integer;
begin
  perform 1 from public.products where id = p_id and source = 'own' for update;
  if not found then raise exception 'NOT_AVAILABLE'; end if;
  insert into public.product_codes (product_id, code) select p_id, unnest(p_codes);
  select count(*) into n from public.product_codes where product_id = p_id and order_ref is null;
  update public.products set provider_stock = n where id = p_id;
  return n;
end $$;

-- Takes the money and reserves the item in one step, so a wallet can't be spent twice
create function public.place_order(p_user uuid, p_product bigint, p_ref text, p_price integer)
returns public.orders language plpgsql set search_path = '' as $$
declare p public.products; o public.orders; c_id bigint; c_code text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select * into o from public.orders where ref = p_ref and user_id = p_user;
  if found then return o; end if;
  select * into p from public.products where id = p_product and visible for update;
  if not found or p.price_ngn is null or p.price_ngn <= 0 then raise exception 'NOT_AVAILABLE'; end if;
  if p.price_ngn <> p_price then raise exception 'PRICE_CHANGED'; end if;
  if coalesce(p.manual_stock, p.provider_stock) < 1 then raise exception 'OUT_OF_STOCK'; end if;
  if public.wallet_balance(p_user) < p.price_ngn then raise exception 'NO_FUNDS'; end if;

  insert into public.orders (ref, user_id, product_id, title, amount)
  values (p_ref, p_user, p.id, p.brand || ' ' || p.name, p.price_ngn) returning * into o;

  if p.source = 'own' then
    select id, code into c_id, c_code from public.product_codes
      where product_id = p.id and order_ref is null order by id limit 1 for update;
    if not found then raise exception 'OUT_OF_STOCK'; end if;
    update public.product_codes set order_ref = p_ref where id = c_id;
    update public.orders set status = 'delivered', items = jsonb_build_array(c_code)
      where ref = p_ref returning * into o;
  elsif p.provider_name is null then
    raise exception 'NOT_AVAILABLE';  -- never synced, so the provider id is unconfirmed
  end if;

  update public.products set provider_stock = greatest(provider_stock - 1, 0),
    manual_stock = case when manual_stock is null then null else greatest(manual_stock - 1, 0) end
    where id = p.id;
  return o;
end $$;

revoke execute on function public.add_own_product(text,text,integer), public.add_codes(bigint,text[]),
  public.place_order(uuid,bigint,text,integer) from public, anon, authenticated;
grant execute on function public.add_own_product(text,text,integer), public.add_codes(bigint,text[]),
  public.place_order(uuid,bigint,text,integer) to service_role;
