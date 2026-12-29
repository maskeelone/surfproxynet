import { db, json } from "../lib/core.js";
import { flw, confirmDeposit } from "../lib/flw.js";

export default async (req) => {
  const token = (req.headers.get("authorization") || "").replace("Bearer ", "");
  const client = db();
  const { data: auth } = token ? await client.auth.getUser(token) : { data: {} };
  const user = auth?.user;
  if (!user) return json({ error: "Please sign in" }, 401);
  try {
    if (req.method === "GET") {
      const [bal, hist] = await Promise.all([
        client.rpc("wallet_balance", { uid: user.id }),
        client.from("deposits").select("tx_ref,amount,status,created_at")
          .eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      ]);
      if (bal.error || hist.error) throw bal.error || hist.error;
      return json({ balance: Number(bal.data), deposits: hist.data });
    }
    const b = await req.json();
    if (b.action === "deposit") {
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < 500 || amount > 500000)
        return json({ error: "Enter ₦500 to ₦500,000" }, 400);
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
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
};
export const config = { path: "/api/wallet" };
