import { checkBatch } from "../lib/socks.js";
export default async () => { await checkBatch(); };
export const config = { schedule: "*/10 * * * *" };
