// Walks through review, speed limit, report and gate history. Needs the dev server. Usage: node tools/features.mjs <outdir>
import { writeFileSync } from 'node:fs';
import { open, sleep } from './browser.mjs';
const out = process.argv[2], base = 'http://localhost:5199/';
const click = text => `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)throw new Error('no button '+${JSON.stringify(text)});b.click()})()`;
const day = 864e5;
for (const [name, w, h] of [['phone', 390, 844], ['laptop', 1366, 768]]) {
  const b = await open(base, { width: w, height: h, args: ['--lang=en-IN', '--hide-scrollbars', '--force-prefers-reduced-motion'] });
  const size = hh => b.send('Emulation.setDeviceMetricsOverride', { width: w, height: hh, deviceScaleFactor: 1, mobile: false });
  const full = async f => { await size(Math.min(7000, await b.evaluate('document.documentElement.scrollHeight'))); await sleep(350); await b.shot(`${out}/${name}-${f}.png`); console.log(name, f, 'sideways overflow', await b.evaluate('document.documentElement.scrollWidth-innerWidth')); await size(h); };
  await b.until(`document.querySelector('.hero')`);
  await b.evaluate(`(()=>{const c=(id,d,score,n,x={})=>({id:String(id),place:'Main gate, afternoon',when:Date.now()-d*${day},score,nearMisses:n,danger:n>>1,people:60,vehicles:40,minutes:6,speed85:34,early:false,site:'school',...x});
    localStorage['halfsecond.checks']=JSON.stringify([c(1,30,28,12),c(2,22,34,11,{checked:8,right:7,missed:1}),c(3,9,61,5),c(4,3,72,3),c(5,2,55,4,{place:'Plant gate 2',site:'work'}),c(6,1,100,0,{place:'',early:true})]);
    localStorage['halfsecond.fixes']=JSON.stringify([{id:'f',place:'main gate, afternoon',when:Date.now()-15*${day},fix:'slow'}]);location.reload()})()`);
  await sleep(900); await b.until(`document.querySelector('.gate')`); await b.evaluate('document.fonts.ready.then(()=>1)'); await full('home');
  await b.evaluate(click('Main gate')); await b.until(`document.querySelector('.chart')`); await full('gate');
  await b.evaluate(`document.querySelector('form').requestSubmit()`); console.log('logged changes:', await b.evaluate(`JSON.parse(localStorage['halfsecond.fixes']).length`));

  // A finished check with near-misses, shown through the real result screen (not marked as the example).
  await b.evaluate(`(async()=>{const [r,n,s,d]=await Promise.all(['ui/result','core/nearmiss','core/scenario','ui/dom'].map(m=>import('/src/'+m+'.ts')));const w=s.schoolGate(7);d.nav.home();r.result(n.analyseTracks(s.truth(w),w.camera,w.seconds),new Map(),false,true)})()`);
  await b.until(`document.querySelector('.ask')`);
  const score = `document.querySelector('.big b').textContent`;
  const s0 = await b.evaluate(score); await b.evaluate(`document.querySelector('#real-false').click()`); const s1 = await b.evaluate(score), gone = await b.evaluate(`document.querySelectorAll('.gone').length`);
  await b.evaluate(`document.querySelector('#real-false').click()`); console.log('score', s0, '-> rejected', s1, `(${gone} struck out) -> undone`, await b.evaluate(score), '| focus kept:', await b.evaluate('document.activeElement.id'));
  await b.evaluate(`document.querySelector('#real-true').click()`);
  await b.evaluate(`(()=>{const r=document.querySelector('input[type=range]');r.value=15;r.dispatchEvent(new Event('input'));const m=document.querySelector('#missed');m.value=1;m.dispatchEvent(new Event('change'))})()`);
  console.log('tally:', await b.evaluate(`document.querySelector('.tally').textContent`));
  await b.evaluate(`(()=>{const p=document.querySelector('.field input[type=text]');p.value='Main gate, afternoon';p.dispatchEvent(new Event('input'));const s=document.querySelector('select');s.value='work';s.dispatchEvent(new Event('change'))})()`);
  console.log('compare:', await b.evaluate(`document.querySelector('.compare').innerText.replace(/\\n+/g,' | ')`)); await full('result');
  await b.evaluate(`window.print=()=>{window.printed=1}; ${click('PDF report')}`); await b.until('window.printed');
  if (name === 'phone') {
    const pdf = async f => writeFileSync(`${out}/${f}.pdf`, Buffer.from((await b.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true })).result.data, 'base64'));
    await pdf('report-en'); await b.evaluate(click('हिन्दी')); await sleep(500); await b.evaluate(`window.printed=0;${click('PDF')}`); await b.until('window.printed'); await pdf('report-hi'); await full('hindi');
  }
  console.log('logs', b.logs.filter(l => !l.startsWith('debug')).slice(0, 5)); await b.close();
}
process.exit(0);
