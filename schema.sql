create table public.products (
  id bigint primary key,              -- ProxyVendor product id
  brand text not null,
  name text not null,
  provider_name text,                 -- name returned by the API
  cost_usd numeric,
  price_ngn integer,                  -- set by you only, never synced
  provider_stock integer not null default 0,
  manual_stock integer,               -- blank = use synced stock
  image_url text,
  visible boolean not null default true,
  synced_at timestamptz
);
alter table public.products enable row level security;  -- server access only
grant all on public.products to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('products','products',true,2097152,array['image/png','image/jpeg','image/webp']);

-- Starting data from the shop page. Run Sync and check names match.
insert into public.products (id,brand,name,cost_usd,price_ngn,provider_stock) values
(5,'9Proxy','10 IPs',0.80,2600,108),
(6,'9Proxy','25 IPs',2.00,4700,20),
(7,'9Proxy','50 IPs',3.99,8500,10),
(8,'9Proxy','100 IPs',6.10,15000,8),
(10,'NovProxy','10 IPs',0.90,null,30),
(11,'NovProxy','25 IPs',2.00,null,9),
(1,'Cliproxy','10 IPs',1.05,null,16),
(2,'Cliproxy','30 IPs',2.60,null,38),
(3,'Cliproxy','50 IPs',4.01,null,17),
(13,'711Proxy','5 IPs',0.50,null,49),
(14,'711Proxy','10 IPs',0.95,null,105),
(22,'711Proxy','25 IPs',2.00,null,13),
(23,'711Proxy','50 IPs',4.00,null,19);
