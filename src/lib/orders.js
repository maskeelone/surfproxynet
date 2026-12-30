import { db, env } from "./core.js";
const API = "https://proxyvendor.com/api";
const headers = () => ({ Authorization: `Bearer ${env("PROXYVENDOR_TOKEN")}`, Accept: "application/json" });

export function codesFrom(data) {
  const items = data?.items || data?.order?.items || [];
  return items.map((i) => typeof i === "string" ? i : Object.values(i || {}).filter((v) => typeof v === "string").join(" | "))
    .filter(Boolean);
}
// Only a "processing" order can change, so nothing is delivered or refunded twice
const settle = async (ref, fields) => {
  const { error } = await db().from("orders").update(fields).eq("ref", ref).eq("status", "processing");
  if (error) throw error;
};

export async function sendToProvider(order) {
  try {
    const res = await fetch(`${API}/purchase`, {
      method: "POST", headers: headers(),
      body: new URLSearchParams({ product_id: order.product_id, qty: 1, reference: order.ref }),
      signal: AbortSignal.timeout(20000),
    });
    const out = await res.json().catch(() => null);
    if (res.ok && out?.status === "success") {
      const items = codesFrom(out.data);
      if (items.length) { await settle(order.ref, { status: "delivered", items }); return "delivered"; }
    } else if ([401, 403, 422, 429].includes(res.status) || (res.status < 500 && out?.status === "error")) {
      console.error("Provider rejected", order.ref, res.status, out?.remark);
      await settle(order.ref, { status: "refunded" });
      return "refunded";
    }
  } catch (e) { console.error("Purchase unclear", order.ref, e); }
  return "processing"; // outcome unknown: check later, never guess
}

export async function recheck(order) {
  try {
    const res = await fetch(`${API}/orders/reference/${encodeURIComponent(order.ref)}`,
      { headers: headers(), signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const items = codesFrom((await res.json()).data);
      if (items.length) await settle(order.ref, { status: "delivered", items });
    } else if (res.status === 404 && Date.now() - new Date(order.created_at) > 10 * 60000) {
      await settle(order.ref, { status: "refunded" }); // provider never received it
    }
  } catch (e) { console.error("Recheck failed", order.ref, e); }
}
