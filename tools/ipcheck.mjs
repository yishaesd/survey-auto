import { connect, sleep } from "../cdp.mjs";
const port = Number(process.argv[2]||9224);
const c = await connect(port, null);
await c.goto("https://myip.ipip.net/", 4000);
await sleep(1200);
const t = await c.ev("document.documentElement.innerText || document.body.innerText || ''");
console.log("port", port, "url", c.page.url, "->", String(t).replace(/\s+/g," ").slice(0,200));
c.close();
