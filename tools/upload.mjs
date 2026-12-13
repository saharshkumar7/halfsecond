// Runs real video files through the app. Usage: node tools/upload.mjs <outdir> <light 0|1> <video...>
import { resolve } from 'node:path';
import { open, sleep } from './browser.mjs';
const [out, light, ...files] = process.argv.slice(2);
for (const f of files) {
  const b = await open('http://localhost:5199/', { width: 390, height: 844, args: ['--enable-unsafe-webgpu'] });
  await b.until(`document.querySelector('input[type=file]')`);
  if (light === '1') await b.evaluate(`document.querySelector('input[type=checkbox]').click()`);
  const root = (await b.send('DOM.getDocument')).result.root.nodeId;
  const { nodeId } = (await b.send('DOM.querySelector', { nodeId: root, selector: 'input[type=file]' })).result;
  const t0 = Date.now();
  await b.send('DOM.setFileInputFiles', { nodeId, files: [resolve(f)] });
  await b.until(`document.querySelector('.run')`, 30000);
  console.log(f, 'ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await b.until(`document.querySelector('.run video')?.currentTime > 2.2`, 60000); await b.shot(`${out}/file-run.png`);
  await b.until(`document.querySelector('.score, .wait')`, 220000);
  console.log('finished in', ((Date.now() - t0) / 1000).toFixed(1), 's |', await b.evaluate(`document.querySelector('main').innerText.replace(/\\n+/g,' | ').slice(0,900)`));
  console.log(b.logs.filter(l => !l.startsWith('debug')).slice(0, 6));
  const h = await b.evaluate('document.documentElement.scrollHeight');
  await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(400);
  await b.shot(`${out}/file-result.png`); await b.close();
}
