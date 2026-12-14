// Kids' rewards: points, streaks, consistency and reward progress. No browser or database code.
import * as E from './engine.js';

export const POINTS_BY_EFFORT = { 1: 1, 5: 2, 15: 3, 30: 5, 60: 8 };
export const defaultPoints = effort => POINTS_BY_EFFORT[E.roundEffort(effort || 15, [1, 5, 15, 30, 60])];
export const DEFAULT_STREAK = { unit: 'daily', rule: 'all', n: 3, days: 5, savers: 1, display: 'stars' };
export const settingsFor = (kid, config = {}) => ({ ...DEFAULT_STREAK, ...(config.kidStreak || {}), ...((kid && kid.streak) || {}) });
export const fmt = (n, s) => (s.display === 'points' ? `${n} point${n === 1 ? '' : 's'}` : `${n} ★`);
export const unitWord = (s, n) => (s.unit === 'weekly' ? `week${n === 1 ? '' : 's'}` : `day${n === 1 ? '' : 's'}`);
export const isKid = p => !!(p && p.kid);
export const countedChores = (kid, chores) => chores.filter(c => !c.deletedAt && !c.paused && kid.chorePoints && kid.chorePoints[c.id] != null);
export const needsCheck = (kid, choreId) => !!(kid.approveTicks || (kid.approveChores && kid.approveChores[choreId]));
export const pointsFor = (kid, choreId) => (kid && kid.kid && kid.chorePoints && kid.chorePoints[choreId] != null ? kid.chorePoints[choreId] : null);
const entryPoints = (e, kid) => e.points ?? (kid.chorePoints?.[e.choreId] ?? 0);

/** Everything the calculations need, worked out once per render. */
export function context(kid, chores, log, config, today) {
  const s = settingsFor(kid, config), seasons = config.seasons || E.DEFAULT_SEASONS;
  const counted = countedChores(kid, chores), ids = new Set(counted.map(c => c.id));
  const mine = log.filter(e => e.by === kid.id && e.kind === 'done' && !e.pending && ids.has(e.choreId));
  const byChore = new Map(counted.map(c => [c.id, []]));
  for (const e of mine) byChore.get(e.choreId).push(e);
  const byDay = new Map();
  for (const e of mine) { const r = byDay.get(e.day) || { count: 0, points: 0 }; r.count++; r.points += entryPoints(e, kid); byDay.set(e.day, r); }
  return { kid, s, seasons, counted, mine, byChore, byDay, today, since: kid.kidSince || today };
}

/** Was this chore up to date at the end of `day` (or now, for today)? */
function choreOk(c, day, ctx) {
  const t = c.repeat.type;
  if (t === 'none' || t === 'asneeded') return true;
  const start = [ctx.since, c.startDate].filter(Boolean).sort().pop();
  if (day < start) return true;
  const done = ctx.byChore.get(c.id).filter(e => e.day <= day);
  if (t === 'fixed') {
    const occ = E.occOnOrBefore(c, day);
    if (!occ || occ < start) return true;
    const cov = done.map(e => e.covers || E.occOnOrBefore(c, e.day)).filter(Boolean).sort().pop();
    return !!cov && cov >= occ;
  }
  if (!E.activeMonths(c, ctx.seasons).includes(E.monthOf(day))) return true;
  const last = done.map(e => e.day).sort().pop() || start;
  const gap = Math.max(c.repeat.daysMax || 0, E.intervalOn(c, day, ctx.seasons));
  return E.diffDays(day, last) < gap;
}
/** "All my chores done" for a day: nothing the kid looks after was left undone. */
export const allDoneOn = (day, ctx) => day >= ctx.since && ctx.counted.length > 0 && ctx.counted.every(c => choreOk(c, day, ctx));

