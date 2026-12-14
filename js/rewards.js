// Rewards page (H53 to H60): one kid at a time, never a ranking.
import * as E from './engine.js';
import * as D from './store.js';
import * as K from './kids.js';
import { S } from './store.js';
import { $, esc, icon, initials, openSheet, closeSheet, confirmBox, toast, softChime } from './ui.js';
import { V, tile } from './views.js';

const kidColours = ['#F4C7AB', '#C7B8E0', '#A7C4D9', '#F3E3A6', '#E8B4BC', '#B9D6C8'];
const currentKid = () => { const ks = D.kids(); return ks.find(k => k.id === V.kid) || ks[0] || null; };

function ring(have, need, big = false) {
  const p = need ? Math.min(1, have / need) : 0, R = 42, L = 2 * Math.PI * R;
  return `<div class="rw-ring${big ? ' big' : ''}${p >= 1 ? ' full' : ''}" role="img" aria-label="${have} of ${need}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" class="r-bg"/><circle cx="50" cy="50" r="${R}" class="r-fg" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - p)}" transform="rotate(-90 50 50)"/></svg><span>${p >= 1 ? icon('star') : `${Math.round(p * 100)}%`}</span></div>`;
}

export function viewRewards(day) {
  const kids = D.kids();
  if (!kids.length) return `<div class="empty card"><span class="tile" style="--tile:#F3E3A6">${icon('star')}</span><h2>No kids set up yet</h2><p class="muted">In Settings, under Family, tap <b>Kid</b> next to each child. Then choose which chores count for them.</p><button class="btn primary" data-go="settings">${icon('settings')} Open Settings</button></div>`;
  const kid = currentKid(), ctx = K.context(kid, D.liveChores(), D.allLog(), S.config, day), s = ctx.s, st = K.kidStreak(ctx);
  const colour = kidColours[kids.indexOf(kid) % kidColours.length];
  const mine = S.rewards.filter(r => r.kidId === kid.id);
  const active = mine.filter(r => r.status === 'active').map(r => ({ r, p: K.progress(r, ctx, st) }));
  const ready = active.filter(x => x.p.met), going = active.filter(x => !x.p.met);
  const claimed = mine.filter(r => r.status === 'claimed'), waiting = mine.filter(r => r.status === 'waiting'), given = mine.filter(r => r.status === 'given').sort((a, b) => (b.givenAt || 0) - (a.givenAt || 0));
  const pend = D.pendingFor(kid.id);
  const tier = r => `<span class="tier ${r.tier === 'big' ? 'big' : ''}">${r.tier === 'big' ? 'Big reward' : 'Everyday'}</span>`;

  const pills = `<div class="pills" role="group" aria-label="Choose a kid">${kids.map(k => `<button class="pill${k.id === kid.id ? ' on' : ''}" data-rw-kid="${esc(k.id)}">${esc(k.name)}</button>`).join('')}</div>`;
  const hero = `<div class="card kid-hero"><span class="kid-face" style="--tile:${colour}">${esc(initials(kid.name))}</span><div class="txt"><b>${esc(kid.name)}</b>
    <small>${icon('flame')}<span><b class="big-n">${st.length}</b> ${K.unitWord(s, st.length)} streak${s.savers ? `<br>${st.saversLeft} streak saver${st.saversLeft === 1 ? '' : 's'} left this month` : ''}</span></small>
    <small>${icon('star')}<span>${esc(K.fmt(K.pointsThisWeek(ctx), s))} this week</span></small></div></div>`;
  const pendHtml = pend.length ? `<h3 class="sec">Waiting for a parent to check</h3>${pend.map(e => `<div class="card item"><div class="txt"><b>${esc(e.title)}</b><small>Ticked ${esc(E.shortDate(e.day))}</small></div><button class="btn ghost" data-rw-reject="${esc(e.id)}">Not yet</button><button class="btn primary" data-rw-approve="${esc(e.id)}">${icon('check')} OK</button></div>`).join('')}` : '';
  const readyHtml = ready.length ? `<h3 class="sec">Ready to claim!</h3>${ready.map(({ r, p }) => `<div class="card rw ready">${ring(p.have, p.need, true)}<div class="txt"><b>${esc(r.title)}</b><small>${esc(K.requirementText(r, s))}</small>${tier(r)}</div><button class="btn primary big" data-rw-claim="${esc(r.id)}">Claim</button></div>`).join('')}` : '';
  const claimedHtml = claimed.length ? `<h3 class="sec">Claimed</h3>${claimed.map(r => `<div class="card rw"><span class="tile" style="--tile:${colour}">${icon('sparkles')}</span><div class="txt"><b>${esc(r.title)}</b><small>Claimed ${esc(E.shortDate(E.isoOfMs(r.claimedAt)))}. A parent gives it next.</small></div><button class="btn ghost" data-rw-give="${esc(r.id)}">Mark as given</button></div>`).join('')}` : '';
  const goingHtml = going.length ? `<h3 class="sec">Working towards</h3>${going.map(({ r, p }) => `<button class="card rw" data-rw-edit="${esc(r.id)}">${ring(p.have, p.need, true)}<span class="txt"><b>${esc(r.title)}</b><small>${esc(K.requirementText(r, s))}</small><small class="prog">${r.req.type === 'points' ? esc(`${K.fmt(p.have, s)} of ${p.need}`) : `${p.have} of ${p.need}`}</small>${tier(r)}</span></button>`).join('')}` : '';
  const wishHtml = `<h3 class="sec">Wish list</h3>${waiting.map(r => `<div class="card item"><span class="tile sm" style="--tile:${colour}">${icon('heart')}</span><div class="txt"><b>${esc(r.title)}</b><small>Waiting for parents</small></div><button class="btn ghost" data-rw-edit="${esc(r.id)}">Set it up</button></div>`).join('')}
    <div class="row in wish-add"><input id="rw-wish" placeholder="I'd like…" aria-label="Add a wish"><button class="btn primary" data-rw-wish>Add</button></div>`;
  const done = new Set(ctx.mine.filter(e => e.day === day).map(e => e.choreId)), pendIds = new Set(pend.filter(e => e.day === day).map(e => e.choreId));
  const choresHtml = `<h3 class="sec">${esc(kid.name)}'s chores</h3>${ctx.counted.length ? ctx.counted.map(c => {
    const cst = E.stateOf(c, day, D.seasons()), isDone = done.has(c.id), isPend = pendIds.has(c.id), pts = K.pointsFor(kid, c.id);
    const sub = isPend ? 'Waiting for a parent to check' : isDone ? 'Done today' : cst.status === 'rollover' || cst.status === 'today' || cst.status === 'overdue' ? 'To do today' : E.dueText(cst, day);
    return `<div class="kchore${isDone || isPend ? ' ticked' : ''}">${tile(c, true)}<div class="txt"><b>${esc(cst.title)}</b><small>${esc(sub)}</small></div><span class="pts">+${esc(K.fmt(pts, s))}</span><button class="tick${isDone ? ' on' : ''}" data-rw-tick="${esc(c.id)}" ${isDone || isPend ? 'disabled' : ''} aria-label="Done: ${esc(cst.title)}">${icon('check')}</button></div>`;
  }).join('') : `<p class="muted pad">No chores count for ${esc(kid.name)} yet. A parent can choose them in Kid settings.</p>`}`;
  const histHtml = given.length ? `<h3 class="sec">Rewards history</h3><ul class="card log">${given.map(r => `<li class="row"><div class="txt"><b>${esc(r.title)}</b><small>Given ${esc(E.shortDate(E.isoOfMs(r.givenAt)))}</small></div><button class="btn ghost" data-rw-again="${esc(r.id)}">Again</button></li>`).join('')}</ul>` : '';
  return `${pills}${hero}${pendHtml}${readyHtml}${claimedHtml}${goingHtml}${wishHtml}${choresHtml}${histHtml}<button class="btn ghost wide" data-rw-setup="${esc(kid.id)}">${icon('settings')} Kid settings for ${esc(kid.name)}</button>`;
}

