import { open } from './browser.mjs';
const [q = '', out, ...args] = process.argv.slice(2);
const b = await open(`http://localhost:5199/bench.html?${q}`, { args });
try { await b.until(`document.getElementById('log')?.textContent.includes('DONE')`, 150000); } catch (e) { console.log(e.message); }
console.log(await b.evaluate(`document.getElementById('log').textContent`));
if (out) await b.shot(out);
await b.close();
