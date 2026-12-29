import { $, esc, client } from "./common.js";
let mode = "in", sb, signedIn = false;

async function load() {
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw 0;
    const items = await res.json();
    const brands = [...new Set(items.map((p) => p.brand))];
    $("#shop").innerHTML = brands.map((b) => `<h2>${esc(b)}</h2><div class="grid">${items.filter((p) => p.brand === b).map((p) => `
      <article class="glass card">${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(b)}">` : `<div class="ph">${esc(b)}</div>`}
      <h3>${esc(p.name)}</h3>
      <p class="price">${p.price_ngn ? "₦" + p.price_ngn.toLocaleString("en-NG") : "Price soon"}</p>
      <p>${p.stock > 0 ? p.stock + " in stock" : "Out of stock"}</p>
      <button disabled>Buying opens soon</button></article>`).join("")}</div>`).join("") || "<p>No products yet.</p>";
  } catch { $("#shop").innerHTML = "<p>Products couldn't load. Refresh to try again.</p>"; }
}

function open(m) {
  mode = m;
  $("#title").textContent = $("#go").textContent = m === "in" ? "Sign in" : "Sign up";
  $("#pass").autocomplete = m === "in" ? "current-password" : "new-password";
  $("#msg").textContent = "";
  $("#auth").showModal();
}
$("#in").onclick = async () => signedIn ? sb.auth.signOut() : open("in");
$("#up").onclick = () => open("up");
$("#close").onclick = () => $("#auth").close();
$("#form").onsubmit = async (e) => {
  e.preventDefault();
  if (!sb) return ($("#msg").textContent = "Sign in isn't ready. Refresh the page.");
  const creds = { email: $("#email").value, password: $("#pass").value };
  const { data, error } = mode === "in" ? await sb.auth.signInWithPassword(creds) : await sb.auth.signUp(creds);
  if (error) return ($("#msg").textContent = error.message);
  if (!data.session) return ($("#msg").textContent = "Check your email to confirm your account.");
  $("#auth").close();
};

load();
client().then((c) => {
  sb = c;
  sb.auth.onAuthStateChange((_, s) => {
    signedIn = !!s;
    $("#in").textContent = s ? "Sign out" : "Sign in";
    $("#up").hidden = !!s;
  });
});