export function rewardsClick(e, render) {
  const b = e.target.closest('button'); if (!b) return false;
  const d = b.dataset, day = E.today();
  if (d.rwKid) { V.kid = d.rwKid; render(); return true; }
  if (d.rwWish !== undefined) { const i = $('#rw-wish'), v = i.value.trim(); if (v) { D.addWish(currentKid().id, v); i.value = ''; toast('Added to the wish list. A parent sets it up next.'); } return true; }
  if (d.rwEdit) { requirementSheet(d.rwEdit); return true; }
  if (d.rwClaim) { D.patchReward(d.rwClaim, { status: 'claimed', claimedAt: Date.now() }); softChime(); navigator.vibrate?.([20, 60, 20]); toast('Claimed! A parent will give it to you.'); return true; }
  if (d.rwGive) { D.patchReward(d.rwGive, { status: 'given', givenAt: Date.now(), givenBy: S.meId }); toast('Marked as given'); return true; }
  if (d.rwAgain) { const r = S.rewards.find(x => x.id === d.rwAgain); D.saveItem('rewards', null, { kidId: r.kidId, title: r.title, tier: r.tier, req: r.req, status: 'active', createdAt: Date.now(), approvedAt: Date.now() }); toast('Offered again'); return true; }
  if (d.rwApprove) { D.approveEntry(d.rwApprove); toast('Checked and counted'); return true; }
  if (d.rwReject) { D.rejectEntry(d.rwReject); toast('Not counted yet'); return true; }
  if (d.rwSetup) { kidSetupSheet(d.rwSetup); return true; }
  if (d.rwTick) {
    const kid = currentKid(), undo = D.kidTick(d.rwTick, kid.id), checking = K.needsCheck(kid, d.rwTick);
    softChime(); navigator.vibrate?.(12); toast(checking ? 'Nice! A parent will check it.' : `Nice work, ${kid.name}!`, { label: 'Undo', run: undo });
    return true;
  }
  return false;
}

