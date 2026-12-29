import { $, esc, client } from "./common.js";
const sb = await client();
const { data: { session } } = await sb.auth.getSession();
if (!session) location.replace("/login.html");

const say = (t) => ($("#msg").textContent = t);
const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");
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
async function load() {
  const w = await api();
  $("#balance").textContent = naira(w.balance);
  $("#history").innerHTML = w.deposits.map((d) => `<div class="line"><span>${new Date(d.created_at).toLocaleDateString("en-NG")}</span>
    <b>${naira(d.amount)}</b><span>${d.status === "successful" ? "Paid" : "Not confirmed"}</span></div>`).join("") || "<p>No deposits yet.</p>";
}

document.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => ($("#amount").value = b.dataset.a)));
$("#out").onclick = async () => { await sb.auth.signOut(); location.href = "/"; };
$("#form").onsubmit = async (e) => {
  e.preventDefault();
  $("#go").disabled = true;
  try { say("Opening Flutterwave…"); location.href = (await api({ action: "deposit", amount: Number($("#amount").value) })).link; }
  catch (err) { say(err.message); $("#go").disabled = false; }
};

if (session) {
  $("#who").textContent = esc(session.user.email);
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
  }
  history.replaceState(null, "", "/dashboard.html");
  load().catch((err) => say(err.message));
}
