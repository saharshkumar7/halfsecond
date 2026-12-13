// Walks through the app like a user would and saves screenshots. Usage: node tools/walk.mjs <outdir> [baseUrl]
import { open, sleep } from './browser.mjs';
const [out, base = 'http://localhost:5199/'] = process.argv.slice(2);
const click = text => `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)throw new Error('no button '+${JSON.stringify(text)});b.click()})()`;
const full = async (b, w, file) => {
  const h = await b.evaluate('document.documentElement.scrollHeight');
  await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: Math.min(h, 6000), deviceScaleFactor: 1, mobile: false });
  await sleep(300); await b.shot(`${out}/${file}`);
};
const size = (b, w, h) => b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const wide = b => b.evaluate('document.documentElement.scrollWidth - innerWidth');

for (const [name, w, h] of [['phone', 390, 844], ['laptop', 1366, 768]]) {
  const b = await open(base, { width: w, height: h, args: ['--enable-unsafe-webgpu', '--lang=en-IN'] });
  await b.until(`document.querySelector('h1')`); await b.evaluate('document.fonts.ready.then(()=>1)');
  await full(b, w, `${name}-home.png`); await size(b, w, h);
  console.log(name, 'home overflow', await wide(b));
  await b.evaluate(click('See an example'));
  await sleep(4600); await b.shot(`${out}/${name}-run.png`);
  await b.until(`document.querySelector('.score')`, 40000);
  console.log(name, 'example:', await b.evaluate(`document.querySelector('.score').innerText.replace(/\\n+/g,' | ')`));
  await sleep(2600); await b.shot(`${out}/${name}-replay.png`); await sleep(4500);
  await full(b, w, `${name}-result.png`); console.log(name, 'result overflow', await wide(b)); await size(b, w, h);
  if (name === 'phone') { await b.evaluate(click('हिन्दी')); await b.evaluate('document.fonts.ready.then(()=>1)'); await sleep(600); await full(b, w, 'phone-hindi.png'); console.log('hindi overflow', await wide(b)); }
  console.log(name, 'logs', b.logs.slice(0, 5));
  await b.close();
}