/** Parent sets what earns a wish, or changes an active reward. */
export function requirementSheet(id) {
  const r = S.rewards.find(x => x.id === id); if (!r) return;
  const kid = D.person(r.kidId), s = K.settingsFor(kid, S.config);
  const defaults = { points: 40, days: 5, streak: 4 };
  let type = r.req?.type || 'points', n = r.req?.n || defaults[type], tierV = r.tier || 'everyday', title = r.title;
  const b = openSheet('');
  const draw = () => {
    b.innerHTML = `<h2>${r.status === 'waiting' ? 'Set up this reward' : 'Change this reward'}</h2><p class="muted">${esc(kid?.name || '')}'s wish</p>
    <label class="fld"><span>Reward</span><input id="rq-title" value="${esc(title)}"></label>
    <div class="fld"><span>What earns it</span><div class="seg three">${[['points', s.display === 'points' ? 'Points' : 'Stars'], ['days', 'Days this week'], ['streak', 'Streak']].map(([v, l]) => `<button class="${type === v ? 'on' : ''}" data-rq-type="${v}">${l}</button>`).join('')}</div>
    <div class="row in"><span>${type === 'points' ? 'Earn' : type === 'days' ? 'All chores done on' : 'Keep a streak of'}</span><input type="number" min="1" ${type === 'days' ? 'max="7"' : ''} inputmode="numeric" id="rq-n" value="${n}" aria-label="Amount"><span>${type === 'points' ? (s.display === 'points' ? 'points' : 'stars') : type === 'days' ? 'days this week' : s.unit === 'weekly' ? 'weeks' : 'days'}</span></div></div>
    <div class="fld"><span>Kind of reward</span><div class="pills wrap"><button class="pill${tierV === 'everyday' ? ' on' : ''}" data-rq-tier="everyday">Everyday</button><button class="pill${tierV === 'big' ? ' on' : ''}" data-rq-tier="big">Big reward</button></div></div>
    <button class="btn primary wide" id="rq-save">${icon('check')} ${r.status === 'waiting' ? 'Approve' : 'Save'}</button>
    <button class="btn ghost danger wide" id="rq-del">${icon('trash-2')} Remove</button>`;
  };
  draw();
  b.addEventListener('input', e => { if (e.target.id === 'rq-title') title = e.target.value; if (e.target.id === 'rq-n') n = Math.max(1, parseInt(e.target.value, 10) || 1); });
  b.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.rqType) { type = t.dataset.rqType; n = defaults[type]; if (type === 'streak') tierV = 'big'; draw(); }
    else if (t.dataset.rqTier) { tierV = t.dataset.rqTier; draw(); }
    else if (t.id === 'rq-save') {
      if (type === 'days') n = Math.min(7, n);
      const req = { type, n, ...(type === 'streak' ? { unit: s.unit } : {}) }, changed = !r.req || r.req.type !== type;
      D.patchReward(id, { title: title.trim() || r.title, tier: tierV, req, status: r.status === 'waiting' ? 'active' : r.status, ...(r.status === 'waiting' || changed ? { approvedAt: Date.now() } : {}) });
      closeSheet(); toast(r.status === 'waiting' ? 'Approved. Progress starts now.' : 'Saved');
    } else if (t.id === 'rq-del') confirmBox('Remove this reward?', 'It comes off the wish list for good.', 'Remove', () => { closeSheet(); D.deleteReward(id); });
  });
}

