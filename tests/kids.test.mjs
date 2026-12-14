import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as K from '../js/kids.js';
const T = '2026-12-14'; // a Monday
const bed = E.newChore({ id: 'bed', title: 'Make bed', startDate: '2026-11-01', rollsOver: true, effort: 1, repeat: { type: 'since', days: 1, weekday: 1, everyWeeks: 1 } });
const room = E.newChore({ id: 'room', title: 'Tidy room', startDate: '2026-11-01', effort: 15, repeat: { type: 'since', days: 7, weekday: 1, everyWeeks: 1 } });
const kid = { id: 'k1', name: 'Doug', kid: true, kidSince: '2026-12-01', chorePoints: { bed: 1, room: 3 } };
const e = (choreId, day, extra = {}) => ({ id: choreId + day + (extra.by || ''), choreId, day, at: new Date(day + 'T09:00:00').getTime(), by: 'k1', byName: 'Doug', kind: 'done', ...extra });
const days = (from, to) => { const o = []; for (let d = from; d <= to; d = E.addDays(d, 1)) o.push(d); return o; };
const ctx = (log, today = T, k = kid, config = {}) => K.context(k, [bed, room], log, config, today);

// points by effort
assert.deepEqual([1, 5, 15, 30, 60, 120, 2].map(K.defaultPoints), [1, 2, 3, 5, 8, 8, 1]);
// daily "all" streak: bed every day 1-13 Dec, room on 1 and 8 Dec
let log = [...days('2026-12-01', '2026-12-13').map(d => e('bed', d)), e('room', '2026-12-01'), e('room', '2026-12-08')];
let c = ctx(log); assert.equal(K.allDoneOn('2026-12-13', c), true);
assert.equal(K.allDoneOn(T, c), false, 'today not done yet');
assert.equal(K.kidStreak(c).length, 13, 'today in progress does not break it');
assert.equal(K.kidStreak(ctx([...log, e('bed', T)])).length, 14);
// a missed day uses a streak saver (1 a month), a second miss in the month restarts
const miss1 = log.filter(x => x.day !== '2026-12-10');
let s = K.kidStreak(ctx(miss1)); assert.equal(s.length, 12); assert.equal(s.saversLeft, 0); assert.deepEqual(s.saved, ['2026-12-10']);
const miss2 = miss1.filter(x => x.day !== '2026-12-05');
s = K.kidStreak(ctx(miss2)); assert.equal(s.length, 7, 'stops at the second miss: 6..9 and 11..13, saver on 10');
assert.equal(K.kidStreak(ctx(miss2, T, kid, { kidStreak: { savers: 0 } })).length, 3);
// savers are not used up on the days before a streak began
s = K.kidStreak(ctx(days('2026-12-11', '2026-12-13').map(d => e('bed', d)).concat([e('room', '2026-12-11')]))); assert.equal(s.length, 3); assert.equal(s.saversLeft, 1);
// overdue weekly chore breaks "all"
assert.equal(K.allDoneOn('2026-12-08', ctx(log.filter(x => !(x.choreId === 'room' && x.day === '2026-12-08')))), false);
// number and points rules
assert.equal(K.kidStreak(ctx(log, T, kid, { kidStreak: { rule: 'number', n: 2, savers: 0 } })).length, 0);
assert.equal(K.kidStreak(ctx(log, T, kid, { kidStreak: { rule: 'number', n: 1 } })).length, 13);
assert.equal(K.kidStreak(ctx(log, T, kid, { kidStreak: { rule: 'points', n: 2, savers: 0 } })).length, 0);
// weekly unit: weeks of 1 and 8 Dec both had all chores up to date at the end; this week is in progress
const wk = ctx(log, T, kid, { kidStreak: { unit: 'weekly', rule: 'number', n: 7 } }); assert.equal(K.kidStreak(wk).length, 2);
// weekly + all: a week counts on 5 good days, not by catching up on Sunday
const allWeek = k => K.kidStreak(ctx(k, T, kid, { kidStreak: { unit: 'weekly', rule: 'all', savers: 0 } })).length;
assert.equal(allWeek(log), 2, 'every day good in both weeks');
const cram = [...days('2026-12-01', '2026-12-06').map(d => e('bed', d)), e('room', '2026-12-01'), ...['2026-12-12', '2026-12-13'].map(d => e('bed', d)), e('room', '2026-12-13')];
assert.equal(allWeek(cram), 0, 'catching up on the weekend does not make a week');
const fiveOfSeven = log.filter(x => !['2026-12-09', '2026-12-11'].includes(x.day));
assert.equal(allWeek(fiveOfSeven), 2, '5 good days of 7 still counts');
assert.equal(K.kidStreak(ctx(fiveOfSeven, T, kid, { kidStreak: { unit: 'weekly', rule: 'all', days: 6, savers: 0 } })).length, 0);
// consistency: days this week with all chores done (Mon 14 Dec: today, not yet)
assert.equal(K.daysThisWeek(ctx(log)), 0); assert.equal(K.daysThisWeek(ctx([...log, e('bed', T)])), 1);
assert.equal(K.daysThisWeek(ctx(log, '2026-12-13')), 7);
// points since approval, pending ticks don't count, other people's ticks don't count
const pl = [e('room', '2026-12-12'), e('bed', '2026-12-12'), e('bed', '2026-12-13', { pending: true }), e('bed', '2026-12-13', { by: 'k2' })];
assert.equal(K.pointsSince(ctx(pl), 0), 4);
assert.equal(K.pointsSince(ctx(pl), new Date('2026-12-12T09:30:00').getTime()), 0);
assert.equal(K.pointsSince(ctx([e('room', '2026-12-12', { points: 5 })]), 0), 5, 'points kept from when it was done');
// reward progress
const r = (type, n) => ({ req: { type, n }, approvedAt: 0 });
assert.deepEqual(K.progress(r('points', 3), ctx(pl)), { have: 3, need: 3, met: true });
assert.equal(K.progress(r('days', 5), ctx(log, '2026-12-13')).met, true);
assert.equal(K.progress(r('streak', 14), ctx(log)).met, false);
assert.equal(K.requirementText(r('streak', 4), K.settingsFor(kid, { kidStreak: { unit: 'weekly' } })), '4-week streak');
assert.equal(K.fmt(12, { display: 'points' }), '12 points'); assert.equal(K.fmt(3, { display: 'stars' }), '3 ★');
// fixed-day chore for a kid
const binsK = E.newChore({ id: 'bins', title: 'Bins', startDate: '2026-11-01', repeat: { type: 'fixed', days: 7, weekday: 1, everyWeeks: 1 } });
const kc = K.context({ ...kid, chorePoints: { bins: 2 } }, [binsK], [e('bins', '2026-12-07', { covers: '2026-12-07' })], {}, T);
assert.equal(K.allDoneOn('2026-12-13', kc), true); assert.equal(K.allDoneOn(T, kc), false);
// team effort: each person gets an entry, totals count once
const team = [{ ...e('room', T), id: 'a', by: 'p1', team: 't' }, { ...e('room', T), id: 'b', by: 'k1', team: 't' }];
const st = E.periodStats(team, T, T); assert.equal(st.count, 1); assert.equal(st.byPerson.length, 2);
assert.equal(E.rebuildFromLog(room, team.map((x, i) => ({ ...x, byName: ['Aaron', 'Doug'][i] }))).last.byName, 'Aaron & Doug');
assert.equal(E.streak([{ day: T, kind: 'done', pending: true }], T), 0);
const dc = E.doneChanges(room, E.stateOf(room, T, E.DEFAULT_SEASONS), Date.now(), [{ id: 'p1', name: 'Aaron' }, { id: 'k1', name: 'Doug' }, { id: 'k2', name: 'Ned' }], T);
assert.equal(dc.patch.last.byName, 'Aaron, Doug & Ned'); assert.deepEqual(dc.patch.last.team, ['p1', 'k1', 'k2']);
// preset chip summary
assert.equal(E.intervalText({ repeat: { type: 'since', days: 1, daysMax: 3 } }), 'Every 1 to 3 days');
console.log('kids tests passed');
