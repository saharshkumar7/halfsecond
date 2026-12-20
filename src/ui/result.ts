import { recommend, type Fix } from '../core/fixes';
import { accuracyOf, applyReview, byVehicle, riskiest, timeline, whatIf, type Review } from '../core/insights';
import type { Analysis, NearMiss } from '../core/nearmiss';
import { stoppingChart, timelineChart } from './charts';
import { calm, clock, describe, download, downloadCsv, el, gapShort, nav, scoreOf, tone, toneOf, verdictOf } from './dom';
import { date, duration, t, type Key } from './i18n';
import { RoadView, shareCard } from './pictures';
import { printReport } from './report';
import { loadChecks, previousCheck, saveCheck, toCsv, type SavedCheck, type Site } from './store';

/** Near-misses shown one by one, most dangerous first. */
export const MAX_EVENTS = 12;
export const worst = (a: Analysis) => [...a.nearMisses].sort((x, y) => Number(y.level === 'danger') - Number(x.level === 'danger') || x.gap - y.gap).slice(0, MAX_EVENTS);

const SITES: Site[] = ['school', 'work', 'road'];
/** Some advice reads differently at a factory gate than at a school. */
const WORK_WORDING = new Set(['stagger', 'signs', 'heavy', 'slow', 'zebra']);
export const fixTitle = (id: string, site: Site) => t((site === 'work' && WORK_WORDING.has(id) ? `work_${id}` : `fix_${id}`) as Key);
export const fixWhy = (f: Fix, site: Site) => t((site === 'work' && WORK_WORDING.has(f.id) ? `workw_${f.id}` : `fixw_${f.id}`) as Key, f.vars);

export function summaryOf(c: SavedCheck) {
  return t(c.nearMisses === 0 ? 'sumNone' : c.nearMisses === 1 ? 'sumOne' : 'sumMany', { n: c.nearMisses, min: duration(c.minutes), people: c.people, vehicles: c.vehicles });
}

export function accuracyLine(c: { checked?: number; right?: number; missed?: number }): string {
  if (!c.checked) return '';
  return t('reviewed', { n: c.checked, right: c.right ?? 0 }) + (c.missed ? ` ${t('reviewMissed', { n: c.missed })}` : '');
}

