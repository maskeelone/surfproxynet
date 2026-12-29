import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const config = fetch("/api/config").then((r) => r.json());
export async function client() {
  const c = await config;
  return createClient(c.url, c.key);
}
