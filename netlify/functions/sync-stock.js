import { syncStock } from "../lib/core.js";
export default async () => { await syncStock(); };
export const config = { schedule: "*/30 * * * *" };
