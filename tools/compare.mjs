import { open } from './browser.mjs';
const b = await open('http://localhost:5199/tools/compare.html?c=' + (process.argv[2] ?? 'cars,mixed'), { args: ['--enable-unsafe-webgpu'] });
try { await b.until('window.done', 200000); } catch (e) { console.log(e.message.slice(0, 600)); }
console.log(await b.evaluate('o.textContent')); await b.close();
