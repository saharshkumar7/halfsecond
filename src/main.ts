import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import './style.css';
import { calibrate, type Camera } from './core/calibrate';
import { analyse, analyseTracks, groundTracks, personSamples, type NearMiss } from './core/nearmiss';
import { schoolGate } from './core/scenario';
import { Steadiness } from './core/steady';
import { Tracker } from './core/tracker';
import { el, gapShort, nav, type Child } from './ui/dom';
import { gate, gateList } from './ui/gate';
import { getLang, setLang, t, type Key } from './ui/i18n';
import { drawOverlay, eventPicture } from './ui/pictures';
import { result, worst } from './ui/result';
import { CameraSource, ExampleSource, FileSource, type Source } from './ui/sources';
import { DetectorClient } from './vision/client';

const app = document.getElementById('app')!;
let detector: DetectorClient | null = null;
let rerender: () => void = home;
let leave: () => void = () => {};

function show(render: () => void, ...kids: Child[]) {
  rerender = render;
  const other = getLang() === 'en' ? 'hi' : 'en';
  app.replaceChildren(
    el('header', { class: 'bar' },
      el('button', { class: 'brand', onclick: home, 'aria-label': `HalfSecond, ${t('home')}` }, el('span', { class: 'mark', 'aria-hidden': 'true' }), 'HalfSecond'),
      el('button', { class: 'lang', lang: other, onclick: () => { setLang(other); rerender(); } }, t('lang'))),
    el('main', {}, ...kids));
}
Object.assign(nav, { show, home, onLeave: (f: () => void) => { leave = f; }, gate: (place: string) => { leave(); leave = () => {}; gate(place); } });

/** Offered by browsers that can put the app on the home screen. */
let installer: { prompt(): Promise<unknown> } | null = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e as unknown as typeof installer; if (rerender === home) home(); });

// ---------- Home ----------

function home() {
  leave(); leave = () => {};
  let light = false;
  const file = el('input', { type: 'file', accept: 'video/*', hidden: true, onchange: () => { const f = file.files?.[0]; if (f) void start(d => new FileSource(d, f).open(), light, 'errVideo'); } });
  show(home,
    el('section', { class: 'hero' },
      el('h1', {}, t('tagline')),
      gapArt(),
      el('p', { class: 'lead' }, t('intro')),
      el('div', { class: 'actions' },
        el('button', { class: 'primary', onclick: () => void start(d => new CameraSource(d).open(), light, 'errCamera') }, t('film')),
        el('button', { class: 'secondary', onclick: () => file.click() }, t('upload')),
        el('button', { class: 'link', onclick: example }, t('example'))), file),
    ...gateList(),
    el('section', {}, el('h2', {}, t('how')),
      el('ol', { class: 'steps' }, el('li', {}, t('how1')), el('li', {}, t('how2')), el('li', {}, t('how3'))),
      el('label', { class: 'check' },
        el('input', { type: 'checkbox', onchange: (e: Event) => { light = (e.target as HTMLInputElement).checked; } }),
        el('span', {}, el('b', {}, t('light')), el('small', {}, t('lightNote'))))),
    el('section', { class: 'quiet' }, el('p', {}, t('private')), el('p', {}, t('permission')),
      installer && el('button', { class: 'link', onclick: () => { void installer?.prompt(); installer = null; } }, t('install'))));
}

/** The whole idea in one picture: the half second between a child and a vehicle. */
function gapArt() {
  const d = el('div', { class: 'art' });
  d.innerHTML = `<svg viewBox="0 0 520 170" aria-hidden="true">
    <circle cx="62" cy="50" r="15"/><path d="M42 144V92q0-20 20-20t20 20v52H67v-30H57v30z"/>
    <path d="M214 136V54q0-8 8-8h170q8 0 14 6l38 36 52 8q10 2 10 12v28z"/><path class="win" d="M334 60h54l28 28h-82z"/>
    <circle cx="266" cy="136" r="22"/><circle cx="446" cy="136" r="22"/><circle class="win" cx="266" cy="136" r="8"/><circle class="win" cx="446" cy="136" r="8"/>
    <path class="dim" d="M94 108h108M94 94v28M202 94v28"/><text x="148" y="86" text-anchor="middle">0.5 s</text>
    <path class="base" d="M0 160h520"/></svg>`;
  return d;
}

// ---------- Running ----------

function example() { leave(); void run(new ExampleSource(schoolGate(7))); }

async function start(open: (d: DetectorClient) => Promise<Source>, light: boolean, failed: Key) {
  let gone = false, source: Source | undefined, stage: Key = failed;
  const bar = el('progress', { max: 1, value: 0, 'aria-label': t('loading') });
  const render = () => show(render, el('section', { class: 'wait' }, el('h1', {}, t('loading')), bar, el('p', {}, t('loadingNote')), el('button', { class: 'secondary', onclick: home }, t('cancel'))));
  leave = () => { gone = true; source?.close(); };
  render();
  try {
    detector ??= new DetectorClient();
    detector.onProgress = f => { bar.value = f; };
    source = await open(detector); // asks for the camera while the tap is still fresh
    if (gone) return source.close();
    stage = 'errModel';
    await detector.load(light || !(await canRunAccurate()) ? 'yolox_nano' : 'yolox_tiny');
    if (!gone) await run(source);
  } catch (e) {
    console.error(e);
    source?.close();
    if (stage === 'errModel') detector = null;
    if (!gone) problem(stage);
  }
}

