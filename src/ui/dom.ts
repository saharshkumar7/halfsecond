import type { NearMiss } from '../core/nearmiss';
import { t, type Key } from './i18n';

export type Child = Node | string | null | undefined | false;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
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

/** Filled in by main.ts, so screens can open each other without importing each other. */
export const nav = {
  show: (_render: () => void, ..._kids: Child[]) => {},
  home: () => {},
  gate: (_place: string) => {},
  onLeave: (_f: () => void) => {},
};

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/** The mark at the start makes Excel read Hindi correctly. */
export const downloadCsv = (csv: string, name: string) => download(new Blob(['\ufeff', csv], { type: 'text/csv' }), name);

export interface Scored { score: number; early: boolean }
export const tone = (s: number) => (s < 40 ? 'bad' : s < 70 ? 'mid' : 'good');
export const verdictOf = (c: Scored): Key => (c.early ? 'vEarly' : c.score < 40 ? 'vDanger' : c.score < 70 ? 'vWork' : c.score < 90 ? 'vOk' : 'vCalm');
export const toneOf = (c: Scored) => (c.early ? 'mid' : tone(c.score));
export const scoreOf = (c: Scored) => (c.early ? '?' : String(c.score));
export const gapShort = (g: number) => (g < 0.15 ? '<0.2 s' : `${g.toFixed(1)} s`);
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

export function describe(n: NearMiss) {
  const who = n.personIds.length > 1 ? t('nPeople', { n: n.personIds.length }) : t('onePerson');
  const v = { vehicle: t(n.vehicle as Key), speed: Math.round(n.speed), who };
  return n.gap < 0.15 ? t('eventZero', v) : t('event', { ...v, gap: t('sec', { n: n.gap.toFixed(1) }) });
}
