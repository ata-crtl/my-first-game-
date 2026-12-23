// GCSE paper tracker: log past papers question by question and see what to fix.
{
'use strict';
const SPEC = window.SPEC;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const parseDay = s => { const [y, m, d] = String(s || '').split('-').map(Number); return y ? new Date(y, (m || 1) - 1, d || 1) : null; };
const fmtDay = (s, short) => { const d = parseDay(s); return d ? d.toLocaleDateString('en-GB', short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
const r1 = n => Math.round(n * 10) / 10;
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const plural = (n, w, ws) => n + ' ' + (n === 1 ? w : (ws || w + 's'));
const sum = (a, f) => a.reduce((t, x) => t + (typeof f === 'function' ? f(x) : x[f]), 0);
const GRADES = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];
const REASONS = SPEC.reasons;
const RCOL = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
const RDARK = [false, false, false, true, false, false]; // label ink inside the fill: near-black on yellow
const LS_KEY = 'gcse-tracker:v1', LS_DRAFT = 'gcse-tracker:draft', LS_UI = 'gcse-tracker:ui';
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const ICON_MORE = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="2" fill="currentColor"/><circle cx="10" cy="10" r="2" fill="currentColor"/><circle cx="16" cy="10" r="2" fill="currentColor"/></svg>';

// ---------- state ----------
const S = {
  mode: 'loading', ready: false, profileReady: false,
  papers: new Map(), plans: [], focus: new Map(), profile: normProfile(null),
  route: 'overview', arg: '', draft: null,
  sample: null, lim: null, assets: null, migrate: 0,
  ui: Object.assign({ topicSubj: 'all', topicSort: 'lost', redoSubj: 'all', redoDone: false, paperSubj: 'all', planIdx: 0 }, lsGet(LS_UI) || {})
};
function normProfile(p) {
  p = p ? clone(p) : {};
  return { targets: p.targets || {}, hidden: p.hidden || [], custom: p.custom || [], customTopics: p.customTopics || {}, bank: p.bank || {}, examDate: p.examDate || '', hours: p.hours || '' };
}
const saveUi = () => lsSet(LS_UI, S.ui);

// ---------- subjects & papers ----------
const allSubjects = () => [...SPEC.subjects, ...S.profile.custom];
const subjects = () => allSubjects().filter(s => !S.profile.hidden.includes(s.id));
const subj = id => allSubjects().find(s => s.id === id);
const subjColor = id => { const i = allSubjects().findIndex(s => s.id === id); return i >= 0 && i < 8 ? `var(--s${i + 1})` : 'var(--mut)'; };
const dot = id => `<i class="dot" style="background:${subjColor(id)}"></i>`;
// Hand-drawn emblems for the subject cards: stroke in ink, filled in the subject's colour.
const EMB = {
  maths: '<path class="f" d="M4 19.5 12 5l8 14.5Z"/><circle cx="12" cy="14.6" r="3.6"/><path d="M3 19.5h18"/>',
  biology: '<path class="f" d="M5 19c0-8.5 5-13.5 14.5-14.5C19 13.5 14 18.5 5 19Z"/><path d="M5 19 14 10M9.5 14.5H13M11.5 12.5 11.4 9"/>',
  chemistry: '<path class="f" d="M7 15.5h10l2.2 3.7A1.3 1.3 0 0 1 18 21H6a1.3 1.3 0 0 1-1.2-1.8Z"/><path d="M9 3h6M10 3v6.2L4.8 19.2A1.3 1.3 0 0 0 6 21h12a1.3 1.3 0 0 0 1.2-1.8L14 9.2V3"/><circle cx="12" cy="12.5" r=".9"/><circle cx="13.6" cy="10" r=".6"/>',
  physics: '<circle class="f" cx="12" cy="12" r="5.6"/><ellipse cx="12" cy="12" rx="10.4" ry="3.4" transform="rotate(-22 12 12)"/><circle cx="19.5" cy="5.5" r=".9"/>',
  englang: '<path class="f" d="M20 3.5C12.5 4.5 8.5 9 7.5 16c6-.8 10.6-5 12.5-12.5Z"/><path d="M20 3.5C13 7.5 9.5 12 6 20.5M10.5 12.5h4"/>',
  englit: '<path class="f" d="M3 5.5c3.2-1.2 6.2-1 9 1.3 2.8-2.3 5.8-2.5 9-1.3v13c-3.2-1.2-6.2-1-9 1.3-2.8-2.3-5.8-2.5-9-1.3Z"/><path d="M12 6.8v13M5.5 9.5c1.6-.4 3-.2 4 .5M5.5 12.5c1.6-.4 3-.2 4 .5"/>',
  business: '<path class="f" d="M4 20V14h3.5v6ZM10 20v-9h3.5v9ZM16 20V8h3.5v12Z"/><path d="M3 20.5h18M4.5 10.5 10 6l3.5 2.5L19.5 3.5M16.5 3.5h3v3"/>',
  cs: '<rect class="f" x="4.5" y="8" width="15" height="11" rx="3.5"/><path d="M12 4.6V8M9 19v2M15 19v2M2.5 12.5v3M21.5 12.5v3M10 15.6h4"/><circle cx="12" cy="3.6" r="1.1"/><circle cx="9.4" cy="12.4" r="1.3"/><circle cx="14.6" cy="12.4" r="1.3"/>',
  _: '<path class="f" d="M12 2.5c.8 5.5 3.4 8.2 9 9.5-5.6 1.3-8.2 4-9 9.5-.8-5.5-3.4-8.2-9-9.5 5.6-1.3 8.2-4 9-9.5Z"/>'
};
const emblem = id => `<span class="emb" style="--c:${subjColor(id)}"><svg viewBox="0 0 24 24" aria-hidden="true">${EMB[id] || EMB._}</svg></span>`;

const paperDef = p => subj(p.subjectId)?.papers.find(x => x.id === p.paperId);
const paperName = p => paperDef(p)?.name || p.paperName || 'Paper';
const shortPaper = p => paperName(p).split(':')[0];
function seriesLabel(p) {
  if (p.kind === 'mock') return 'Mock' + (p.label ? ': ' + p.label : '');
  if (p.kind === 'other') return p.label || 'Practice paper';
  if (p.year === 'specimen') return 'Specimen paper';
  return p.year ? (p.month || 'June') + ' ' + p.year : 'Past paper';
}
const subjCode = s => [s.board, s.code, s.tier].filter(Boolean).join(' ');
function specTopics(s) { return (s?.groups || []).flatMap(g => g.topics); }
function extraTopics(sid) {
  const spec = new Set(specTopics(subj(sid)));
  const used = [];
  for (const p of sortedPapers()) if (p.subjectId === sid) for (const q of p.questions || []) if (q.topic && !spec.has(q.topic)) used.push(q.topic);
  return [...new Set([...(S.profile.customTopics[sid] || []), ...used])].filter(t => !spec.has(t));
}
function recentTopics(sid) {
  const out = [];
  for (const p of sortedPapers().reverse()) if (p.subjectId === sid) for (const q of p.questions || []) if (q.topic) out.push(q.topic);
  return [...new Set(out)].slice(0, 8);
}
const sortedPapers = () => [...S.papers.values()].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));

// ---------- scoring ----------
function gradeFor(got, b, tier) {
  if (!b) return { grade: null, next: null };
  const set = GRADES.filter(g => num(b[g]) != null);
  if (!set.length) return { grade: null, next: null };
  let i = set.findIndex(g => got >= +b[g]);
  const low = set[set.length - 1];
  const grade = i >= 0 ? set[i] : (low === '1' || (tier === 'Higher' && low === '3') ? 'U' : '<' + low);
  if (i < 0) i = set.length;
  const next = i > 0 ? { grade: set[i - 1], need: r1(+b[set[i - 1]] - got) } : null;
  return { grade, next };
}
function score(p) {
  let got = 0, max = 0;
  if (p.quick) { got = num(p.total) ?? 0; max = num(p.outOf) ?? 0; }
  else for (const q of p.questions || []) { const m = num(q.max), g = num(q.got); if (m == null || g == null) continue; got += Math.min(g, m); max += m; }
  return { got: r1(got), max: r1(max), pct: max ? Math.round(got / max * 100) : null, ...gradeFor(got, p.bounds, subj(p.subjectId)?.tier) };
}
function qrows(filter) {
  const out = [];
  for (const p of S.papers.values()) {
    if (filter && filter !== 'all' && p.subjectId !== filter) continue;
    if (p.quick) continue;
    for (const q of p.questions || []) {
      const m = num(q.max), g = num(q.got);
      if (m == null || g == null || m <= 0) continue;
      out.push({ p, q, got: Math.min(g, m), max: m, lost: Math.max(0, m - g) });
    }
  }
  return out;
}
function addReasons(acc, r) {
  if (r.lost <= 0) return;
  const rs = (r.q.why || []).filter(x => REASONS.some(R => R.id === x));
  if (!rs.length) acc.none = (acc.none || 0) + r.lost;
  else for (const x of rs) acc[x] = (acc[x] || 0) + r.lost / rs.length;
}
function reasonTotals(filter) { const acc = {}; for (const r of qrows(filter)) addReasons(acc, r); return acc; }
function topicStats(filter) {
  const map = new Map();
  for (const r of qrows(filter)) {
    const t = (r.q.topic || '').trim() || 'Untagged';
    const k = r.p.subjectId + '|' + t;
    let o = map.get(k);
    if (!o) map.set(k, o = { key: k, subjectId: r.p.subjectId, topic: t, got: 0, max: 0, n: 0, papers: new Set(), reasons: {}, seq: [], notes: [] });
    o.got += r.got; o.max += r.max; o.n++; o.papers.add(r.p.id);
    o.seq.push({ d: r.p.date || '', c: r.p.createdAt || 0, got: r.got, max: r.max });
    addReasons(o.reasons, r);
    if (r.q.note) o.notes.push(r.q.note);
  }
  for (const o of map.values()) {
    o.lost = r1(o.max - o.got); o.pct = pct(o.got, o.max);
    o.seq.sort((a, b) => a.d.localeCompare(b.d) || a.c - b.c);
    o.trend = null;
    if (o.seq.length >= 2) {
      const h = Math.floor(o.seq.length / 2), A = o.seq.slice(0, h), B = o.seq.slice(h);
      o.trend = Math.round((sum(B, 'got') / sum(B, 'max') - sum(A, 'got') / sum(A, 'max')) * 100);
    }
    const top = Object.entries(o.reasons).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1])[0];
    o.mainReason = top ? REASONS.find(R => R.id === top[0]) : null;
  }
  return [...map.values()];
}
const weakest = filter => topicStats(filter).filter(o => o.lost > 0).sort((a, b) => b.lost - a.lost || a.pct - b.pct);
function redoItems() {
  const out = [];
  for (const p of S.papers.values()) for (const q of p.questions || []) if (q.redo) out.push({ p, q });
  return out.sort((a, b) => (b.p.date || '').localeCompare(a.p.date || ''));
}
const openRedo = () => redoItems().filter(x => !x.q.done).length;
function subjectSummary(sid) {
  const ps = sortedPapers().filter(p => p.subjectId === sid).map(p => ({ p, s: score(p) })).filter(x => x.s.max > 0);
  const last3 = ps.slice(-3);
  const graded = ps.filter(x => x.s.grade);
  return { n: ps.length, list: ps, avg: last3.length ? Math.round(sum(last3, x => x.s.pct) / last3.length) : null, latest: ps[ps.length - 1] || null, latestGrade: graded.length ? graded[graded.length - 1].s.grade : null };
}
function daysToExam() { const d = parseDay(S.profile.examDate); if (!d) return null; const t = parseDay(today()); return Math.round((d - t) / 864e5); }

// ---------- storage ----------
const chains = new Map();
function serial(key, fn) { const next = (chains.get(key) || Promise.resolve()).catch(() => {}).then(fn); chains.set(key, next); return next; }
function setSync(kind, text) {
  const el = $('#sync'); el.className = kind; el.lastElementChild.textContent = text;
  $('#footsync').textContent = S.mode === 'cloud' ? 'Your papers are private to you and sync across your devices when you open this page signed in.' : 'Saved in this browser only. Open this page signed in to claude.ai to sync across devices.';
}
const Store = {
  started: false,
  async connect() {
    const c = window.claude;
    const fallback = setTimeout(() => { if (!S.ready) this.local('Saved on this device only'); }, 12000);
    let db = null, user = null;
    if (c?.use) [db, user] = await Promise.all([c.use('db').catch(() => null), c.use('user').catch(() => null)]);
    const id = user ? await user.id().catch(() => null) : null;
    clearTimeout(fallback);
    if (c?.use) this.extras(c);
    if (!db || !id) { if (S.mode !== 'local') this.local('Saved on this device only'); return; }
    this.cloud(db, id);
  },
  async extras(c) {
    const [sample, assets] = await Promise.all([c.use('sample').catch(() => null), c.use('assets').catch(() => null)]);
    S.sample = sample; S.assets = assets;
    S.lim = sample ? await sample.limits().catch(() => null) : null;
    if (!S.lim) S.sample = null;
    refresh(true);
  },
  local(text) {
    S.mode = 'local';
    const d = lsGet(LS_KEY) || {};
    S.papers = new Map(Object.entries(d.papers || {}));
    S.profile = normProfile(d.profile); S.plans = d.plans || [];
    S.focus = new Map(Object.entries(d.focus || {}));
    S.profileReady = true; S.ready = true;
    setSync('warn', text); refresh(true);
  },
  cloud(db, id) {
    S.mode = 'cloud';
    const base = 'data/users/' + id;
    this.profileRef = db.doc(base + '/profile');
    this.papersCol = db.collection(base + '/lists/papers');
    this.plansCol = db.collection(base + '/lists/plans');
    this.focusCol = db.collection(base + '/lists/focus');
    setSync('', 'Syncing…');
    const timer = setTimeout(() => { setSync('warn', S.papers.size ? 'May be out of date' : "Can't reach your papers yet"); S.ready = true; refresh(true); }, 10000);
    this.papersCol.onSnapshot(snap => {
      S.papers = new Map(snap.docs.map(d => [d.id, Object.assign(clone(d.data()), { id: d.id })]));
      if (!snap.metadata.fromCache) { clearTimeout(timer); setSync('ok', 'Synced'); this.checkMigrate(); }
      S.ready = true; refresh();
    }, e => { clearTimeout(timer); S.ready = true; setSync('warn', e.code === 'revoked' ? 'Sync unavailable' : 'Sync stopped – reload to reconnect'); refresh(true); });
    this.profileRef.onSnapshot(snap => {
      if (snap.exists) S.profile = normProfile(snap.data());
      if (!snap.metadata.fromCache) S.profileReady = true;
      refresh();
    }, () => {});
    this.plansCol.orderBy('createdAt', 'desc').limit(12).onSnapshot(snap => { S.plans = snap.docs.map(d => Object.assign(clone(d.data()), { id: d.id })); refresh(); }, () => {});
    this.focusCol.orderBy('date', 'desc').limit(60).onSnapshot(snap => { S.focus = new Map(snap.docs.map(d => [d.id, clone(d.data())])); refresh(); }, () => {});
  },
  checkMigrate() {
    const d = lsGet(LS_KEY);
    const ids = Object.keys(d?.papers || {}).filter(id => !S.papers.has(id));
    S.migrate = ids.length;
  },
  async migrateLocal() {
    const d = lsGet(LS_KEY) || {};
    for (const p of Object.values(d.papers || {})) if (!S.papers.has(p.id)) await this.putPaper(p);
    lsSet(LS_KEY, null); S.migrate = 0; toast('Moved into your synced papers'); refresh(true);
  },
  saveLocal() { lsSet(LS_KEY, { papers: Object.fromEntries(S.papers), profile: S.profile, plans: S.plans, focus: Object.fromEntries(S.focus) }); },
  async addSession(x) {
    const date = x.date, one = Object.assign({}, x); delete one.date;
    const merge = () => { const d = S.focus.get(date) || { date, sessions: {} }; d.sessions = Object.assign({}, d.sessions, { [one.id]: one }); S.focus.set(date, d); };
    if (S.mode !== 'cloud') { merge(); this.saveLocal(); return; }
    const ref = this.focusCol.doc(date);
    await serial('f:' + date, async () => {
      try { await ref.update({ sessions: { [one.id]: one } }); }
      catch (e) {
        if (e?.code !== 'invalid_argument') throw e;
        const snap = await ref.get(); const cur = snap.exists ? snap.data() : null;
        await ref.set({ date, sessions: Object.assign({}, cur?.sessions, { [one.id]: one }) });
      }
    });
    merge();
  },
  async putPaper(p) {
    p.updatedAt = Date.now(); if (!p.createdAt) p.createdAt = p.updatedAt;
    S.papers.set(p.id, p);
    if (S.mode !== 'cloud') { this.saveLocal(); return; }
    const body = clone(p); delete body.id;
    await serial('p:' + p.id, () => this.papersCol.doc(p.id).set(body));
  },
  async delPaper(id) {
    S.papers.delete(id);
    if (S.mode !== 'cloud') { this.saveLocal(); return; }
    await serial('p:' + id, () => this.papersCol.doc(id).delete());
  },
  async putProfile() {
    if (S.mode !== 'cloud') { this.saveLocal(); return; }
    if (!S.profileReady) throw { code: 'not_ready' };
    const body = clone(S.profile);
    await serial('profile', () => this.profileRef.set(body));
  },
  async addPlan(plan) {
    const doc = { createdAt: Date.now(), plan };
    if (S.mode !== 'cloud') { S.plans.unshift(Object.assign({ id: newId() }, doc)); S.plans = S.plans.slice(0, 12); this.saveLocal(); return; }
    await this.plansCol.doc(newId()).set(doc);
  }
};
function saveErr(e) {
  if (e?.code === 'not_ready') return toast('Still syncing – try again in a moment');
  if (e?.code === 'quota_exceeded') return toast('Storage is full – delete some photos or old papers, then try again');
  toast("Couldn't save – check your connection and try again");
}
async function saveProfile(mut) {
  if (S.mode === 'cloud' && !S.profileReady) { toast('Still syncing – try again in a moment'); return false; }
  mut(S.profile);
  try { await Store.putProfile(); return true; } catch (e) { saveErr(e); return false; }
}

