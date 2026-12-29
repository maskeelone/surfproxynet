import { db, env, json } from "../lib/core.js";
export default async (req) => {
  if (new URL(req.url).pathname === "/api/config")
    return json({ url: env("SUPABASE_URL"), key: env("SUPABASE_PUBLISHABLE_KEY"), turnstile: env("TURNSTILE_SITE_KEY") || "", google: env("GOOGLE_CLIENT_ID") || "" });
  const { data, error } = await db().from("products")
    .select("id,brand,name,price_ngn,old_price_ngn,on_sale,provider_stock,manual_stock,image_url")
    .eq("visible", true).order("brand").order("price_ngn").order("id");
  if (error) return json({ error: "Could not load products" }, 500);
  return json(data.map(({ provider_stock, manual_stock, ...p }) => ({ ...p, stock: manual_stock ?? provider_stock })));
};
export const config = { path: ["/api/config", "/api/products"] };
