import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const config = fetch("/api/config").then((r) => r.json());
export async function client() {
  const c = await config;
  const sb = createClient(c.url, c.key);
  countVisit(sb);
  return sb;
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
export function socksTable(rows, button) {
  const badge = (o) => o === true ? '<b class="state on">Online</b>' : o === false ? '<b class="state off">Offline</b>' : '<b class="state">Not checked</b>';
  return `<div class="glass socks"><div class="sr head"><span>Country</span><span>State</span><span>City</span><span>Status</span></div>${rows.map((f) => `
    <div class="sr"><span>${esc(f.country || "-")}</span><span>${esc(f.state || "-")}</span><span>${esc(f.city || "-")}</span>${badge(f.online)}</div>
    <div class="code"><code>${esc(f.value)}</code>${button(f)}</div>`).join("")}</div>`;
}
export async function products() {
  const res = await fetch("/api/products");
  if (!res.ok) throw new Error("Products couldn't load. Refresh to try again.");
  return res.json();
}

// A reset link that lands on the wrong page still opens the new-password form
if (location.hash.includes("type=recovery") && !location.pathname.startsWith("/login"))
  location.replace("/login.html" + location.hash);
// Expired or already-used email links arrive with an error in the address
if (location.hash.includes("error_code=") && !location.pathname.startsWith("/login"))
  location.replace("/login.html" + location.hash);

let counted = false;
async function countVisit(sb) {
  if (counted || location.pathname.startsWith("/admin")) return;
  counted = true;
  try {
    let v = localStorage.getItem("spn-visitor");
    if (!v) localStorage.setItem("spn-visitor", (v = crypto.randomUUID()));
    const token = (await sb.auth.getSession()).data.session?.access_token;
    await fetch("/api/visit", { method: "POST", body: JSON.stringify({ v }),
      headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {} // counting must never break the page
}

if (!location.pathname.startsWith("/admin")) {
  document.head.insertAdjacentHTML("beforeend", '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">');
  document.body.insertAdjacentHTML("beforeend", `<div class="side">${[
    ["https://wa.me/2349031251624", "Support", "whatsapp", "#25d366"],
    ["https://t.me/surfproxynet", "Telegram", "telegram", "#229ed9"],
    ["https://whatsapp.com/channel/0029Vb9bzHH2P59hzNhjX00r", "Channel", "whatsapp", "#128c7e"],
  ].map(([url, label, icon, color]) => `<a href="${url}" target="_blank" rel="noopener"><i class="fa-brands fa-${icon}" style="background:${color}" aria-hidden="true"></i><span>${label}</span></a>`).join("")}</div>`);
}
