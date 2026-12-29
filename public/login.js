import { $, config, client } from "./common.js";
let mode = "in", captcha = "", widget;
const say = (t) => ($("#msg").textContent = t);
const recovering = location.hash.includes("type=recovery");
const sb = await client();
const { turnstile: siteKey } = await config;

function setMode(m) {
  mode = m;
  $("#title").textContent = { in: "Welcome back", up: "Create your account", reset: "Reset password", new: "Choose a new password" }[m];
  $("#go").textContent = { in: "Sign in", up: "Sign up", reset: "Send reset link", new: "Save password" }[m];
  document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m));
  $("#passbox").hidden = m === "reset"; $("#pass").required = m !== "reset";
  $("#emailbox").hidden = m === "new"; $("#email").required = m !== "new";
  $("#pass").autocomplete = m === "in" ? "current-password" : "new-password";
  $("#tabs").hidden = $("#google").hidden = m === "new";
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

$("#google").onclick = async () => {
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/dashboard.html` } });
  if (error) say(error.message);
};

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