// ---------- ui helpers ----------
let toastT;
function toast(msg, undo) {
  const t = $('#toast'); clearTimeout(toastT);
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" data-act="undo">Undo</button>' : ''}`;
  t.hidden = false; toast.undo = undo;
  toastT = setTimeout(() => { t.hidden = true; toast.undo = null; }, undo ? 7000 : 3500);
}
const dlg = $('#dlg');
let dlgAbort = null;
function openDlg(html) { dlgAbort?.abort(); dlgAbort = null; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
function closeDlg() { if (dlg.open) dlg.close(); }
dlg.addEventListener('close', () => { dlgAbort?.abort(); dlgAbort = null; });
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });
function ask(title, text, ok = 'Delete') {
  return new Promise(res => {
    openDlg(`<div class="dlg"><header><h2>${esc(title)}</h2></header><div class="body"><p>${esc(text)}</p></div><footer><button class="btn ghost" data-r="0">Cancel</button><button class="btn pri" data-r="1">${esc(ok)}</button></footer></div>`);
    const done = v => { dlg.removeEventListener('close', onClose); closeDlg(); res(v); };
    const onClose = () => res(false);
    dlg.addEventListener('close', onClose, { once: true });
    $$('[data-r]', dlg).forEach(b => b.onclick = () => done(b.dataset.r === '1'));
  });
}
function aiErr(e) {
  switch (e?.code) {
    case 'cancelled': return '';
    case 'not_granted': case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed': S.sample = null; return "Claude isn't available on this page right now.";
    case 'images_unavailable': return "Claude can't read photos here.";
    case 'image_rejected': return "Claude couldn't read that photo – try a clearer one.";
    case 'rate_limited': return "You've hit a Claude usage limit – try again later.";
    case 'session_expired': return 'Please sign in to Claude again, then retry.';
    case 'refused': return "Claude couldn't help with that.";
    case 'invalid_json': case 'empty_completion': return "Claude's answer came back garbled – try again.";
    default: return 'Something went wrong reaching Claude – try again.';
  }
}
const safeUrl = u => typeof u === 'string' && /^https:\/\//i.test(u.trim()) ? u.trim() : '';
const gradeHtml = (g, cls = '') => g ? `<span class="gc ${cls}">${esc(g)}</span>` : `<span class="gc none ${cls}" title="Add grade boundaries to see a grade">–</span>`;
function segBar(got, max) { const g = max ? got / max * 100 : 0; return `<div class="seg" role="img" aria-label="${pct(got, max)}% scored"><i class="g" style="width:${g}%"></i><i class="l" style="width:${100 - g}%"></i></div>`; }
function tallBar(acc) {
  const parts = REASONS.map((R, i) => ({ R, i, v: acc[R.id] || 0 })).filter(x => x.v > 0);
  if (acc.none) parts.push({ R: { id: 'none', label: 'No reason given' }, i: -1, v: acc.none });
  const tot = sum(parts, 'v');
  if (!tot) return '';
  const bar = parts.map(x => { const sh = x.v / tot * 100; const col = x.i >= 0 ? RCOL[x.i] : 'var(--axis)'; const dk = x.i < 0 || RDARK[x.i];
    return `<span class="${dk ? 'dk' : ''}" style="flex:${x.v} 1 0;background:${col}" data-tip="${esc(x.R.label)}\n${r1(x.v)} marks lost · ${Math.round(sh)}%">${sh >= 9 ? Math.round(sh) + '%' : ''}</span>`; }).join('');
  const leg = parts.map(x => `<span><i style="background:${x.i >= 0 ? RCOL[x.i] : 'var(--axis)'}"></i>${esc(x.R.label)} <b class="num">${r1(x.v)}</b></span>`).join('');
  return `<div class="tall" role="img" aria-label="${esc(parts.map(x => x.R.label + ' ' + Math.round(x.v / tot * 100) + '%').join(', '))}">${bar}</div><div class="legend">${leg}</div>`;
}
function reasonInsight(acc, scope) {
  const tot = sum(Object.values(acc), v => v);
  if (!tot) return '';
  const tech = (acc.careless || 0) + (acc.misread || 0) + (acc.technique || 0) + (acc.time || 0);
  const know = (acc.knowledge || 0) + (acc.blank || 0);
  const top = REASONS.map(R => [R, acc[R.id] || 0]).sort((a, b) => b[1] - a[1])[0];
  if (tech / tot >= 0.45) return `${Math.round(tech / tot * 100)}% of the marks you lose${scope} come from slips, misreading, technique or timing – not missing knowledge. Checking answers and reading each question twice will win these back fastest.`;
  if (know / tot >= 0.5) return `${Math.round(know / tot * 100)}% of the marks you lose${scope} are content you didn't know or didn't attempt. Revise the topics below before doing more full papers.`;
  return top[1] ? `Your biggest single cause of lost marks${scope} is “${top[0].label.toLowerCase()}” (${Math.round(top[1] / tot * 100)}%).` : '';
}

// ---------- routing ----------
const ROUTES = ['overview', 'focus', 'log', 'edit', 'paper', 'papers', 'topics', 'redo', 'progress', 'plan', 'subjects'];
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'overview';
  const i = h.indexOf('-');
  let base = i > 0 ? h.slice(0, i) : h; const arg = i > 0 ? h.slice(i + 1) : '';
  if (!ROUTES.includes(base)) base = 'overview';
  S.route = base; S.arg = arg;
  if (base === 'log' && (!S.draft || S.draft.id)) setDraft(lsGet(LS_DRAFT) || newDraft());
  if (base === 'edit' && S.draft?.id !== arg) { const p = S.papers.get(arg); S.draft = p ? toDraft(p) : null; }
  if (base !== 'focus' && document.body.classList.contains('zen')) setZen(false);
  render(); window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
