import { $, esc, client } from "./common.js";
const sb = await client();
let items = [];

async function api(body) {
  const { data } = await sb.auth.getSession();
  const res = await fetch("/api/admin", {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${data.session?.access_token || ""}` },
    body: body && JSON.stringify(body),
  });
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}
const say = (t) => ($("#msg").textContent = t);
const profit = (p) => p.price_ngn && p.cost_usd
  ? `Profit before fees: ₦${Math.round(p.price_ngn - p.cost_usd * $("#rate").value).toLocaleString()}` : "No price or cost yet";

function draw() {
  $("#list").innerHTML = items.map((p) => `<form class="glass card" data-id="${p.id}">
    <h3>${esc(p.brand)} (#${p.id})</h3><p>${esc(p.provider_name || "Not synced yet")}<br>Cost $${p.cost_usd ?? "?"}<br>${profit(p)}</p>
    <label>Name<input name="name" value="${esc(p.name)}" required></label>
    <label>Price (₦)<input name="price_ngn" type="number" min="0" value="${p.price_ngn ?? ""}"></label>
    <label>Manual stock (synced: ${p.provider_stock})<input name="manual_stock" type="number" min="0" value="${p.manual_stock ?? ""}"></label>
    <label>Picture, up to 2 MB<input name="pic" type="file" accept="image/png,image/jpeg,image/webp"></label>
    <label><input name="visible" type="checkbox" ${p.visible ? "checked" : ""}> Show on site</label>
    <div class="row"><button>Save</button></div></form>`).join("");
}
async function load() { items = await api(); draw(); }

$("#list").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, id = Number(f.dataset.id), v = (n) => f.elements.namedItem(n);
  try {
    say("Saving…");
    await api({ action: "save", id, name: v("name").value, price_ngn: v("price_ngn").value,
      manual_stock: v("manual_stock").value, visible: v("visible").checked });
    const file = v("pic").files[0];
    if (file) {
      const up = await api({ action: "upload", id, type: file.type });
      const { error } = await sb.storage.from("products").uploadToSignedUrl(up.path, up.token, file);
      if (error) throw error;
      await api({ action: "image", id, path: up.path });
    }
    await load(); say("Saved");
  } catch (err) { say(err.message); }
};
$("#sync").onclick = async () => {
  try { say("Syncing…"); const r = await api({ action: "sync" }); await load(); say(`Synced ${r.updated} products`); }
  catch (err) { say(`Sync failed: ${err.message}. You can type stock in manually.`); }
};
$("#rate").onchange = draw;
load().catch((err) => say(err.message));
