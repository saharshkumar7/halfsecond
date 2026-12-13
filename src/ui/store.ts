/** Past checks, kept only on this device. No video, pictures or paths are stored. */
export interface SavedCheck {
  id: string; place: string; when: number; score: number; nearMisses: number; danger: number;
  people: number; vehicles: number; minutes: number; speed85: number | null; early: boolean;
}
const KEY = 'halfsecond.checks';
export const loadChecks = (): SavedCheck[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const write = (c: SavedCheck[]) => { try { localStorage.setItem(KEY, JSON.stringify(c.slice(0, 60))); } catch { /* private mode */ } };
export const saveCheck = (c: SavedCheck) => write([c, ...loadChecks().filter(x => x.id !== c.id)]);
export const deleteCheck = (id: string) => write(loadChecks().filter(c => c.id !== id));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const previousCheck = (c: SavedCheck) =>
  c.place.trim() ? loadChecks().filter(x => x.id !== c.id && !x.early && !c.early && same(x.place, c.place) && x.when < c.when).sort((a, b) => b.when - a.when)[0] : undefined;