let pendingRender = false;
function refresh() {
  updateTabs(); flushSessions();
  if (S.route === 'log' || S.route === 'edit') {
    if (S.route === 'edit' && S.draft?.id !== S.arg) { const p = S.papers.get(S.arg); if (p) setDraft(toDraft(p)); }
    if (!$('#ed')) return render();
    $$('[data-needs-ai]').forEach(el => el.hidden = !S.sample);
    $$('[data-needs-img]').forEach(el => el.hidden = !(S.sample && S.lim?.images));
    $$('[data-needs-assets]').forEach(el => el.hidden = !S.assets);
    return;
  }
  const a = document.activeElement;
  if (a && $('#view').contains(a) && a.matches('input,select,textarea')) { pendingRender = true; return; }
  render();
}
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !$('#view').contains(document.activeElement)) { pendingRender = false; render(); } }, 0));
function updateTabs() {
  const map = { log: '', edit: '', paper: 'papers' };
  const cur = map[S.route] ?? S.route;
  $$('#tabs a').forEach(a => { const on = a.getAttribute('href') === '#' + cur; on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const n = openRedo(); const r = $('#tabs a[href="#redo"]');
  r.innerHTML = 'Redo' + (n ? `<span class="ct">${n}</span>` : '');
  updateBadge();
}
function render() {
  updateTabs();
  const v = $('#view');
  if (!S.ready) { v.innerHTML = '<div class="loading">Loading your papers…</div>'; return; }
  const views = { overview: vOverview, focus: vFocus, log: vEditor, edit: vEditor, paper: vPaper, papers: vPapers, topics: vTopics, redo: vRedo, progress: vProgress, plan: vPlan, subjects: vSubjects };
  v.innerHTML = views[S.route]();
  if (S.route === 'progress' || S.route === 'overview') drawCharts();
  const night = S.route === 'focus';
  document.body.classList.toggle('night', night);
  night ? Scene.start() : Scene.halt();
  paintTimer();
  if ((S.route === 'log' || S.route === 'edit') && S.draft) syncAllRows();
}

// ---------- overview ----------
function vOverview() {
  const papers = sortedPapers();
  const nd = S.draft && !S.draft.id ? S.draft : lsGet(LS_DRAFT);
  const resume = nd && draftHasContent(nd)
    ? `<div class="resume"><b>You have an unsaved paper</b><span>${esc(subj(nd.subjectId)?.name || '')} ${esc(nd.paperId ? shortPaper(nd) : '')}</span><a class="btn small pri" href="#log">Carry on logging</a><button class="link" data-act="discardNew">Discard it</button></div>` : '';
  const mig = S.migrate ? `<div class="resume"><b>${plural(S.migrate, 'paper')} saved only on this device</b><button class="btn small pri" data-act="migrate">Move into my synced papers</button></div>` : '';
  if (!papers.length) {
    return `<section class="band"><div class="wrap">
      <h1>Log a paper. See exactly what to fix.</h1>
      <p class="lede">Mark a past paper, then enter each question's marks, the topic it tests and why you dropped marks. The tracker ranks your weakest topics, spots mistake patterns and builds your redo list.</p>
      <div class="steps"><div><b>1. Mark the paper</b>Use the official mark scheme.</div><div><b>2. Log each question</b>Marks, topic and why you lost marks – about 3 minutes.</div><div><b>3. Fix the right things</b>Weak topics, redo list and a revision plan from Claude.</div></div>
      <a class="btn pri" href="#log">Log your first paper</a>${resume}${mig}
    </div></section>
    <section class="section"><div class="wrap"><div class="sechead"><h2>Your subjects</h2><p class="mut">Set target grades and add topics in <a href="#subjects">Subjects</a>.</p></div>
      <div class="cards">${subjects().map(s => `<a class="card" href="#log" data-act="logsubj" data-s="${esc(s.id)}"><div class="row">${emblem(s.id)}<h3>${esc(s.name)}</h3></div><span class="mut sm">${esc(subjCode(s))} · ${plural(s.papers.length, 'paper')} · ${specTopics(s).length} topics</span></a>`).join('')}</div>
    </div></section>`;
  }
  const weak = weakest('all');
  const tagged = weak.filter(o => o.topic !== 'Untagged');
  const top = tagged[0] || weak[0];
  const last5 = papers.slice(-5).map(score).filter(s => s.max);
  const avg = last5.length ? Math.round(sum(last5, 'pct') / last5.length) : null;
  const dte = daysToExam();
  const acc = reasonTotals('all');
  const title = top && top.topic !== 'Untagged' ? `${esc(top.topic)} is costing you the most marks` : top ? 'Tag each question’s topic to see what to fix' : `${plural(papers.length, 'paper')} logged`;
  const lede = top ? `${r1(top.lost)} marks lost over ${plural(top.n, 'question')} in ${esc(subj(top.subjectId)?.name || '')} – you scored ${top.pct}% on it${top.mainReason ? ', mostly from “' + esc(top.mainReason.label.toLowerCase()) + '”' : ''}.` : 'Log marks question by question to see which topics cost you most.';
  const list = (tagged.length ? tagged : weak).slice(0, 6);
  const cards = subjects().map(s => {
    const sm = subjectSummary(s.id); const w = weakest(s.id).filter(o => o.topic !== 'Untagged')[0];
    const tg = S.profile.targets[s.id];
    return `<button class="card" data-act="gotoTopics" data-s="${esc(s.id)}">
      <div class="row">${emblem(s.id)}<h3>${esc(s.name)}</h3>${sm.latestGrade ? gradeHtml(sm.latestGrade, 'sm') : ''}</div>
      <span class="sm">${sm.n ? `${plural(sm.n, 'paper')} · last 3 avg <b>${sm.avg}%</b>` : '<span class="mut">No papers yet</span>'}${tg ? ` · target <b>${esc(tg)}</b>` : ''}</span>
      ${sm.n >= 2 ? spark(sm.list.map(x => x.s.pct), s.id) : ''}
      ${w ? `<span class="sm">Weakest: <b>${esc(w.topic)}</b> (${w.pct}%)</span>` : ''}
    </button>`;
  }).join('');
  return `<section class="band"><div class="wrap">
    <div class="hero"><div><p class="sm mut">What needs improving most</p><h1>${title}</h1><p class="lede">${lede}</p>
      <div class="chips" style="margin-top:16px"><a class="btn pri" href="#log">Log a paper</a>${top && S.sample ? `<button class="btn" data-act="practise" data-k="${esc(top.key)}">Practise it with Claude</button>` : ''}</div></div>
      <div class="figs">
        <div class="fig"><b>${papers.length}</b><span>papers logged</span></div>
        <div class="fig"><b>${avg ?? '–'}${avg != null ? '%' : ''}</b><span>average, last ${Math.min(5, last5.length)}</span></div>
        <div class="fig"><b>${openRedo()}</b><span>questions to redo</span></div>
        <div class="fig"><b>${dte != null && dte >= 0 ? dte : '–'}</b><span>${dte != null && dte >= 0 ? 'days to first exam' : '<a href="#plan">set exam date</a>'}</span></div>
      </div></div>${resume}${mig}
  </div></section>
  ${list.length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Fix these first</h2><p class="mut">Ranked by marks lost across every paper. Teal is marks scored, coral is marks lost.</p><a class="link" href="#topics">All topics</a></div>
    <div class="fix">${list.map((o, i) => fixRow(o, i)).join('')}</div></div></section>` : ''}
  ${Object.keys(acc).length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Why you lose marks</h2></div><p class="insight">${esc(reasonInsight(acc, ''))}</p>${tallBar(acc)}</div></section>` : ''}
  <section class="section"><div class="wrap"><div class="sechead"><h2>Subjects</h2><p class="mut">Latest grade stamped as a wax seal where you've added grade boundaries.</p></div><div class="cards">${cards}</div></div></section>`;
}
function fixRow(o, i) {
  return `<div class="fixrow"><span class="rk">${i + 1}</span><span class="t">${esc(o.topic)}</span>
    ${segBar(o.got, o.max)}
    <div class="meta"><span>${dot(o.subjectId)} ${esc(subj(o.subjectId)?.name || '')}</span><span><b class="num">${r1(o.got)}/${r1(o.max)}</b> (${o.pct}%)</span><span class="down">−${r1(o.lost)} marks</span><span>${plural(o.n, 'question')}</span>${o.mainReason ? `<span>mostly ${esc(o.mainReason.label.toLowerCase())}</span>` : ''}${o.trend != null ? `<span class="${o.trend >= 0 ? 'up' : 'down'}">${o.trend >= 0 ? '+' : ''}${o.trend} pts recently</span>` : ''}</div>
    <div class="act">${S.sample ? `<button class="btn small ghost" data-act="practise" data-k="${esc(o.key)}">Practise</button>` : ''}</div></div>`;
}
function spark(vals, sid) {
  const n = vals.length; if (n < 2) return '';
  const pts = vals.map((v, i) => `${(i / (n - 1) * 100).toFixed(1)},${(34 - v / 100 * 32).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" style="stroke:${subjColor(sid)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

// ---------- editor ----------
function newDraft(sid) { return { id: null, subjectId: sid || '', paperId: '', paperName: '', kind: 'past', year: '', month: 'June', label: '', date: today(), cond: 'timed', bounds: {}, quick: false, total: '', outOf: '', notes: '', questions: [], newAssets: [] }; }
function newQ(label, topic = '', max = '') { return { id: newId(), q: label, topic, got: '', max: max === '' ? '' : max, why: [], note: '', redo: false, done: false, photos: [] }; }
function toDraft(p) {
  const d = Object.assign(newDraft(), clone(p));
  d.questions = (d.questions || []).map(q => Object.assign(newQ(''), q, { got: q.got ?? '', max: q.max ?? '' }));
  d.bounds = d.bounds || {}; d.newAssets = [];
  return d;
}
function draftHasContent(d) { return d.subjectId && (d.questions.some(q => q.topic || num(q.got) != null || num(q.max) != null) || num(d.total) != null); }
let draftT;
function setDraft(d) { S.draft = d; persistDraft(); }
function persistDraft() { clearTimeout(draftT); draftT = setTimeout(() => { if (!S.draft) lsSet(LS_DRAFT, null); else if (!S.draft.id) lsSet(LS_DRAFT, S.draft); }, 250); }
function endDraft() { clearTimeout(draftT); if (S.draft && !S.draft.id) { lsSet(LS_DRAFT, null); S.draft = null; } else S.draft = lsGet(LS_DRAFT); }
function cleanPaper(d) {
  const b = {}; for (const g of GRADES) if (num(d.bounds[g]) != null) b[g] = num(d.bounds[g]);
  return {
    id: d.id || newId(), subjectId: d.subjectId, paperId: d.paperId, paperName: d.paperName || '', kind: d.kind, year: d.kind === 'past' ? d.year : '', month: d.kind === 'past' ? d.month : '', label: d.kind === 'past' ? '' : d.label,
    date: d.date || today(), cond: d.cond, bounds: b, quick: !!d.quick, total: d.quick ? num(d.total) : null, outOf: d.quick ? num(d.outOf) : null, notes: d.notes || '',
    questions: d.quick ? [] : d.questions.filter(q => q.topic || num(q.got) != null || num(q.max) != null || q.photos.length || q.note).map(q => ({ id: q.id, q: q.q, topic: q.topic, got: num(q.got), max: num(q.max), why: q.why, note: q.note, redo: !!q.redo, done: !!q.done, tries: q.tries || 0, photos: q.photos || [] })),
    createdAt: d.createdAt || null
  };
}
const yearOpts = () => { const y = new Date().getFullYear(); const out = []; for (let i = y; i >= 2017; i--) out.push(String(i)); return out; };
function vEditor() {
  const d = S.draft;
  if (!d) return S.route === 'edit' ? `<section class="band"><div class="wrap"><h1>Paper not found</h1><p class="lede">It may have been deleted. <a href="#papers">Back to papers</a></p></div></section>` : '';
  const s = subj(d.subjectId);
  const pd = s?.papers.find(p => p.id === d.paperId);
  const sc = subjects().map(x => `<button type="button" class="chip" data-act="dsubj" data-s="${esc(x.id)}" aria-pressed="${x.id === d.subjectId}">${dot(x.id)}${esc(x.name)}</button>`).join('');
  const pc = s ? s.papers.map(p => `<button type="button" class="chip" data-act="dpaper" data-p="${esc(p.id)}" aria-pressed="${p.id === d.paperId}"><span>${esc(p.name)}<br><span class="sub">${esc(p.ref || '')}${p.max ? ' · ' + p.max + ' marks' : ''}${p.mins ? ' · ' + p.mins + ' min' : ''}</span></span></button>`).join('') : '';
  const series = d.kind === 'past'
    ? `<label class="f">Exam series year<select data-d="year"><option value="">Choose…</option>${yearOpts().map(y => `<option ${d.year === y ? 'selected' : ''}>${y}</option>`).join('')}<option value="specimen" ${d.year === 'specimen' ? 'selected' : ''}>Specimen paper</option></select></label>
       <label class="f">Month<select data-d="month">${['June', 'November'].map(m => `<option ${d.month === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`
    : `<label class="f">${d.kind === 'mock' ? 'Mock name' : 'Where is it from?'}<input data-d="label" value="${esc(d.label)}" placeholder="${d.kind === 'mock' ? 'e.g. December mocks' : 'e.g. Save My Exams set 3'}"></label>`;
  return `<section class="band"><div class="wrap"><h1>${d.id ? 'Edit paper' : 'Log a paper'}</h1><p class="lede">${d.id ? esc(subj(d.subjectId)?.name || '') + ' · ' + esc(paperName(d)) + ' · ' + esc(seriesLabel(d)) : "Pick the paper, then enter each question's marks. When you drop marks, tag why. Everything saves to your tracker when you press Save."}</p></div></section>
  <div class="wrap section form" id="ed">
    <div><h3 style="margin-bottom:10px">Subject</h3><div class="chips">${sc}</div></div>
    ${s ? `<div><h3 style="margin-bottom:10px">Paper</h3><div class="chips">${pc}</div></div>` : ''}
    ${s ? `<div class="two">
      <label class="f">Type<select data-d="kind"><option value="past" ${d.kind === 'past' ? 'selected' : ''}>Past paper</option><option value="mock" ${d.kind === 'mock' ? 'selected' : ''}>Mock exam</option><option value="other" ${d.kind === 'other' ? 'selected' : ''}>Practice / other</option></select></label>
      ${series}
      <label class="f">Date you sat it<input type="date" data-d="date" value="${esc(d.date)}"></label>
      <label class="f">Conditions<select data-d="cond"><option value="timed" ${d.cond === 'timed' ? 'selected' : ''}>Timed, closed book</option><option value="untimed" ${d.cond === 'untimed' ? 'selected' : ''}>Untimed</option><option value="notes" ${d.cond === 'notes' ? 'selected' : ''}>With notes</option></select></label>
    </div>
    <div id="marks">${marksHtml(d, pd)}</div>
    <details id="bd" ${Object.keys(d.bounds).some(g => num(d.bounds[g]) != null) ? 'open' : ''}><summary><h3 style="display:inline">Grade boundaries</h3> <span class="mut sm">optional – turns your mark into a 9–1 grade</span></summary>
      <p class="sm mut" style="margin:10px 0">Type the lowest mark needed for each grade on this paper (from the board's grade boundary document). Leave any you don't know blank.</p>
      <div class="bounds">${GRADES.map(g => `<label>${g}<input data-b="${g}" inputmode="decimal" value="${esc(d.bounds[g] ?? '')}" aria-label="Marks for grade ${g}"></label>`).join('')}</div>
      <div class="chips" style="margin-top:12px"><button type="button" class="btn small ghost" data-act="findBounds" data-needs-ai ${S.sample ? '' : 'hidden'}>Find boundaries with Claude</button></div>
      <div id="bdout"></div>
    </details>
    <label class="f">Notes on this paper<textarea data-d="notes" placeholder="e.g. Rushed the last section; calculator ran out of battery">${esc(d.notes)}</textarea></label>` : '<p class="mut">Choose a subject to start.</p>'}
  </div>
  <div class="totals"><div class="wrap"><span class="sc num" id="tsc">–</span><span id="tpc"></span><span class="gr" id="tgr"></span><span class="sm" id="tnx"></span><button type="button" class="btn" data-act="save" ${s ? '' : 'disabled'}>Save paper</button><button type="button" class="link" data-act="discard">${d.id ? 'Cancel' : 'Discard'}</button></div></div>`;
}
function marksHtml(d, pd) {
  if (!d.paperId) return '<p class="mut">Choose which paper.</p>';
  const q = `<label class="check"><input type="checkbox" data-d="quick" ${d.quick ? 'checked' : ''}> I only have the total score</label>`;
  if (d.quick) return `<h3>Score</h3>${q}<div class="two" style="max-width:420px"><label class="f">Marks you got<input data-d="total" inputmode="decimal" value="${esc(d.total)}"></label><label class="f">Out of<input data-d="outOf" inputmode="decimal" value="${esc(d.outOf || pd?.max || '')}"></label></div><p class="sm mut">Totals show trends, but only question-level marks show which topics to fix.</p>`;
  return `<div class="sechead" style="margin-bottom:6px"><h3>Questions</h3>${pd?.qs ? '<button type="button" class="link" data-act="template">Use the standard question layout</button>' : ''}</div>${q}
    <div class="qhead" aria-hidden="true"><span>Question</span><span>Topic</span><span>Marks got / available</span><span></span></div>
    <div id="qlist">${d.questions.map(qRow).join('')}</div>
    <div class="addrow"><button type="button" class="btn small" data-act="addQ">+ Next question</button><button type="button" class="btn small ghost" data-act="addPart">+ Next part (a, b, c)</button><button type="button" class="btn small ghost" data-act="add5">+ 5 questions</button></div>
    <p class="warnline" id="sumwarn"></p>`;
}
function qRow(q) {
  const why = REASONS.map(R => `<button type="button" class="chip" data-act="why" data-r="${R.id}" aria-pressed="${q.why.includes(R.id)}">${esc(R.label)}</button>`).join('');
  return `<div class="qrow" data-q="${esc(q.id)}">
    <input class="qn" data-f="q" value="${esc(q.q)}" aria-label="Question number">
    <button type="button" class="topic ${q.topic ? '' : 'unset'}" data-act="pick">${esc(q.topic || 'Choose topic')}</button>
    <div class="marks"><input data-f="got" inputmode="decimal" value="${esc(q.got)}" placeholder="got" aria-label="Marks you got for question ${esc(q.q)}"><span>/</span><input data-f="max" inputmode="decimal" value="${esc(q.max)}" placeholder="out of" aria-label="Marks available for question ${esc(q.q)}"><span class="lost"></span></div>
    <button type="button" class="more" data-act="more" aria-expanded="false" aria-label="More for question ${esc(q.q)}: redo, notes, photos">${ICON_MORE}</button>
    <div class="why"><b></b>${why}</div>
    <div class="extra" hidden>${extraHtml(q)}</div>
  </div>`;
}
function extraHtml(q, ctx = 'ed') {
  return `<div class="line"><label class="check"><input type="checkbox" data-f="redo" ${q.redo ? 'checked' : ''}> Add to my redo list</label>${q.done ? '<span class="tag">Redone ✓</span>' : ''}</div>
    <label class="f">Note<input data-f="note" value="${esc(q.note)}" placeholder="e.g. forgot to square the radius"></label>
    ${photosHtml(q, ctx)}
    <div class="line">${aiBtns(q)}<button type="button" class="link" style="color:var(--red)" data-act="delQ">Delete question</button></div>
    <div class="aiq"></div>`;
}
function aiBtns(q) {
  return `<button type="button" class="btn small ghost" data-act="findQ" data-needs-ai ${S.sample ? '' : 'hidden'}>Find this question online</button>${q.photos.length ? `<button type="button" class="btn small ghost" data-act="tagPhoto" data-needs-img ${S.sample && S.lim?.images ? '' : 'hidden'}>Suggest topic from photo</button>` : ''}`;
}
function photosHtml(q, ctx) {
  const imgs = q.photos.map(ph => `<figure><img src="/_blob/${encodeURIComponent(ph.id)}" alt="${ph.kind === 'answer' ? 'Your answer' : 'The question'}" data-act="viewImg" loading="lazy"><figcaption>${ph.kind === 'answer' ? 'My answer' : 'Question'}</figcaption>${ctx === 'ed' ? `<button type="button" class="x" data-act="rmPhoto" data-id="${esc(ph.id)}" aria-label="Remove photo">×</button>` : ''}</figure>`).join('');
  return `<div class="photos">${imgs}</div><div class="line" data-needs-assets ${S.assets ? '' : 'hidden'}>
    <label class="btn small ghost">Photo of question<input type="file" accept="image/*" data-photo="question" hidden></label>
    <label class="btn small ghost">Photo of my answer<input type="file" accept="image/*" data-photo="answer" hidden></label>
    <span class="xs mut">Optional</span></div>`;
}
function syncRow(row, q) {
  const g = num(q.got), m = num(q.max);
  const lost = g != null && m != null ? Math.max(0, m - g) : 0;
  row.classList.toggle('lostm', lost > 0);
  row.querySelector('.lost').textContent = lost > 0 ? '−' + r1(lost) : '';
  row.querySelector('.why b').textContent = `Lost ${r1(lost)} – why?`;
  row.querySelector('[data-f=got]').classList.toggle('bad', g != null && m != null && g > m);
}
function syncAllRows() { const d = S.draft; if (!d) return; $$('.qrow').forEach(r => { const q = d.questions.find(x => x.id === r.dataset.q); if (q) syncRow(r, q); }); syncTotals(); }
function syncTotals() {
  const d = S.draft; if (!d || !$('#tsc')) return;
  const p = cleanPaper(d), s = score(p), pd = paperDef(p);
  $('#tsc').textContent = s.max ? `${s.got} / ${s.max}` : '–';
  $('#tpc').textContent = s.pct != null ? s.pct + '%' : '';
  $('#tgr').textContent = s.grade ? 'Grade ' + s.grade : '';
  $('#tnx').textContent = s.next ? `${s.next.need} more ${s.next.need === 1 ? 'mark' : 'marks'} for a ${s.next.grade}` : '';
  const w = $('#sumwarn');
  if (w) w.textContent = !d.quick && pd?.max && s.max && s.max !== pd.max ? `Questions so far add up to ${s.max} marks; this paper is out of ${pd.max}.${s.max < pd.max ? ' Add the rest so your grade is accurate.' : ''}` : '';
}
function nextLabel(part) {
  const qs = S.draft.questions; const prev = qs[qs.length - 1];
  const m = /^(\d+)\s*\(?([a-z])?\)?/i.exec(prev?.q || '');
  if (!m) return String(qs.length + 1);
  const n = +m[1], l = m[2];
  if (!part) return String(n + 1);
  if (!l) { if (prev.q.trim() === String(n)) { prev.q = n + 'a'; const inp = $(`.qrow[data-q="${prev.id}"] .qn`); if (inp) inp.value = prev.q; } return n + 'b'; }
  return n + String.fromCharCode(l.toLowerCase().charCodeAt(0) + 1);
}
function addQuestions(k, part) {
  const d = S.draft, list = $('#qlist'); let last;
  for (let i = 0; i < k; i++) { const q = newQ(nextLabel(part && i === 0)); d.questions.push(q); list.insertAdjacentHTML('beforeend', qRow(q)); last = q; syncRow(list.lastElementChild, q); }
  persistDraft(); syncTotals();
  return last;
}
function applyTemplate(pd) { S.draft.questions = pd.qs.map(([l, t, m]) => newQ(l, t, m)); }
function rowQ(el) { const row = el.closest('[data-q]'); return row ? [row, S.draft?.questions.find(q => q.id === row.dataset.q)] : [null, null]; }

// ---------- topic picker ----------
function openPicker(qid) {
  const d = S.draft, s = subj(d.subjectId), q = d.questions.find(x => x.id === qid);
  if (!s || !q) return;
  openDlg(`<div class="dlg pick"><header><h2>Topic for question ${esc(q.q)}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="body"><input type="search" id="pq" placeholder="Search, or type a new topic" autocomplete="off" aria-label="Search topics"><div id="plist"></div></div></div>`);
  const groups = s.groups || [];
  const here = groups.filter(g => !g.p || !d.paperId || g.p.includes(d.paperId));
  const other = groups.filter(g => !here.includes(g));
  const recent = recentTopics(s.id), extra = extraTopics(s.id);
  const draw = () => {
    const term = $('#pq').value.trim(), lt = term.toLowerCase();
    const f = (name, ts) => { const list = lt ? ts.filter(t => t.toLowerCase().includes(lt) || name.toLowerCase().includes(lt)) : ts; return list.length ? `<h4>${esc(name)}</h4><div class="opts">${list.map(t => `<button type="button" data-t="${esc(t)}" class="${t === q.topic ? 'cur' : ''}">${esc(t)}</button>`).join('')}</div>` : ''; };
    const all = [...specTopics(s), ...extra];
    let html = '';
    if (term && !all.some(t => t.toLowerCase() === lt)) html += `<div class="opts" style="margin-top:12px"><button type="button" class="new" data-t="${esc(term)}">Add “${esc(term)}” as a new topic</button></div>`;
    if (!lt && recent.length) html += f('Recently used', recent);
    html += here.map(g => f(g.name, g.topics)).join('');
    if (extra.length) html += f('Your own topics', extra);
    if (other.length) { const o = other.map(g => f(g.name, g.topics)).join(''); if (o) html += `<h4 style="margin-top:22px;color:var(--ink)">Other parts of the course</h4>` + o; }
    if (q.topic && !lt) html += `<div class="opts" style="margin-top:18px"><button type="button" data-t="">Clear topic</button></div>`;
    $('#plist').innerHTML = html || '<p class="mut" style="margin-top:12px">No match.</p>';
  };
  const choose = t => {
    q.topic = t; closeDlg();
    const b = $(`.qrow[data-q="${qid}"] .topic`);
    if (b) { b.textContent = t || 'Choose topic'; b.classList.toggle('unset', !t); b.focus(); }
    persistDraft();
  };
  $('#pq').addEventListener('input', draw);
  $('#pq').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('#plist button[data-t]'); if (b) choose(b.dataset.t); } });
  $('#plist').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) choose(b.dataset.t); });
  draw();
  if (matchMedia('(pointer:fine)').matches) $('#pq').focus();
}

// ---------- photos ----------
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', 0.82));
  } catch { return file; }
}
const photoBlobs = new Map();
async function handlePhoto(input) {
  const file = input.files?.[0]; input.value = '';
  if (!file || !S.assets) return;
  const kind = input.dataset.photo;
  const host = input.closest('[data-q]'); if (!host) return;
  toast('Uploading photo…');
  try {
    const blob = await shrink(file);
    const res = await S.assets.upload(blob);
    photoBlobs.set(res.id, blob);
    const ph = { id: res.id, kind };
    if (host.classList.contains('qrow') && S.draft) {
      const q = S.draft.questions.find(x => x.id === host.dataset.q); if (!q) return;
      q.photos.push(ph); S.draft.newAssets.push(res.id); persistDraft();
      host.querySelector('.extra').innerHTML = extraHtml(q);
    } else {
      const p = S.papers.get(host.dataset.p); if (!p) return;
      const np = clone(p); const q = np.questions.find(x => x.id === host.dataset.q); if (!q) return;
      q.photos = q.photos || []; q.photos.push(ph);
      await Store.putPaper(np); render();
    }
    toast('Photo added');
  } catch (e) { toast(e?.code === 'unsupported_type' ? (e.message || 'That file type is not supported') : e?.code === 'quota_exceeded' ? 'Photo storage is full – remove some photos first' : "Couldn't upload that photo"); }
}

