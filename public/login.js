import { $, config, client } from "./common.js";
let mode = "in", captcha = "", widget;
const say = (t) => ($("#msg").textContent = t);
const recovering = location.hash.includes("type=recovery");
const linkError = new URLSearchParams(location.hash.slice(1)).get("error_code");
const sb = await client();
const { turnstile: siteKey, google: googleId } = await config;

function setMode(m) {
  mode = m;
  $("#title").textContent = { in: "Welcome back", up: "Create your account", reset: "Reset password", new: "Choose a new password" }[m];
  $("#go").textContent = { in: "Sign in", up: "Sign up", reset: "Send reset link", new: "Save password" }[m];
  document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m));
  $("#passbox").hidden = m === "reset"; $("#pass").required = m !== "reset";
  $("#emailbox").hidden = m === "new"; $("#email").required = m !== "new";
  $("#pass").autocomplete = m === "in" ? "current-password" : "new-password";
  $("#tabs").hidden = m === "new";
  $("#social").hidden = m === "new" || !googleId;
  $("#forgot").hidden = m !== "in";
  $("#human").hidden = m === "new";
  say("");
}
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => setMode(b.dataset.m)));
$("#forgot").onclick = () => setMode("reset");

const drawCaptcha = () => {
  if (!siteKey) return;
  if (!window.turnstile) return setTimeout(drawCaptcha, 200);
  widget = window.turnstile.render("#human", {
    sitekey: siteKey, callback: (t) => (captcha = t), "expired-callback": () => (captcha = ""),
  });
};

// Google's own button, so the logo and styling are the official ones
async function drawGoogle() {
  if (!googleId) return ($("#social").hidden = true);
  if (!window.google?.accounts) return setTimeout(drawGoogle, 200);
  const nonce = crypto.randomUUID();
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  const hashed = [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, "0")).join("");
  window.google.accounts.id.initialize({
    client_id: googleId, nonce: hashed,
    callback: async ({ credential }) => {
      const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: credential, nonce, options: { captchaToken: captcha || undefined } });
      if (error) return say(/captcha/i.test(error.message) ? "Complete the human check, then tap Google again." : error.message);
      location.href = "/dashboard.html";
    },
  });
  window.google.accounts.id.renderButton($("#google"), {
    theme: matchMedia("(prefers-color-scheme: dark)").matches ? "filled_black" : "outline",
    size: "large", shape: "pill", text: "continue_with", logo_alignment: "center",
    width: Math.min(400, $("#google").clientWidth),
  });
}

$("#form").onsubmit = async (e) => {
  e.preventDefault();
  if (siteKey && mode !== "new" && !captcha) return say("Complete the human check first.");
  const email = $("#email").value, password = $("#pass").value;
  const options = { captchaToken: captcha || undefined, emailRedirectTo: `${location.origin}/dashboard.html` };
  $("#go").disabled = true;
  const { data, error } =
    mode === "in" ? await sb.auth.signInWithPassword({ email, password, options })
    : mode === "up" ? await sb.auth.signUp({ email, password, options })
    : mode === "reset" ? await sb.auth.resetPasswordForEmail(email, { captchaToken: options.captchaToken, redirectTo: `${location.origin}/login.html` })
    : await sb.auth.updateUser({ password });
  $("#go").disabled = false;
  captcha = ""; if (widget !== undefined) window.turnstile.reset(widget);
  if (error) return say(error.message);
  if (mode === "reset") return say("Check your email for the reset link.");
  if (mode === "up" && !data.session) return say("Check your email to confirm your account.");
  location.href = "/dashboard.html";
};

if (recovering) setMode("new");
else if ((await sb.auth.getSession()).data.session) location.replace("/dashboard.html");
else { setMode(location.hash === "#up" ? "up" : "in"); }
drawCaptcha();
if (linkError) { setMode("reset"); say("That link expired or was already used. Request a new one."); }
if (!recovering) drawGoogle();