function dayMet(day, ctx) {
  const { rule, n } = ctx.s, r = ctx.byDay.get(day) || { count: 0, points: 0 };
  if (day < ctx.since) return false;
  if (rule === 'number') return r.count >= n;
  if (rule === 'points') return r.points >= n;
  return allDoneOn(day, ctx);
}
function weekMet(monday, ctx) {
  const { rule, n } = ctx.s, end = E.addDays(monday, 6), last = end < ctx.today ? end : ctx.today;
  if (last < ctx.since) return false;
  let count = 0, points = 0;
  for (let d = monday; d <= last; d = E.addDays(d, 1)) { const r = ctx.byDay.get(d); if (r) { count += r.count; points += r.points; } }
  if (rule === 'number') return count >= n;
  if (rule === 'points') return points >= n;
  // Consistency over cramming: a week counts when all chores were done on time on most days of it.
  let good = 0;
  for (let d = monday; d <= last; d = E.addDays(d, 1)) if (allDoneOn(d, ctx)) good++;
  return good >= Math.min(7, ctx.s.days || 5);
}

/**
 * Current streak in days or weeks. A period still in progress counts once it's met; if not, the streak
 * runs to the period before, with no penalty. Streak savers cover missed periods, up to N per month.
 */
export function kidStreak(ctx) {
  const weekly = ctx.s.unit === 'weekly', step = weekly ? 7 : 1;
  const first = weekly ? E.mondayOf(ctx.today) : ctx.today, met = p => (weekly ? weekMet(p, ctx) : dayMet(p, ctx));
  const endOf = p => (weekly ? E.addDays(p, 6) : p), month = p => endOf(p).slice(0, 7);
  const used = {}, saved = [];
  let n = met(first) ? 1 : 0, pending = [];
  for (let p = E.addDays(first, -step), i = 0; endOf(p) >= ctx.since && i < 800; p = E.addDays(p, -step), i++) {
    if (met(p)) { n++; for (const x of pending) { used[month(x)] = (used[month(x)] || 0) + 1; saved.push(x); } pending = []; continue; }
    const m = month(p), inUse = (used[m] || 0) + pending.filter(x => month(x) === m).length;
    if (inUse < ctx.s.savers) { pending.push(p); continue; }
    break;
  }
  const thisMonth = ctx.today.slice(0, 7);
  return { length: n, saved, saversLeft: Math.max(0, ctx.s.savers - (used[thisMonth] || 0)), unit: ctx.s.unit };
}

/** Days this week (Monday to today) on which all the kid's chores were done. */
export function daysThisWeek(ctx) {
  let n = 0;
  for (let d = E.mondayOf(ctx.today); d <= ctx.today; d = E.addDays(d, 1)) if (allDoneOn(d, ctx)) n++;
  return n;
}
export const pointsSince = (ctx, fromMs) => ctx.mine.filter(e => e.at >= (fromMs || 0)).reduce((a, e) => a + entryPoints(e, ctx.kid), 0);
export const pointsThisWeek = ctx => { const m = E.mondayOf(ctx.today); return ctx.mine.filter(e => e.day >= m).reduce((a, e) => a + entryPoints(e, ctx.kid), 0); };

/** How far a reward has come: { have, need, met }. */
export function progress(r, ctx, streakNow) {
  const need = Math.max(1, (r.req && r.req.n) || 1);
  let have = 0;
  if (r.req?.type === 'points') have = pointsSince(ctx, r.approvedAt);
  else if (r.req?.type === 'days') have = daysThisWeek(ctx);
  else if (r.req?.type === 'streak') have = (streakNow || kidStreak(ctx)).length;
  return { have: Math.min(have, need), need, met: have >= need };
}
export function requirementText(r, s) {
  const q = r.req; if (!q) return 'Waiting for parents';
  if (q.type === 'points') return `Earn ${fmt(q.n, s)}`;
  if (q.type === 'days') return `All my chores done ${q.n} day${q.n === 1 ? '' : 's'} this week`;
  return `${q.n}-${(q.unit || s.unit) === 'weekly' ? 'week' : 'day'} streak`;
}
