/** Past checks, kept only on this device. No video, pictures or paths are stored. */
export type Site = 'school' | 'work' | 'road';
export interface SavedCheck {
  id: string; place: string; when: number; score: number; nearMisses: number; danger: number;
  people: number; vehicles: number; minutes: number; speed85: number | null; early: boolean;
  site?: Site;
  /** Human review: near-misses a person checked, how many were right, and how many the app missed. */
  checked?: number; right?: number; missed?: number;
}
/** Something that was changed on the road, so a later score can be read against it. */
export interface LoggedFix { id: string; place: string; when: number; fix: string }

const CHECKS = 'halfsecond.checks', FIXES = 'halfsecond.fixes';
const read = <T>(key: string): T[] => { try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (key: string, v: unknown[]) => { try { localStorage.setItem(key, JSON.stringify(v.slice(0, 500))); } catch { /* private mode */ } };

export const loadChecks = () => read<SavedCheck>(CHECKS);
export const saveCheck = (c: SavedCheck) => write(CHECKS, [c, ...loadChecks().filter(x => x.id !== c.id)].sort((a, b) => b.when - a.when));
export const deleteCheck = (id: string) => write(CHECKS, loadChecks().filter(c => c.id !== id));
export const loadFixes = () => read<LoggedFix>(FIXES);
export const saveFix = (f: LoggedFix) => write(FIXES, [f, ...loadFixes()]);
export const deleteFix = (id: string) => write(FIXES, loadFixes().filter(f => f.id !== id));

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
export const samePlace = (a: string, b: string) => norm(a) === norm(b);
export const previousCheck = (c: SavedCheck) =>
  c.place.trim() && !c.early ? loadChecks().filter(x => x.id !== c.id && !x.early && samePlace(x.place, c.place) && x.when < c.when)[0] : undefined;

export interface Gate { place: string; checks: SavedCheck[] }
/** Named places, most recently checked first. Checks inside are newest first. */
export function groupGates(checks: SavedCheck[]): Gate[] {
  const out: Gate[] = [];
  for (const c of [...checks].sort((a, b) => b.when - a.when)) {
    if (!c.place.trim()) continue;
    const g = out.find(x => samePlace(x.place, c.place));
    if (g) g.checks.push(c); else out.push({ place: c.place.trim(), checks: [c] });
  }
  return out;
}

/** One spreadsheet cell. Text that a spreadsheet could run as a formula is made harmless. */
const cell = (v: string | number | null | undefined) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: (string | number | null | undefined)[][]) => rows.map(r => r.map(cell).join(',')).join('\r\n');
