// Uses the app once, switches the website off, then uses it again. Usage: node tools/offline.mjs [gpu|cpu] [liveUrl]
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { open, sleep } from './browser.mjs';
const [mode = 'gpu', live] = process.argv.slice(2), url = live ?? 'http://localhost:5197/halfsecond/';
const srv = live ? null : spawn(process.execPath, ['tools/pages-server.mjs'], { stdio: 'ignore' });
await sleep(1200);
const b = await open(url, { width: 390, height: 844, args: mode === 'gpu' ? ['--enable-unsafe-webgpu'] : ['--disable-gpu', '--disable-features=WebGPU'] });
const upload = async name => {
  await b.until(`document.querySelector('input[type=file]')`);
  console.log(name, '| gpu:', await b.evaluate(`(async()=>!!(await navigator.gpu?.requestAdapter()))()`), '| multi-core:', await b.evaluate('crossOriginIsolated'));
  const root = (await b.send('DOM.getDocument')).result.root.nodeId;
  const { nodeId } = (await b.send('DOM.querySelector', { nodeId: root, selector: 'input[type=file]' })).result;
  const t0 = Date.now();
  await b.send('DOM.setFileInputFiles', { nodeId, files: [resolve('samples/mixed.mp4')] });
  await b.until(`document.querySelector('.score, .wait [role=alert]')`, 260000);
  console.log('  ', ((Date.now() - t0) / 1000).toFixed(0), 's |', await b.evaluate(`document.querySelector('.score .lead, [role=alert]').textContent`));
};
await b.until('navigator.serviceWorker?.controller', 30000);
await upload('first visit');
if (srv) { srv.kill(); await sleep(800); } else await b.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await b.send('Page.reload'); await sleep(1500);
await upload('website off');
console.log('errors:', b.logs.filter(l => /EXC|error/i.test(l)).slice(0, 4));
await b.close(); process.exit(0);