/** Parent: mark a kid, choose which chores count, points, and checking. */
export function kidSetupSheet(kidId) {
  let q = '';
  const rowHtml = (c, pts, chk) => { const on = pts[c.id] != null; return `<div class="ks-row${on ? ' on' : ''}" data-t="${esc(c.title.toLowerCase())}" ${q && !c.title.toLowerCase().includes(q) ? 'hidden' : ''}><label class="ks-c"><input type="checkbox" data-kc="${esc(c.id)}" ${on ? 'checked' : ''}><span>${esc(c.title)}<small>${esc(D.room(c.roomId).name)} · ${esc(E.effortText(c.effort))}</small></span></label>${on ? `<input type="number" min="0" inputmode="numeric" data-kp="${esc(c.id)}" value="${pts[c.id]}" aria-label="Points for ${esc(c.title)}"><label class="mini" title="Check this one first"><input type="checkbox" data-kq="${esc(c.id)}" ${chk[c.id] ? 'checked' : ''}> Check</label>` : ''}</div>`; };
  const b = openSheet('');
  const draw = () => {
    const kid = D.person(kidId); if (!kid) return closeSheet();
    const s = K.settingsFor(kid, S.config), pts = kid.chorePoints || {}, chk = kid.approveChores || {};
    const list = D.liveChores().sort((a, c) => ((pts[a.id] == null) - (pts[c.id] == null)) || a.title.localeCompare(c.title));
    b.innerHTML = `<h2>${esc(kid.name)}</h2>
    <label class="sw-row"><span>This is a kid<small>Shows them on the Rewards page.</small></span><input type="checkbox" role="switch" data-ks="kid" ${kid.kid ? 'checked' : ''}><i></i></label>
    ${kid.kid ? `<label class="sw-row"><span>Check all their ticks first<small>Their ticks count once a parent says OK.</small></span><input type="checkbox" role="switch" data-ks="approveTicks" ${kid.approveTicks ? 'checked' : ''}><i></i></label>
    <div class="fld"><span>Chores that count (<b id="ks-n">${Object.keys(pts).length}</b>) · ${s.display === 'points' ? 'points' : 'stars'} each</span><label class="search">${icon('search')}<input id="ks-q" placeholder="Find a chore" value="${esc(q)}" aria-label="Find a chore"></label>
    ${list.map(c => rowHtml(c, pts, chk)).join('')}</div>` : ''}
    <button class="btn ghost wide" data-close>Done</button>`;
  };
  draw();
  // Filter in place, so typing never rebuilds the list under your finger.
  b.addEventListener('input', e => { if (e.target.id === 'ks-q') { q = e.target.value.toLowerCase(); b.querySelectorAll('.ks-row').forEach(r => { r.hidden = !!q && !r.dataset.t.includes(q); }); } });
  b.addEventListener('change', e => {
    const t = e.target, d = t.dataset, kid = D.person(kidId); if (!kid) return;
    if (d.ks === 'kid') D.setKid(kidId, t.checked);
    else if (d.ks) D.patchPerson(kidId, { [d.ks]: t.checked });
    else if (d.kc) {
      // Update just this row, so the search box and the rest of the list stay as they are.
      const pts = { ...(kid.chorePoints || {}) }; if (t.checked) pts[d.kc] = K.defaultPoints(D.chore(d.kc).effort); else delete pts[d.kc];
      kid.chorePoints = pts; D.patchPerson(kidId, { chorePoints: pts });
      t.closest('.ks-row').outerHTML = rowHtml(D.chore(d.kc), pts, kid.approveChores || {}); const n = $('#ks-n', b); if (n) n.textContent = Object.keys(pts).length;
      return;
    }
    else if (d.kp) { const pts = { ...(kid.chorePoints || {}), [d.kp]: Math.max(0, parseInt(t.value, 10) || 0) }; kid.chorePoints = pts; D.patchPerson(kidId, { chorePoints: pts }); return; }
    else if (d.kq) { const a = { ...(kid.approveChores || {}) }; if (t.checked) a[d.kq] = true; else delete a[d.kq]; kid.approveChores = a; D.patchPerson(kidId, { approveChores: a }); return; }
    setTimeout(draw, 30);
  });
}

