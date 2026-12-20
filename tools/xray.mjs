// Screenshots of X-ray mode. Needs the dev server. Usage: node tools/xray.mjs <outdir> example|video phone|laptop [baseUrl]
import { resolve } from 'node:path';
import { open, sleep } from './browser.mjs';
const [out, what, form, base = 'http://localhost:5199/'] = process.argv.slice(2), [w, h] = form === 'phone' ? [390, 844] : [1366, 768];
const b = await open(base, { width: w, height: h, args: ['--enable-unsafe-webgpu', '--lang=en-IN', '--hide-scrollbars'] });
const click = s => b.evaluate(`document.querySelector('${s}').click()`), panel = () => b.evaluate(`[...document.querySelectorAll('.xray li')].map(l=>l.innerText.replace(/\\n/g,' ')).join(' | ')`);
await b.until(`document.querySelector('.hero')`);
if (what === 'example') {
  const t0 = Date.now(); await click('.hero .link'); await b.until(`document.querySelector('.xray')`);
  let n = 0; const seen = new Set();
  while (n < 4 && Date.now() - t0 < 50000) { // catch moments with a gap label: red or yellow numbers come with the alarm or slow motion
    const a = await b.evaluate(`document.querySelector('.alarm.on')?.textContent ?? ''`);
    if (a && !seen.has(a)) { seen.add(a); await b.shot(`${out}/x-${form}-${n++}.png`); } else await sleep(40);
  }
  console.log(form, await panel(), '| overflow', await b.evaluate('document.documentElement.scrollWidth-innerWidth'));
  await b.until(`document.querySelector('.score')`, 60000); console.log('played in', ((Date.now() - t0) / 1000).toFixed(0), 's |', await b.evaluate(`document.querySelector('.big b').textContent+' '+document.querySelector('.score .lead').textContent`));
} else {
  await b.evaluate(`localStorage['halfsecond.xray']='1'`);
  const root = (await b.send('DOM.getDocument')).result.root.nodeId, { nodeId } = (await b.send('DOM.querySelector', { nodeId: root, selector: 'input[type=file]' })).result;
  const t0 = Date.now(); await b.send('DOM.setFileInputFiles', { nodeId, files: [resolve('samples/mixed.mp4')] });
  for (const t of [3, 17, 43, 47]) { await b.until(`document.querySelector('.run video')?.currentTime>=${t}`, 60000); await b.shot(`${out}/v-${t}.png`); console.log(t, await panel()); }
  await b.until(`document.querySelector('.score')`, 60000); console.log('finished in', ((Date.now() - t0) / 1000).toFixed(0), 's |', await b.evaluate(`document.querySelector('.score .lead').textContent`));
}
console.log('errors', b.logs.filter(l => /EXC|error/i.test(l)).slice(0, 4)); await b.close(); process.exit(0);