export function result(full: Analysis, pics: Map<NearMiss, HTMLCanvasElement>, isExample: boolean, moved: boolean) {
  const review: Review = { verdicts: new Map(), missed: 0 };
  let a = full, fixes = recommend(full), cap = 20;
  const me: SavedCheck = {
    id: String(Date.now()), place: '', when: Date.now(), score: 0, nearMisses: 0, danger: 0, people: full.people, vehicles: full.vehicles,
    minutes: full.minutes, speed85: full.speed85, early: full.early, site: loadChecks()[0]?.site ?? 'school',
  };
  const update = () => {
    a = applyReview(full, review); fixes = recommend(a);
    Object.assign(me, { score: a.score, nearMisses: a.nearMisses.length, danger: a.nearMisses.filter(n => n.level === 'danger').length }, accuracyOf(review));
    if (!isExample) saveCheck(me);
  };
  update();

  const top = worst(full);
  let sel: NearMiss | null = top[0] ?? null, view: RoadView | null = null;
  nav.onLeave(() => view?.stop());
  const site = () => me.site ?? 'school';
  const placeName = () => (isExample ? t('exampleTag') : me.place.trim() || t('noPlace'));

  /** Redraws after a review answer without losing the reader's place or keyboard focus. */
  const redraw = (focus: string) => { const y = scrollY; update(); render(); scrollTo(0, y); document.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true }); };

  const render = () => {
    view?.stop();
    const map = el('canvas', { class: 'map', role: 'img', 'aria-label': t('map') });
    const road = view = new RoadView(map, a, n => (n.gap < 0.15 ? '<0.2' : n.gap.toFixed(1)));
    const pic = el('div', { class: 'pic' }), text = el('p', { class: 'what' }), list = el('div', { class: 'events' }), ask = el('div', { class: 'ask' });

    const pick = (n: NearMiss | null, play: boolean) => {
      sel = n;
      [...list.children].forEach((b, i) => b.setAttribute('aria-pressed', String(top[i] === n)));
      pic.replaceChildren(...(n && pics.has(n) ? [pics.get(n)!] : []));
      text.textContent = n ? describe(n) : '';
      if (n) {
        const said = review.verdicts.get(n);
        const answer = (v: boolean, key: Key) => el('button', {
          class: 'secondary small', id: `real-${v}`, 'aria-pressed': String(said === v),
          onclick: () => { if (said === v) review.verdicts.delete(n); else review.verdicts.set(n, v); redraw(`#real-${v}`); },
        }, t(key));
        ask.replaceChildren(el('p', {}, el('b', {}, t('review'))), el('div', { class: 'row' }, answer(true, 'yes'), answer(false, 'no')), el('p', { class: 'note', role: 'status' }, said === false ? t('removed') : ''));
      }
      if (n && play && !calm) road.play(n); else { road.stop(); road.draw(n, null); }
    };
    list.append(...top.map(n => el('button', { class: `${n.level}${review.verdicts.get(n) === false ? ' gone' : ''}`, onclick: () => pick(n, true) },
      el('b', {}, gapShort(n.gap)), el('span', {}, `${t(n.vehicle as Key)}, ${Math.round(n.speed)} km/h`))));

    const missed = el('input', { type: 'number', min: 0, max: 99, value: String(review.missed), inputMode: 'numeric', onchange: () => { review.missed = Math.max(0, Math.min(99, Math.floor(Number(missed.value)) || 0)); redraw('#missed'); }, id: 'missed' });

    show(road, map, list, text, pic, ask, missed);
    drawCompare();
    pick(sel, false);
  };

  // ---------- Before and after ----------
  const compare = el('div', { class: 'compare' });
  const drawCompare = () => {
    const old = previousCheck(me);
    if (!old) return compare.replaceChildren(el('p', { class: 'note' }, t('compareNote')));
    const d = me.score - old.score, rate = (c: SavedCheck) => Math.round((100 * c.nearMisses) / Math.max(1, c.people));
    const cell = (k: Key, c: SavedCheck) => el('div', {}, el('small', {}, t(k)), el('b', { class: tone(c.score) }, String(c.score)), el('small', {}, `${rate(c)} ${t('per100')}`));
    compare.replaceChildren(el('div', { class: 'pair' }, cell('before', old), cell('now', me)),
      el('p', {}, t(d > 5 ? 'better' : d < -5 ? 'worse' : 'sameAs', { date: date(old.when) })),
      el('button', { class: 'link', onclick: () => nav.gate(me.place) }, t('openGate')));
  };

  // ---------- Sharing ----------
  const share = async () => {
    const blob = await shareCard({
      place: placeName(), date: date(me.when), score: scoreOf(me), scoreLabel: me.early ? '' : t('outOf'), verdict: t(verdictOf(me)), summary: summaryOf(me),
      fixTitle: t('fixes'), fixes: fixes.length ? fixes.map(f => fixTitle(f.id, site())) : [t(me.early ? 'noFixYet' : 'noFix')],
      note: isExample ? t('simulated') : me.early ? t('noScore') : a.reliable ? t('trust1') : t('early'),
    }, toneOf(me) === 'bad');
    const f = new File([blob], 'halfsecond.png', { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
      try { return await navigator.share({ files: [f] }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    download(blob, 'halfsecond.png');
  };
  const letter = async (status: HTMLElement) => {
    const body = t('letterText', { place: placeName(), date: date(me.when), min: duration(me.minutes), people: me.people, vehicles: me.vehicles, n: me.nearMisses, danger: me.danger, fixes: fixes.map((f, i) => `${i + 1}. ${fixTitle(f.id, site())}`).join('\n') });
    try { await navigator.clipboard.writeText(body); status.textContent = t('copied'); }
    catch { const box = el('textarea', { value: body, readOnly: true, rows: 14, 'aria-label': t('letter') }); status.replaceChildren(box); box.select(); }
  };
  const csv = () => downloadCsv(toCsv([
    ['time', 'gap_seconds', 'speed_kmh', 'level', 'vehicle', 'people', 'person_says_real'],
    ...full.nearMisses.map(n => { const v = review.verdicts.get(n); return [clock(n.t), n.gap.toFixed(2), Math.round(n.speed), n.level, n.vehicle, n.personIds.length, v === undefined ? '' : v ? 'yes' : 'no']; }),
  ]), 'halfsecond-near-misses.csv');

  const show = (road: RoadView, map: HTMLCanvasElement, list: HTMLElement, text: HTMLElement, pic: HTMLElement, ask: HTMLElement, missed: HTMLElement) => {
    const status = el('div', { class: 'note', role: 'status' });
    const place = el('input', { type: 'text', value: me.place, placeholder: t('placeHint'), maxLength: 60, oninput: () => { me.place = place.value; saveCheck(me); drawCompare(); } });
    const [endA, endB] = t('rulerEnds').split('|'), acc = accuracyLine(me);
    nav.show(render,
      el('section', { class: `score ${toneOf(me)}` },
        el('p', { class: 'where' }, `${placeName()} · ${date(me.when)}`),
        el('div', { class: 'big' }, el('b', {}, scoreOf(me)), el('div', {}, el('small', {}, me.early ? t('score') : `${t('score')}, ${t('outOf')}`), el('h1', {}, t(verdictOf(me))))),
        el('p', { class: 'lead' }, summaryOf(me)),
        isExample ? el('p', { class: 'flag' }, t('simulated')) : !a.reliable && el('p', { class: 'flag' }, t(me.early ? 'noScore' : 'early')),
        moved && el('p', { class: 'flag' }, t('movedNote'))),
      el('div', { class: 'cols' },
        top.length > 0 && el('section', {}, el('h2', {}, t('ruler')),
          el('div', { class: 'ruler', role: 'img', 'aria-label': a.nearMisses.map(n => gapShort(n.gap)).join(', ') }, ...a.nearMisses.map(n => el('i', { style: `left:${(n.gap / 3) * 100}%` }))),
          el('div', { class: 'ends' }, el('span', {}, endA), el('span', {}, endB)), el('p', { class: 'note' }, t('rulerNote')),
          list, text, pic, ask),
        el('section', {}, el('h2', {}, t('map')), map, el('div', { class: 'under' }, el('p', { class: 'note' }, t('mapNote')), sel && el('button', { class: 'secondary small', onclick: () => sel && road.play(sel) }, t('replay'))), when())),
      a.nearMisses.length > 0 && speedLab(),
      el('section', {}, el('h2', {}, t('fixes')), fixes.length
        ? el('ol', { class: 'fixes' }, ...fixes.map(f => el('li', {}, el('h3', {}, fixTitle(f.id, site())), el('p', {}, fixWhy(f, site())), el('small', { class: 'cost' }, t(f.cost)))))
        : el('p', {}, t(me.early ? 'noFixYet' : 'noFix'))),
      !isExample && el('section', {}, el('h2', {}, t('compare')),
        el('div', { class: 'fields' }, el('label', { class: 'field' }, t('place'), place),
          el('label', { class: 'field' }, t('site'), el('select', { onchange: (e: Event) => { me.site = (e.target as HTMLSelectElement).value as Site; redraw('select'); } }, ...SITES.map(s => el('option', { value: s, selected: s === site() }, t(`site_${s}` as Key)))))),
        compare),
      el('section', {}, el('h2', {}, t('trust')),
        a.camera.quality === 'rough' && el('p', { class: 'note' }, t('roughDist')), ...(['trust1', 'trust2', 'trust3'] as const).map(k => el('p', { class: 'note' }, t(k))),
        el('label', { class: 'field short' }, t('missed'), missed), el('p', { class: 'note' }, t('missedNote')), acc && el('p', { class: 'tally' }, acc)),
      el('section', { class: 'actions' },
        el('button', { class: 'primary', onclick: () => void share() }, t('share')),
        el('button', { class: 'secondary', onclick: () => printReport({ a, me, fixes, pics, isExample, moved, placeName: placeName(), site: site() }) }, t('report')),
        // No letter without real evidence behind it.
        !isExample && me.nearMisses > 0 && el('button', { class: 'secondary', onclick: () => void letter(status) }, t('letter')),
        full.nearMisses.length > 0 && el('button', { class: 'link', onclick: csv }, t('csv')),
        el('button', { class: 'link', onclick: nav.home }, t('again')), status));
  };

  const when = () => {
    if (a.nearMisses.length < 2) return null;
    const buckets = timeline(a.nearMisses, a.minutes * 60), hot = riskiest(buckets);
    return el('div', { class: 'when' }, el('h2', {}, t('when')), timelineChart(buckets),
      hot && el('p', {}, t('whenPeak', { a: clock(hot.from), b: clock(hot.to), n: hot.danger + hot.close })),
      el('p', { class: 'note' }, `${t('who')} ${byVehicle(a.nearMisses).map(v => `${t(v.kind as Key)} ${v.n}`).join(', ')}.`));
  };

  const speedLab = () => {
    const out = el('div', {}), label = el('span', {}), fastest = Math.round(Math.max(...a.nearMisses.map(n => n.speed)));
    const max = Math.max(30, Math.min(60, Math.ceil(fastest / 5) * 5));
    const draw = () => {
      const w = whatIf(a.nearMisses, cap)!;
      label.textContent = t('whatifSlider', { n: cap });
      out.replaceChildren(stoppingChart(w.fastest, cap), el('p', { class: 'what' }, w.affected ? t('whatifLine', { a: Math.round(w.before), b: Math.round(w.after), n: w.affected, total: a.nearMisses.length }) : t('whatifSame')));
    };
    cap = Math.min(cap, max);
    const range = el('input', { type: 'range', min: 10, max, step: 5, value: String(cap), oninput: () => { cap = Number(range.value); draw(); } });
    draw();
    return el('section', { class: 'lab' }, el('h2', {}, t('whatif')), el('label', { class: 'field' }, label, range), out, el('p', { class: 'note' }, t('whatifNote')));
  };

  render();
  scrollTo(0, 0);
  if (sel && !calm) (view as RoadView | null)?.play(sel);
}
