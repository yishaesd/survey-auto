// 检查某个调试浏览器的出口 IP 与地区
import { connect } from '../cdp.mjs';

const port = Number(process.argv[2] || 9224);
const c = await connect(port, null);
await c.goto('http://ip-api.com/json/?fields=query,country,regionName,city,isp', 3000);
const t = await c.ev(`document.body.innerText`);
console.log('port', port, '->', String(t).replace(/\s+/g, ' ').slice(0, 200));
c.close();
