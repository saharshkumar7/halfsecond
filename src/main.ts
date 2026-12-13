import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import './style.css';
import { calibrate, type Camera } from './core/calibrate';
import { recommend } from './core/fixes';
import { analyse, analyseTracks, groundTracks, personSamples, type Analysis, type NearMiss } from './core/nearmiss';
import { schoolGate } from './core/scenario';
import { Tracker } from './core/tracker';
import { date, duration, getLang, setLang, t, type Key } from './ui/i18n';
import { drawOverlay, eventPicture, RoadView, shareCard } from './ui/pictures';
import { CameraSource, ExampleSource, FileSource, type Source } from './ui/sources';
import { deleteCheck, loadChecks, previousCheck, saveCheck, type SavedCheck } from './ui/store';
import { DetectorClient } from './vision/client';

const app = document.getElementById('app')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let detector: DetectorClient | null = null;
let rerender: () => void = home;
let leave: () => void = () => {};

type Child = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = String(v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v as EventListener);
    else if (k in n && k !== 'style') (n as any)[k] = v;
    else n.setAttribute(k, String(v));
  }
  n.append(...kids.filter((x): x is Node | string => !!x));
  return n;
}

function show(render: () => void, ...kids: Child[]) {
  rerender = render;
  const other = getLang() === 'en' ? 'hi' : 'en';
  app.replaceChildren(
    el('header', { class: 'bar' },
      el('button', { class: 'brand', onclick: home, 'aria-label': `HalfSecond, ${t('home')}` }, el('span', { class: 'mark', 'aria-hidden': 'true' }), 'HalfSecond'),
      el('button', { class: 'lang', lang: other, onclick: () => { setLang(other); rerender(); } }, t('lang'))),
    el('main', {}, ...kids));
}

const verdict = (s: number): Key => (s < 40 ? 'vDanger' : s < 70 ? 'vWork' : s < 90 ? 'vOk' : 'vCalm');
const tone = (s: number) => (s < 40 ? 'bad' : s < 70 ? 'mid' : 'good');
type Scored = { score: number; early: boolean };
const verdictOf = (c: Scored): Key => (c.early ? 'vEarly' : verdict(c.score));
const toneOf = (c: Scored) => (c.early ? 'mid' : tone(c.score));
const scoreOf = (c: Scored) => (c.early ? '?' : String(c.score));
const gapShort = (g: number) => (g < 0.15 ? '<0.2 s' : `${g.toFixed(1)} s`);

// ---------- Home ----------

function home() {
  leave(); leave = () => {};
  let light = false;
  const file = el('input', { type: 'file', accept: 'video/*', hidden: true, onchange: () => { const f = file.files?.[0]; if (f) void start(d => new FileSource(d, f).open(), light, 'errVideo'); } });
  const past = loadChecks();
  show(home,
    el('section', { class: 'hero' },
      el('h1', {}, t('tagline')),
      gapArt(),
      el('p', { class: 'lead' }, t('intro')),
      el('div', { class: 'actions' },
        el('button', { class: 'primary', onclick: () => void start(d => new CameraSource(d).open(), light, 'errCamera') }, t('film')),
        el('button', { class: 'secondary', onclick: () => file.click() }, t('upload')),
        el('button', { class: 'link', onclick: example }, t('example'))), file),
    past.length > 0 && el('section', {}, el('h2', {}, t('past')), el('ul', { class: 'past' }, ...past.map(pastRow))),
    el('section', {}, el('h2', {}, t('how')),
      el('ol', { class: 'steps' }, el('li', {}, t('how1')), el('li', {}, t('how2')), el('li', {}, t('how3'))),
      el('label', { class: 'check' },
        el('input', { type: 'checkbox', onchange: (e: Event) => { light = (e.target as HTMLInputElement).checked; } }),
        el('span', {}, el('b', {}, t('light')), el('small', {}, t('lightNote'))))),
    el('section', { class: 'quiet' }, el('p', {}, t('private')), el('p', {}, t('permission'))));
}

