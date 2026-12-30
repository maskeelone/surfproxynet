import { db, json } from "../lib/core.js";
export default async (req) => {
  if (req.method !== "POST") return json({}, 405);
  const { v } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(String(v))) return json({}, 400);
  const client = db();
  const token = (req.headers.get("authorization") || "").replace("Bearer ", "");
  const user = token ? (await client.auth.getUser(token)).data?.user : null;
  const { error } = await client.rpc("log_visit", { p_visitor: v, p_user: user?.id ?? null });
  if (error) console.error(error);
  return json({ ok: !error });
};
export const config = { path: "/api/visit" };
