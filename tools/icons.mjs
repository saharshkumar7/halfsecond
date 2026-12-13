import { writeFileSync } from 'node:fs';
import { open } from './browser.mjs';
const b = await open('http://localhost:5199/icon.svg');
await b.send('Page.navigate', { url: 'http://localhost:5199/manifest.webmanifest' });
for (const s of [192, 512]) {
  const data = await b.evaluate(`(async()=>{const i=new Image();i.src='/icon.svg';await i.decode();const c=document.createElement('canvas');c.width=c.height=${s};c.getContext('2d').drawImage(i,0,0,${s},${s});return c.toDataURL('image/png').split(',')[1]})()`);
  writeFileSync(`public/icon-${s}.png`, Buffer.from(data, 'base64'));
}
await b.close();
