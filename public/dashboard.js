import { $, esc, client, naira, products, shopHtml, socksTable } from "./common.js";
const sb = await client();
const { data: { session } } = await sb.auth.getSession();
if (!session) location.replace("/login.html");

const say = (t) => ($("#msg").textContent = t);
let items = [], balance = 0;
async function api(body) {
  const { data } = await sb.auth.getSession();
  const res = await fetch("/api/wallet", {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${data.session?.access_token}` },
    body: body && JSON.stringify(body),
  });
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}
const date = (d) => new Date(d).toLocaleDateString("en-NG");
const STATUS = { delivered: "Delivered", processing: "Processing", refunded: "Refunded to wallet" };

async function load() {
  const [w, list] = await Promise.all([api(), products()]);
  items = list; balance = w.balance;
  $("#balance").textContent = naira(w.balance);
  $("#amount").min = w.min;
  $("#shop").innerHTML = shopHtml(items, (p) => p.stock > 0 && p.price_ngn
    ? `<button class="wide" data-buy="${p.id}">Buy now</button>` : '<button class="wide" disabled>Unavailable</button>');
  $("#orders").innerHTML = w.orders.map((o) => `<div class="glass card order"><div class="line"><b>${esc(o.title)}</b><span>${naira(o.amount)}</span></div>
    <p>${date(o.created_at)} · ${STATUS[o.status] || esc(o.status)}</p>
    ${o.items.map((c) => `<div class="code"><code>${esc(c)}</code><button class="quiet" data-copy="${esc(c)}">Copy</button></div>`).join("")}</div>`).join("") || "<p>No orders yet.</p>";
  $("#free").innerHTML = w.free?.length
    ? socksTable(w.free, (f) => `<button class="quiet" data-copy="${esc(f.value)}">Copy</button>`)
    : "<p>No free SOCKS yet. Check back soon.</p>";
  $("#history").innerHTML = w.deposits.map((d) => `<div class="line"><span>${date(d.created_at)}</span>
    <b>${naira(d.amount)}</b><span>${d.status === "successful" ? "Paid" : "Not confirmed"}</span></div>`).join("") || "<p>No deposits yet.</p>";
}

function view() {
  const funding = location.hash === "#fund";
  $("#fund").hidden = !funding; $("#home").hidden = funding;
  scrollTo(0, 0);
}
window.onhashchange = view; view();

document.addEventListener("click", async (e) => {
  const copy = e.target.closest("[data-copy]"), buy = e.target.closest("[data-buy]"), chip = e.target.closest("[data-a]");
  if (chip) $("#amount").value = chip.dataset.a;
  if (copy) { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent = "Copied"; }
  if (!buy) return;
  const p = items.find((i) => i.id === Number(buy.dataset.buy));
  if (balance < p.price_ngn) { say("Add funds to buy this."); location.hash = "fund"; return; }
  if (!confirm(`Buy ${p.brand} ${p.name} for ${naira(p.price_ngn)}?`)) return;
  document.querySelectorAll("[data-buy]").forEach((b) => (b.disabled = true));
  say("Placing your order…");
  try {
    const r = await api({ action: "buy", product_id: p.id, price: p.price_ngn, request: crypto.randomUUID() });
    if (r.status === "delivered") await showOrder();
    say({ delivered: "Done. Your code is under My orders.", processing: "Order received. Check My orders shortly.",
      refunded: "The order failed and your money is back in your wallet." }[r.status]);
  } catch (err) { say(err.message); }
  await load().catch(() => {});
  scrollTo({ top: 0, behavior: "smooth" });
});
$("#out").onclick = async () => { await sb.auth.signOut(); location.href = "/"; };
$("#form").onsubmit = async (e) => {
  e.preventDefault();
  $("#go").disabled = true;
  try { say("Opening Flutterwave…"); location.href = (await api({ action: "deposit", amount: Number($("#amount").value) })).link; }
  catch (err) { say(err.message); $("#go").disabled = false; }
};

if (session) {
  $("#who").textContent = session.user.email;
  const q = new URLSearchParams(location.search);
  if (q.get("tx_ref")) {
    try {
      if (!q.get("transaction_id")) say("Payment not completed.");
      else {
        say("Checking your payment…");
        const r = await api({ action: "verify", tx_ref: q.get("tx_ref"), transaction_id: q.get("transaction_id") });
        say(r.status === "successful" ? "Deposit added." : "Payment not confirmed yet. Refresh in a minute.");
      }
    } catch (err) { say(err.message); }
    history.replaceState(null, "", "/dashboard.html");
  }
  load().catch((err) => say(err.message));
}

// Tap a tab or swipe sideways to switch
function pane(name) {
  for (const n of ["buy", "free"]) $("#pane-" + n).hidden = n !== name;
  document.querySelectorAll("[data-pane]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pane === name));
  const el = $("#pane-" + name);
  el.classList.remove("slide"); void el.offsetWidth; el.classList.add("slide");
}
document.querySelectorAll("[data-pane]").forEach((b) => (b.onclick = () => pane(b.dataset.pane)));
let start;
$("#swipe").ontouchstart = (e) => (start = [e.touches[0].clientX, e.touches[0].clientY]);
$("#swipe").ontouchend = (e) => {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1];
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) pane(dx < 0 ? "free" : "buy");
};

// Popup after a successful purchase
async function showOrder() {
  const order = (await api()).orders.find((o) => o.status === "delivered");
  if (!order) return;
  const box = document.createElement("dialog");
  box.className = "done";
  box.innerHTML = `<div class="tick">✓</div><h2>Order successful</h2>
    <p>${esc(order.title)} · ${naira(order.amount)}</p>
    ${order.items.map((c) => `<div class="code"><code>${esc(c)}</code><button class="quiet" data-copy="${esc(c)}">Copy</button></div>`).join("")}
    <button class="wide">Done</button>`;
  box.querySelector(".wide").onclick = () => box.close();
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal();
}
