import { db, env } from "./core.js";
export async function flw(path, body) {
  const res = await fetch(`https://api.flutterwave.com/v3${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${env("FLW_SECRET_KEY")}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const out = await res.json();
  if (!res.ok || out.status !== "success") throw new Error(out.message || "Payment service error");
  return out.data;
}

// The only place money is credited. Safe to call twice for the same payment.
export async function confirmDeposit(txRef, flwId) {
  const client = db();
  const { data: dep, error } = await client.from("deposits").select("*").eq("tx_ref", txRef).maybeSingle();
  if (error) throw error;
  if (!dep) return "unknown";
  if (dep.status === "successful") return "successful";
  if (!/^\d+$/.test(String(flwId))) return "pending";
  const t = await flw(`/transactions/${flwId}/verify`);
  if (t.status !== "successful" || t.tx_ref !== txRef || t.currency !== "NGN" || Number(t.amount) < dep.amount)
    return "pending";
  const { error: e } = await client.from("deposits")
    .update({ status: "successful", flw_id: String(flwId) }).eq("tx_ref", txRef);
  if (e) throw e;
  return "successful";
}
