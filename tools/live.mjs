// Tests live filming with a fake camera that plays a real clip, then before/after comparison, share card and letter.
import { writeFileSync } from 'node:fs';
import { open, sleep } from './browser.mjs';
const [out, base = 'http://localhost:5199/', clip = '/samples/mixed.mp4'] = process.argv.slice(2);
const click = text => `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)throw new Error('no button');b.click()})()`;
const b = await open(base, { width: 390, height: 844, args: ['--enable-unsafe-webgpu'] });
await b.until(`document.querySelector('.hero')`);
// No camera at all: the message must be helpful.
await b.evaluate(`navigator.mediaDevices.getUserMedia = async () => { throw new Error('denied') }; ${click('Film the gate')}`);
await b.until(`document.querySelector('[role=alert]')`); console.log('no camera ->', await b.evaluate(`document.querySelector('[role=alert]').textContent`));
await b.evaluate(click('Try again'));
await b.evaluate(`navigator.mediaDevices.getUserMedia = async () => { const v = document.createElement('video'); v.muted = true; v.src = ${JSON.stringify(clip)}; v.currentTime = 40; await v.play(); window._v = v; return v.captureStream(); }; ${click('Film the gate')}`);
await b.until(`document.querySelector('.run')`, 40000); await sleep(9500);
await b.shot(`${out}/live.png`); console.log('live ->', await b.evaluate(`document.querySelector('.counts').innerText.replace(/\\n+/g,' ')`));
await b.evaluate(click('Stop')); await b.until(`document.querySelector('.score, .wait')`, 15000);
console.log('result ->', await b.evaluate(`document.querySelector('main').innerText.replace(/\\n+/g,' | ').slice(0,260)`));
await b.shot(`${out}/live-result.png`);

// Example result: share card and letter.
await b.evaluate(click('HalfSecond')); await b.evaluate(click('See an example')); await b.until(`document.querySelector('.score h1')`, 40000);
await b.evaluate(`HTMLAnchorElement.prototype.click = function () { window._card = fetch(this.href).then(r => r.blob()).then(x => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(x); })); }; navigator.clipboard.writeText = async s => { window._letter = s; }; ${click('Share the result')}`);
await b.until('window._card'); writeFileSync(`${out}/card.png`, Buffer.from(await b.evaluate('window._card'), 'base64'));
await b.evaluate(click('Copy a letter')); await b.until('window._letter'); console.log('letter ->\n' + await b.evaluate('window._letter'));
console.log('logs', b.logs.filter(l => !l.startsWith('debug')).slice(0, 5));
await b.close();
