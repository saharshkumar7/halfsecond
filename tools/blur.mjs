import { open } from './browser.mjs';
const b = await open('http://localhost:5199/tools/blur.html', { width: 1216, height: 380, args: ['--enable-unsafe-webgpu'] });
await b.until('window.done', 60000); await b.shot(process.argv[2]); await b.close();