// ---------- Claude helpers ----------
function examLine(p, s, pd) { return `${s.board} GCSE ${s.name} (specification ${s.code}${s.tier ? ', ' + s.tier + ' tier' : ''}), ${pd ? pd.name + (pd.ref ? ' – component ' + pd.ref : '') : p.paperName || 'paper'}, ${seriesLabel(p)} series`; }
function searchLinks(p, s, pd, qLabel) {
  const base = `${s.board} GCSE ${s.name} ${pd?.ref || s.code} ${p.kind === 'past' ? seriesLabel(p) : ''}`.replace(/\s+/g, ' ').trim();
  const g = t => 'https://www.google.com/search?q=' + encodeURIComponent(t);
  return `<a href="${g(base + ' question paper pdf')}" target="_blank" rel="noopener">Search for the question paper</a> · <a href="${g(base + ' mark scheme pdf')}" target="_blank" rel="noopener">Search for the mark scheme</a>${qLabel ? '' : ''}`;
}
async function findQuestion(p, q, out, onTopic) {
  const s = subj(p.subjectId), pd = paperDef(p);
  if (!s) return;
  if (p.kind !== 'past' || !p.year) { out.innerHTML = `<div class="ai">Claude can find past papers by series. Set the type to “Past paper” and choose the year first.<span>${searchLinks(p, s, pd)}</span></div>`; return; }
  out.innerHTML = `<div class="ai"><b>Searching for ${esc(examLine(p, s, pd))}${q ? ', question ' + esc(q.q) : ''}…</b><span class="sm mut">This can take up to a minute.</span></div>`;
  const topics = specTopics(s).concat(extraTopics(s.id));
  const prompt = `I'm a UK GCSE student. Find this past exam paper online: ${examLine(p, s, pd)}. ${pd?.max ? 'The paper is out of ' + pd.max + ' marks.' : ''}
Search for the official question paper and mark scheme (the exam board's website or a trusted past-paper archive such as Physics & Maths Tutor).${q ? ` Then work out what question ${q.q} asks, using the paper, mark scheme or examiner report text you can find. If you cannot see question ${q.q} itself, say so – do not guess.
Choose the best-matching topic from this list, or "" if unsure: ${topics.join('; ')}` : ''}
Reply with only JSON: {"questionPaperUrl": "https://… or empty", "markSchemeUrl": "https://… or empty", "examinerReportUrl": "https://… or empty", "question": ${q ? '"one or two sentences on what the question asks, or empty"' : '""'}, "topic": ${q ? '"exact topic from the list, or empty"' : '""'}, "maxMarks": ${q ? 'number or null' : 'null'}, "confidence": "high" | "medium" | "low", "note": "short note, e.g. if the paper is not publicly released yet"}`;
  const ctl = new AbortController();
  try {
    const r = await S.sample.json(prompt, { webSearch: true, signal: ctl.signal, cache: { gcTime: 864e5 } });
    if (!out.isConnected) return;
    const links = [['Question paper', r?.questionPaperUrl], ['Mark scheme', r?.markSchemeUrl], ['Examiner report', r?.examinerReportUrl]].map(([n, u]) => [n, safeUrl(u)]).filter(x => x[1]);
    const topic = q && typeof r?.topic === 'string' && topics.includes(r.topic) ? r.topic : '';
    const mx = q && num(r?.maxMarks) != null && num(q.max) == null ? num(r.maxMarks) : null;
    out.innerHTML = `<div class="ai">${r?.question ? `<span><b>Question ${esc(q.q)}:</b> <span class="qtext"></span></span>` : ''}
      ${links.length ? `<span>${links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</span>` : '<span>Claude couldn\'t find a direct link.</span>'}
      ${r?.note ? '<span class="sm mut note"></span>' : ''}
      ${topic || mx != null ? `<span class="chips">${topic ? `<button type="button" class="btn small" data-use-topic="${esc(topic)}">Use topic: ${esc(topic)}</button>` : ''}${mx != null ? `<button type="button" class="btn small ghost" data-use-max="${mx}">Set marks available to ${mx}</button>` : ''}</span>` : ''}
      <span class="xs mut">Found by Claude with web search${r?.confidence ? ' – ' + esc(String(r.confidence)) + ' confidence' : ''}. Check the links before relying on them. ${searchLinks(p, s, pd)}</span></div>`;
    if (r?.question) out.querySelector('.qtext').textContent = String(r.question);
    if (r?.note) out.querySelector('.note').textContent = String(r.note);
    out.querySelector('[data-use-topic]')?.addEventListener('click', e => { onTopic?.({ topic: e.currentTarget.dataset.useTopic }); e.currentTarget.remove(); });
    out.querySelector('[data-use-max]')?.addEventListener('click', e => { onTopic?.({ max: num(e.currentTarget.dataset.useMax) }); e.currentTarget.remove(); });
  } catch (e) {
    const m = aiErr(e); out.innerHTML = m ? `<div class="ai">${esc(m)}<span>${searchLinks(p, s, pd)}</span></div>` : '';
  }
}
async function findBounds() {
  const d = S.draft, s = subj(d.subjectId), pd = s?.papers.find(p => p.id === d.paperId), out = $('#bdout');
  if (!s || !pd) return toast('Pick the subject and paper first');
  if (d.kind !== 'past' || !d.year || d.year === 'specimen') { out.innerHTML = '<div class="ai">Choose “Past paper” and the series year first. Mocks often use the boundaries of the past paper they are based on.</div>'; return; }
  out.innerHTML = '<div class="ai"><b>Looking up grade boundaries…</b><span class="sm mut">This can take up to a minute.</span></div>';
  const prompt = `Find the official raw-mark grade boundaries for ${examLine(d, s, pd)}. This paper is out of ${pd.max} raw marks.
Exam boards publish raw-mark boundaries for each component (paper) – use those if you can find them. If you can only find whole-qualification boundaries, give those and set "outOf" to the qualification total and "perPaper" to false.
Reply with only JSON: {"outOf": number, "perPaper": true or false, "boundaries": {"9": n, "8": n, "7": n, "6": n, "5": n, "4": n, "3": n, "2": n, "1": n}, "sourceUrl": "https://…", "note": "short note"}. Use null for grades that don't apply (Higher tier papers usually stop at 3 or 4). If you cannot find them, reply {"boundaries": null, "note": "why"}.`;
  try {
    const r = await S.sample.json(prompt, { webSearch: true, cache: { gcTime: 864e5 } });
    if (!out.isConnected) return;
    if (!r?.boundaries) { out.innerHTML = `<div class="ai"><span>Claude couldn't find them.</span><span class="note sm mut"></span></div>`; out.querySelector('.note').textContent = String(r?.note || ''); return; }
    let b = {}; const k = num(r.outOf) && num(r.outOf) !== pd.max ? pd.max / num(r.outOf) : 1;
    for (const g of GRADES) if (num(r.boundaries[g]) != null) b[g] = Math.round(num(r.boundaries[g]) * k);
    const src = safeUrl(r.sourceUrl);
    out.innerHTML = `<div class="ai"><span><b>${GRADES.filter(g => b[g] != null).map(g => `${g}: ${b[g]}`).join(' · ')}</b></span>
      ${k !== 1 ? `<span class="sm">These were whole-qualification boundaries out of ${num(r.outOf)}, scaled to this paper's ${pd.max} marks – treat the grade as an estimate.</span>` : ''}
      <span class="note sm mut"></span>${src ? `<a href="${esc(src)}" target="_blank" rel="noopener">Source</a>` : ''}
      <span class="chips"><button type="button" class="btn small" id="usebd">Fill these in</button></span><span class="xs mut">Found by Claude with web search – check against the source.</span></div>`;
    out.querySelector('.note').textContent = String(r.note || '');
    $('#usebd').onclick = () => { d.bounds = b; $$('[data-b]').forEach(i => i.value = b[i.dataset.b] ?? ''); persistDraft(); syncTotals(); out.innerHTML = ''; toast('Boundaries filled in'); };
  } catch (e) { const m = aiErr(e); out.innerHTML = m ? `<div class="ai">${esc(m)}</div>` : ''; }
}
async function photoBlob(id) {
  if (photoBlobs.has(id)) return photoBlobs.get(id);
  const r = await fetch('/_blob/' + encodeURIComponent(id)); if (!r.ok) throw new Error('fetch');
  const b = await r.blob(); photoBlobs.set(id, b); return b;
}
async function tagFromPhoto(q, out) {
  const s = subj(S.draft.subjectId); if (!s) return;
  out.innerHTML = '<div class="ai"><b>Claude is reading your photo…</b></div>';
  let blobs;
  try { blobs = await Promise.all(q.photos.slice(0, S.lim?.images?.maxCount || 2).map(ph => photoBlob(ph.id))); }
  catch { out.innerHTML = '<div class="ai">Re-attach the photo to ask Claude about it.</div>'; return; }
  const topics = specTopics(s).concat(extraTopics(s.id));
  try {
    const r = await S.sample.json(`These photos are from a ${s.board} GCSE ${s.name} (${s.code}) exam paper: the question and/or the student's answer. Which topic from this list does the question test? Topics: ${topics.join('; ')}
Reply with only JSON: {"topic": "exact topic from the list, or a short new topic name if none fit", "question": "one sentence describing what the question asks", "maxMarks": number or null}`, { images: blobs });
    const t = typeof r?.topic === 'string' ? r.topic.slice(0, 80) : '';
    out.innerHTML = `<div class="ai"><span class="qtext"></span>${t ? `<span class="chips"><button type="button" class="btn small" data-use-topic>Use topic: ${esc(t)}</button></span>` : ''}</div>`;
    out.querySelector('.qtext').textContent = String(r?.question || '');
    out.querySelector('[data-use-topic]')?.addEventListener('click', () => { q.topic = t; const b = out.closest('.qrow').querySelector('.topic'); b.textContent = t; b.classList.remove('unset'); persistDraft(); out.innerHTML = ''; });
  } catch (e) { const m = aiErr(e); out.innerHTML = m ? `<div class="ai">${esc(m)}</div>` : ''; }
}
function practise(key) {
  const o = topicStats('all').find(x => x.key === key); if (!o || !S.sample) return;
  const s = subj(o.subjectId);
  const reasons = Object.entries(o.reasons).filter(([k]) => k !== 'none').map(([k, v]) => `${REASONS.find(R => R.id === k)?.label}: ${r1(v)} marks`).join(', ');
  openDlg(`<div class="dlg"><header><h2>${esc(o.topic)}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="body"><p class="sm mut" style="margin-bottom:12px">${esc(s?.name || '')} · you scored ${o.pct}% over ${plural(o.n, 'question')}. Claude writes the key points, the traps behind your mistakes and three exam-style questions, with the mark scheme at the end so you can cover it.</p><div class="aiout" id="aiout">Thinking…</div></div><footer><button type="button" class="btn ghost" data-act="close">Close</button><button type="button" class="btn pri" id="again">New questions</button></footer></div>`);
  const prompt = `You are an expert ${s?.board} GCSE ${s?.name} tutor (specification ${s?.code}${s?.tier ? ', ' + s.tier + ' tier' : ''}). A student keeps losing marks on the topic "${o.topic}": they scored ${r1(o.got)}/${r1(o.max)} (${o.pct}%) over ${o.n} exam questions. Why they lost marks: ${reasons || 'not recorded'}.${o.notes.length ? ' Their own notes: ' + o.notes.slice(-6).join(' | ') + '.' : ''}
Write, in plain text with no Markdown symbols (no #, no **), using short numbered lines:
KEY POINTS – the 3 to 6 things they must know for this topic at this level.
TRAPS – the mistakes examiners penalise on this topic, aimed at the reasons above.
PRACTICE – three exam-style questions in rising difficulty, marks in brackets, in this board's style.
MARK SCHEME – at the very end, the answers and how marks are awarded.`;
  const run = cacheOpt => {
    const ctl = new AbortController(); dlgAbort = ctl;
    const el = $('#aiout'); el.textContent = 'Thinking… (usually under a minute)';
    S.sample(prompt, Object.assign({ signal: ctl.signal, onText: ({ text }) => { if (el.isConnected) el.textContent = text; } }, cacheOpt === false ? { cache: false } : {}))
      .catch(e => { if (!el.isConnected) return; const m = aiErr(e); if (m) el.textContent = (e.text ? e.text + '\n\n' : '') + m; });
  };
  run();
  $('#again').onclick = () => run(false);
}

// ---------- paper detail ----------
function vPaper() {
  const p = S.papers.get(S.arg);
  if (!p) return `<section class="band"><div class="wrap"><h1>Paper not found</h1><p class="lede">It may have been deleted. <a href="#papers">Back to papers</a></p></div></section>`;
  const s = subj(p.subjectId) || { name: 'Unknown subject', board: '', code: '' }, sc = score(p);
  const rows = qrows().filter(r => r.p.id === p.id);
  const lostTopics = Object.values(rows.reduce((a, r) => { if (r.lost > 0) { const t = r.q.topic || 'Untagged'; a[t] = a[t] || { t, l: 0 }; a[t].l += r.lost; } return a; }, {})).sort((a, b) => b.l - a.l).slice(0, 3);
  const acc = {}; rows.forEach(r => addReasons(acc, r));
  const cond = { timed: 'timed, closed book', untimed: 'untimed', notes: 'with notes' }[p.cond] || '';
  return `<section class="band"><div class="wrap hero">
    <div><p class="sm mut">${dot(p.subjectId)} ${esc(s.name)} · ${esc(subjCode(s))} · ${esc(seriesLabel(p))} · sat ${esc(fmtDay(p.date))}${cond ? ' · ' + cond : ''}</p><h1>${esc(paperName(p))}</h1>
      <p class="lede">${lostTopics.length ? 'Most marks lost on ' + lostTopics.map(x => `<b>${esc(x.t)}</b> (−${r1(x.l)})`).join(', ') + '.' : p.quick ? 'Logged as a total score only.' : 'No marks lost – nice.'}</p>
      <div class="chips" style="margin-top:16px"><a class="btn pri" href="#edit-${esc(p.id)}">Edit</a>${S.sample && p.kind === 'past' && p.year ? `<button class="btn" data-act="findPaper" data-p="${esc(p.id)}">Find this paper online</button>` : ''}<button class="btn" data-act="delPaper" data-p="${esc(p.id)}">Delete</button></div>
      <div id="paperai" style="margin-top:12px"></div></div>
    <div class="figs"><div class="fig"><b class="num">${sc.got}/${sc.max}</b><span>marks</span></div><div class="fig"><b>${sc.pct ?? '–'}%</b><span>score</span></div>
      <div class="fig" style="display:flex;gap:12px;align-items:center">${gradeHtml(sc.grade, 'lg')}<span>${sc.grade ? 'grade' : 'add boundaries to see a grade'}</span></div>
      <div class="fig"><b>${sc.next ? sc.next.need : '–'}</b><span>${sc.next ? 'marks to a ' + esc(sc.next.grade) : sc.grade ? 'top grade reached' : 'marks to next grade'}</span></div></div>
  </div></section>
  ${rows.length ? `<section class="section"><div class="wrap">
    ${Object.keys(acc).length ? `<div class="sechead"><h2>Why you lost marks</h2></div>${tallBar(acc)}<div style="height:28px"></div>` : ''}
    <div class="sechead"><h2>Question by question</h2></div>
    <table class="stack"><thead><tr><th>Question</th><th>Topic</th><th class="r">Marks</th><th>Why marks were lost</th><th>Redo</th></tr></thead><tbody>
    ${(p.questions || []).map(q => { const lost = num(q.max) != null && num(q.got) != null ? num(q.max) - num(q.got) : 0;
      return `<tr><td><b>${esc(q.q)}</b></td><td>${esc(q.topic || '–')}${q.note ? `<div class="xs mut">${esc(q.note)}</div>` : ''}${q.photos?.length ? `<div class="photos" style="margin-top:6px">${q.photos.map(ph => `<img src="/_blob/${encodeURIComponent(ph.id)}" alt="${ph.kind === 'answer' ? 'Your answer' : 'The question'}" data-act="viewImg" loading="lazy" style="width:56px;height:56px">`).join('')}</div>` : ''}</td>
      <td class="r num">${q.got ?? '–'}/${q.max ?? '–'}${lost > 0 ? ` <span class="down">−${r1(lost)}</span>` : ''}</td>
      <td>${(q.why || []).map(w => `<span class="tag red">${esc(REASONS.find(R => R.id === w)?.label || w)}</span>`).join('')}</td>
      <td>${q.redo ? (q.done ? 'Redone ✓' : 'To redo') : ''}</td></tr>`; }).join('')}
    </tbody></table></div></section>` : ''}
  ${p.notes ? `<section class="section"><div class="wrap"><h2>Notes</h2><p style="margin-top:8px;white-space:pre-wrap">${esc(p.notes)}</p></div></section>` : ''}`;
}

// ---------- papers list ----------
function subjFilter(key, withData) {
  const ids = new Set([...S.papers.values()].map(p => p.subjectId));
  const list = subjects().filter(s => !withData || ids.has(s.id));
  const cur = S.ui[key];
  return `<div class="chips"><button class="chip" data-act="ui" data-k="${key}" data-v="all" aria-pressed="${cur === 'all'}">All subjects</button>${list.map(s => `<button class="chip" data-act="ui" data-k="${key}" data-v="${esc(s.id)}" aria-pressed="${cur === s.id}">${dot(s.id)}${esc(s.name)}</button>`).join('')}</div>`;
}
function vPapers() {
  const f = S.ui.paperSubj;
  const list = sortedPapers().reverse().filter(p => f === 'all' || p.subjectId === f);
  return `<section class="band"><div class="wrap"><h1>Your papers</h1><p class="lede">${plural(S.papers.size, 'paper')} logged${S.papers.size ? ', newest first. Open one to see it question by question or edit it.' : '.'}</p></div></section>
  <section class="section"><div class="wrap">${subjFilter('paperSubj', true)}<div style="height:16px"></div>
  ${list.length ? `<table class="stack"><thead><tr><th>Sat</th><th>Subject</th><th>Paper</th><th>Series</th><th class="r">Score</th><th class="r">Grade</th></tr></thead><tbody>
    ${list.map(p => { const sc = score(p); return `<tr class="click" data-act="openPaper" data-p="${esc(p.id)}" tabindex="0"><td class="num">${esc(fmtDay(p.date))}</td><td>${dot(p.subjectId)} ${esc(subj(p.subjectId)?.name || '?')}</td><td><a href="#paper-${esc(p.id)}">${esc(shortPaper(p))}</a></td><td>${esc(seriesLabel(p))}</td><td class="r num">${sc.got}/${sc.max} · <b>${sc.pct ?? '–'}%</b></td><td class="r">${sc.grade ? gradeHtml(sc.grade, 'sm') : '<span class="mut">–</span>'}</td></tr>`; }).join('')}
  </tbody></table>` : `<div class="empty"><p>No papers here yet.</p><a class="btn pri" href="#log">Log a paper</a></div>`}
  </div></section>`;
}

// ---------- topics ----------
function vTopics() {
  const f = S.ui.topicSubj, sort = S.ui.topicSort;
  let list = topicStats(f);
  list = sort === 'pct' ? list.sort((a, b) => a.pct - b.pct || b.lost - a.lost) : list.sort((a, b) => b.lost - a.lost || a.pct - b.pct);
  const s = f !== 'all' ? subj(f) : null;
  const tested = new Set(list.map(o => o.topic));
  const untested = s ? specTopics(s).filter(t => !tested.has(t)) : [];
  const bySub = subjects().map(x => ({ s: x, acc: reasonTotals(x.id) })).filter(x => Object.keys(x.acc).length);
  const accF = reasonTotals(f);
  return `<section class="band"><div class="wrap"><h1>${s ? esc(s.name) + ' topics' : 'Topics'}</h1><p class="lede">Every topic you've been tested on, ${sort === 'pct' ? 'lowest score first' : 'most marks lost first'}. Trend compares your earlier and more recent questions on the topic.</p></div></section>
  <section class="section"><div class="wrap">${subjFilter('topicSubj', true)}
    <div class="chips" style="margin-top:10px"><button class="chip" data-act="ui" data-k="topicSort" data-v="lost" aria-pressed="${sort === 'lost'}">Most marks lost</button><button class="chip" data-act="ui" data-k="topicSort" data-v="pct" aria-pressed="${sort === 'pct'}">Lowest score</button></div>
    <div style="height:16px"></div>
    ${list.length ? `<table class="stack"><thead><tr><th>Topic</th>${f === 'all' ? '<th>Subject</th>' : ''}<th style="min-width:140px">Scored</th><th class="r">Lost</th><th class="r">Questions</th><th>Main reason</th><th>Trend</th><th></th></tr></thead><tbody>
      ${list.map(o => `<tr><td><b>${esc(o.topic)}</b></td>${f === 'all' ? `<td>${dot(o.subjectId)} ${esc(subj(o.subjectId)?.name || '')}</td>` : ''}<td><div class="num sm">${r1(o.got)}/${r1(o.max)} · ${o.pct}%</div>${segBar(o.got, o.max)}</td><td class="r num ${o.lost > 0 ? 'down' : ''}">${o.lost > 0 ? '−' + o.lost : '0'}</td><td class="r num">${o.n}</td><td>${o.mainReason ? esc(o.mainReason.label) : ''}</td><td>${o.trend != null ? `<span class="${o.trend >= 0 ? 'up' : 'down'}">${o.trend >= 0 ? '↑ +' : '↓ '}${o.trend} pts</span>` : '<span class="mut xs">needs 2+</span>'}</td><td>${S.sample && o.lost > 0 ? `<button class="btn small ghost" data-act="practise" data-k="${esc(o.key)}">Practise</button>` : ''}</td></tr>`).join('')}
    </tbody></table>` : `<div class="empty"><p>No question-level marks${s ? ' for ' + esc(s.name) : ''} yet.</p><a class="btn pri" href="#log">Log a paper</a></div>`}
  </div></section>
  ${s && specTopics(s).length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Course coverage</h2><p class="mut">You've been tested on ${specTopics(s).length - untested.length} of ${specTopics(s).length} ${esc(s.name)} spec topics.</p></div>
    <div class="seg" style="height:12px;max-width:520px"><i class="g" style="width:${(1 - untested.length / specTopics(s).length) * 100}%"></i><i style="flex:1;background:var(--line);border-radius:4px"></i></div>
    ${untested.length ? `<details style="margin-top:14px"><summary><b>Not tested yet (${untested.length})</b> – topics no logged paper has covered</summary><div style="margin-top:10px">${untested.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div></details>` : ''}</div></section>` : ''}
  ${f !== 'all' && Object.keys(accF).length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Why you lose marks in ${esc(s?.name || '')}</h2></div><p class="insight">${esc(reasonInsight(accF, ' in ' + (s?.name || '')))}</p>${tallBar(accF)}</div></section>` : ''}
  ${f === 'all' && bySub.length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Why you lose marks, by subject</h2></div>${bySub.map(x => `<div style="margin-bottom:22px"><h3 style="margin-bottom:8px">${dot(x.s.id)} ${esc(x.s.name)}</h3>${tallBar(x.acc)}</div>`).join('')}</div></section>` : ''}`;
}

// ---------- redo ----------
function vRedo() {
  const f = S.ui.redoSubj, done = S.ui.redoDone;
  const all = redoItems();
  const list = all.filter(x => !!x.q.done === done && (f === 'all' || x.p.subjectId === f));
  const nOpen = all.filter(x => !x.q.done).length, nDone = all.length - nOpen;
  return `<section class="band"><div class="wrap"><h1>Redo list</h1><p class="lede">Questions you flagged to try again. Redo them without the mark scheme, then mark them off. Tick “Add to my redo list” on any question while logging; it's ticked for you when you didn't know the content or didn't attempt it.</p></div></section>
  <section class="section"><div class="wrap">${subjFilter('redoSubj', true)}
    <div class="chips" style="margin-top:10px"><button class="chip" data-act="ui" data-k="redoDone" data-v="0" aria-pressed="${!done}">To redo (${nOpen})</button><button class="chip" data-act="ui" data-k="redoDone" data-v="1" aria-pressed="${done}">Done (${nDone})</button></div>
    <div style="display:grid;gap:14px;margin-top:16px">
    ${list.length ? list.map(({ p, q }) => { const s = subj(p.subjectId); const lost = num(q.max) != null && num(q.got) != null ? num(q.max) - num(q.got) : null;
      return `<div class="redo" data-p="${esc(p.id)}" data-q="${esc(q.id)}"><div class="h">${dot(p.subjectId)}<b>${esc(s?.name || '')} · Q${esc(q.q)}</b><span class="mut sm">${esc(shortPaper(p))} · ${esc(seriesLabel(p))}</span></div>
        <div>${esc(q.topic || 'Untagged')} · <span class="num">${q.got ?? '–'}/${q.max ?? '–'}</span>${lost > 0 ? ` <span class="down">−${r1(lost)}</span>` : ''}${q.tries ? ` · <span class="mut sm">tried ${plural(q.tries, 'more time', 'more times')}</span>` : ''}</div>
        ${(q.why || []).length ? `<div>${q.why.map(w => `<span class="tag red">${esc(REASONS.find(R => R.id === w)?.label || w)}</span>`).join('')}</div>` : ''}
        ${q.note ? `<p class="sm">${esc(q.note)}</p>` : ''}
        ${photosHtml(Object.assign({ photos: [] }, q), 'redo')}
        <div class="chips">${done ? `<button class="btn small ghost" data-act="redoBack">Move back to redo</button>` : `<button class="btn small pri" data-act="redoDone">Got it right now</button><button class="btn small ghost" data-act="redoStuck">Still stuck</button>`}${S.sample && p.kind === 'past' && p.year ? `<button class="btn small ghost" data-act="redoFind">Find it online</button>` : ''}<a class="btn small ghost" href="#paper-${esc(p.id)}">Open paper</a></div>
        <div class="aiq"></div></div>`; }).join('') : `<div class="empty"><p>${done ? 'Nothing marked as redone yet.' : all.length ? 'All clear – nothing left to redo here.' : 'No questions flagged yet. Tick “Add to my redo list” when logging a paper.'}</p></div>`}
    </div></div></section>`;
}
async function updateQ(pid, qid, fn) {
  const p = S.papers.get(pid); if (!p) return;
  const np = clone(p); const q = np.questions.find(x => x.id === qid); if (!q) return;
  fn(q);
  try { await Store.putPaper(np); } catch (e) { saveErr(e); }
  render();
}

// ---------- progress ----------
function vProgress() {
  const subs = subjects().map(s => ({ s, sm: subjectSummary(s.id) })).filter(x => x.sm.n);
  return `<section class="band"><div class="wrap"><h1>Progress over time</h1><p class="lede">Your score on every paper, by subject, in the order you sat them. Hover or tap a point for the paper and grade.</p></div></section>
  <section class="section"><div class="wrap">
  ${subs.length ? `<div class="mult">${subs.map(({ s, sm }) => `<div class="chartbox"><div class="row">${dot(s.id)}<h3 style="flex:1">${esc(s.name)}</h3><span class="sm mut">${plural(sm.n, 'paper')} · last 3 avg <b style="color:var(--ink)">${sm.avg}%</b></span></div><svg data-chart="${esc(s.id)}" role="img" aria-label="${esc(s.name)} scores over time: ${sm.list.map(x => x.s.pct + '%').join(', ')}"></svg></div>`).join('')}</div>
  <details style="margin-top:22px"><summary><b>Show as a table</b></summary><table class="stack" style="margin-top:10px"><thead><tr><th>Subject</th><th>Sat</th><th>Paper</th><th class="r">Score</th><th class="r">Grade</th></tr></thead><tbody>
    ${subs.flatMap(({ s, sm }) => sm.list.map(({ p, s: sc }) => `<tr><td>${esc(s.name)}</td><td>${esc(fmtDay(p.date))}</td><td>${esc(shortPaper(p))} · ${esc(seriesLabel(p))}</td><td class="r num">${sc.pct}%</td><td class="r">${esc(sc.grade || '–')}</td></tr>`)).join('')}
  </tbody></table></details>` : `<div class="empty"><p>Log a paper to start your progress charts.</p><a class="btn pri" href="#log">Log a paper</a></div>`}
  </div></section>`;
}
const chartRO = new ResizeObserver(entries => entries.forEach(e => drawChart(e.target)));
function drawCharts() { chartRO.disconnect(); $$('svg[data-chart]').forEach(svg => { chartRO.observe(svg); drawChart(svg); }); }
function drawChart(svg) {
  const sid = svg.dataset.chart, sm = subjectSummary(sid);
  const W = Math.round(svg.getBoundingClientRect().width), H = 190; if (!W) return;
  const L = 34, R = 64, T = 12, B = 26, n = sm.list.length;
  const x = i => n === 1 ? L + (W - L - R) / 2 : L + i * (W - L - R) / (n - 1);
  const y = v => T + (100 - v) / 100 * (H - T - B);
  const col = subjColor(sid);
  let g = [0, 50, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" style="stroke:${v === 0 ? 'var(--axis)' : 'var(--grid)'}" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" style="fill:var(--mut)" font-size="12">${v}%</text>`).join('');
  const pts = sm.list.map((d, i) => [x(i), y(d.s.pct), d]);
  if (n > 1) g += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')}" fill="none" style="stroke:${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  g += pts.map(([px, py, d]) => `<circle cx="${px}" cy="${py}" r="4.5" style="fill:${col};stroke:var(--bg)" stroke-width="2"/><circle cx="${px}" cy="${py}" r="14" fill="transparent" data-tip="${esc(shortPaper(d.p) + ' · ' + seriesLabel(d.p) + '\n' + fmtDay(d.p.date) + '\n' + d.s.got + '/' + d.s.max + ' (' + d.s.pct + '%)' + (d.s.grade ? ' · grade ' + d.s.grade : ''))}"/>`).join('');
  const last = pts[pts.length - 1];
  g += `<text x="${last[0] + 10}" y="${last[1] + 4}" style="fill:var(--ink)" font-size="13" font-weight="700">${last[2].s.pct}%${last[2].s.grade ? ' · ' + esc(last[2].s.grade) : ''}</text>`;
  g += `<text x="${L}" y="${H - 6}" style="fill:var(--mut)" font-size="12">${esc(fmtDay(sm.list[0].p.date, true))}</text>`;
  if (n > 1) g += `<text x="${W - R}" y="${H - 6}" text-anchor="end" style="fill:var(--mut)" font-size="12">${esc(fmtDay(last[2].p.date, true))}</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = g;
}
const tip = $('#tip');
function showTip(el, e) { tip.style.whiteSpace = 'pre-line'; tip.textContent = el.dataset.tip; tip.style.opacity = 1; moveTip(e); }
function moveTip(e) { const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, e.clientX - w / 2)) + 'px'; tip.style.top = Math.max(8, e.clientY - h - 14) + 'px'; }
let tipT;
const hideTip = () => { clearTimeout(tipT); tip.style.opacity = 0; };
document.addEventListener('pointerover', e => { const t = e.target.closest?.('[data-tip]'); if (!t) return; showTip(t, e); clearTimeout(tipT); if (e.pointerType === 'touch') tipT = setTimeout(hideTip, 3000); });
document.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && tip.style.opacity === '1' && e.target.closest?.('[data-tip]')) moveTip(e); });
document.addEventListener('pointerout', e => { if (e.pointerType !== 'touch' && e.target.closest?.('[data-tip]')) hideTip(); });
document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !e.target.closest?.('[data-tip]')) hideTip(); });
addEventListener('scroll', hideTip, { passive: true });

