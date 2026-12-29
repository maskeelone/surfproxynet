import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const config = fetch("/api/config").then((r) => r.json());
export async function client() {
  const c = await config;
  return createClient(c.url, c.key);
}

export const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");
const FIRST = ["9Proxy", "NovProxy", "Cliproxy", "711Proxy"];
const rank = (b) => (FIRST.indexOf(b) + 1) || 99;

export function shopHtml(items, action) {
  const brands = [...new Set(items.map((p) => p.brand))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return brands.map((b) => `<h2>${esc(b)}</h2><div class="grid">${items.filter((p) => p.brand === b).map((p) => {
    const sale = p.on_sale && p.old_price_ngn > p.price_ngn;
    return `<article class="glass card rise">${sale ? '<span class="badge sale">On sale</span>' : ""}
      ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(b)}">` : `<div class="ph">${esc(b)}</div>`}
      <h3>${esc(p.name)}</h3>
      <p class="price">${p.price_ngn ? naira(p.price_ngn) : "Price soon"} ${sale ? `<s>${naira(p.old_price_ngn)}</s>` : ""}</p>
      <p>${p.stock > 0 ? p.stock + " in stock" : "Out of stock"}</p>
      ${action(p)}</article>`;
  }).join("")}</div>`).join("") || "<p>No products yet.</p>";
}
export async function products() {
  const res = await fetch("/api/products");
  if (!res.ok) throw new Error("Products couldn't load. Refresh to try again.");
  return res.json();
}
