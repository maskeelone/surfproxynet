import { db, json, isAdmin, syncStock } from "../lib/core.js";
import { installEmails } from "../lib/emails.js";
import { checkBatch } from "../lib/socks.js";
const whole = (v) => v === "" || v == null ? null : Math.max(0, Math.round(Number(v)));

export default async (req) => {
  if (!(await isAdmin(req))) return json({ error: "Admins only" }, 403);
  const client = db();
  try {
    if (req.method === "GET") {
      const [products, orders] = await Promise.all([
        client.from("products").select("*").order("brand").order("id"),
        client.from("orders").select("*").order("created_at", { ascending: false }).limit(50),
      ]);
      if (products.error || orders.error) throw products.error || orders.error;
      const [traffic, users, free] = await Promise.all([
        client.rpc("traffic"),
        client.auth.admin.listUsers({ page: 1, perPage: 1 }),
        client.from("free_socks").select("*").order("id", { ascending: false }).limit(200),
      ]);
      return json({ products: products.data, orders: orders.data, traffic: traffic.data || [],
        users: users.data?.total ?? null, free: free.data || [] });
    }
    const b = await req.json();
    if (b.action === "sync") return json({ updated: await syncStock() });
    if (b.action === "save") {
      const { error } = await client.from("products").update({
        name: String(b.name).slice(0, 60), price_ngn: whole(b.price_ngn),
        visible: !!b.visible, on_sale: !!b.on_sale, old_price_ngn: whole(b.old_price_ngn),
        ...(b.manual_stock === undefined ? {} : { manual_stock: whole(b.manual_stock) }),
      }).eq("id", b.id);
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "add") {
      const brand = String(b.brand || "").trim().slice(0, 40), name = String(b.name || "").trim().slice(0, 60);
      const price = whole(b.price_ngn);
      if (!brand || !name || !price) return json({ error: "Category, name and price are needed" }, 400);
      const { error } = await client.rpc("add_own_product", { p_brand: brand, p_name: name, p_price: price });
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "codes") {
      const codes = String(b.codes || "").split("\n").map((c) => c.trim()).filter(Boolean);
      if (!codes.length) return json({ error: "Paste at least one code" }, 400);
      const { data, error } = await client.rpc("add_codes", { p_id: Number(b.id), p_codes: codes });
      if (error) throw error;
      return json({ unused: data });
    }
    if (b.action === "refund") {
      const { error } = await client.from("orders").update({ status: "refunded" })
        .eq("ref", String(b.ref)).eq("status", "processing");
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "free-add") {
      const rows = String(b.lines || "").split("\n").map((l) => {
        const [value, country, state, city] = l.split("|").map((x) => x.trim().slice(0, 300));
        return value && { value, country, state, city };
      }).filter(Boolean).slice(0, 200);
      if (!rows.length) return json({ error: "Paste at least one line" }, 400);
      const { error } = await client.from("free_socks").insert(rows);
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "free-check") return json(await checkBatch());
    if (b.action === "free-delete") {
      const { error } = await client.from("free_socks").delete().eq("id", Number(b.id));
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "emails") { await installEmails(); return json({ ok: true }); }
    if (b.action === "upload") {
      const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[b.type];
      if (!ext) return json({ error: "Use a PNG, JPG or WebP image" }, 400);
      const path = `${Number(b.id)}-${Date.now()}.${ext}`;
      const { data, error } = await client.storage.from("products").createSignedUploadUrl(path);
      if (error) throw error;
      return json({ path, token: data.token });
    }
    if (b.action === "image") {
      const { data } = client.storage.from("products").getPublicUrl(String(b.path));
      const { error } = await client.from("products").update({ image_url: data.publicUrl }).eq("id", b.id);
      if (error) throw error;
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e.message || "Request failed" }, 500);
  }
};
export const config = { path: "/api/admin" };