// ---------- plan ----------
function planData() {
  const lines = [];
  const dte = daysToExam();
  lines.push(`Exams start: ${S.profile.examDate ? S.profile.examDate + ' (' + dte + ' days from today, ' + today() + ')' : 'date not set (assume UK GCSEs start mid-May)'}. Revision time available: ${S.profile.hours ? S.profile.hours + ' hours a week' : 'not stated'}.`);
  lines.push('\nSUBJECTS (board, target grade, latest grade, average of last 3 papers):');
  for (const s of subjects()) { const sm = subjectSummary(s.id); lines.push(`- ${s.name} (${subjCode(s)}): target ${S.profile.targets[s.id] || 'not set'}, latest grade ${sm.latestGrade || 'unknown'}, ${sm.n ? sm.avg + '% avg over last ' + Math.min(3, sm.n) + ' papers, ' + sm.n + ' papers logged' : 'no papers logged'}`); }
  lines.push('\nWEAKEST TOPICS (marks lost, score, main reasons):');
  for (const o of weakest('all').slice(0, 30)) lines.push(`- ${subj(o.subjectId)?.name} | ${o.topic}: lost ${o.lost} of ${r1(o.max)} (${o.pct}% scored) over ${o.n} questions; reasons: ${Object.entries(o.reasons).map(([k, v]) => (REASONS.find(R => R.id === k)?.short || 'unspecified') + ' ' + r1(v)).join(', ')}${o.trend != null ? '; trend ' + (o.trend >= 0 ? '+' : '') + o.trend + ' pts' : ''}`);
  lines.push('\nWHY MARKS ARE LOST, BY SUBJECT:');
  for (const s of subjects()) { const a = reasonTotals(s.id); if (Object.keys(a).length) lines.push(`- ${s.name}: ` + Object.entries(a).map(([k, v]) => (REASONS.find(R => R.id === k)?.short || 'unspecified') + ' ' + r1(v)).join(', ')); }
  const rd = redoItems().filter(x => !x.q.done);
  { const fs = focusStats(); const by = Object.entries(fs.bySub).map(([k, v]) => (subj(k)?.name || 'no subject') + ' ' + Math.round(v) + ' min').join(', '); lines.push(`\nFOCUS TIME (timer) last 7 days: ${fs.weekTotal} min${by ? ' – ' + by : ''}; current streak ${fs.streak} days.`); }
  lines.push(`\nREDO LIST: ${rd.length} open questions.` + rd.slice(0, 12).map(({ p, q }) => `\n- ${subj(p.subjectId)?.name} ${shortPaper(p)} ${seriesLabel(p)} Q${q.q} (${q.topic || 'untagged'})`).join(''));
  const unt = subjects().map(s => { const t = new Set(topicStats(s.id).map(o => o.topic)); const u = specTopics(s).filter(x => !t.has(x)); return u.length && subjectSummary(s.id).n ? `- ${s.name}: ${u.length} spec topics not yet tested, e.g. ${u.slice(0, 6).join('; ')}` : ''; }).filter(Boolean);
  if (unt.length) lines.push('\nNOT YET TESTED:\n' + unt.join('\n'));
  return lines.join('\n');
}
async function writePlan(btn) {
  if (!S.sample) return;
  const out = $('#planout'); btn.disabled = true;
  out.innerHTML = '<div class="ai"><b>Claude is reading your papers and writing your plan…</b><span class="sm mut">This usually takes under a minute.</span></div>';
  const prompt = `You are an experienced UK GCSE teacher and revision coach. Using this student's logged past-paper results, write a focused revision plan for the next 7 days that wins the most marks for the time available. Prioritise: big mark losses on high-frequency topics, subjects furthest below target, and mistake patterns (e.g. careless slips need technique practice, not more content). Be specific: name topics, which redo questions to attempt, and concrete activities (timed questions, blurting, flashcards, worked examples, mark-scheme study). Keep tasks short enough for one sitting.

${planData()}

Reply with only JSON in this shape:
{"headline": "one sentence: the single most important thing to focus on", "summary": "2-3 sentences on where marks are being lost and why", "priorities": [{"subject": "", "topic": "", "why": "one sentence", "actions": ["specific action", "..."]}], "week": [{"day": "Day 1", "tasks": [{"subject": "", "task": "", "mins": 30}]}], "technique": ["exam technique tip tied to their mistake pattern"], "redoFirst": ["which redo-list questions to attempt first and why"]}
Give 3-6 priorities, 7 days, 2-5 technique tips.`;
  try {
    const plan = await S.sample.json(prompt, { cache: false });
    if (!plan || typeof plan !== 'object') throw { code: 'invalid_json' };
    await Store.addPlan(plan).catch(saveErr);
    S.ui.planIdx = 0; saveUi();
    if (S.mode !== 'cloud') render(); else out.innerHTML = '<div class="ai">Saved – showing it now…</div>';
  } catch (e) { const m = aiErr(e); out.innerHTML = m ? `<div class="ai">${esc(m)}</div>` : ''; btn.disabled = false; }
}
const tx = v => esc(typeof v === 'string' || typeof v === 'number' ? v : '');
function planHtml(pl) {
  const p = pl.plan || {}; const arr = v => Array.isArray(v) ? v : [];
  return `<div class="plan"><div><p class="sm mut">Written ${esc(new Date(pl.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p><h2 style="margin-top:6px">${tx(p.headline)}</h2><p style="margin-top:10px;max-width:70ch">${tx(p.summary)}</p></div>
    ${arr(p.priorities).length ? `<div><h3 style="margin-bottom:10px">Priorities</h3><div class="fix">${arr(p.priorities).map((x, i) => `<div class="fixrow"><span class="rk">${i + 1}</span><span class="t">${tx(x?.topic)} <span class="mut sm">${tx(x?.subject)}</span></span><div class="meta" style="color:var(--ink)">${tx(x?.why)}</div><ul class="sm" style="grid-column:2">${arr(x?.actions).map(a => `<li>${tx(a)}</li>`).join('')}</ul></div>`).join('')}</div></div>` : ''}
    ${arr(p.week).length ? `<div><h3 style="margin-bottom:10px">This week</h3><div class="days">${arr(p.week).map(d => `<div><b>${tx(d?.day)}</b><ul class="sm" style="margin-top:6px">${arr(d?.tasks).map(t => `<li><b>${tx(t?.subject)}</b> ${tx(t?.task)}${num(t?.mins) ? ` <span class="mut">(${num(t.mins)} min)</span>` : ''}</li>`).join('')}</ul></div>`).join('')}</div></div>` : ''}
    ${arr(p.technique).length ? `<div><h3 style="margin-bottom:10px">Exam technique</h3><ul>${arr(p.technique).map(t => `<li>${tx(t)}</li>`).join('')}</ul></div>` : ''}
    ${arr(p.redoFirst).length ? `<div><h3 style="margin-bottom:10px">Redo these first</h3><ul>${arr(p.redoFirst).map(t => `<li>${tx(t)}</li>`).join('')}</ul></div>` : ''}</div>`;
}
function vPlan() {
  const pl = S.plans[S.ui.planIdx] || S.plans[0];
  const hasQ = qrows().length > 0;
  return `<section class="band"><div class="wrap"><h1>Revision plan</h1><p class="lede">Claude reads your logged marks, weak topics, mistake patterns, redo list and targets, then writes a 7-day plan aimed at the marks you can win back fastest.</p>
    <div class="two form" style="margin-top:18px;max-width:640px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px">
      <label class="f">First exam date<input type="date" id="pexam" data-pf="examDate" value="${esc(S.profile.examDate)}"></label>
      <label class="f">Revision hours a week<select id="phours" data-pf="hours"><option value="">Choose…</option>${[3, 5, 8, 10, 12, 15, 20, 25].map(h => `<option ${String(S.profile.hours) === String(h) ? 'selected' : ''}>${h}</option>`).join('')}</select></label>
    </div>
    <div class="chips" style="margin-top:16px">${S.sample ? `<button class="btn pri" data-act="plan" ${hasQ ? '' : 'disabled'}>${S.plans.length ? 'Write a new plan' : 'Write my plan'}</button>` : '<span class="sm">Claude isn\'t available on this page right now, so plans can\'t be written here.</span>'}${hasQ ? '' : '<span class="sm">Log at least one paper question by question first.</span>'}</div>
    <div id="planout" style="margin-top:14px"></div></div></section>
  <section class="section"><div class="wrap">${pl ? planHtml(pl) : '<p class="mut">No plan yet.</p>'}
    ${S.plans.length > 1 ? `<div style="margin-top:26px"><h3 style="margin-bottom:8px">Earlier plans</h3><div class="chips">${S.plans.map((x, i) => `<button class="chip" data-act="ui" data-k="planIdx" data-v="${i}" aria-pressed="${x === pl}">${esc(new Date(x.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</button>`).join('')}</div></div>` : ''}
  </div></section>`;
}

