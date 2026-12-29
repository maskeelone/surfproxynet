import { db, json, isAdmin, syncStock } from "../lib/core.js";
const whole = (v) => v === "" || v == null ? null : Math.max(0, Math.round(Number(v)));

export default async (req) => {
  if (!(await isAdmin(req))) return json({ error: "Admins only" }, 403);
  const client = db();
  try {
    if (req.method === "GET") {
      const { data, error } = await client.from("products").select("*").order("brand").order("id");
      if (error) throw error;
      return json(data);
    }
    const b = await req.json();
    if (b.action === "sync") return json({ updated: await syncStock() });
    if (b.action === "save") {
      const { error } = await client.from("products").update({
        name: String(b.name).slice(0, 60), price_ngn: whole(b.price_ngn),
        manual_stock: whole(b.manual_stock), visible: !!b.visible,
      }).eq("id", b.id);
      if (error) throw error;
      return json({ ok: true });
    }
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
