import { trendChart } from './charts';
import { downloadCsv, el, nav, scoreOf, tone, toneOf } from './dom';
import { date, t, type Key } from './i18n';
import { accuracyLine, fixTitle } from './result';
import { deleteCheck, deleteFix, groupGates, loadChecks, loadFixes, samePlace, saveFix, toCsv, type SavedCheck } from './store';

const LOGGABLE = ['slow', 'zebra', 'warden', 'heavy', 'bikes', 'stagger', 'signs'] as const;
/** Today as the date picker writes it, in the person's own time zone. */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function checksCsv(checks: SavedCheck[]) {
  return toCsv([
    ['place', 'type', 'date', 'score', 'near_misses', 'dangerous', 'people', 'vehicles', 'minutes', 'speed_85_percent_kmh', 'checked_by_person', 'right', 'missed_by_app'],
    ...checks.map(c => [c.place, c.site ?? 'school', new Date(c.when).toISOString(), c.early ? '' : c.score, c.nearMisses, c.danger, c.people, c.vehicles, c.minutes.toFixed(1), c.speed85 === null ? '' : Math.round(c.speed85), c.checked ?? 0, c.right ?? 0, c.missed ?? 0]),
  ]);
}

/** Everything known about one place: scores over time, and what was changed on the road. */
export function gate(place: string) {
  const g = groupGates(loadChecks()).find(x => samePlace(x.place, place));
  if (!g) return nav.home();
  const fixes = loadFixes().filter(f => samePlace(f.place, place)).sort((a, b) => a.when - b.when);
  const scored = g.checks.filter(c => !c.early), site = g.checks[0].site ?? 'school';
  const last = fixes[fixes.length - 1], before = last && scored.find(c => c.when < last.when), after = last && scored.find(c => c.when > last.when);
  const render = () => gate(place);

  const what = el('select', {}, ...LOGGABLE.map(f => el('option', { value: f }, fixTitle(f, site)))), day = el('input', { type: 'date', value: today(), max: today() });
  const log = (e: Event) => {
    e.preventDefault();
    // Midday, so a check filmed the same afternoon counts as after the change.
    const when = new Date(`${day.value || today()}T12:00`).getTime();
    saveFix({ id: String(Date.now()), place: g.place, when, fix: what.value });
    render();
  };

  nav.show(render,
    el('section', {}, el('h1', {}, g.place), el('p', { class: 'lead' }, t(g.checks.length === 1 ? 'gateSum1' : 'gateSum', { n: g.checks.length })),
      scored.length ? el('div', {}, el('h2', { class: 'space' }, t('trend')), trendChart(scored, fixes)) : el('p', { class: 'note' }, t('noScore')),
      last && before && after
        ? el('div', { class: 'compare' }, el('div', { class: 'pair' }, ...([['before', before], ['after', after]] as const).map(([k, c]) => el('div', {}, el('small', {}, t(k)), el('b', { class: tone(c.score) }, String(c.score)), el('small', {}, date(c.when))))),
            el('p', {}, t(after.score - before.score > 5 ? 'fixWorked' : 'fixNot', { fix: fixTitle(last.fix, site) })), el('p', { class: 'note' }, t('fixCaution')))
        : last && el('p', { class: 'note' }, t('fixWait'))),
    el('section', {}, el('h2', {}, t('logFix')), el('p', { class: 'note' }, t('logFixNote')),
      el('form', { class: 'fields', onsubmit: log }, el('label', { class: 'field' }, t('logWhat'), what), el('label', { class: 'field' }, t('logWhen'), day), el('button', { class: 'secondary' }, t('logAdd'))),
      fixes.length > 0 && el('ul', { class: 'past' }, ...fixes.map(f => el('li', {}, el('span', { class: 'grow' }, el('b', {}, fixTitle(f.fix, site)), el('small', {}, date(f.when))),
        el('button', { class: 'link', 'aria-label': `${t('remove')}: ${fixTitle(f.fix, site)}`, onclick: () => { deleteFix(f.id); render(); } }, t('remove')))))),
    el('section', {}, el('h2', {}, t('past')), el('ul', { class: 'past' }, ...g.checks.map(c => checkRow(c, render))),
      el('div', { class: 'actions space' }, el('button', { class: 'secondary', onclick: () => downloadCsv(checksCsv(g.checks), 'halfsecond-checks.csv') }, t('csv')), el('button', { class: 'link', onclick: nav.home }, t('home')))));
  scrollTo(0, 0);
}

export function checkRow(c: SavedCheck, after: () => void) {
  const name = c.place.trim() || t('noPlace'), acc = accuracyLine(c);
  return el('li', {},
    el('span', { class: `chip ${toneOf(c)}` }, scoreOf(c)),
    el('span', { class: 'grow' }, el('b', {}, date(c.when)), el('small', {}, `${c.nearMisses} ${t('nearMisses')}, ${c.people} ${t('people')}`), acc && el('small', {}, acc)),
    el('button', { class: 'link', 'aria-label': `${t('remove')}: ${name}, ${date(c.when)}`, onclick: () => { if (confirm(t('removeAsk'))) { deleteCheck(c.id); after(); } } }, t('remove')));
}

/** Gates on the home screen: newest score, and how it moved since the check before. */
export function gateList() {
  const all = loadChecks(), gates = groupGates(all), loose = all.filter(c => !c.place.trim());
  return [
    gates.length > 0 && el('section', {}, el('h2', {}, t('gates')), el('ul', { class: 'past' }, ...gates.map(g => {
      const s = g.checks.filter(c => !c.early), now = s[0] ?? g.checks[0], d = s.length > 1 ? s[0].score - s[1].score : 0;
      const move: Key | null = d > 5 ? 'up' : d < -5 ? 'down' : null;
      return el('li', {}, el('button', { class: 'gate', onclick: () => nav.gate(g.place) }, el('span', { class: `chip ${toneOf(now)}` }, scoreOf(now)),
        el('span', { class: 'grow' }, el('b', {}, g.place), el('small', {}, `${t(g.checks.length === 1 ? 'gateSum1' : 'gateSum', { n: g.checks.length })}${move ? ` ${t(move, { n: Math.abs(d) })}` : ''}`)), el('span', { class: 'go' }, t('open'))));
    })), all.length > 1 && el('button', { class: 'link', onclick: () => downloadCsv(checksCsv(all), 'halfsecond-checks.csv') }, t('csvAll'))),
    loose.length > 0 && el('section', {}, el('h2', {}, t('loose')), el('ul', { class: 'past' }, ...loose.map(c => checkRow(c, nav.home)))),
  ];
}
