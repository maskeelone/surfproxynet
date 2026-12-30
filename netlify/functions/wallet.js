import { db, json, isAdmin } from "../lib/core.js";
import { sendToProvider, recheck } from "../lib/orders.js";

const ERRORS = { NO_FUNDS: "Not enough balance. Add funds first.", OUT_OF_STOCK: "That item just sold out.",
  PRICE_CHANGED: "The price changed. Refresh and try again.", NOT_AVAILABLE: "That item isn't available right now." };
import { flw, confirmDeposit } from "../lib/flw.js";

export default async (req) => {
  const token = (req.headers.get("authorization") || "").replace("Bearer ", "");
  const client = db();
  const { data: auth } = token ? await client.auth.getUser(token) : { data: {} };
  const user = auth?.user;
  if (!user) return json({ error: "Please sign in" }, 401);
  try {
    const min = (await isAdmin(req)) ? 100 : 500;
    if (req.method === "GET") {
      const pending = await client.from("orders").select("*").eq("user_id", user.id).eq("status", "processing").limit(3);
      for (const o of pending.data || []) await recheck(o);
      const [bal, hist, orders] = await Promise.all([
        client.rpc("wallet_balance", { uid: user.id }),
        client.from("deposits").select("tx_ref,amount,status,created_at")
          .eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
        client.from("orders").select("ref,title,amount,status,items,created_at")
          .eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
      ]);
      const free = await client.from("free_socks").select("id,value,created_at").order("id", { ascending: false }).limit(100);
      const failed = bal.error || hist.error || orders.error;
      if (failed) throw failed;
      return json({ balance: Number(bal.data), min, deposits: hist.data, orders: orders.data, free: free.data || [] });
    }
    const b = await req.json();
    if (b.action === "deposit") {
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < min || amount > 500000)
        return json({ error: `Enter ₦${min} to ₦500,000` }, 400);
      const tx_ref = `spn-${crypto.randomUUID()}`;
      const { error } = await client.from("deposits").insert({ tx_ref, user_id: user.id, amount });
      if (error) throw error;
      const data = await flw("/payments", {
        tx_ref, amount, currency: "NGN",
        redirect_url: `${new URL(req.url).origin}/dashboard.html`,
        customer: { email: user.email },
        customizations: { title: "SurfProxyNet wallet" },
      });
      return json({ link: data.link });
    }
    if (b.action === "verify") {
      const { data: own } = await client.from("deposits").select("tx_ref")
        .eq("tx_ref", String(b.tx_ref)).eq("user_id", user.id).maybeSingle();
      if (!own) return json({ error: "Deposit not found" }, 404);
      return json({ status: await confirmDeposit(own.tx_ref, b.transaction_id) });
    }
    if (b.action === "buy") {
      if (!/^[0-9a-f-]{36}$/.test(String(b.request))) return json({ error: "Refresh and try again" }, 400);
      const ref = `spn-${b.request}`;
      const before = await client.from("orders").select("status").eq("ref", ref).maybeSingle();
      if (before.data) return json({ status: before.data.status });
      const { data, error } = await client.rpc("place_order",
        { p_user: user.id, p_product: Number(b.product_id), p_ref: ref, p_price: Number(b.price) });
      if (error) {
        const known = Object.keys(ERRORS).find((k) => error.message.includes(k));
        if (known) return json({ error: ERRORS[known] }, 400);
        throw error;
      }
      return json({ status: data.status === "processing" ? await sendToProvider(data) : data.status });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
};
export const config = { path: "/api/wallet" };