function pastRow(c: SavedCheck) {
  const name = c.place || t('noPlace');
  return el('li', {},
    el('span', { class: `chip ${toneOf(c)}` }, scoreOf(c)),
    el('span', { class: 'grow' }, el('b', {}, name), el('small', {}, `${date(c.when)} · ${c.nearMisses} ${t('nearMisses')}`)),
    el('button', { class: 'link', 'aria-label': `${t('remove')}: ${name}`, onclick: () => { if (confirm(t('removeAsk'))) { deleteCheck(c.id); home(); } } }, t('remove')));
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
  if (!gone) result(a, pics, source.kind === 'example');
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

// ---------- Result ----------

const worst = (a: Analysis) => [...a.nearMisses].sort((x, y) => Number(y.level === 'danger') - Number(x.level === 'danger') || x.gap - y.gap).slice(0, 5);

function describe(n: NearMiss) {
  const who = n.personIds.length > 1 ? t('nPeople', { n: n.personIds.length }) : t('onePerson');
  const v = { vehicle: t(n.vehicle as Key), speed: Math.round(n.speed), who };
  return n.gap < 0.15 ? t('eventZero', v) : t('event', { ...v, gap: t('sec', { n: n.gap.toFixed(1) }) });
}

function result(a: Analysis, pics: Map<NearMiss, HTMLCanvasElement>, isExample: boolean) {
  const me: SavedCheck = {
    id: String(Date.now()), place: '', when: Date.now(), score: a.score, nearMisses: a.nearMisses.length,
    danger: a.nearMisses.filter(n => n.level === 'danger').length, people: a.people, vehicles: a.vehicles, minutes: a.minutes, speed85: a.speed85, early: a.early,
  };
  if (!isExample) saveCheck(me);
  const top = worst(a), fixes = recommend(a);
  let sel: NearMiss | null = top[0] ?? null, view: RoadView | null = null;
  leave = () => view?.stop();
  const fixTitle = (id: string) => t(`fix_${id}` as Key);
  const summary = () => t(me.nearMisses === 0 ? 'sumNone' : me.nearMisses === 1 ? 'sumOne' : 'sumMany', { n: me.nearMisses, min: duration(me.minutes), people: me.people, vehicles: me.vehicles });
  const placeName = () => (isExample ? t('exampleTag') : me.place || t('noPlace'));

  const render = () => {
    view?.stop();
    const map = el('canvas', { class: 'map', role: 'img', 'aria-label': t('map') });
    const road = view = new RoadView(map, a, n => (n.gap < 0.15 ? '<0.2' : n.gap.toFixed(1)));
    const pic = el('div', { class: 'pic' }), text = el('p', { class: 'what' }), list = el('div', { class: 'events' });
    const pick = (n: NearMiss | null, play: boolean) => {
      sel = n;
      [...list.children].forEach((b, i) => b.setAttribute('aria-pressed', String(top[i] === n)));
      pic.replaceChildren(...(n && pics.has(n) ? [pics.get(n)!] : []));
      text.textContent = n ? describe(n) : '';
      if (n && play && !calm) road.play(n); else { road.stop(); road.draw(n, null); }
    };
    list.append(...top.map(n => el('button', { class: n.level, onclick: () => pick(n, true) }, el('b', {}, gapShort(n.gap)), el('span', {}, `${t(n.vehicle as Key)}, ${Math.round(n.speed)} km/h`))));

    const compare = el('div', { class: 'compare' });
    const drawCompare = () => {
      const old = previousCheck(me);
      if (!old) return compare.replaceChildren(el('p', { class: 'note' }, t('compareNote')));
      const d = me.score - old.score, rate = (c: SavedCheck) => Math.round((100 * c.nearMisses) / Math.max(1, c.people));
      const cell = (k: Key, c: SavedCheck) => el('div', {}, el('small', {}, t(k)), el('b', { class: tone(c.score) }, String(c.score)), el('small', {}, `${rate(c)} ${t('per100')}`));
      compare.replaceChildren(el('div', { class: 'pair' }, cell('before', old), cell('now', me)), el('p', {}, t(d > 5 ? 'better' : d < -5 ? 'worse' : 'sameAs', { date: date(old.when) })));
    };
    const place = el('input', { type: 'text', value: me.place, placeholder: t('placeHint'), maxLength: 60, oninput: () => { me.place = place.value; saveCheck(me); drawCompare(); } });

    const status = el('div', { class: 'note', role: 'status' });
    const share = async () => {
      const blob = await shareCard({
        place: placeName(), date: date(me.when), score: scoreOf(me), scoreLabel: me.early ? '' : t('outOf'), verdict: t(verdictOf(me)), summary: summary(),
        fixTitle: t('fixes'), fixes: fixes.length ? fixes.map(f => fixTitle(f.id)) : [t(me.early ? 'noFixYet' : 'noFix')], note: isExample ? t('simulated') : me.early ? t('noScore') : a.reliable ? t('trust1') : t('early'),
      }, toneOf(me) === 'bad');
      const f = new File([blob], 'halfsecond.png', { type: 'image/png' });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
        try { return await navigator.share({ files: [f] }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      el('a', { href: url, download: 'halfsecond.png' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    const letter = async () => {
      const body = t('letterText', { place: placeName(), date: date(me.when), min: duration(me.minutes), people: me.people, vehicles: me.vehicles, n: me.nearMisses, danger: me.danger, fixes: fixes.map((f, i) => `${i + 1}. ${fixTitle(f.id)}`).join('\n') });
      try { await navigator.clipboard.writeText(body); status.textContent = t('copied'); }
      catch { const box = el('textarea', { value: body, readOnly: true, rows: 14, 'aria-label': t('letter') }); status.replaceChildren(box); box.select(); }
    };

    const [endA, endB] = t('rulerEnds').split('|');
    show(render,
      el('section', { class: `score ${toneOf(me)}` },
        el('p', { class: 'where' }, `${placeName()} · ${date(me.when)}`),
        el('div', { class: 'big' }, el('b', {}, scoreOf(me)), el('div', {}, el('small', {}, me.early ? t('score') : `${t('score')}, ${t('outOf')}`), el('h1', {}, t(verdictOf(me))))),
        el('p', { class: 'lead' }, summary()),
        isExample ? el('p', { class: 'flag' }, t('simulated')) : !a.reliable && el('p', { class: 'flag' }, t(me.early ? 'noScore' : 'early'))),
      el('div', { class: 'cols' },
        top.length > 0 && el('section', {}, el('h2', {}, t('ruler')),
          el('div', { class: 'ruler', role: 'img', 'aria-label': a.nearMisses.map(n => gapShort(n.gap)).join(', ') }, ...a.nearMisses.map(n => el('i', { style: `left:${(n.gap / 3) * 100}%` }))),
          el('div', { class: 'ends' }, el('span', {}, endA), el('span', {}, endB)), el('p', { class: 'note' }, t('rulerNote')),
          list, text, pic),
        el('section', {}, el('h2', {}, t('map')), map, el('div', { class: 'under' }, el('p', { class: 'note' }, t('mapNote')), sel && el('button', { class: 'secondary small', onclick: () => sel && road.play(sel) }, t('replay'))))),
      el('section', {}, el('h2', {}, t('fixes')), fixes.length
        ? el('ol', { class: 'fixes' }, ...fixes.map(f => el('li', {}, el('h3', {}, fixTitle(f.id)), el('p', {}, t(`fixw_${f.id}` as Key, f.vars)), el('small', { class: 'cost' }, t(f.cost)))))
        : el('p', {}, t(me.early ? 'noFixYet' : 'noFix'))),
      !isExample && el('section', {}, el('h2', {}, t('compare')), el('label', { class: 'field' }, t('place'), place), compare),
      el('section', { class: 'actions' }, el('button', { class: 'primary', onclick: () => void share() }, t('share')), // No letter without real evidence behind it.
        !isExample && me.nearMisses > 0 && el('button', { class: 'secondary', onclick: () => void letter() }, t('letter')), el('button', { class: 'link', onclick: home }, t('again')), status),
      el('section', { class: 'quiet' }, el('h2', {}, t('trust')), a.camera.quality === 'rough' && el('p', {}, t('roughDist')), el('p', {}, t('trust1')), el('p', {}, t('trust2')), el('p', {}, t('trust3'))));
    drawCompare();
    pick(sel, false);
  };
  render();
  scrollTo(0, 0);
  if (sel && !calm) (view as RoadView | null)?.play(sel);
}

home();
if ('serviceWorker' in navigator && !import.meta.env.DEV) navigator.serviceWorker.register('./sw.js').catch(() => {});
