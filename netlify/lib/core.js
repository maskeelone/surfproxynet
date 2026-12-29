import { createClient } from "@supabase/supabase-js";
export const env = (k) => process.env[k];
export const db = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } });
export const json = (data, status = 200) => Response.json(data, { status });

export async function isAdmin(req) {
  const token = (req.headers.get("authorization") || "").replace("Bearer ", "");
  if (!token) return false;
  const { data } = await db().auth.getUser(token);
  const u = data?.user;
  return !!u && !!u.email_confirmed_at &&
    u.email.toLowerCase() === (env("ADMIN_EMAIL") || "").toLowerCase();
}

const BRANDS = { "9proxy": "9Proxy", novproxy: "NovProxy", cliproxy: "Cliproxy", "711proxy": "711Proxy" };

export async function syncStock() {
  const list = [];
  let url = "https://proxyvendor.com/api/products";
  for (let page = 0; url && page < 10; page++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${env("PROXYVENDOR_TOKEN")}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Provider returned ${res.status}`);
    const { data } = await res.json();
    const box = data?.products ?? data;
    const rows = Array.isArray(box) ? box : box?.data;
    if (!Array.isArray(rows)) throw new Error("Unexpected product list format");
    list.push(...rows);
    const next = box?.next_page_url || data?.next_page_url;
    url = next && next.startsWith("https://proxyvendor.com/") ? next : null;
  }

  const client = db();
  const { data: existing, error } = await client.from("products").select("id");
  if (error) throw error;
  const known = new Set(existing.map((r) => r.id));
  let updated = 0;

  for (const p of list) {
    const key = Object.keys(BRANDS).find((b) => String(p.name).toLowerCase().replace(/\s/g, "").includes(b));
    if (!key || /\d\s*GB/i.test(p.name) || p.in_stock == null) continue;
    const fields = {
      provider_name: p.name, cost_usd: p.price,
      provider_stock: Number(p.in_stock), synced_at: new Date().toISOString(),
    };
    const q = known.has(p.id)
      ? client.from("products").update(fields).eq("id", p.id)
      // new products stay hidden until you review them
      : client.from("products").insert({ id: p.id, brand: BRANDS[key], name: p.name.split("|")[0].slice(0, 60), visible: false, ...fields });
    const { error: e } = await q;
    if (e) throw e;
    updated++;
  }
  if (!updated) throw new Error("No matching products came back");
  return updated;
}
