import { $, client, products, shopHtml } from "./common.js";
products().then((items) => {
  $("#shop").innerHTML = shopHtml(items, (p) => p.stock > 0 && p.price_ngn
    ? '<a class="btn wide" href="/dashboard.html">Buy</a>' : '<button class="wide" disabled>Unavailable</button>');
}).catch((e) => ($("#shop").textContent = e.message));
client().then(async (sb) => {
  const { data } = await sb.auth.getSession();
  if (!data.session) return;
  $("#in").textContent = "Dashboard";
  $("#in").href = "/dashboard.html";
  $("#up").hidden = true;
});
