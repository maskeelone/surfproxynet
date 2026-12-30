import pub from "./routes/public.js";
import admin from "./routes/admin.js";
import wallet from "./routes/wallet.js";
import visit from "./routes/visit.js";
import webhook from "./routes/flw-webhook.js";
import { syncStock } from "./lib/core.js";
import { checkBatch } from "./lib/socks.js";

const routes = {
  "/api/config": pub, "/api/products": pub, "/api/admin": admin,
  "/api/wallet": wallet, "/api/visit": visit, "/api/flw-webhook": webhook,
};

export default {
  async fetch(request, env) {
    const handler = routes[new URL(request.url).pathname];
    if (handler) return handler(request);
    return env.ASSETS.fetch(request); // pages, styles and images
  },
  async scheduled(event) {
    if (event.cron === "7 * * * *") await checkBatch(); // SOCKS, hourly
    else await syncStock();                             // stock, every 30 minutes
  },
};