/** The accurate model sees far more cyclists and distant people, but needs a GPU to keep up. */
async function canRunAccurate() {
  const nav = navigator as any;
  if (nav.connection?.saveData) return false;
  return !!(await nav.gpu?.requestAdapter().catch(() => null));
}

function problem(key: Key) {
  const render = () => show(render, el('section', { class: 'wait' }, el('p', { class: 'lead', role: 'alert' }, t(key)),
    el('div', { class: 'actions' }, el('button', { class: 'primary', onclick: home }, t('retry')), el('button', { class: 'link', onclick: example }, t('example')))));
  render();
}

async function run(source: Source) {
  const tracker = new Tracker(), over = el('canvas', { class: 'over' });
  const people = el('dd', {}, '0'), vehicles = el('dd', {}, '0'), near = el('dd', {}, '0');
  const bar = el('progress', { max: source.duration ?? 1, value: 0 });
  const alarm = el('p', { class: 'alarm', role: 'status' });
  const stage = el('div', { class: 'stage', style: `aspect-ratio:${source.width}/${source.height};max-width:calc(62vh*${(source.width / source.height).toFixed(4)})` }, source.view, over, alarm);
  let gone = false;
  leave = () => { gone = true; source.close(); };
  const render = () => show(render, el('section', { class: 'run' },
    el('h1', {}, t(source.kind === 'camera' ? 'filming' : source.kind === 'file' ? 'analysing' : 'exampleRun')),
    stage, source.duration !== null && bar,
    el('dl', { class: 'counts' },
      el('div', {}, el('dt', {}, t('people')), people), el('div', {}, el('dt', {}, t('vehicles')), vehicles), el('div', { class: 'near' }, el('dt', {}, t('nearMisses')), near)),
    el('button', { class: 'primary', onclick: () => source.stop() }, t('stop')),
    source.kind === 'camera' && el('p', { class: 'note' }, t('keepStill'))));
  render();
  const steady = new Steadiness();

  let cam: Camera | null = null, camAt = -99, checked = 0, end = 0, hotUntil = 0;
  const hot = new Set<number>(), warned: number[] = [], kept: { t: number; c: HTMLCanvasElement }[] = [];
  await source.run(({ t: now, dets }) => {
    if (gone) return;
    end = now;
    tracker.update(dets, now);
    if (now > hotUntil) { hot.clear(); alarm.classList.remove('on'); }
    drawOverlay(over, tracker.active(now), source.width, source.height, hot);
    bar.value = now;
    if (now - checked < 1) return;
    checked = now;
    if (source.kind !== 'example' && steady.push(source.thumb())) { hotUntil = now + 4; alarm.textContent = t('movedLive'); alarm.classList.add('on'); }
    const px = tracker.all();
    // Calibration settles quickly, so it is refreshed less often as filming goes on.
    if (!cam || now - camAt > (camAt < 20 ? 3 : 20)) { cam = calibrate(personSamples(px, source.width, source.height), source.width, source.height); camAt = now; }
    const a = analyseTracks(groundTracks(px, cam, source.width, source.height), cam, now);
    people.textContent = String(a.people); vehicles.textContent = String(a.vehicles); near.textContent = String(a.nearMisses.length);
    for (const n of a.nearMisses) {
      if (now - n.t > 3 || warned.some(w => Math.abs(w - n.t) < 2)) continue;
      warned.push(n.t);
      if (source.kind === 'camera') void source.still(n.t).then(c => { if (c) kept.push({ t: n.t, c }); });
      hot.clear(); for (const i of [n.vehicleId, ...n.personIds]) hot.add(i);
      hotUntil = now + (source.kind === 'example' ? 5 : 2);
      alarm.textContent = `${t('tooClose')}: ${gapShort(n.gap)}`; alarm.classList.add('on');
      if (source.kind === 'camera' && n.level === 'danger') { beep(); navigator.vibrate?.(120); }
    }
  });
  if (gone) return;

  const px = tracker.all(), a = analyse(px, source.width, source.height, end);
  if (!a.people && !a.vehicles) { source.close(); return problem('errEmpty'); }
  const pics = new Map<NearMiss, HTMLCanvasElement>();
  for (const n of worst(a)) {
    const still = source.kind === 'camera'
      ? kept.filter(p => Math.abs(p.t - n.t) < 1).sort((p, q) => Math.abs(p.t - n.t) - Math.abs(q.t - n.t))[0]?.c
      : await source.still(n.t).catch(() => null);
    if (still) pics.set(n, eventPicture(still, n, px, source.width, source.kind !== 'example'));
  }
  source.close();
  if (!gone) result(a, pics, source.kind === 'example', steady.moves > 0);
}

let audio: AudioContext | null = null;
function beep() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.25, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    o.connect(g).connect(audio.destination); o.start(now); o.stop(now + 0.26);
  } catch { /* sound is optional */ }
}

home();
if ('serviceWorker' in navigator && !import.meta.env.DEV) navigator.serviceWorker.register('./sw.js').catch(() => {});