/** Parent: streak rules for all kids, or one kid. No penalties: a missed period just restarts the streak. */
export function streakSheet() {
  let target = 'all';
  const b = openSheet('');
  const draw = () => {
    const kid = target === 'all' ? null : D.person(target), own = !!(kid && kid.streak), s = kid ? K.settingsFor(kid, S.config) : { ...K.DEFAULT_STREAK, ...(S.config.kidStreak || {}) };
    const off = kid && !own;
    const seg = (key, opts) => `<div class="seg${opts.length === 3 ? ' three' : ''}">${opts.map(([v, l]) => `<button class="${s[key] === v ? 'on' : ''}" data-ss="${key}" data-v="${v}" ${off ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
    b.innerHTML = `<h2>Streak settings</h2><div class="pills wrap"><button class="pill${target === 'all' ? ' on' : ''}" data-st="all">All kids</button>${D.kids().map(k => `<button class="pill${target === k.id ? ' on' : ''}" data-st="${esc(k.id)}">${esc(k.name)}</button>`).join('')}</div>
    ${kid ? `<label class="sw-row"><span>Use the same as all kids</span><input type="checkbox" role="switch" id="ss-same" ${own ? '' : 'checked'}><i></i></label>` : ''}
    <div class="${off ? 'dim' : ''}"><div class="fld"><span>Streak counts in</span>${seg('unit', [['daily', 'Days'], ['weekly', 'Weeks']])}</div>
    <div class="fld"><span>What counts for a ${s.unit === 'weekly' ? 'week' : 'day'}</span>${seg('rule', [['all', 'All their chores'], ['number', 'Number of chores'], ['points', 'Points']])}
    ${s.rule === 'all' ? (s.unit === 'weekly' ? `<div class="row in"><span>On at least</span><input type="number" min="1" max="7" inputmode="numeric" id="ss-days" value="${s.days || 5}" ${off ? 'disabled' : ''} aria-label="Days a week"><span>days of the week</span></div>` : '') : `<div class="row in"><span>At least</span><input type="number" min="1" inputmode="numeric" id="ss-n" value="${s.n}" ${off ? 'disabled' : ''} aria-label="At least"><span>${s.rule === 'points' ? (s.display === 'points' ? 'points' : 'stars') : 'chores'} a ${s.unit === 'weekly' ? 'week' : 'day'}</span></div>`}</div>
    <div class="fld"><span>Streak savers (cover a missed ${s.unit === 'weekly' ? 'week' : 'day'})</span><div class="pills wrap">${[[0, 'None'], [1, '1 a month'], [2, '2 a month'], [3, '3 a month']].map(([v, l]) => `<button class="pill${s.savers === v ? ' on' : ''}" data-ss="savers" data-v="${v}" ${off ? 'disabled' : ''}>${l}</button>`).join('')}</div></div>
    <div class="fld"><span>Show</span>${seg('display', [['stars', 'Stars'], ['points', 'Points']])}</div></div>
    <p class="muted hint">${s.rule === 'all' ? (s.unit === 'weekly' ? 'A week counts when all their chores were done on time on that many days. ' : 'A day counts when all their chores were done on time. ') : ''}No points are ever taken away. A missed ${s.unit === 'weekly' ? 'week' : 'day'} just starts the streak again.</p>
    <button class="btn ghost wide" data-close>Done</button>`;
  };
  const save = patch => {
    if (target === 'all') D.patchConfig({ kidStreak: { ...K.DEFAULT_STREAK, ...(S.config.kidStreak || {}), ...patch } });
    else { const k = D.person(target); D.patchPerson(target, { streak: { ...K.settingsFor(k, S.config), ...patch } }); }
    setTimeout(draw, 30);
  };
  draw();
  b.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.st) { target = t.dataset.st; draw(); }
    else if (t.dataset.ss) { const k = t.dataset.ss, v = k === 'savers' ? +t.dataset.v : t.dataset.v; save({ [k]: v }); }
  });
  b.addEventListener('change', e => {
    if (e.target.id === 'ss-same') { const k = D.person(target); D.patchPerson(target, { streak: e.target.checked ? null : K.settingsFor(k, S.config) }); setTimeout(draw, 30); }
    if (e.target.id === 'ss-n') save({ n: Math.max(1, parseInt(e.target.value, 10) || 1) });
    if (e.target.id === 'ss-days') save({ days: Math.min(7, Math.max(1, parseInt(e.target.value, 10) || 5)) });
  });
}
