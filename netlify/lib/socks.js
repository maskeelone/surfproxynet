import net from "node:net";
import { db } from "./core.js";

// True only if the SOCKS5 proxy logs in and can open a connection to the internet
export function checkSocks(line, timeout = 6000) {
  const [host, port, user = "", pass = ""] = String(line).trim().split(":");
  if (!host || !(Number(port) > 0 && Number(port) < 65536)) return Promise.resolve(false);
  return new Promise((resolve) => {
    let step = "hello", buf = Buffer.alloc(0);
    const s = net.connect({ host, port: Number(port) });
    const done = (ok) => { clearTimeout(timer); s.destroy(); resolve(ok); };
    const timer = setTimeout(() => done(false), timeout);
    const request = () => {
      const target = Buffer.from("example.com");
      step = "connect";
      s.write(Buffer.concat([Buffer.from([5, 1, 0, 3, target.length]), target, Buffer.from([0, 80])]));
    };
    s.on("connect", () => s.write(Buffer.from(user ? [5, 2, 0, 2] : [5, 1, 0])));
    s.on("error", () => done(false));
    s.on("close", () => done(false));
    s.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      if (buf.length < 2) return;
      const [ver, code] = buf;
      buf = Buffer.alloc(0);
      if (step === "hello") {
        if (ver !== 5) return done(false);
        if (code === 0) return request();
        if (code !== 2 || !user) return done(false);
        step = "auth";
        const u = Buffer.from(user), p = Buffer.from(pass);
        s.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
      } else if (step === "auth") {
        code === 0 ? request() : done(false);
      } else done(ver === 5 && code === 0);
    });
  });
}

// Checks the 40 that have waited longest, 20 at a time
export async function checkBatch() {
  const client = db();
  const { data, error } = await client.from("free_socks").select("id,value")
    .order("checked_at", { ascending: true, nullsFirst: true }).limit(40);
  if (error) throw error;
  let online = 0;
  for (let i = 0; i < data.length; i += 20) {
    await Promise.all(data.slice(i, i + 20).map(async (row) => {
      const ok = await checkSocks(row.value);
      if (ok) online++;
      const { error: e } = await client.from("free_socks")
        .update({ online: ok, checked_at: new Date().toISOString() }).eq("id", row.id);
      if (e) throw e;
    }));
  }
  return { checked: data.length, online };
}
