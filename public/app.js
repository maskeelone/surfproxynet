import { $, esc, client } from "./common.js";
async function load() {
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw 0;
    const items = await res.json();
    const brands = [...new Set(items.map((p) => p.brand))];
    $("#shop").innerHTML = brands.map((b) => `<h2>${esc(b)}</h2><div class="grid">${items.filter((p) => p.brand === b).map((p) => `
      <article class="glass card rise">${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(b)}">` : `<div class="ph">${esc(b)}</div>`}
      <h3>${esc(p.name)}</h3>
      <p class="price">${p.price_ngn ? "₦" + p.price_ngn.toLocaleString("en-NG") : "Price soon"}</p>
      <p>${p.stock > 0 ? p.stock + " in stock" : "Out of stock"}</p>
      <button disabled>Buying opens soon</button></article>`).join("")}</div>`).join("") || "<p>No products yet.</p>";
  } catch { $("#shop").innerHTML = "<p>Products couldn't load. Refresh to try again.</p>"; }
}

load();
client().then(async (sb) => {
  const { data } = await sb.auth.getSession();
  if (!data.session) return;
  $("#in").textContent = "Dashboard";
  $("#in").href = "/dashboard.html";
  $("#up").hidden = true;
});
