#!/usr/bin/env node
/* 手机演唱会版 · 自动验收
   用本机 Chrome 无头模式,逐页逐步按 → 截图;同时:
   · 拦掉所有外网请求(只放行本机文件),模拟断网;
   · 收集控制台报错、脚本异常、加载失败的文件;
   · 把页面里用到的每个视频/音频/图片路径在硬盘上核对一遍;
   · 每一步检查文字有没有溢出画布、互相压住(只查主要文字块)。
   视口用 CDP 固定成 1920×1080(或 1280×720),不受无头窗口比截图矮 87 像素的影响。
   用法:node tools/验收.mjs [1920|1280] [rm]   结果在 验收截图/ 下。 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const W = +(process.argv[2] || 1920), H = Math.round(W * 9 / 16);
const RMODE = process.argv[3] === 'rm'; // 第二个参数写 rm:模拟系统「减少动态效果」
const OUT = path.join(ROOT, '验收截图', W + 'x' + H + (RMODE ? '-减少动态' : ''));
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png') || f.endsWith('.jpg')) fs.unlinkSync(path.join(OUT, f));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9300 + Math.floor(Math.random() * 500);
const prof = fs.mkdtempSync('/tmp/phx-chrome-');
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--hide-scrollbars', '--mute-audio', '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 50; i++) {
    try { const j = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = j.find((t) => t.type === 'page'); if (p) return p; } catch {}
    await sleep(200);
  }
  throw new Error('Chrome 没起来');
}
const t = await target();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const waits = new Map(); const handlers = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); }
  else handlers.forEach((h) => h(m));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

const errors = [], blocked = [], failed = [];
handlers.push((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push('异常:' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error:' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('日志:' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  if (m.method === 'Network.loadingFailed' && !/net::ERR_ABORTED/.test(m.params.errorText)) failed.push(m.params.errorText + ' ' + m.params.requestId);
  if (m.method === 'Fetch.requestPaused') {
    const u = m.params.request.url;
    if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) send('Fetch.continueRequest', { requestId: m.params.requestId });
    else { blocked.push(u); send('Fetch.failRequest', { requestId: m.params.requestId, errorReason: 'InternetDisconnected' }); }
  }
});
await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable'); await send('Page.enable');
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
if (RMODE) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const url = 'file://' + path.join(ROOT, 'index.html');
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: code === 'ArrowRight' ? 39 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64')); };

/* 文字检查:主要文字块是否超出画布 1280×720、是否和别的块重叠 */
const LAYOUT = `(() => {
  const st = document.getElementById('stage'), k = st.getBoundingClientRect().width / 1280, o = st.getBoundingClientRect();
  const sl = document.querySelector('.slide.active');
  const sel = '.h1,.kick,.card,.lead,.punch,.note,.credit,.todo,.chip,.flip,.stair,.brick,.mini,.reflist,.stops,.bubbles,.funnel .lv,.lvls,.bars';
  const els = [...sl.querySelectorAll(sel)].filter(e => { const s = e.closest('.s'); if (s && !s.classList.contains('on')) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; })
    .filter(e => !e.parentElement.closest(sel));
  const R = e => { const r = e.getBoundingClientRect(); return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k }; };
  const out = [], over = [];
  els.forEach(e => { const r = R(e); if (r.x < -2 || r.y < 46 || r.x + r.w > 1282 || r.y + r.h > 676) out.push((e.className + ':' + (e.textContent || '').trim().slice(0, 14)) + ' @' + [r.x, r.y, r.w, r.h].map(Math.round).join(',')); });
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
    const a = R(els[i]), b = R(els[j]);
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 6 && iy > 6) over.push((els[i].textContent || '').trim().slice(0, 10) + ' × ' + (els[j].textContent || '').trim().slice(0, 10));
  }
  // 手机屏幕位置(画布坐标),看文字有没有压在手机上
  const ph = document.getElementById('phone').getBoundingClientRect();
  const P = { x: (ph.left - o.left) / k, y: (ph.top - o.top) / k, w: ph.width / k, h: ph.height / k };
  const onPhone = els.filter(e => !e.closest('.fanbox') && !e.classList.contains('mini')).filter(e => { const a = R(e); const ix = Math.min(a.x + a.w, P.x + P.w) - Math.max(a.x, P.x), iy = Math.min(a.y + a.h, P.y + P.h) - Math.max(a.y, P.y); return ix > 10 && iy > 10; }).map(e => (e.textContent || '').trim().slice(0, 12));
  return { out, over, onPhone };
})()`;