// ---------- subjects & backup ----------
function vSubjects() {
  return `<section class="band"><div class="wrap"><h1>Subjects</h1><p class="lede">Set target grades, add your own topics, hide subjects you've dropped or add new ones. Topic lists come from each board's specification.</p></div></section>
  <section class="section"><div class="wrap"><div class="cards">${allSubjects().map(s => { const hid = S.profile.hidden.includes(s.id); const ex = extraTopics(s.id);
    return `<div class="card" style="cursor:default" data-s="${esc(s.id)}"><div class="row">${emblem(s.id)}<h3>${esc(s.name)}</h3>${hid ? '<span class="tag">Hidden</span>' : ''}</div>
      <span class="sm mut">${esc(subjCode(s))}</span>
      <ul class="sm" style="margin:0;padding-left:18px">${s.papers.map(p => `<li>${esc(p.name)}${p.max ? ` – ${p.max} marks` : ''}${p.mins ? `, ${p.mins} min` : ''}</li>`).join('')}</ul>
      <label class="f">Target grade<select data-target="${esc(s.id)}"><option value="">Not set</option>${GRADES.map(g => `<option ${S.profile.targets[s.id] === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <span class="sm">${specTopics(s).length} spec topics${ex.length ? ` + ${ex.length} of your own` : ''}</span>
      <div style="display:flex;gap:8px"><input placeholder="Add a topic" data-newtopic="${esc(s.id)}" aria-label="New topic for ${esc(s.name)}"><button class="btn small ghost" data-act="addTopic" data-s="${esc(s.id)}">Add</button></div>
      <div class="chips"><button class="btn small ghost" data-act="toggleHide" data-s="${esc(s.id)}">${hid ? 'Show' : 'Hide'}</button>${s.id.startsWith('c_') ? `<button class="btn small ghost red" data-act="delSubj" data-s="${esc(s.id)}">Delete</button>` : ''}</div></div>`; }).join('')}</div></div></section>
  <section class="section"><div class="wrap narrow"><h2>Add a subject</h2>
    <div class="form" style="margin-top:14px">
      <div class="two"><label class="f">Subject name<input id="ns-name" placeholder="e.g. Spanish"></label><label class="f">Exam board<input id="ns-board" placeholder="e.g. AQA"></label><label class="f">Spec code<input id="ns-code" placeholder="e.g. 8698"></label></div>
      <label class="f">Papers – one per line, as name and marks<textarea id="ns-papers" placeholder="Paper 1 Listening, 50&#10;Paper 2 Speaking, 50"></textarea></label>
      <label class="f">Topics – one per line (optional)<textarea id="ns-topics" placeholder="Identity and culture&#10;Local area, holiday and travel"></textarea></label>
      <div><button class="btn pri" data-act="addSubj">Add subject</button></div></div></div></section>
  <section class="section"><div class="wrap"><h2>Use it on all your devices</h2><p class="mut" style="margin:8px 0 16px;max-width:70ch">Every device shows the same papers, as long as you're signed in to the same Claude account.</p>
    <div class="days">
      <div><b>Android tablet or phone</b><ol class="sm" style="margin-top:8px"><li>Open this page's link in Chrome, signed in to claude.ai.</li><li>Tap ⋮, then <b>Add to home screen</b>, then <b>Install</b> or <b>Add</b>.</li><li>Open it from the new home-screen icon.</li></ol><p class="xs mut" style="margin-top:6px">Samsung Internet: ≡, then Add page to, then Home screen.</p><p class="sm" style="margin-top:8px">Prefer an app from the app drawer? <a href="https://github.com/ata-crtl/my-first-game-/raw/claude/cool-wozniak-czpbi9/gcse-tracker/android/gcse-paper-tracker.apk">Download the Android app (APK)</a>. It opens this tracker in Chrome, so it syncs too.</p></div>
      <div><b>Linux, Windows or Mac</b><ol class="sm" style="margin-top:8px"><li>Open this page in the Claude desktop app.</li><li>Click <b>Install as app</b> at the top.</li><li>Ctrl+N logs a paper; Ctrl+1 to 7 switch tabs (⌘ on a Mac).</li></ol><p class="xs mut" style="margin-top:6px">No desktop app? In Chrome: ⋮, then Cast, save and share, then Create shortcut, and tick Open as window.</p></div>
      <div><b>iPhone or iPad</b><ol class="sm" style="margin-top:8px"><li>Open the link in Safari, signed in.</li><li>Tap Share, then <b>Add to Home Screen</b>.</li></ol></div>
    </div></div></section>
  <section class="section"><div class="wrap narrow"><h2>Backup</h2><p style="margin:8px 0 14px">${S.mode === 'cloud' ? 'Your papers sync to your Claude account and are private to you.' : 'Your papers are saved in this browser only.'} Copy a backup now and then, and keep it somewhere safe. Photos stay in the tracker and aren't in the backup.</p>
    <div class="chips"><button class="btn" data-act="copyBackup">Copy backup</button></div>
    <label class="f" style="margin-top:18px">Restore – paste a backup<textarea id="restore" placeholder="Paste backup text here"></textarea></label>
    <div style="margin-top:10px"><button class="btn ghost" data-act="restore">Restore papers</button></div></div></section>`;
}

// ---------- events ----------
const acts = {
  close: () => closeDlg(),
  undo: () => { const u = toast.undo; $('#toast').hidden = true; toast.undo = null; u?.(); },
  migrate: () => Store.migrateLocal().catch(saveErr),
  logsubj: (a, e) => { e.preventDefault(); setDraft(newDraft(a.dataset.s)); location.hash === '#log' ? route() : (location.hash = 'log'); },
  gotoTopics: a => { S.ui.topicSubj = a.dataset.s; saveUi(); location.hash = 'topics'; },
  ui: a => { const k = a.dataset.k; let v = a.dataset.v; if (k === 'redoDone') v = v === '1'; if (k === 'planIdx') v = +v; S.ui[k] = v; saveUi(); render(); },
  openPaper: a => location.hash = 'paper-' + a.dataset.p,
  practise: a => practise(a.dataset.k),
  dsubj: async a => { const d = S.draft; if (d.subjectId === a.dataset.s) return; if (draftHasContent(d) && !(await ask('Change subject?', 'This clears the questions you have entered for this paper.', 'Change'))) return; d.subjectId = a.dataset.s; d.paperId = ''; d.questions = []; d.bounds = {}; persistDraft(); render(); },
  dpaper: a => { const d = S.draft; d.paperId = a.dataset.p; const pd = subj(d.subjectId)?.papers.find(p => p.id === d.paperId);
    if (!d.questions.some(q => q.topic || num(q.got) != null || num(q.max) != null)) { if (pd?.qs) applyTemplate(pd); else d.questions = [newQ('1')]; }
    fillBounds(); persistDraft(); render(); },
  template: async () => { const pd = paperDef(S.draft); if (!pd?.qs) return; if (draftHasContent(S.draft) && !(await ask('Use the standard layout?', 'This replaces the questions you have entered.', 'Replace'))) return; applyTemplate(pd); persistDraft(); render(); },
  addQ: () => { const q = addQuestions(1); $(`.qrow[data-q="${q.id}"] .topic`)?.focus(); },
  addPart: () => { const q = addQuestions(1, true); $(`.qrow[data-q="${q.id}"] .topic`)?.focus(); },
  add5: () => addQuestions(5),
  pick: a => { const [, q] = rowQ(a); if (q) openPicker(q.id); },
  more: a => { const row = a.closest('.qrow'); const ex = row.querySelector('.extra'); ex.hidden = !ex.hidden; a.setAttribute('aria-expanded', !ex.hidden); },
  why: a => { const [row, q] = rowQ(a); if (!q) return; const r = a.dataset.r; const on = !q.why.includes(r);
    q.why = on ? [...q.why, r] : q.why.filter(x => x !== r); a.setAttribute('aria-pressed', on);
    if (on && (r === 'knowledge' || r === 'blank') && !q.redoTouched) { q.redo = true; const c = row.querySelector('[data-f=redo]'); if (c) c.checked = true; }
    persistDraft(); },
  delQ: a => { const [row, q] = rowQ(a); if (!q) return; const d = S.draft; const i = d.questions.indexOf(q); d.questions.splice(i, 1); row.remove(); persistDraft(); syncTotals();
    toast(`Question ${q.q} deleted`, () => { d.questions.splice(i, 0, q); if (S.draft === d) { render(); } }); },
  rmPhoto: a => { const [row, q] = rowQ(a); if (!q) return; q.photos = q.photos.filter(p => p.id !== a.dataset.id); row.querySelector('.extra').innerHTML = extraHtml(q); persistDraft(); },
  viewImg: a => openDlg(`<div class="dlg imgview"><header><h2>${esc(a.alt)}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="body"><img src="${esc(a.getAttribute('src'))}" alt="${esc(a.alt)}"></div></div>`),
  findQ: a => { const [row, q] = rowQ(a); if (!q) return; findQuestion(cleanPaper(S.draft), q, row.querySelector('.aiq'), r => { if (r.topic) { q.topic = r.topic; const b = row.querySelector('.topic'); b.textContent = r.topic; b.classList.remove('unset'); } if (r.max != null) { q.max = r.max; row.querySelector('[data-f=max]').value = r.max; syncRow(row, q); syncTotals(); } persistDraft(); }); },
  tagPhoto: a => { const [row, q] = rowQ(a); if (q) tagFromPhoto(q, row.querySelector('.aiq')); },
  findBounds: () => findBounds(),
  findPaper: a => { const p = S.papers.get(a.dataset.p); if (p) findQuestion(p, null, $('#paperai')); },
  save: async a => {
    const d = S.draft; if (!d) return;
    if (!d.subjectId) return toast('Pick a subject first');
    if (!d.paperId) return toast('Pick which paper');
    const p = cleanPaper(d);
    if (!p.quick && !p.questions.length) return toast('Add at least one question, or tick “I only have the total score”');
    a.disabled = true; a.textContent = 'Saving…';
    try {
      await Store.putPaper(p);
      if (p.kind === 'past' && p.year && Object.keys(p.bounds).length) { const k = bankKey(p); if (JSON.stringify(S.profile.bank[k]) !== JSON.stringify(p.bounds)) saveProfile(pr => { pr.bank[k] = p.bounds; }); }
      endDraft();
      toast('Paper saved'); location.hash = 'paper-' + p.id;
    } catch (e) { saveErr(e); a.disabled = false; a.textContent = 'Save paper'; }
  },
  discardNew: async () => { if (!(await ask('Discard your unsaved paper?', 'The marks you entered will be lost.', 'Discard'))) return; const nd = S.draft && !S.draft.id ? S.draft : lsGet(LS_DRAFT); for (const id of nd?.newAssets || []) S.assets?.delete(id).catch(() => {}); if (S.draft && !S.draft.id) S.draft = null; lsSet(LS_DRAFT, null); render(); },
  discard: async () => {
    const d = S.draft; if (!d) return;
    if (!d.id && draftHasContent(d) && !(await ask('Discard this paper?', 'The marks you have entered for this paper will be lost.', 'Discard'))) return;
    for (const id of d.newAssets || []) S.assets?.delete(id).catch(() => {});
    const back = d.id ? '#paper-' + d.id : '#overview';
    endDraft();
    if (location.hash === back) render(); else location.hash = back.slice(1);
  },
  delPaper: async a => {
    const p = S.papers.get(a.dataset.p); if (!p) return;
    if (!(await ask('Delete this paper?', `${subj(p.subjectId)?.name || ''} ${paperName(p)} (${seriesLabel(p)}) and its questions will be removed.`))) return;
    try { await Store.delPaper(p.id); location.hash = 'papers'; toast('Paper deleted', () => Store.putPaper(p).then(() => refresh(true)).catch(saveErr)); } catch (e) { saveErr(e); }
  },
  redoDone: a => { const c = a.closest('.redo'); updateQ(c.dataset.p, c.dataset.q, q => { q.done = true; q.doneAt = today(); }).then(() => toast('Nice – marked as redone')); },
  redoStuck: a => { const c = a.closest('.redo'); updateQ(c.dataset.p, c.dataset.q, q => { q.tries = (q.tries || 0) + 1; }).then(() => toast('Kept on your list – try the Practise button on its topic')); },
  redoBack: a => { const c = a.closest('.redo'); updateQ(c.dataset.p, c.dataset.q, q => { q.done = false; }); },
  redoFind: a => { const c = a.closest('.redo'); const p = S.papers.get(c.dataset.p); const q = p?.questions.find(x => x.id === c.dataset.q); if (q) findQuestion(p, q, c.querySelector('.aiq'), r => updateQ(p.id, q.id, x => { if (r.topic) x.topic = r.topic; if (r.max != null && x.max == null) x.max = r.max; })); },
  plan: a => writePlan(a),
  addTopic: a => { const sid = a.dataset.s; const inp = $(`[data-newtopic="${sid}"]`); const t = inp.value.trim(); if (!t) return;
    saveProfile(p => { p.customTopics[sid] = [...new Set([...(p.customTopics[sid] || []), t])]; }).then(ok => { if (ok) { toast('Topic added'); render(); } }); },
  toggleHide: a => { const sid = a.dataset.s; saveProfile(p => { p.hidden = p.hidden.includes(sid) ? p.hidden.filter(x => x !== sid) : [...p.hidden, sid]; }).then(() => render()); },
  delSubj: async a => { const sid = a.dataset.s; if (!(await ask('Delete this subject?', 'Papers already logged for it stay in your list.'))) return; saveProfile(p => { p.custom = p.custom.filter(s => s.id !== sid); }).then(() => render()); },
  addSubj: () => {
    const name = $('#ns-name').value.trim(); if (!name) return toast('Give the subject a name');
    const papers = $('#ns-papers').value.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => { const m = /^(.*?)[,|]\s*(\d+)\s*$/.exec(l); return { id: 'p' + (i + 1), name: (m ? m[1] : l).trim(), max: m ? +m[2] : null }; });
    const topics = $('#ns-topics').value.split('\n').map(t => t.trim()).filter(Boolean);
    const s = { id: 'c_' + newId(), name, board: $('#ns-board').value.trim(), code: $('#ns-code').value.trim(), tier: '', papers: papers.length ? papers : [{ id: 'p1', name: 'Paper 1', max: null }], groups: topics.length ? [{ name: 'Topics', topics }] : [] };
    saveProfile(p => { p.custom.push(s); }).then(ok => { if (ok) { toast(name + ' added'); render(); } });
  },
  copyBackup: async () => {
    const data = JSON.stringify({ app: 'gcse-paper-tracker', v: 1, at: new Date().toISOString(), profile: S.profile, papers: [...S.papers.values()], focus: Object.fromEntries(S.focus) });
    try { await navigator.clipboard.writeText(data); toast('Backup copied – paste it into a note or file'); }
    catch { openDlg(`<div class="dlg"><header><h2>Backup</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="body"><p class="sm" style="margin-bottom:8px">Select all of this text and copy it.</p><textarea readonly style="min-height:240px" id="bk"></textarea></div></div>`); $('#bk').value = data; $('#bk').select(); }
  },
  restore: async () => {
    let d; try { d = JSON.parse($('#restore').value); } catch { return toast("That doesn't look like a backup"); }
    const list = Array.isArray(d?.papers) ? d.papers.filter(p => p && typeof p.id === 'string' && /^[\w-]{1,60}$/.test(p.id) && typeof p.subjectId === 'string') : [];
    if (!list.length) return toast('No papers found in that backup');
    if (!(await ask('Restore papers?', `${plural(list.length, 'paper')} will be added or replaced.`, 'Restore'))) return;
    try { for (const p of list) await Store.putPaper(clone(p)); toast(`Restored ${plural(list.length, 'paper')}`); $('#restore').value = ''; render(); } catch (e) { saveErr(e); }
  }
};
function bankKey(p) { return [p.subjectId, p.paperId, p.year, p.month].join('|'); }
function fillBounds() {
  const d = S.draft;
  if (Object.keys(d.bounds).some(g => num(d.bounds[g]) != null) || d.kind !== 'past' || !d.year) return;
  const b = S.profile.bank[bankKey(d)]; if (b) d.bounds = clone(b);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const f = acts[a.dataset.act]; if (!f) return;
  if (a.tagName === 'A' && a.dataset.act !== 'logsubj') e.preventDefault();
  f(a, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('tr[data-act]')) acts.openPaper(e.target);
  if (e.key === 'Enter' && e.target.matches('.qrow [data-f=max]')) { e.preventDefault(); const nx = e.target.closest('.qrow').nextElementSibling; if (nx) nx.querySelector('[data-f=got]').focus(); else { const q = addQuestions(1); $(`.qrow[data-q="${q.id}"] .topic`)?.focus(); } }
});
document.addEventListener('input', e => {
  const t = e.target, d = S.draft;
  if (t.dataset.tf && t.type !== 'checkbox' && t.tagName !== 'SELECT') { T[t.dataset.tf] = t.value; tSave(); const h = $('#fhead'); if (h) h.textContent = headline(); return; }
  if (d && t.dataset.f && t.closest('.qrow')) {
    const [row, q] = rowQ(t); if (!q) return;
    if (t.type !== 'checkbox') q[t.dataset.f] = t.value;
    if (t.dataset.f === 'got' || t.dataset.f === 'max') { syncRow(row, q); syncTotals(); }
    persistDraft();
  } else if (d && t.dataset.d && t.type !== 'checkbox' && t.tagName !== 'SELECT') { d[t.dataset.d] = t.value; persistDraft(); if (t.dataset.d === 'total' || t.dataset.d === 'outOf') syncTotals(); }
  else if (d && t.dataset.b) { d.bounds[t.dataset.b] = t.value; persistDraft(); syncTotals(); }
});
document.addEventListener('change', e => {
  const t = e.target, d = S.draft;
  if (t.dataset.tf) {
    const k = t.dataset.tf; T[k] = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'paper') { if (!T.running) setMode('paper'); }
    if (k === 'subjectId') T.topic = '';
    tSave(); if (k === 'paper' || k === 'subjectId') render(); else paintTimer();
    return;
  }
  if (t.matches('input[data-photo]')) return handlePhoto(t);
  if (d && t.dataset.f === 'redo') { const [, q] = rowQ(t); if (q) { q.redo = t.checked; q.redoTouched = true; persistDraft(); } return; }
  if (d && t.dataset.d && (t.tagName === 'SELECT' || t.type === 'checkbox')) {
    d[t.dataset.d] = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.d === 'quick' && t.checked && !d.outOf) d.outOf = paperDef(d)?.max || '';
    if (t.dataset.d === 'quick' && !t.checked && !d.questions.length) { const pd = paperDef(d); if (pd?.qs) applyTemplate(pd); else d.questions = [newQ('1')]; }
    if (['year', 'month', 'kind'].includes(t.dataset.d)) fillBounds();
    persistDraft();
    if (t.dataset.d === 'kind' || t.dataset.d === 'quick' || t.dataset.d === 'year' || t.dataset.d === 'month') render();
    return;
  }
  if (t.dataset.target) { const sid = t.dataset.target, v = t.value; saveProfile(p => { if (v) p.targets[sid] = v; else delete p.targets[sid]; }).then(ok => ok && toast('Target saved')); return; }
  if (t.dataset.pf) { const k = t.dataset.pf, v = t.value; saveProfile(p => { p[k] = v; }).then(ok => ok && toast('Saved')); }
});

// ---------- focus timer ----------
const LS_TIMER = 'gcse-tracker:timer';
const T = Object.assign({ mode: 'focus', dur: { focus: 25, short: 5, long: 15 }, total: 1500, left: 1500, endsAt: 0, running: false, startedAt: 0, subjectId: '', topic: '', paper: '', cycle: 0, auto: false, sound: true, pending: [], lastPaper: '' }, lsGet(LS_TIMER) || {});
const tSave = () => lsSet(LS_TIMER, T);
const tLeft = () => T.running ? Math.max(0, (T.endsAt - Date.now()) / 1000) : T.left;
const MODE_NAME = { focus: 'Focus', short: 'Short break', long: 'Long break', paper: 'Timed paper' };
const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function fmtT(sec) { sec = Math.ceil(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(s); }
function paperPick(key) { const [sid, pid] = String(key || '').split('|'); const s = subj(sid); const p = s?.papers.find(x => x.id === pid); return p ? { s, p } : null; }
function setMode(mode) {
  T.mode = mode;
  const mins = mode === 'paper' ? (paperPick(T.paper)?.p.mins || 90) : T.dur[mode];
  T.total = Math.round(mins * 60); T.left = T.total; T.running = false; T.endsAt = 0; T.startedAt = 0;
  tSave();
}
let actx = null;
function ensureAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); } catch {} }
function chime() {
  try { navigator.vibrate?.([180, 90, 180]); } catch {}
  if (!T.sound || !actx) return;
  try {
    const t0 = actx.currentTime + 0.05;
    for (const [f, dt] of [[659.25, 0], [783.99, 0.2], [1046.5, 0.4]]) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.22, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 1.8);
      o.connect(g).connect(actx.destination); o.start(t0 + dt); o.stop(t0 + dt + 1.9);
    }
  } catch {}
}
async function askNotify() { try { if (desk?.notification && (await desk.permissions.state('notifications')) === 'prompt') await desk.permissions.request(['notifications']); } catch {} }
const notify = body => desk?.notification?.show({ body }).catch(() => {});
let tickI = null;
function tickOn() { if (!tickI) tickI = setInterval(tick, 250); }
function tick() {
  if (!T.running) { clearInterval(tickI); tickI = null; paintTimer(); return; }
  if (tLeft() <= 0) return tComplete(false);
  paintTimer();
}
function tStart() { if (!T.startedAt) T.startedAt = Date.now(); T.endsAt = Date.now() + tLeft() * 1000; T.running = true; tSave(); tickOn(); }
function tPause() { T.left = tLeft(); T.running = false; tSave(); }
function queueSession(mins, full) {
  if (mins < 1) return;
  const pk = T.mode === 'paper' ? paperPick(T.paper) : null;
  T.pending.push({ id: newId(), date: today(), start: T.startedAt || Date.now(), mins: r1(mins), kind: T.mode === 'paper' ? 'paper' : 'focus', subjectId: pk ? pk.s.id : T.subjectId, topic: pk ? pk.p.name.split(':')[0] : T.topic, full });
  tSave(); flushSessions();
}
let flushing = false;
async function flushSessions() {
  if (flushing || !S.ready || !T.pending.length) return;
  if (S.mode === 'cloud' && !Store.focusCol) return;
  flushing = true;
  try { while (T.pending.length) { await Store.addSession(T.pending[0]); T.pending.shift(); tSave(); } }
  catch {} finally { flushing = false; }
}
function tComplete(silent) {
  const m = T.mode;
  if (m === 'focus' || m === 'paper') { queueSession(T.total / 60, true); if (m === 'focus') T.cycle = (T.cycle || 0) + 1; }
  if (m === 'paper') T.lastPaper = T.paper;
  const msg = m === 'focus' ? 'Focus session done – take a break.' : m === 'paper' ? "Time's up – pens down!" : 'Break over – back to it.';
  if (!silent) { chime(); notify(msg); toast(msg); Scene.celebrate(); }
  const next = m === 'focus' ? (T.cycle % 4 === 0 ? 'long' : 'short') : m === 'paper' ? 'paper' : 'focus';
  setMode(next);
  if (T.auto && !silent && m !== 'paper') tStart();
  if (S.route === 'focus') render(); else paintTimer();
}
function tEarly() { if ((T.mode === 'focus' || T.mode === 'paper') && T.startedAt) queueSession((T.total - tLeft()) / 60, false); }
function headline() {
  if (T.mode === 'paper') { const pk = paperPick(T.paper); return pk ? `${pk.s.name}: ${pk.p.name.split(':')[0]}` : 'Pick a paper to sit'; }
  if (T.mode !== 'focus') return T.running ? 'Breathe. Stretch. Drink some water.' : 'Break time';
  const what = T.topic || subj(T.subjectId)?.name;
  if (T.running) return what ? 'Focusing on ' + what : 'Deep focus';
  return T.startedAt ? 'Paused' : what ? 'Ready to focus on ' + what : 'Ready when you are';
}
function paintTimer() {
  const left = tLeft(), frac = T.total ? left / T.total : 0;
  const clock = $('#fclock');
  if (clock) {
    const brk = T.mode === 'short' || T.mode === 'long', a = frac * 2 * Math.PI, dot = $('#fdot');
    $('#farc').style.strokeDasharray = `${(frac * 1000).toFixed(1)} 1000`;
    dot.setAttribute('cx', (200 + 146 * Math.sin(a)).toFixed(2)); dot.setAttribute('cy', (200 - 146 * Math.cos(a)).toFixed(2)); dot.style.opacity = frac > .002 ? 1 : 0;
    const tt = $('#ftime'); tt.textContent = fmtT(left); tt.classList.toggle('long', left >= 3600);
    $('#flbl').textContent = T.running && brk ? (Date.now() % 8000 < 4000 ? 'Breathe in' : 'Breathe out') : MODE_NAME[T.mode] + (T.running ? '' : T.startedAt ? ' · paused' : '');
    clock.classList.toggle('brk', brk); clock.classList.toggle('run', T.running);
    $('#fband')?.classList.toggle('brk', brk);
    clock.classList.toggle('paused', !T.running && !!T.startedAt);
    const go = $('#tgo'); if (go) go.textContent = T.running ? 'Pause' : T.startedAt ? 'Resume' : 'Start';
    const h = $('#fhead'); if (h) h.textContent = headline();
  }
  const chip = $('#tchip'); const active = T.running || !!T.startedAt;
  chip.hidden = !active || S.route === 'focus';
  if (!chip.hidden) { chip.lastElementChild.textContent = `${MODE_NAME[T.mode]} ${fmtT(left)}`; chip.classList.toggle('on', T.running); }
}
function clockSvg() {
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, major = i % 5 === 0, r1 = major ? 163 : 170, r2 = 178;
    ticks += `<line class="tk${major ? ' mj' : ''}" x1="${(200 + r1 * Math.sin(a)).toFixed(1)}" y1="${(200 - r1 * Math.cos(a)).toFixed(1)}" x2="${(200 + r2 * Math.sin(a)).toFixed(1)}" y2="${(200 - r2 * Math.cos(a)).toFixed(1)}"/>`;
  }
  const done = (T.cycle || 0) % 4;
  const cyc = [0, 1, 2, 3].map(i => `<circle class="cyc${i < done ? ' on' : ''}" cx="${170 + i * 20}" cy="140" r="4.5"/>`).join('');
  return `<svg id="fclock" viewBox="0 0 400 400" role="img" aria-label="Focus timer"><defs>
    <radialGradient id="fface" cx="50%" cy="34%" r="72%"><stop offset="0" stop-color="#1c2944" stop-opacity=".92"/><stop offset="1" stop-color="#070d1b" stop-opacity=".9"/></radialGradient>
    <radialGradient id="hf"><stop offset=".62" stop-color="#ff9a85" stop-opacity=".22"/><stop offset="1" stop-color="#ff9a85" stop-opacity="0"/></radialGradient>
    <radialGradient id="hb"><stop offset=".62" stop-color="#79e2d2" stop-opacity=".24"/><stop offset="1" stop-color="#79e2d2" stop-opacity="0"/></radialGradient></defs>
    <circle class="halo" cx="200" cy="200" r="214" style="animation-delay:${-(Date.now() % 8000) / 1000}s"/>
    <circle class="face" cx="200" cy="200" r="190" fill="url(#fface)"/>${ticks}
    <circle class="track" cx="200" cy="200" r="146"/>
    <circle class="arc" id="farc" cx="200" cy="200" r="146" pathLength="1000" transform="rotate(-90 200 200)"/>
    <circle class="dot" id="fdot" cx="200" cy="54" r="7"/>${cyc}
    <text class="time" id="ftime" x="200" y="226" text-anchor="middle">–</text><text class="lbl" id="flbl" x="200" y="262" text-anchor="middle"></text></svg>`;
}
function focusStats() {
  const days = new Map();
  for (const [d, doc] of S.focus) days.set(d, Object.values(doc.sessions || {}));
  for (const s of T.pending) { if (!days.has(s.date)) days.set(s.date, []); days.get(s.date).push(s); }
  const mins = k => sum(days.get(k) || [], 'mins');
  const week = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d); week.push({ k, d, m: Math.round(mins(k)) }); }
  let streak = 0; const d = new Date(); if (!mins(dayKey(d))) d.setDate(d.getDate() - 1);
  while (mins(dayKey(d)) > 0) { streak++; d.setDate(d.getDate() - 1); }
  const bySub = {};
  for (const w of week) for (const s of days.get(w.k) || []) bySub[s.subjectId || ''] = (bySub[s.subjectId || ''] || 0) + s.mins;
  const t = today();
  return { today: Math.round(mins(t)), list: (days.get(t) || []).slice().sort((a, b) => a.start - b.start), week, weekTotal: sum(week, 'm'), streak, bySub };
}
function vFocus() {
  const st = focusStats();
  const weak = weakest('all').filter(o => o.topic !== 'Untagged').slice(0, 3);
  const idle = !T.running && !T.startedAt;
  const s = subj(T.subjectId);
  const modes = ['focus', 'short', 'long', 'paper'].map(m => `<button type="button" class="chip" data-act="tmode" data-m="${m}" aria-pressed="${T.mode === m}">${MODE_NAME[m]}<span class="sub">${m === 'paper' ? 'exam length' : T.dur[m] + ' min'}</span></button>`).join('');
  const papers = subjects().flatMap(x => x.papers.filter(p => p.mins).map(p => `<option value="${esc(x.id + '|' + p.id)}" ${T.paper === x.id + '|' + p.id ? 'selected' : ''}>${esc(x.name)} – ${esc(p.name.split(':')[0])} (${p.mins} min)</option>`)).join('');
  const lp = paperPick(T.lastPaper);
  const maxW = Math.max(30, ...st.week.map(w => w.m));
  const subRows = Object.entries(st.bySub).sort((a, b) => b[1] - a[1]);
  const maxS = Math.max(1, ...subRows.map(x => x[1]));
  return `<section class="scene" id="fband"><div class="wrap focus">
    <div class="clockwrap">${clockSvg()}</div>
    <div class="fctl">
      <p class="sm mut">Focus timer</p>
      <h1 id="fhead" class="keep">${esc(headline())}</h1>
      <div class="chips">${modes}</div>
      ${T.mode === 'paper'
        ? `<label class="f">Paper to sit<select id="tpaper" data-tf="paper"><option value="">Choose a paper…</option>${papers}</select></label>`
        : `<div class="stepper" aria-label="Session length"><button type="button" data-act="tadj" data-d="-1" aria-label="Shorter" ${idle ? '' : 'disabled'}>−</button><b>${T.dur[T.mode]} min</b><button type="button" data-act="tadj" data-d="1" aria-label="Longer" ${idle ? '' : 'disabled'}>+</button></div>`}
      ${T.mode === 'focus' ? `<div class="two"><label class="f">Subject<select id="tsubj" data-tf="subjectId"><option value="">Any subject</option>${subjects().map(x => `<option value="${esc(x.id)}" ${x.id === T.subjectId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label class="f">Working on<input id="ttopic" data-tf="topic" list="tlist" value="${esc(T.topic)}" placeholder="e.g. Circle theorems" autocomplete="off"></label><datalist id="tlist">${(s ? specTopics(s) : []).map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
        ${weak.length ? `<div class="chips"><span class="sm" style="align-self:center">Your weakest:</span>${weak.map(o => `<button type="button" class="chip" data-act="tweak" data-k="${esc(o.key)}">${dot(o.subjectId)}${esc(o.topic)}</button>`).join('')}</div>` : ''}` : ''}
      <div class="chips keep"><button type="button" class="btn pri lg" id="tgo" data-act="ttoggle">Start</button><button type="button" class="btn" data-act="treset">Reset</button><button type="button" class="btn" data-act="tskip">Skip</button><button type="button" class="btn" data-act="tzen" id="tzen">Focus mode</button></div>
      <div class="chips"><label class="check"><input type="checkbox" data-tf="auto" ${T.auto ? 'checked' : ''}> Start the next one automatically</label><label class="check"><input type="checkbox" data-tf="sound" ${T.sound ? 'checked' : ''}> Chime</label></div>
      ${lp ? `<div class="resume"><b>Finished ${esc(lp.s.name)} ${esc(lp.p.name.split(':')[0])}?</b><button class="btn small pri" data-act="tlog">Mark it and log it</button><button class="link" data-act="tlogx">Not now</button></div>` : ''}
    </div>
  </div></section>
  <section class="section"><div class="wrap">
    <div class="sechead"><h2>Your focus time</h2><p class="mut">Focus sessions and timed papers, synced across your devices.</p></div>
    <div class="stats4"><div class="stat"><b>${st.today}</b><span>minutes today</span></div><div class="stat"><b>${st.weekTotal}</b><span>minutes this week</span></div><div class="stat"><b>${st.streak}</b><span>${st.streak === 1 ? 'day' : 'days'} in a row</span></div><div class="stat"><b>${st.list.length}</b><span>sessions today</span></div></div>
    <div class="wk" role="img" aria-label="Focus minutes per day this week: ${esc(st.week.map(w => w.d.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + w.m).join(', '))}">${st.week.map((w, i) => `<div class="${i === 6 ? 'today' : ''}" data-tip="${esc(w.d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) + '\n' + w.m + ' min')}"><span class="xs num">${w.m || ''}</span><i style="height:${(w.m / maxW * 100).toFixed(1)}%"></i></div>`).join('')}</div>
    <div class="wkl">${st.week.map((w, i) => `<span${i === 6 ? ' style="color:var(--ink);font-weight:700"' : ''}>${i === 6 ? 'Today' : esc(w.d.toLocaleDateString('en-GB', { weekday: 'short' }))}</span>`).join('')}</div>
    ${subRows.length ? `<h3 style="margin:28px 0 8px">This week by subject</h3>${subRows.map(([sid, m]) => `<div class="hbar"><span>${sid ? dot(sid) + ' ' + esc(subj(sid)?.name || 'Other') : 'No subject'}</span><div class="tr"><i style="width:${(m / maxS * 100).toFixed(1)}%;background:${sid ? subjColor(sid) : 'var(--axis)'}"></i><span class="sm num">${Math.round(m)} min</span></div></div>`).join('')}` : ''}
    ${st.list.length ? `<h3 style="margin:28px 0 8px">Today</h3><table class="stack"><thead><tr><th>Started</th><th>Length</th><th>What</th></tr></thead><tbody>${st.list.map(x => `<tr><td class="num">${esc(new Date(x.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}</td><td class="num">${r1(x.mins)} min${x.full ? '' : ' <span class="mut xs">(stopped early)</span>'}</td><td>${x.kind === 'paper' ? '<span class="tag">Timed paper</span> ' : ''}${esc([subj(x.subjectId)?.name, x.topic].filter(Boolean).join(' · ') || 'Focus')}</td></tr>`).join('')}</tbody></table>` : `<p class="mut" style="margin-top:18px">No focus sessions yet today. Press Start when you're ready.</p>`}
  </div></section>`;
}
function setZen(on) {
  document.body.classList.toggle('zen', on);
  const b = $('#tzen'); if (b) b.textContent = on ? 'Exit focus mode' : 'Focus mode';
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('zen')) setZen(false); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('zen')) setZen(false); });
Object.assign(acts, {
  tmode: a => { if (T.running || T.startedAt) { tEarly(); } setMode(a.dataset.m); render(); },
  tadj: a => { const m = T.mode, step = m === 'short' ? 1 : 5; T.dur[m] = Math.min(m === 'focus' ? 120 : 60, Math.max(1, T.dur[m] + step * +a.dataset.d)); setMode(m); render(); },
  ttoggle: () => {
    if (T.mode === 'paper' && !paperPick(T.paper)) return toast('Choose the paper you are sitting first');
    if (T.running) tPause(); else { ensureAudio(); askNotify(); if (!T.startedAt && T.mode === 'paper') T.lastPaper = ''; tStart(); }
    paintTimer();
  },
  treset: () => { tEarly(); setMode(T.mode); render(); },
  tskip: () => { if (T.mode === 'focus' || T.mode === 'paper') tEarly(); const next = T.mode === 'focus' ? 'short' : 'focus'; setMode(T.mode === 'paper' ? 'paper' : next); render(); },
  tzen: () => setZen(!document.body.classList.contains('zen')),
  tweak: a => { const o = topicStats('all').find(x => x.key === a.dataset.k); if (!o) return; T.subjectId = o.subjectId; T.topic = o.topic; tSave(); render(); },
  tlogx: () => { T.lastPaper = ''; tSave(); render(); },
  tlog: async () => {
    const pk = paperPick(T.lastPaper); if (!pk) return;
    const cur = S.draft && !S.draft.id ? S.draft : lsGet(LS_DRAFT);
    if (cur && draftHasContent(cur) && !(await ask('Replace your unsaved paper?', 'You have another paper part-logged. Logging this one replaces it.', 'Replace'))) return;
    const d = newDraft(pk.s.id); d.paperId = pk.p.id; d.cond = 'timed'; S.draft = d;
    if (pk.p.qs) applyTemplate(pk.p); else d.questions = [newQ('1')];
    persistDraft(); T.lastPaper = ''; tSave(); location.hash = 'log';
  }
});

// ---------- focus scene: a night sea with stars, moonbeams, fish and a jellyfish ----------
const Scene = (() => {
  const COLS = ['#ff9a85', '#e9f0ff', '#79e2d2', '#ffd2b0'];
  const R = (a, b) => a + Math.random() * (b - a);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const ptr = { x: -1e4, y: -1e4 };
  let cv = null, g = null, W = 0, H = 0, K = 1, raf = 0, last = 0, t = 0, speed = 1, nextShoot = R(3, 7);
  let stars = [], fish = [], jellies = [], bubbles = [], shoots = [];
  addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', e => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  addEventListener('resize', () => { if (cv && document.body.classList.contains('night')) { size(); if (!raf) draw(0); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else if (document.body.classList.contains('night')) start(); });
  function spawnFish(anywhere) {
    const z = R(.3, 1), dir = Math.random() < .5 ? 1 : -1;
    return { x: anywhere ? R(0, W) : dir > 0 ? -100 : W + 100, y: R(H * .24, H * .95), z, dir, face: dir, v: 9 + 24 * z, s: 14 + 30 * z, ph: R(0, 6.3), col: COLS[Math.floor(Math.random() * COLS.length)], dart: 0, bub: R(2, 8) };
  }
  function spawnJelly(anywhere) { return { x: R(W * .08, W * .92), y: anywhere ? R(H * .3, H) : H + 80, z: R(.45, .9), s: R(18, 30), ph: R(0, 6.3) }; }
  function size() {
    W = innerWidth; H = innerHeight; K = Math.min(1.35, Math.max(.75, W / 1100));
    const d = Math.min(1.5, devicePixelRatio || 1);
    cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
    stars = Array.from({ length: Math.min(240, Math.round(W * H / 6500)) }, () => ({ x: R(0, W), y: H * Math.pow(Math.random(), 1.5), r: R(.35, 1.55), z: R(.25, 1), tw: R(0, 6.3), sp: R(.5, 1.7) }));
    const nf = W < 640 ? 4 : 7;
    fish = fish.slice(0, nf); while (fish.length < nf) fish.push(spawnFish(true));
    jellies = jellies.slice(0, W < 640 ? 1 : 2); while (jellies.length < (W < 640 ? 1 : 2)) jellies.push(spawnJelly(true));
  }
  function shoot() { const sp = R(420, 680), a = R(2.55, 2.85), life = R(.7, 1.15); shoots.push({ x: R(W * .35, W * 1.05), y: R(0, H * .32), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life }); }
  function drawFish(f) {
    const s = f.s * K, w = Math.sin(f.ph * 2.2) * (.28 + f.dart * .35);
    g.save(); g.translate(f.x, f.y + Math.sin(f.ph * .7) * 5); g.scale(f.face, 1);
    g.globalAlpha = .2 + .7 * f.z; g.shadowColor = f.col; g.shadowBlur = 18 * f.z; g.fillStyle = f.col;
    g.save(); g.translate(-s * .55, 0); g.rotate(w);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-s * .35, -s * .12, -s * .64, -s * .44); g.quadraticCurveTo(-s * .47, 0, -s * .64, s * .44); g.quadraticCurveTo(-s * .35, s * .12, 0, 0); g.fill();
    g.restore();
    g.beginPath(); g.moveTo(s * .82, 0); g.bezierCurveTo(s * .55, -s * .4, -s * .3, -s * .36, -s * .6, 0); g.bezierCurveTo(-s * .3, s * .36, s * .55, s * .4, s * .82, 0); g.fill();
    g.beginPath(); g.moveTo(s * .16, -s * .3); g.quadraticCurveTo(-s * .04, -s * .64, -s * .26, -s * .3); g.fill();
    g.beginPath(); g.moveTo(s * .22, s * .22); g.quadraticCurveTo(s * .06, s * (.5 + w * .25), -s * .08, s * .24); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.ellipse(s * .2, -s * .11, s * .32, s * .07, -.08, 0, 6.283); g.fill();
    g.fillStyle = '#071018'; g.beginPath(); g.arc(s * .56, -s * .07, Math.max(1.1, s * .05), 0, 6.283); g.fill();
    g.restore();
  }
  function drawJelly(j) {
    const p = .5 + .5 * Math.sin(j.ph), s = j.s * K;
    g.save(); g.translate(j.x, j.y); g.globalAlpha = .6 * j.z;
    const gr = g.createRadialGradient(0, -s * .25, s * .1, 0, 0, s);
    gr.addColorStop(0, 'rgba(226,232,255,.6)'); gr.addColorStop(1, 'rgba(165,185,255,.06)');
    g.shadowColor = '#b9c6ff'; g.shadowBlur = 22; g.fillStyle = gr;
    g.beginPath(); g.ellipse(0, 0, s * (.82 + .16 * p), s * (.62 - .14 * p), 0, Math.PI, 0); g.closePath(); g.fill();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(205,218,255,.38)'; g.lineWidth = 1.1;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * s * .26, 0); for (let k = 1; k <= 7; k++) g.lineTo(i * s * .26 + Math.sin(j.ph * 1.2 + k * .8 + i) * s * .12, k * s * .3); g.stroke(); }
    g.restore();
  }
  function draw(dt) {
    g.clearRect(0, 0, W, H);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = W * (.16 + i * .24) + Math.sin(t * .12 + i * 2.1) * 50;
      const gr = g.createLinearGradient(x, 0, x + 200, H);
      gr.addColorStop(0, 'rgba(150,195,255,.075)'); gr.addColorStop(1, 'rgba(150,195,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - 40, 0); g.lineTo(x + 70, 0); g.lineTo(x + 300 + i * 40, H); g.lineTo(x + 90, H); g.closePath(); g.fill();
    }
    for (const s of stars) {
      s.x -= dt * 3 * s.z; if (s.x < -3) s.x = W + 3;
      const a = (.28 + .72 * (.5 + .5 * Math.sin(s.tw + t * s.sp * 2))) * (.35 + .65 * s.z), deep = s.y / H;
      const c = `${Math.round(238 - 118 * deep)},${Math.round(243 - 8 * deep)},255`;
      g.fillStyle = `rgba(${c},${a.toFixed(3)})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill();
      if (s.r > 1.25 && a > .55) { const l = s.r * 4; g.strokeStyle = `rgba(${c},${(a * .45).toFixed(3)})`; g.lineWidth = .8; g.beginPath(); g.moveTo(s.x - l, s.y); g.lineTo(s.x + l, s.y); g.moveTo(s.x, s.y - l); g.lineTo(s.x, s.y + l); g.stroke(); }
    }
    if ((nextShoot -= dt) <= 0) { shoot(); nextShoot = R(8, 20); }
    shoots = shoots.filter(m => (m.life -= dt) > 0);
    for (const m of shoots) {
      m.x += m.vx * dt; m.y += m.vy * dt;
      const k = m.life / m.max, tx = m.x - m.vx * .2, ty = m.y - m.vy * .2, gr = g.createLinearGradient(m.x, m.y, tx, ty);
      gr.addColorStop(0, `rgba(255,255,255,${k.toFixed(3)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = gr; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(tx, ty); g.stroke();
    }
    g.restore();
    for (const j of jellies) {
      j.ph += dt * 1.6; j.y -= dt * (5 + 9 * (.5 + .5 * Math.sin(j.ph))); j.x += Math.sin(j.ph * .3) * dt * 6;
      if (j.y < -j.s * 4) Object.assign(j, spawnJelly(false));
      drawJelly(j);
    }
    fish.sort((a, b) => a.z - b.z);
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i], dx = f.x - ptr.x, dy = f.y - ptr.y;
      if (dx * dx + dy * dy < 160 * 160) { f.dart = 1; if (dx) f.dir = Math.sign(dx); f.y += Math.sign(dy || 1) * 30 * Math.min(.05, dt + .016); }
      f.dart = Math.max(0, f.dart - Math.min(.05, dt + .016) * .9);
      f.face += (f.dir - f.face) * Math.min(1, (dt + .016) * 7);
      f.x += f.dir * f.v * K * (1 + f.dart * 3.5) * dt; f.ph += dt * (2.4 + f.dart * 7);
      if ((f.bub -= dt) <= 0 && bubbles.length < 40) { f.bub = R(3, 9); bubbles.push({ x: f.x + f.dir * f.s * K * .8, y: f.y, r: R(1.2, 3), v: R(14, 26), ph: R(0, 6), life: 4, max: 4 }); }
      if (f.x < -140 || f.x > W + 140) fish[i] = spawnFish(false);
      drawFish(fish[i]);
    }
    bubbles = bubbles.filter(b => (b.life -= dt) > 0 && b.y > -10);
    g.lineWidth = 1;
    for (const b of bubbles) { b.y -= b.v * dt; b.x += Math.sin((b.life + b.ph) * 3) * .25; g.strokeStyle = `rgba(205,240,255,${(.55 * b.life / b.max).toFixed(3)})`; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.283); g.stroke(); }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
    const target = T.running ? (T.mode === 'short' || T.mode === 'long' ? 1.4 : .8) : T.startedAt ? .25 : 1;
    speed += (target - speed) * Math.min(1, dt * 1.5);
    t += dt * speed;
    draw(dt * speed);
  }
  function start() {
    if (!cv) { cv = $('#sky'); if (!cv) return; g = cv.getContext('2d'); }
    if (W !== innerWidth || H !== innerHeight) size();
    if (still.matches) { draw(0); return; }
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }
  function halt() { cancelAnimationFrame(raf); raf = 0; }
  function celebrate() {
    for (let i = 0; i < 3; i++) setTimeout(shoot, i * 350);
    for (const f of fish) { f.dart = 1; for (let k = 0; k < 4; k++) bubbles.push({ x: f.x, y: f.y, r: R(1.5, 3.5), v: R(22, 40), ph: R(0, 6), life: 3, max: 3 }); }
  }
  return { start, halt, celebrate };
})();

// ---------- desktop app ----------
let desk = null, badge = null;
function drawIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const box = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  box(8, 8, 240, 240, 54); g.fillStyle = '#ffe14f'; g.fill();
  box(62, 38, 120, 164, 12); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#16171b'; g.stroke();
  g.lineCap = 'round';
  for (const [x1, y, x2] of [[88, 80, 156], [88, 112, 156], [88, 144, 124]]) { g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke(); }
  g.strokeStyle = '#cf1f2c'; g.lineWidth = 20; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(126, 172); g.lineTo(156, 202); g.lineTo(218, 122); g.stroke();
  return c.toDataURL('image/png');
}
function updateBadge() {
  if (!desk?.window) return;
  const n = openRedo(), t = n ? String(n) : '';
  if (t !== badge) { badge = t; desk.app?.dock?.setBadge(t).catch(() => {}); }
}
async function setupDesktop() {
  const c = window.claude; if (!c?.use) return;
  desk = await c.use('desktop').catch(() => null);
  if (!desk) return;
  if (desk.window) {
    desk.app?.dock?.setIcon(drawIcon()).catch(() => {});
    const go = h => () => { location.hash = h; };
    const tabs = ['overview', 'focus', 'papers', 'topics', 'redo', 'progress', 'plan', 'subjects'];
    desk.Menu?.setApplicationMenu([
      { label: 'File', submenu: [{ label: 'Log a paper', accelerator: 'CmdOrCtrl+N', click: go('log') }] },
      { role: 'editMenu' },
      { label: 'Go', submenu: tabs.map((t, i) => ({ label: t[0].toUpperCase() + t.slice(1), accelerator: 'CmdOrCtrl+' + (i + 1), click: go(t) })) }
    ]).catch(() => {});
    updateBadge();
    const mac = (await desk.os?.platform?.().catch(() => '')) === 'darwin';
    if (!mac) addEventListener('keydown', e => {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === 'n') { e.preventDefault(); location.hash = 'log'; }
      else if (k >= '1' && k <= '8') { e.preventDefault(); location.hash = tabs[+k - 1]; }
    });
    return;
  }
  const btn = $('#appBtn');
  const offer = state => {
    if (state === 'opened' || state === 'cancelled') return;
    const open = state === 'installed' && desk.install.open;
    if (open || state === 'available') {
      btn.hidden = false; btn.textContent = open ? 'Open desktop app' : 'Install as app';
      btn.onclick = () => desk.install[open ? 'open' : 'request']().then(offer, () => toast("Couldn't open the installer – try again from the Claude desktop app"));
    } else btn.hidden = true;
  };
  offer(await desk.install?.state().catch(() => 'unavailable'));
}

// ---------- boot ----------
function start(data) {
  S.draft = data?.draft ?? lsGet(LS_DRAFT);
  window.claude?.hot?.snapshot?.(() => ({ draft: S.draft }));
  route();
  Store.connect();
  setupDesktop();
  if (T.running && tLeft() <= 0) { tComplete(true); toast('Your timer finished while you were away'); }
  if (T.running) tickOn();
  paintTimer();
}
const hot = window.claude?.hot;
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
