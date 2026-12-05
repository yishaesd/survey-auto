// 极简 CDP 客户端：连上已经在跑的 Chrome/Edge，复用它的登录态
export async function connect(port = 9222, urlMatch = null) {
  const base = `http://127.0.0.1:${port}`;
  const list = await (await fetch(`${base}/json/list`)).json();
  const pages = list.filter((t) => t.type === 'page');
  let page = urlMatch ? pages.find((t) => (t.url || '').includes(urlMatch)) : null;
  if (!page) {
    // 没指定/没匹配到就开新标签页，绝不动用户正在用的页面
    const r = await fetch(`${base}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
    page = await r.json();
  }
  if (!page || !page.webSocketDebuggerUrl) throw new Error('找不到可用的页面，检查 CDP 端口 ' + port);

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pend = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(typeof m.data === 'string' ? m.data : m.data.toString());
    if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  const send = (method, params = {}) => new Promise((res) => {
    const i = ++id; pend.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });

  return {
    page,
    send,
    async ev(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) throw new Error('page error: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 200));
      return r.result && r.result.result ? r.result.result.value : undefined;
    },
    async goto(url, waitMs = 3000) {
      await send('Page.navigate', { url });
      await new Promise((r) => setTimeout(r, waitMs));
    },
    // 清掉这家站点的 cookie / localStorage，下一份就是"新设备"
    async clearState(origin) {
      try { await send('Network.enable', {}); } catch {}
      try { await send('Network.clearBrowserCookies', {}); } catch {}
      try { await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' }); } catch {}
    },
    close() { ws.close(); },
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const rand = (a, b) => a + Math.round(Math.random() * (b - a));
