import { env, json } from "../lib/core.js";
import { confirmDeposit } from "../lib/flw.js";
export default async (req) => {
  const hash = env("FLW_SECRET_HASH");
  if (!hash || req.headers.get("verif-hash") !== hash) return json({ error: "Forbidden" }, 401);
  try {
    const body = await req.json();
    const d = body.data || body;
    const ref = d.tx_ref || d.txRef;
    if (ref) await confirmDeposit(ref, d.id);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Retry" }, 500);
  }
};
export const config = { path: "/api/flw-webhook" };
