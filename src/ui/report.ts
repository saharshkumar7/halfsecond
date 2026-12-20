import type { Fix } from '../core/fixes';
import { riskiest, timeline, whatIf } from '../core/insights';
import type { Analysis, NearMiss } from '../core/nearmiss';
import { stoppingChart, timelineChart } from './charts';
import { clock, describe, el, gapShort, scoreOf, toneOf, verdictOf } from './dom';
import { date, duration, t } from './i18n';
import { RoadView } from './pictures';
import { accuracyLine, fixTitle, fixWhy, summaryOf, worst } from './result';
import type { SavedCheck, Site } from './store';

interface Parts { a: Analysis; me: SavedCheck; fixes: Fix[]; pics: Map<NearMiss, HTMLCanvasElement>; isExample: boolean; moved: boolean; placeName: string; site: Site }

/** A two-page A4 report made for a principal, a safety officer or the traffic police. The browser saves it as a PDF. */
export function buildReport({ a, me, fixes, pics, isExample, moved, placeName, site }: Parts): HTMLElement {
  const img = (c: HTMLCanvasElement, alt: string) => el('img', { src: c.toDataURL('image/jpeg', 0.88), alt });
  const map = el('canvas'), events = worst(a).slice(0, 4), secs = a.minutes * 60, buckets = timeline(a.nearMisses, secs), hot = riskiest(buckets), w = whatIf(a.nearMisses, 20), acc = accuracyLine(me);
  new RoadView(map, a, n => n.gap.toFixed(1)).draw(null, null);
  const fact = (v: string, k: string) => el('div', {}, el('b', {}, v), el('span', {}, k));
  return el('article', { class: 'report' },
    el('header', {}, el('b', {}, 'HalfSecond'), el('span', {}, date(me.when))),
    el('h1', {}, `${t('repTitle')}: ${placeName}`),
    isExample && el('p', { class: 'warn' }, t('simulated')),
    el('div', { class: `repscore ${toneOf(me)}` }, el('b', {}, scoreOf(me)), el('div', {}, el('h2', {}, t(verdictOf(me))), el('p', {}, summaryOf(me)))),
    (me.early || !a.reliable) && !isExample && el('p', { class: 'warn' }, t(me.early ? 'noScore' : 'early')),
    moved && el('p', { class: 'warn' }, t('movedNote')),
    el('div', { class: 'facts' },
      fact(duration(a.minutes), t('repFilmed')), fact(String(me.people), t('people')), fact(String(me.vehicles), t('vehicles')),
      fact(String(me.danger), t('repDanger')), me.speed85 !== null && fact(`${Math.round(me.speed85)} km/h`, t('repSpeed'))),
    events.length > 0 && el('section', {}, el('h2', {}, t('repClosest')), el('div', { class: 'repevents' }, ...events.map(n => el('div', {}, pics.has(n) && img(pics.get(n)!, ''), el('p', {}, el('b', {}, `${gapShort(n.gap)}, ${clock(n.t)} `), describe(n)))))),
    el('section', {}, el('h2', {}, t('fixes')), fixes.length
      ? el('ol', {}, ...fixes.map(f => el('li', {}, el('b', {}, fixTitle(f.id, site)), ' ', fixWhy(f, site), ` (${t(f.cost)})`)))
      : el('p', {}, t(me.early ? 'noFixYet' : 'noFix'))),
    el('div', { class: 'reptwo' },
      el('section', {}, el('h2', {}, t('map')), img(map, t('map')), el('p', {}, t('mapNote'))),
      a.nearMisses.length > 1 && el('section', {}, el('h2', {}, t('when')), timelineChart(buckets), hot && el('p', {}, t('whenPeak', { a: clock(hot.from), b: clock(hot.to), n: hot.danger + hot.close })))),
    w && w.affected > 0 && el('section', {}, el('h2', {}, `${t('whatif')} (20 km/h)`), el('div', { class: 'repchart' }, stoppingChart(w.fastest, 20)), el('p', {}, `${t('whatifLine', { a: Math.round(w.before), b: Math.round(w.after), n: w.affected, total: a.nearMisses.length })} ${t('whatifNote')}`)),
    el('section', { class: 'small' }, el('h2', {}, t('trust')), el('p', {}, [acc, a.camera.quality === 'rough' && t('roughDist'), t('trust1'), t('trust2'), t('trust3')].filter(Boolean).join(' '))),
    el('div', { class: 'sign' }, el('span', {}, t('repSign')), el('span', {}, t('repDate'))));
}

export function printReport(p: Parts) {
  document.querySelector('.report')?.remove();
  const r = buildReport(p);
  document.body.append(r);
  // The PDF takes its file name from the page title.
  const title = document.title;
  document.title = `HalfSecond ${p.placeName} ${new Date(p.me.when).toISOString().slice(0, 10)}`;
  addEventListener('afterprint', () => { document.title = title; }, { once: true });
  void Promise.all([...r.querySelectorAll('img')].map(i => i.decode().catch(() => {}))).then(() => print());
}
