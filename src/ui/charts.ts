import { riskiest, stoppingDistance, type Bucket } from '../core/insights';
import { clock, el, tone } from './dom';
import { date, t } from './i18n';
import type { LoggedFix, SavedCheck } from './store';

const COLOR = { bad: '#c9261a', mid: '#f7b900', good: '#1a6b42' };
const figure = (svg: string, label: string) => { const f = el('div', { class: 'chart', role: 'img', 'aria-label': label }); f.innerHTML = svg; return f; };

/** Near-misses in each stretch of the recording, dangerous ones at the bottom. */
export function timelineChart(buckets: Bucket[]): HTMLElement {
  const W = 600, H = 190, base = 150, w = W / buckets.length, top = Math.max(2, ...buckets.map(b => b.danger + b.close)), unit = 112 / top, hot = riskiest(buckets);
  const bars = buckets.map((b, i) => {
    const n = b.danger + b.close, x = i * w + 3, bw = w - 6, y1 = base - b.danger * unit, y2 = y1 - b.close * unit;
    return `<rect x="${x}" y="${y1}" width="${bw}" height="${b.danger * unit}" fill="${COLOR.bad}"/><rect x="${x}" y="${y2}" width="${bw}" height="${b.close * unit}" fill="${COLOR.mid}"/>`
      + (n ? `<text x="${x + bw / 2}" y="${y2 - 8}" text-anchor="middle" font-weight="${b === hot ? 750 : 500}">${n}</text>` : '')
      + (i % Math.ceil(buckets.length / 6) === 0 ? `<text class="soft" x="${x}" y="${base + 26}">${clock(b.from)}</text>` : '');
  }).join('');
  return figure(`<svg viewBox="0 0 ${W} ${H}">${bars}<path d="M0 ${base}H${W}" stroke="#15181b" stroke-width="2"/></svg>`,
    buckets.map(b => `${clock(b.from)}: ${b.danger + b.close}`).join(', '));
}

/** Two roads, one above the other: metres needed to stop now, and at the chosen speed. */
export function stoppingChart(fastest: number, cap: number): HTMLElement {
  const a = stoppingDistance(fastest), b = stoppingDistance(Math.min(fastest, cap)), max = a * 1.18, X = (m: number) => (m / max) * 600;
  const row = (y: number, m: number, kmh: number, c: string) => `<text y="${y}" font-weight="600">${Math.round(kmh)} km/h</text><rect y="${y + 10}" width="${X(m)}" height="38" fill="${c}"/>
    <text x="${X(m) + 10}" y="${y + 38}" font-size="26" font-weight="750">${Math.round(m)} m</text>`;
  return figure(`<svg viewBox="0 0 660 160">${row(20, a, fastest, COLOR.bad)}${row(98, b, Math.min(fastest, cap), COLOR.good)}</svg>`, `${Math.round(a)} m, ${Math.round(b)} m`);
}

/** Scores at one gate, oldest first, with a flag wherever something on the road was changed. */
export function trendChart(checks: SavedCheck[], fixes: LoggedFix[]): HTMLElement {
  const s = checks.filter(c => !c.early).sort((a, b) => a.when - b.when).slice(-12);
  const W = 640, H = 270, x0 = 44, x1 = W - 30, y = (v: number) => 210 - v * 1.7;
  const x = (i: number) => (s.length === 1 ? (x0 + x1) / 2 : x0 + 26 + (i * (x1 - x0 - 52)) / (s.length - 1));
  const grid = [0, 50, 100].map(v => `<path d="M${x0} ${y(v)}H${x1}" stroke="#cdd3d1"/><text class="soft" x="${x0 - 8}" y="${y(v) + 6}" text-anchor="end">${v}</text>`).join('');
  const flags = fixes.map(f => {
    const after = s.findIndex(c => c.when > f.when);
    const fx = after === 0 ? x0 + 6 : after < 0 ? x1 - 4 : (x(after - 1) + x(after)) / 2;
    return `<path d="M${fx} ${y(0)}V${y(104)}" stroke="#15181b" stroke-width="2" stroke-dasharray="5 5"/><path d="M${fx} ${y(104)}l14 8l-14 8z" fill="#15181b"/>`;
  }).join('');
  const line = s.map((c, i) => `${i ? 'L' : 'M'}${x(i)} ${y(c.score)}`).join('');
  const dots = s.map((c, i) => `<circle cx="${x(i)}" cy="${y(c.score)}" r="9" fill="${COLOR[tone(c.score)]}" stroke="#15181b" stroke-width="2"/><text x="${x(i)}" y="${y(c.score) - 18}" text-anchor="middle" font-weight="750" font-size="24">${c.score}</text>`
    + (i === 0 || i === s.length - 1 ? `<text class="soft" x="${x(i)}" y="246" text-anchor="${s.length === 1 ? 'middle' : i ? 'end' : 'start'}">${date(c.when)}</text>` : '')).join('');
  return figure(`<svg viewBox="0 0 ${W} ${H}">${grid}${flags}<path d="${line}" fill="none" stroke="#15181b" stroke-width="3"/>${dots}</svg>`, `${t('trend')}: ${s.map(c => `${date(c.when)} ${c.score}`).join(', ')}`);
}
