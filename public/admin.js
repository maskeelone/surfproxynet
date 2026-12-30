import { $, esc, client, naira, socksTable } from "./common.js";
const sb = await client();
let items = [], orders = [], traffic = [], users = null, free = [];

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
const stock = (p) => p.manual_stock ?? p.provider_stock;
const profit = (p) => p.price_ngn && p.cost_usd ? `Profit before fees: ${naira(Math.round(p.price_ngn - p.cost_usd * $("#rate").value))}` : "";

function draw() {
  const sold = orders.filter((o) => o.status === "delivered");
  $("#stats").innerHTML = [["Products", items.length], ["On sale", items.filter((p) => p.on_sale).length],
    ["Recent sales", sold.length], ["Sales value", naira(sold.reduce((t, o) => t + o.amount, 0))]]
    .map(([k, v]) => `<div class="glass"><span>${k}</span><b>${v}</b></div>`).join("");
  const today = traffic[0];
  $("#traffic").innerHTML = !today ? "<p>Run update.sql to start counting.</p>" : `
    <div class="stats">${[["Visitors today", today.visitors], ["Page views today", today.views], ["Signed-in users today", today.signed_in],
      ["New sign-ups today", today.signups], ["All accounts", users ?? "?"], ["Sales today", naira(today.sales)]]
      .map(([k, v]) => `<div class="glass"><span>${k}</span><b>${v}</b></div>`).join("")}</div>
    <h3>Last 14 days</h3>` + traffic.map((d) => `<div class="day"><div class="line"><b>${new Date(d.day).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}</b>
      <span>${d.visitors} visitors · ${d.signups} sign-ups · ${d.orders} sales</span></div>
      <i style="width:${(100 * d.visitors) / Math.max(1, ...traffic.map((x) => x.visitors))}%"></i></div>`).join("");
  $("#freelist").innerHTML = free.length
    ? socksTable(free, (f) => `<button class="quiet" data-free="${f.id}">Delete</button>`) : "<p>None added yet.</p>";
  $("#brands").innerHTML = [...new Set(items.map((p) => p.brand))].map((b) => `<option value="${esc(b)}">`).join("");
  const term = $("#find").value.toLowerCase();
  $("#list").innerHTML = items.filter((p) => `${p.brand} ${p.name}`.toLowerCase().includes(term)).map((p) => `
    <details class="glass item" data-id="${p.id}"><summary>
      ${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : '<img src="/mark.svg" alt="">'}
      <span><b>${esc(p.brand)} ${esc(p.name)}</b><small>${p.price_ngn ? naira(p.price_ngn) : "No price"} · ${stock(p)} in stock${p.on_sale ? " · On sale" : ""}${p.visible ? "" : " · Hidden"}</small></span>
      <span class="btn quiet">Edit</span></summary>
    <form><p>${p.source === "own" ? "Your own product" : esc(p.provider_name || "Not synced yet, so it can't be bought")}<br>${profit(p)}</p>
      <label>Name<input name="name" value="${esc(p.name)}" required></label>
      <label>Price (₦)<input name="price_ngn" type="number" min="1" value="${p.price_ngn ?? ""}"></label>
      <label class="check"><input name="on_sale" type="checkbox" ${p.on_sale ? "checked" : ""}> Mark as On sale</label>
      <label>Old price, crossed out (₦)<input name="old_price_ngn" type="number" min="0" value="${p.old_price_ngn ?? ""}"></label>
      ${p.source === "own" ? `<label>Add codes, one per line<textarea name="codes" rows="4"></textarea></label>`
        : `<label>Manual stock (synced: ${p.provider_stock})<input name="manual_stock" type="number" min="0" value="${p.manual_stock ?? ""}"></label>`}
      <label>Picture, up to 2 MB<input name="pic" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <label class="check"><input name="visible" type="checkbox" ${p.visible ? "checked" : ""}> Show on site</label>
      <div class="row"><button class="wide">Save</button></div></form></details>`).join("") || "<p>Nothing found.</p>";
  $("#orders").innerHTML = orders.map((o) => `<div class="glass card order"><div class="line"><b>${esc(o.title)}</b><span>${naira(o.amount)}</span></div>
    <p>${new Date(o.created_at).toLocaleString("en-NG")} · ${esc(o.status)}<br><small>${esc(o.ref)}</small></p>
    ${o.status === "processing" ? `<button class="quiet" data-refund="${esc(o.ref)}">Refund buyer</button>` : ""}</div>`).join("") || "<p>No orders yet.</p>";
}
async function load() { ({ products: items, orders, traffic = [], users, free = [] } = await api()); draw(); }

document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach((x) => {
    x.setAttribute("aria-pressed", x === b); $("#" + x.dataset.tab).hidden = x !== b;
  });
  say("");
}));
$("#list").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, id = Number(f.closest("[data-id]").dataset.id), v = (n) => f.elements.namedItem(n);
  try {
    say("Saving…");
    await api({ action: "save", id, name: v("name").value, price_ngn: v("price_ngn").value,
      on_sale: v("on_sale").checked, old_price_ngn: v("old_price_ngn").value,
      manual_stock: v("manual_stock")?.value, visible: v("visible").checked });
    if (v("codes")?.value.trim()) await api({ action: "codes", id, codes: v("codes").value });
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
$("#new").onsubmit = async (e) => {
  e.preventDefault();
  try { await api({ action: "add", ...Object.fromEntries(new FormData(e.target)) }); e.target.reset(); await load(); say("Product added"); }
  catch (err) { say(err.message); }
};
$("#orders").onclick = async (e) => {
  const ref = e.target.dataset.refund;
  if (!ref || !confirm("Check the order on ProxyVendor first. Refund this buyer?")) return;
  try { await api({ action: "refund", ref }); await load(); say("Refunded"); } catch (err) { say(err.message); }
};
$("#sync").onclick = async () => {
  try { say("Syncing…"); const r = await api({ action: "sync" }); await load(); say(`Synced ${r.updated} products`); }
  catch (err) { say(`Sync failed: ${err.message}. You can type stock in manually.`); }
};
$("#rate").onchange = draw;
$("#find").oninput = draw;
load().catch((err) => say(err.message));

$("#freeform").onsubmit = async (e) => {
  e.preventDefault();
  try { await api({ action: "free-add", lines: $("#lines").value }); $("#lines").value = ""; await load(); say("Added"); }
  catch (err) { say(err.message); }
};
$("#freelist").onclick = async (e) => {
  const id = e.target.dataset.free;
  if (!id) return;
  try { await api({ action: "free-delete", id }); await load(); say("Deleted"); } catch (err) { say(err.message); }
};
$("#mails").onclick = async () => {
  try { say("Installing…"); await api({ action: "emails" }); say("Email designs installed. Now delete the access token in Supabase and Cloudflare."); }
  catch (err) { say(err.message); }
};
$("#check").onclick = async () => {
  $("#check").disabled = true;
  try { say("Checking…"); const r = await api({ action: "free-check" }); await load(); say(`Checked ${r.checked}: ${r.online} online. Tap again for the next batch if you have more than 15.`); }
  catch (err) { say(err.message); }
  $("#check").disabled = false;
};
