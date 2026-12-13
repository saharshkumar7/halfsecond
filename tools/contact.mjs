import { open } from './browser.mjs';
const [c, m, out] = process.argv.slice(2);
const b = await open(`http://localhost:5199/tools/contact.html?c=${c}&m=${m}`, { args: ['--enable-unsafe-webgpu'], height: 720 });
await b.until('window.done', 60000); await b.shot(out); await b.close();
