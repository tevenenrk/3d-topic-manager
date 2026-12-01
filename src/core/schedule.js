// Logika harmonogramu Gantta (zależności typu koniec-początek, FS).
// Zasady:
//  * zadanie nie może zacząć się przed końcem wszystkich poprzedników (klamra),
//  * przesunięcie/wydłużenie zadania w prawo "popycha" następniki,
//  * przesunięcie w lewo nie ciągnie następników (zostaje bufor), chyba że użyjesz "Kompaktuj",
//  * ścieżka krytyczna = zadania bez zapasu (slack = 0) względem końca projektu.

export const endOf = (t) => t.start + t.duration;

export function byId(tasks) {
  return new Map(tasks.map((t) => [t.id, t]));
}

export function topoOrder(tasks) {
  const map = byId(tasks);
  const seen = new Set();
  const out = [];
  const visit = (t, stack = new Set()) => {
    if (seen.has(t.id)) return;
    if (stack.has(t.id)) throw new Error('Cykl zależności przy zadaniu ' + t.id);
    stack.add(t.id);
    for (const d of t.deps) if (map.has(d)) visit(map.get(d), stack);
    stack.delete(t.id);
    seen.add(t.id);
    out.push(t);
  };
  tasks.forEach((t) => visit(t));
  return out;
}

export function earliestStart(tasks, task) {
  const map = byId(tasks);
  return task.deps.reduce((m, d) => Math.max(m, map.has(d) ? endOf(map.get(d)) : 0), 0);
}

/** Przepchnięcie następników tak, aby żadna zależność nie była naruszona. Zwraca listę zmienionych id. */
export function enforce(tasks) {
  const changed = [];
  for (const t of topoOrder(tasks)) {
    const es = earliestStart(tasks, t);
    if (t.start < es) {
      t.start = es;
      changed.push(t.id);
    }
  }
  return changed;
}

export function moveTask(tasks, id, newStart) {
  const t = byId(tasks).get(id);
  const es = earliestStart(tasks, t);
  const target = Math.max(0, Math.round(newStart));
  const clamped = target < es;
  t.start = Math.max(es, target);
  const pushed = enforce(tasks);
  return { clamped, pushed };
}

export function resizeTask(tasks, id, newDuration) {
  const t = byId(tasks).get(id);
  t.duration = Math.max(1, Math.round(newDuration));
  const pushed = enforce(tasks);
  return { pushed };
}

/** Ustawia każde zadanie najwcześniej jak się da (usuwa luzy). */
export function compact(tasks) {
  for (const t of topoOrder(tasks)) t.start = earliestStart(tasks, t);
}

export function projectEnd(tasks) {
  return tasks.reduce((m, t) => Math.max(m, endOf(t)), 0);
}

/** Zwraca Map(id -> slack w dniach). slack = 0 => ścieżka krytyczna. */
export function slackMap(tasks) {
  const order = topoOrder(tasks);
  const end = projectEnd(tasks);
  const succ = new Map(tasks.map((t) => [t.id, []]));
  tasks.forEach((t) => t.deps.forEach((d) => succ.get(d)?.push(t)));
  const latestStart = new Map();
  for (let i = order.length - 1; i >= 0; i--) {
    const t = order[i];
    const s = succ.get(t.id);
    const lf = s.length ? Math.min(...s.map((x) => latestStart.get(x.id))) : end;
    latestStart.set(t.id, lf - t.duration);
  }
  return new Map(tasks.map((t) => [t.id, latestStart.get(t.id) - t.start]));
}

export function criticalSet(tasks) {
  const s = slackMap(tasks);
  return new Set([...s].filter(([, v]) => v <= 0).map(([k]) => k));
}

// ---------- daty ----------
const DAY = 86400000;
export function dayToDate(startISO, day) {
  const d = new Date(startISO + 'T00:00:00');
  return new Date(d.getTime() + day * DAY);
}
export function dateToDay(startISO, date) {
  const d0 = new Date(startISO + 'T00:00:00');
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((d - d0) / DAY);
}
export const fmtDate = (d) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
export const fmtDateLong = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dn = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dn);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / DAY + 1) / 7);
}