await send('Page.navigate', { url: url + '#1' });
await sleep(3500);
const total = await evalJs('document.querySelectorAll(".slide").length');
const report = [];
let n = 0;
for (let p = 1; p <= total; p++) {
  await send('Page.navigate', { url: url + '#' + p + '.0' });
  await sleep(300);
  await send('Page.reload', { ignoreCache: false });
  await sleep(1800);
  const max = await evalJs(`(() => { const sl = document.querySelector('.slide.active'); let m = 0; sl.querySelectorAll('.s').forEach(e => m = Math.max(m, +e.dataset.s || 0)); const app = document.querySelector('.app.active'); if (app) { app.querySelectorAll('.s').forEach(e => m = Math.max(m, +e.dataset.s || 0)); app.querySelectorAll('.pane').forEach(e => m = Math.max(m, +e.dataset.p || 0)); } return m; })()`);
  for (let s = 0; s <= max; s++) {
    if (s > 0) { await key("ArrowRight", "ArrowRight"); await sleep(2600); } else if (p === total) await sleep(15000); // 最后一页:等收手机倒放走完
    const name = String(++n).padStart(3, '0') + `-p${String(p).padStart(2, '0')}-s${s}`;
    await shot(name);
    const lay = await evalJs(LAYOUT);
    if (lay && (lay.out.length || lay.over.length || lay.onPhone.length)) report.push(`${name}\n  超出画布:${lay.out.join(' | ') || '无'}\n  互相压住:${lay.over.join(' | ') || '无'}\n  压在手机上:${lay.onPhone.join(' | ') || '无'}`);
  }
}

/* 素材路径核对:页面里出现过的每个本地文件都要在硬盘上找得到 */
const urls = await evalJs(`(() => {
  const s = new Set();
  document.querySelectorAll('[src],[data-src],[data-video],[poster]').forEach(e => ['src', 'data-src', 'data-video', 'poster'].forEach(a => { const v = e.getAttribute(a); if (v) s.add(new URL(v, location.href).href); }));
  document.querySelectorAll('*').forEach(e => { const b = e.style && e.style.backgroundImage; if (b && b.includes('url(')) { const m = b.match(/url\\(["']?([^"')]+)/); if (m) s.add(new URL(m[1], location.href).href); } });
  for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) { const m = (r.cssText || '').match(/url\\(["']?([^"')]+)/g); if (m) m.forEach(x => s.add(new URL(x.replace(/url\\(["']?/, ''), sh.href).href)); } } catch (e) {} }
  return [...s];
})()`);
const missing = [], files = [];
for (const u of urls) {
  if (!u.startsWith('file:')) { missing.push('不是本地文件:' + u); continue; }
  const f = decodeURIComponent(new URL(u).pathname);
  files.push(f);
  if (!fs.existsSync(f)) missing.push('找不到:' + f);
}
const res = [
  `视口 ${W}×${H} · ${total} 页 · 共截 ${n} 张`,
  `控制台报错 ${errors.length} 条` + (errors.length ? '\n  ' + [...new Set(errors)].join('\n  ') : ''),
  `被拦下的外网请求 ${blocked.length} 条` + (blocked.length ? '\n  ' + [...new Set(blocked)].join('\n  ') : ''),
  `加载失败 ${failed.length} 条` + (failed.length ? '\n  ' + failed.join('\n  ') : ''),
  `页面引用的本地文件 ${files.length} 个,缺失 ${missing.length} 个` + (missing.length ? '\n  ' + missing.join('\n  ') : ''),
  `排版提示 ${report.length} 步` + (report.length ? '\n' + report.join('\n') : ''),
].join('\n');
fs.writeFileSync(path.join(OUT, '验收结果.txt'), res + '\n\n引用文件清单:\n' + [...new Set(files)].sort().join('\n') + '\n');
console.log(res);
ws.close(); chrome.kill();
