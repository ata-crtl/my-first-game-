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
const roman = n => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n - 1] || String(n);
const sum = (a, f) => a.reduce((t, x) => t + (typeof f === 'function' ? f(x) : x[f]), 0);
const GRADES = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];
const REASONS = SPEC.reasons;
const DETAIL = new Map(SPEC.detail.map(d => [d.id, d]));
// Your own reasons ({ id, label, sid: subject or '' for every subject, off: no longer offered }) live in the profile.
const myReasons = () => S.profile?.reasons || [];
const customR = id => myReasons().find(r => r.id === id);
const allReasons = () => [...REASONS, ...myReasons()];
const ownReasons = sid => myReasons().filter(r => !r.off && (!r.sid || r.sid === sid));
const reasonLabel = id => REASONS.find(R => R.id === id)?.label || DETAIL.get(id)?.label || customR(id)?.label || 'Your own reason';
const reasonShort = id => REASONS.find(R => R.id === id)?.short || customR(id)?.label || 'unspecified';
const reasonParent = id => REASONS.some(R => R.id === id) || customR(id) ? id : DETAIL.get(id)?.parent;
const detailReasons = sid => (SPEC.detailFor[sid] || SPEC.detailFor.other).map(id => DETAIL.get(id)).filter(Boolean);
const SELF = !!window.TRACKER_SELFHOST; // the self-hosted edition (server/), not claude.ai
const RCOL = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
const RDARK = [false, false, false, true, false, false];
const CCOL = ['var(--s7)', 'var(--s8)', '#2f7f9a', '#8a6a2c', '#7a4f8f', '#3f6f4a', '#9a5a3a', '#5b6b70'];
const rcol = i => i < RCOL.length ? RCOL[i] : CCOL[(i - RCOL.length) % CCOL.length]; // label ink inside the fill: near-black on yellow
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
  ui: Object.assign({ topicSort: 'lost', redoDone: false, planIdx: 0, logMode: 'all' }, lsGet(LS_UI) || {})
};
function normProfile(p) {
  p = p ? clone(p) : {};
  return { targets: p.targets || {}, hidden: p.hidden || [], custom: p.custom || [], customTopics: p.customTopics || {}, bank: p.bank || {}, examDate: p.examDate || '', hours: p.hours || '',
    reasons: Array.isArray(p.reasons) ? p.reasons.filter(r => r && typeof r.id === 'string' && typeof r.label === 'string' && r.label.trim()) : [] };
}
const saveUi = () => lsSet(LS_UI, S.ui);
S.ui.f = Object.assign({ s: 'all', paper: '', topic: '', why: '', kind: '', when: '' }, S.ui.f && typeof S.ui.f === 'object' ? S.ui.f : {});
delete S.ui.topicSubj; delete S.ui.redoSubj; delete S.ui.paperSubj;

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
  else if (p.wrongOnly) { max = num(p.outOf) ?? paperDef(p)?.max ?? 0; got = num(p.total) ?? Math.max(0, max - lostOn(p)); }
  else for (const q of p.questions || []) { const m = num(q.max), g = num(q.got); if (m == null || g == null) continue; got += Math.min(g, m); max += m; }
  return { got: r1(got), max: r1(max), pct: max ? Math.round(got / max * 100) : null, ...gradeFor(got, p.bounds, subj(p.subjectId)?.tier) };
}
// Marks lost across a paper's logged questions.
const lostOn = p => (p.questions || []).reduce((a, q) => { const m = num(q.max), g = num(q.got); return m == null || g == null ? a : a + Math.max(0, m - Math.min(g, m)); }, 0);
// filter: a subject id, 'all', or a filter object ({ s, paper, topic, why, kind, when }).
function qrows(filter) {
  const f = filter && typeof filter === 'object' ? filter : { s: filter || 'all' };
  const out = [];
  for (const p of S.papers.values()) {
    if (p.quick || !paperOk(p, f)) continue;
    for (const q of p.questions || []) {
      if (!qOk(q, f)) continue;
      const m = num(q.max), g = num(q.got);
      if (m == null || g == null || m <= 0) continue;
      out.push({ p, q, got: Math.min(g, m), max: m, lost: Math.max(0, m - g) });
    }
  }
  return out;
}
function addReasons(acc, r) {
  if (r.lost <= 0) return;
  const rs = [...new Set((r.q.why || []).map(reasonParent).filter(Boolean))];
  if (!rs.length) acc.none = (acc.none || 0) + r.lost;
  else for (const x of rs) acc[x] = (acc[x] || 0) + r.lost / rs.length;
}
function detailTotals(rows) {
  const acc = {};
  for (const r of rows) { if (r.lost <= 0) continue; const ds = (r.q.why || []).filter(x => DETAIL.has(x)); for (const x of ds) acc[x] = (acc[x] || 0) + r.lost / ds.length; }
  return acc;
}
function detailHtml(acc) {
  const top = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return top.length ? `<p class="sm" style="margin-top:14px"><b>Most common specific mistakes:</b> ${top.map(([k, v]) => `${esc(DETAIL.get(k).label)} <span class="mut num">(${r1(v)} marks)</span>`).join(' · ')}</p>` : '';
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
    o.mainReason = top ? allReasons().find(R => R.id === top[0]) : null;
  }
  return [...map.values()];
}
const weakest = filter => topicStats(filter).filter(o => o.lost > 0).sort((a, b) => b.lost - a.lost || a.pct - b.pct);
function redoItems(f) {
  const out = [];
  for (const p of S.papers.values()) { if (f && !paperOk(p, f)) continue; for (const q of p.questions || []) if (q.redo && (!f || qOk(q, f))) out.push({ p, q }); }
  return out.sort((a, b) => (b.p.date || '').localeCompare(a.p.date || ''));
}
const openRedo = () => redoItems().filter(x => !x.q.done).length;
function subjectSummary(sid, f) {
  const ps = (f ? papersF(f) : sortedPapers()).filter(p => p.subjectId === sid).map(p => ({ p, s: score(p) })).filter(x => x.s.max > 0);
  const last3 = ps.slice(-3);
  const graded = ps.filter(x => x.s.grade);
  return { n: ps.length, list: ps, avg: last3.length ? Math.round(sum(last3, x => x.s.pct) / last3.length) : null, latest: ps[ps.length - 1] || null, latestGrade: graded.length ? graded[graded.length - 1].s.grade : null };
}
// ---------- filters: one bar shared by Overview, Papers, Topics, Redo and Progress ----------
const BLANK_F = { s: 'all', paper: '', topic: '', why: '', kind: '', when: '' };
const F = () => S.ui.f;
const fOn = (f = F()) => !!(f.s !== 'all' || f.paper || f.topic || f.why || f.kind || f.when);
const qLevel = f => !!(f.topic || f.why);
const WHEN = [['14', 'Last 2 weeks'], ['30', 'Last month'], ['91', 'Last 3 months'], ['365', 'Last year']];
const KINDS = [['past', 'Past papers'], ['mock', 'Mocks'], ['other', 'Other practice']];
const sinceDay = n => { const d = new Date(); d.setDate(d.getDate() - n); return dayKey(d); };
const afterBar = v => v.slice(v.indexOf('|') + 1);
const qTopic = q => (q.topic || '').trim() || 'Untagged';
function paperOk(p, f) {
  if (f.s && f.s !== 'all' && p.subjectId !== f.s) return false;
  if (f.paper && f.paper !== p.subjectId + '|' + p.paperId) return false;
  if (f.topic && !f.topic.startsWith(p.subjectId + '|')) return false;
  if (f.kind && (p.kind || 'past') !== f.kind) return false;
  if (f.when && (p.date || '') < sinceDay(+f.when)) return false;
  return true;
}
function qOk(q, f) {
  if (f.topic && qTopic(q) !== afterBar(f.topic)) return false;
  if (f.why && !(q.why || []).some(w => reasonParent(w) === f.why)) return false;
  return true;
}
// Papers that pass; with a topic or mistake filter, only papers that have such a question.
const papersF = (f = F()) => sortedPapers().filter(p => paperOk(p, f) && (!qLevel(f) || (p.questions || []).some(q => qOk(q, f))));
function fDesc(f) {
  const out = [];
  if (f.topic) out.push('on ' + afterBar(f.topic));
  if (f.why) out.push('that lost marks to “' + reasonLabel(f.why) + '”');
  return out.join(' ');
}
function setFilter(k, v, quiet) {
  const f = S.ui.f;
  if (k === 's') {
    f.s = v || 'all';
    for (const o of ['paper', 'topic']) if (f[o] && !f[o].startsWith(f.s + '|')) f[o] = '';
  } else {
    f[k] = v || '';
    if ((k === 'paper' || k === 'topic') && v) {
      const sid = v.split('|')[0]; f.s = sid;
      for (const o of ['paper', 'topic']) if (o !== k && f[o] && !f[o].startsWith(sid + '|')) f[o] = '';
    }
  }
  saveUi();
  if (quiet) return;
  render();
  $(`select[data-filt="${k}"]`)?.focus({ preventScroll: true });
}
const ICON_FILTER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17l-6.6 7.6v5.6l-3.8 1.9v-7.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function fbar() {
  const f = F(), all = sortedPapers();
  const have = new Set(all.map(p => p.subjectId));
  const subs = subjects().filter(x => have.has(x.id));
  const scope = subs.filter(x => f.s === 'all' || x.id === f.s);
  const o = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
  const grouped = (x, inner) => inner && scope.length > 1 ? `<optgroup label="${esc(x.name)}">${inner}</optgroup>` : inner;
  const pill = (k, name, first, opts, missing) => {
    const on = k === 's' ? f.s !== 'all' : !!f[k];
    if (!opts && !on) return '';
    if (on && !opts.includes(`value="${esc(f[k])}"`)) opts += o(f[k], missing, f[k]);
    return `<span class="fp${on ? ' on' : ''}"><select data-filt="${k}" aria-label="${esc(name)}">${first}${opts}</select>${on ? `<button type="button" class="fx" data-act="fclear" data-k="${k}" aria-label="Clear the ${esc(name.toLowerCase())} filter">×</button>` : ''}</span>`;
  };
  const subOpts = subs.length > 1 || f.s !== 'all' ? subs.map(x => o(x.id, x.name, f.s)).join('') : '';
  const paperOpts = scope.map(x => {
    const seen = new Map();
    for (const p of all) if (p.subjectId === x.id && p.paperId && !seen.has(p.paperId)) seen.set(p.paperId, shortPaper(p));
    const order = id => { const i = x.papers.findIndex(pp => pp.id === id); return i < 0 ? 99 : i; };
    return grouped(x, [...seen].sort((a, b) => order(a[0]) - order(b[0])).map(([id, n]) => o(x.id + '|' + id, n, f.paper)).join(''));
  }).join('');
  const topicOpts = scope.map(x => {
    const ts = [...new Set(qrows(x.id).map(r => qTopic(r.q)))].sort((a, b) => (a === 'Untagged') - (b === 'Untagged') || a.localeCompare(b));
    return grouped(x, ts.map(t => o(x.id + '|' + t, t, f.topic)).join(''));
  }).join('');
  const used = new Set(); for (const r of qrows('all')) for (const w of r.q.why || []) used.add(reasonParent(w));
  const whyOpts = allReasons().filter(R => used.has(R.id)).map(R => o(R.id, R.label, f.why)).join('');
  const kinds = new Set(all.map(p => p.kind || 'past'));
  const kindOpts = kinds.size > 1 ? KINDS.filter(([k]) => kinds.has(k)).map(([k, n]) => o(k, n, f.kind)).join('') : '';
  const whenOpts = WHEN.map(([k, n]) => o(k, n, f.when)).join('');
  const n = papersF(f).length;
  return `<div class="fbar" role="group" aria-label="Filter what this page shows"><span class="flab" aria-hidden="true">${ICON_FILTER}Filter</span><div class="fpills">
    ${pill('s', 'Subject', o('all', 'All subjects', f.s), subOpts, subj(f.s)?.name || 'That subject')}${pill('paper', 'Paper', o('', 'All papers', f.paper), paperOpts, 'That paper')}${pill('topic', 'Topic', o('', 'All topics', f.topic), topicOpts, f.topic ? afterBar(f.topic) : '')}${pill('why', 'Mistake', o('', 'Any mistake', f.why), whyOpts, 'That mistake')}${pill('kind', 'Type', o('', 'Any type', f.kind), kindOpts, 'That type')}${pill('when', 'When', o('', 'Any time', f.when), whenOpts, 'That time')}
  </div>${fOn(f) ? `<div class="fsum"><span class="fcount">${n} of ${plural(all.length, 'paper')}</span><button type="button" class="link" data-act="fclearall">Clear all</button></div>` : ''}</div>`;
}
const fNone = what => `<div class="empty"><p>No ${what} match these filters.</p><button type="button" class="btn pri" data-act="fclearall">Clear filters</button></div>`;
// Progress: scores per paper; with a topic chosen, your score on that topic in each paper.
function progressSummary(sid) {
  const f = F();
  if (!f.topic) return subjectSummary(sid, f);
  const tf = Object.assign({}, f, { why: '' });
  const list = papersF(f).filter(p => p.subjectId === sid).map(p => {
    let got = 0, max = 0;
    for (const q of p.questions || []) { const m = num(q.max), g = num(q.got); if (m == null || g == null || !qOk(q, tf)) continue; got += Math.min(g, m); max += m; }
    return { p, s: { got: r1(got), max: r1(max), pct: max ? Math.round(got / max * 100) : null, grade: null } };
  }).filter(x => x.s.max > 0);
  const last3 = list.slice(-3);
  return { n: list.length, list, avg: last3.length ? Math.round(sum(last3, x => x.s.pct) / last3.length) : null };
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
    case 'session_expired': return SELF ? 'Claude Code is signed out on the tracker\'s computer – run claude there to sign in, then retry.' : 'Please sign in to Claude again, then retry.';
    case 'bad_key': return 'Your Anthropic API key isn\'t working – check it under Subjects, then Claude features.';
    case 'billing': return 'Your Anthropic account needs credit – add some at console.anthropic.com, then retry.';
    case 'not_available': return 'Claude Code isn\'t available on the tracker\'s computer right now.';
    case 'timeout': return 'Claude took too long – try again.';
    case 'refused': return "Claude couldn't help with that.";
    case 'invalid_json': case 'empty_completion': return "Claude's answer came back garbled – try again.";
    default: return 'Something went wrong reaching Claude – try again.';
  }
}
const safeUrl = u => typeof u === 'string' && /^https:\/\//i.test(u.trim()) ? u.trim() : '';
const gradeHtml = (g, cls = '') => g ? `<span class="gc ${cls}">${esc(g)}</span>` : `<span class="gc none ${cls}" title="Add grade boundaries to see a grade">–</span>`;
function segBar(got, max) { const g = max ? got / max * 100 : 0; return `<div class="seg" role="img" aria-label="${pct(got, max)}% scored"><i class="g" style="width:${g}%"></i><i class="l" style="width:${100 - g}%"></i></div>`; }
function tallBar(acc) {
  const parts = allReasons().map((R, i) => ({ R, i, v: acc[R.id] || 0 })).filter(x => x.v > 0);
  if (acc.none) parts.push({ R: { id: 'none', label: 'No reason given' }, i: -1, v: acc.none });
  const tot = sum(parts, 'v');
  if (!tot) return '';
  const bar = parts.map(x => { const sh = x.v / tot * 100; const col = x.i >= 0 ? rcol(x.i) : 'var(--axis)'; const dk = x.i < 0 || !!RDARK[x.i];
    return `<span class="${dk ? 'dk' : ''}" style="flex:${x.v} 1 0;background:${col}" data-tip="${esc(x.R.label)}\n${r1(x.v)} marks lost · ${Math.round(sh)}%">${sh >= 9 ? Math.round(sh) + '%' : ''}</span>`; }).join('');
  const leg = parts.map(x => `<span><i style="background:${x.i >= 0 ? rcol(x.i) : 'var(--axis)'}"></i>${esc(x.R.label)} <b class="num">${r1(x.v)}</b></span>`).join('');
  return `<div class="tall" role="img" aria-label="${esc(parts.map(x => x.R.label + ' ' + Math.round(x.v / tot * 100) + '%').join(', '))}">${bar}</div><div class="legend">${leg}</div>`;
}
function reasonInsight(acc, scope) {
  const tot = sum(Object.values(acc), v => v);
  if (!tot) return '';
  const tech = (acc.careless || 0) + (acc.misread || 0) + (acc.technique || 0) + (acc.time || 0);
  const know = (acc.knowledge || 0) + (acc.blank || 0);
  const top = allReasons().map(R => [R, acc[R.id] || 0]).sort((a, b) => b[1] - a[1])[0];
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
  const go = () => { if (base !== 'focus' && document.body.classList.contains('zen')) setZen(false); render(); window.scrollTo(0, 0); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!booted || !S.ready || still) go();
  else if (document.startViewTransition) { const vt = document.startViewTransition(go); for (const p of [vt.ready, vt.finished, vt.updateCallbackDone]) p?.catch(() => {}); }
  else { go(); $('#view').animate?.([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.75,.2,1)' }); }
  booted = true;
}
let booted = false;
addEventListener('hashchange', route);
addEventListener('resize', () => updateTabs());
document.fonts?.ready.then(() => updateTabs());
let pendingRender = false;
function refresh() {
  updateTabs(); flushSessions();
  if (S.route === 'log' || S.route === 'edit') {
    if (S.route === 'edit' && S.draft?.id !== S.arg) { const p = S.papers.get(S.arg); if (p) setDraft(toDraft(p)); }
    if (!$('#ed')) return render();
    $$('[data-needs-ai]').forEach(el => el.hidden = !S.sample);
    $$('[data-needs-img]').forEach(el => el.hidden = !(S.sample && S.lim?.images));
    $$('[data-needs-assets]').forEach(el => el.hidden = !S.assets);
    if ($('#wp') && !$('#wp').childElementCount) refreshWp();
    return;
  }
  const a = document.activeElement;
  if (a && $('#view').contains(a) && a.matches('input,select,textarea')) { pendingRender = true; return; }
  render();
}
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !$('#view').contains(document.activeElement)) { pendingRender = false; render(); } }, 0));
function studyStreak() {
  const days = new Set();
  for (const [k, doc] of S.focus) if (Object.values(doc.sessions || {}).some(x => x.mins > 0)) days.add(k);
  for (const x of T.pending) if (x.mins > 0) days.add(x.date);
  for (const p of S.papers.values()) if (p.createdAt) days.add(dayKey(new Date(p.createdAt)));
  const d = new Date(), today = days.has(dayKey(d));
  if (!today) d.setDate(d.getDate() - 1);
  let cur = 0; while (days.has(dayKey(d))) { cur++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  for (const k of [...days].sort()) { const t = new Date(k + 'T12:00:00'); run = prev && t - prev < 1.5 * 864e5 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  return { cur, best: Math.max(best, cur), today, days };
}
const FLAME = '<svg viewBox="0 0 16 22" aria-hidden="true"><path d="M8 1c1.6 4 5.2 6.2 5.2 11.2A5.2 5.2 0 0 1 2.8 12.2c0-3 1.9-4.6 2.2-7.2 1.5 1.3 2 2.7 2 4.2.9-1.7 1.3-4.8 1-8.2Z" fill="currentColor"/></svg>';
// The study streak: your run of days, your best, and the last seven days as dots.
function streakCard() {
  const st = studyStreak(), wk = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); wk.push({ k: dayKey(d), on: st.days.has(dayKey(d)), today: i === 0, name: d.toLocaleDateString('en-GB', { weekday: 'long' }) }); }
  const head = st.cur ? `${plural(st.cur, 'day')} study streak` : 'No study streak yet';
  const sub = st.cur ? `${st.today ? 'Done for today' : 'Study today to keep it going'}${st.best > st.cur ? ` · best ${st.best}` : ''}` : `Log a paper or finish a focus session today to start one${st.best ? ` · best ${st.best}` : ''}`;
  return `<div class="streakcard${st.today ? '' : ' cold'}" role="group" aria-label="${esc(head)}. ${esc(sub)}.">${FLAME}<div class="st"><b>${head}</b><span>${sub}</span></div>
    <ol class="sdays">${wk.map(d => `<li class="${d.on ? 'on' : ''}${d.today ? ' today' : ''}" title="${esc(d.name)}${d.on ? ' – studied' : ''}"><span>${d.name[0]}</span></li>`).join('')}</ol></div>`;
}
function updateStreak() {
  const h = $('claude-header'); if (!h || !S.ready) return;
  let b = $('#streakb');
  if (!b) { h.insertAdjacentHTML('afterbegin', '<a class="streakb" id="streakb" href="#overview" hidden></a>'); b = $('#streakb'); }
  const st = studyStreak();
  b.hidden = false; b.classList.toggle('cold', !st.today);
  b.title = !st.cur ? 'No study streak yet – log a paper or do a focus session today' : st.today ? `${plural(st.cur, 'day')} study streak – done for today` : `${plural(st.cur, 'day')} study streak – study today to keep it`;
  b.innerHTML = `${FLAME}<b>${st.cur}</b><span>day streak</span>`;
}
function updateTabs() {
  const map = { log: '', edit: '', paper: 'papers' };
  const cur = map[S.route] ?? S.route;
  $$('#tabs a').forEach(a => { const on = a.getAttribute('href') === '#' + cur; on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const n = openRedo(); const r = $('#tabs a[href="#redo"]');
  r.innerHTML = 'Redo' + (n ? `<span class="ct">${n}</span>` : '');
  const mark = $('#tabmark'), act = $('#tabs a[aria-current=page]');
  if (mark) { mark.style.opacity = act ? 1 : 0; if (act) { mark.style.left = act.offsetLeft + 12 + 'px'; mark.style.width = Math.max(0, act.offsetWidth - 24) + 'px'; } }
  updateBadge(); updateStreak();
}
function render() {
  updateTabs();
  const v = $('#view');
  if (!S.ready) { v.innerHTML = '<div class="loading">Loading your papers…</div>'; return; }
  const views = { overview: vOverview, focus: vFocus, log: vEditor, edit: vEditor, paper: vPaper, papers: vPapers, topics: vTopics, redo: vRedo, progress: vProgress, plan: vPlan, subjects: vSubjects };
  v.innerHTML = views[S.route]();
  if (S.route === 'progress' || S.route === 'overview') drawCharts();
  paintTimer();
  if ((S.route === 'log' || S.route === 'edit') && S.draft) syncAllRows();
  if (S.route === 'edit' && S.editFocus) {
    const row = $(`.qrow[data-q="${CSS.escape(S.editFocus)}"]`); S.editFocus = null;
    if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); row.querySelector('[data-f=got]')?.focus({ preventScroll: true }); }
  }
}

// ---------- overview ----------
function vOverview() {
  const allPapers = sortedPapers();
  const nd = S.draft && !S.draft.id ? S.draft : lsGet(LS_DRAFT);
  const resume = nd && draftHasContent(nd)
    ? `<div class="resume"><b>You have an unsaved paper</b><span>${esc(subj(nd.subjectId)?.name || '')} ${esc(nd.paperId ? shortPaper(nd) : '')}</span><a class="btn small pri" href="#log">Carry on logging</a><button class="link" data-act="discardNew">Discard it</button></div>` : '';
  const mig = S.migrate ? `<div class="resume"><b>${plural(S.migrate, 'paper')} saved only on this device</b><button class="btn small pri" data-act="migrate">Move into my synced papers</button></div>` : '';
  if (!allPapers.length) {
    return `<section class="band"><div class="wrap">
      <div class="steps"><div><b>I. Mark the paper</b>Use the official mark scheme.</div><div><b>II. Log each question</b>Marks, topic and why you lost marks – about 3 minutes.</div><div><b>III. Fix the right things</b>${SELF && !S.sample ? 'Weak topics, mistake patterns and your redo list.' : 'Weak topics, redo list and a revision plan from Claude.'}</div></div>
      <a class="btn pri" href="#log">Log your first paper</a>${streakCard()}${resume}${mig}
    </div></section>
    <section class="section"><div class="wrap"><div class="sechead"><h2>Your subjects</h2><p class="mut">Set target grades and add topics in <a href="#subjects">Subjects</a>.</p></div>
      <div class="cards">${subjects().map(s => `<a class="card" href="#log" data-act="logsubj" data-s="${esc(s.id)}"><div class="row">${emblem(s.id)}<h3>${esc(s.name)}</h3></div><span class="mut sm">${esc(subjCode(s))} · ${plural(s.papers.length, 'paper')} · ${specTopics(s).length} topics</span></a>`).join('')}</div>
    </div></section>`;
  }
  const f = F(), papers = papersF(f), bar = fbar();
  if (!papers.length) return `<section class="band"><div class="wrap">${bar}<div class="fnone"><h1>Nothing matches these filters</h1><p class="lede nodrop">Try a longer time range or another subject.</p><button type="button" class="btn pri" data-act="fclearall">Clear filters</button></div>${resume}${mig}</div></section>`;
  const weak = weakest(f);
  const tagged = weak.filter(o => o.topic !== 'Untagged');
  const top = tagged[0] || weak[0];
  const last5 = papers.slice(-5).map(score).filter(s => s.max);
  const avg = last5.length ? Math.round(sum(last5, 'pct') / last5.length) : null;
  const dte = daysToExam();
  const acc = reasonTotals(f);
  const title = top && top.topic !== 'Untagged' ? `${esc(top.topic)} is costing you the most marks` : top ? 'Tag each question’s topic to see what to fix' : `${plural(papers.length, 'paper')} logged`;
  const lede = top ? `${r1(top.lost)} marks lost over ${plural(top.n, 'question')} in ${esc(subj(top.subjectId)?.name || '')} – you scored ${top.pct}% on it${top.mainReason ? ', mostly from “' + esc(top.mainReason.label.toLowerCase()) + '”' : ''}.` : 'Log marks question by question to see which topics cost you most.';
  const list = (tagged.length ? tagged : weak).slice(0, 6);
  const cards = subjects().filter(s => f.s === 'all' || s.id === f.s).map(s => {
    const sm = subjectSummary(s.id, f); const w = weakest(Object.assign({}, f, { s: s.id })).filter(o => o.topic !== 'Untagged')[0];
    const tg = S.profile.targets[s.id];
    return `<button class="card" data-act="gotoTopics" data-s="${esc(s.id)}">
      <div class="row">${emblem(s.id)}<h3>${esc(s.name)}</h3>${sm.latestGrade ? gradeHtml(sm.latestGrade, 'sm') : ''}</div>
      <span class="sm">${sm.n ? `${plural(sm.n, 'paper')} · last 3 avg <b>${sm.avg}%</b>` : `<span class="mut">${fOn(f) ? 'No matching papers' : 'No papers yet'}</span>`}${tg ? ` · target <b>${esc(tg)}</b>` : ''}</span>
      ${sm.n >= 2 ? spark(sm.list.map(x => x.s.pct), s.id) : ''}
      ${w ? `<span class="sm">Weakest: <b>${esc(w.topic)}</b> (${w.pct}%)</span>` : ''}
    </button>`;
  }).join('');
  return `<section class="band"><div class="wrap">${bar}
    <div class="hero"><div><p class="sm mut">What needs improving most</p><h1>${title}</h1><p class="lede">${lede}</p>
      <div class="chips" style="margin-top:16px"><a class="btn pri" href="#log">Log a paper</a>${top && S.sample ? `<button class="btn" data-act="practise" data-k="${esc(top.key)}">Practise it with Claude</button>` : ''}</div>${streakCard()}</div>
      <div class="figs">
        <div class="fig"><b>${papers.length}</b><span>${fOn(f) ? 'matching papers' : 'papers logged'}</span></div>
        <div class="fig"><b>${avg ?? '–'}${avg != null ? '%' : ''}</b><span>average, last ${Math.min(5, last5.length)}</span></div>
        <div class="fig"><b>${redoItems(f).filter(x => !x.q.done).length}</b><span>questions to redo</span></div>
        <div class="fig"><b>${dte != null && dte >= 0 ? dte : '–'}</b><span>${dte != null && dte >= 0 ? 'days to first exam' : '<a href="#plan">set exam date</a>'}</span></div>
      </div></div>${resume}${mig}
  </div></section>
  ${list.length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Fix these first</h2><p class="mut">Ranked by marks lost across ${fOn(f) ? 'the matching papers' : 'every paper'}. Green is marks scored, oxblood is marks lost.</p><a class="link" href="#topics">All topics</a></div>
    <div class="fix">${list.map((o, i) => fixRow(o, i)).join('')}</div></div></section>` : ''}
  ${Object.keys(acc).length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Why you lose marks</h2></div><p class="insight">${esc(reasonInsight(acc, ''))}</p>${tallBar(acc)}${detailHtml(detailTotals(qrows(f)))}</div></section>` : ''}
  <section class="section"><div class="wrap"><div class="sechead"><h2>Subjects</h2><p class="mut">Latest grade stamped as a wax seal where you've added grade boundaries.</p></div><div class="cards">${cards}</div></div></section>`;
}
function fixRow(o, i) {
  return `<div class="fixrow"><span class="rk">${roman(i + 1)}</span><span class="t">${esc(o.topic)}</span>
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
function newDraft(sid) { return { id: null, subjectId: sid || '', paperId: '', paperName: '', kind: 'past', year: '', month: 'June', label: '', date: today(), cond: 'timed', bounds: {}, quick: S.ui.logMode === 'total', wrongOnly: S.ui.logMode === 'wrong', files: [], total: '', outOf: '', notes: '', questions: [], newAssets: [] }; }
function newQ(label, topic = '', max = '') { return { id: newId(), q: label, topic, got: '', max: max === '' ? '' : max, why: [], note: '', redo: false, done: false, photos: [] }; }
function toDraft(p) {
  const d = Object.assign(newDraft(), clone(p));
  d.questions = (d.questions || []).map(q => Object.assign(newQ(''), q, { got: q.got ?? '', max: q.max ?? '' }));
  d.bounds = d.bounds || {}; d.newAssets = []; d.files = d.files || [];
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
    date: d.date || today(), cond: d.cond, bounds: b, quick: !!d.quick, wrongOnly: !d.quick && !!d.wrongOnly, total: d.quick || d.wrongOnly ? num(d.total) : null, outOf: d.quick || d.wrongOnly ? num(d.outOf) : null, notes: d.notes || '',
    questions: d.quick ? [] : d.questions.filter(q => q.topic || num(q.got) != null || num(q.max) != null || q.photos.length || q.note).map(q => ({ id: q.id, q: q.q, topic: q.topic, got: num(q.got), max: num(q.max), why: q.why, note: q.note, redo: !!q.redo, done: !!q.done, tries: q.tries || 0, photos: q.photos || [] })),
    files: (d.files || []).map(f => ({ id: f.id, name: f.name, kind: f.kind, size: f.size })),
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
  return `<section class="band"><div class="wrap"><h1>${d.id ? 'Edit paper' : 'Log a paper'}</h1><p class="lede${d.id ? ' nodrop' : ''}">${d.id ? esc(subj(d.subjectId)?.name || '') + ' · ' + esc(paperName(d)) + ' · ' + esc(seriesLabel(d)) : "Pick the paper, then enter each question's marks. When you drop marks, tag why. Everything saves to your tracker when you press Save."}</p></div></section>
  <div class="wrap section form" id="ed">
    <div><h3 style="margin-bottom:10px">Subject</h3><div class="chips">${sc}<button type="button" class="chip" data-act="newSubj" data-ctx="ed" style="border-style:dashed">+ Your own subject</button></div></div>
    ${s ? `<div><h3 style="margin-bottom:10px">Paper</h3><div class="chips">${pc}</div></div>` : ''}
    ${s ? `<div class="two">
      <label class="f">Type<select data-d="kind"><option value="past" ${d.kind === 'past' ? 'selected' : ''}>Past paper</option><option value="mock" ${d.kind === 'mock' ? 'selected' : ''}>Mock exam</option><option value="other" ${d.kind === 'other' ? 'selected' : ''}>Practice / other</option></select></label>
      ${series}
      <label class="f">Date you sat it<input type="date" data-d="date" value="${esc(d.date)}"></label>
      <label class="f">Conditions<select data-d="cond"><option value="timed" ${d.cond === 'timed' ? 'selected' : ''}>Timed, closed book</option><option value="untimed" ${d.cond === 'untimed' ? 'selected' : ''}>Untimed</option><option value="notes" ${d.cond === 'notes' ? 'selected' : ''}>With notes</option></select></label>
    </div>
    <div id="wp" class="wholepaper">${wpHtml(d)}</div>
    <div id="marks">${marksHtml(d, pd)}</div>
    <details id="bd" open><summary><h3 style="display:inline">Grade boundaries</h3> <span class="mut sm">type them in yourself, or let Claude find them – turns your mark into a 9–1 grade</span></summary>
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
  const mode = d.quick ? 'total' : d.wrongOnly ? 'wrong' : 'all';
  const q = `<div class="chips logmode" role="group" aria-label="What are you logging?" style="margin:4px 0 12px">${[['all', 'Every question'], ['wrong', 'Only questions I lost marks on'], ['total', 'Just the total']].map(([m, l]) => `<button type="button" class="chip" data-act="lmode" data-m="${m}" aria-pressed="${mode === m}">${l}</button>`).join('')}</div>`;
  if (d.quick) return `<h3>Score</h3>${q}<div class="two" style="max-width:420px"><label class="f">Marks you got<input data-d="total" inputmode="decimal" value="${esc(d.total)}"></label><label class="f">Out of<input data-d="outOf" inputmode="decimal" value="${esc(d.outOf || pd?.max || '')}"></label></div><p class="sm mut">Totals show trends, but only question-level marks show which topics to fix.</p>`;
  if (d.wrongOnly) return `<h3>Questions you lost marks on</h3>${q}
    <div class="two" style="max-width:520px"><label class="f">Marks you got<input data-d="total" inputmode="decimal" value="${esc(d.total)}" placeholder="worked out for you"></label><label class="f">Out of<input data-d="outOf" inputmode="decimal" value="${esc(d.outOf || pd?.max || '')}"></label></div>
    <p class="sm mut" style="margin:6px 0 14px">Log just the questions where you dropped marks. Your score is worked out as the paper total minus the marks you lost – or type your real total if you missed some out.</p>
    ${questionsHtml(d)}`;
  return `<div class="sechead" style="margin-bottom:6px"><h3>Questions</h3>${pd?.qs ? '<button type="button" class="link" data-act="template">Use the standard question layout</button>' : ''}</div>${q}
    ${questionsHtml(d)}`;
}
function questionsHtml(d) {
  const plan = labelPlan();
  return `
    <div class="qhead" aria-hidden="true"><span>Question</span><span>Topic</span><span>Marks got / available</span><span></span></div>
    <div id="qlist">${d.questions.map(qRow).join('')}</div>
    <div class="addrow"><button type="button" class="btn small" data-act="addQ" id="addQ">+ Question ${esc(plan.next)}</button>
      <span class="bulk"><input id="nq" inputmode="numeric" maxlength="2" placeholder="How many?" aria-label="How many questions to add"><button type="button" class="btn small ghost" data-act="addMany">Add questions</button></span></div>
    <p class="xs mut" style="margin-top:8px">Question with parts, like 3(a) and 3(b)? Use “+ Part” just under that question – tap into any question to see its button.</p>
    <p class="warnline" id="sumwarn"></p>`;
}
const isPart = l => /^\d+\s*(\.\d+|\(?[a-z]\)?|\([ivx]+\))$/i.test(String(l || '').trim());
function whyChips(q) {
  const chip = R => `<button type="button" class="chip" data-act="why" data-r="${esc(R.id)}" aria-pressed="${q.why.includes(R.id)}">${esc(R.label)}</button>`;
  const sid = S.draft?.subjectId, more = detailReasons(sid);
  const own = ownReasons(sid); for (const id of q.why) { const r = customR(id); if (r && !own.includes(r)) own.push(r); }
  return REASONS.map(chip).join('') + (more.length ? `<span class="whysub">More specific – ${esc(subj(sid)?.name || 'this subject')}</span>` + more.map(chip).join('') : '')
    + (own.length ? `<span class="whysub">Your own</span>` + own.map(chip).join('') : '')
    + `<button type="button" class="chip addwhy" data-act="addWhy" aria-label="Add your own reason for losing marks">+ Your own</button>`;
}
function refreshWhy() { $$('#ed .qrow').forEach(row => { const q = S.draft?.questions.find(x => x.id === row.dataset.q); const c = row.querySelector('.whychips'); if (q && c && !c.querySelector('.whyform')) c.innerHTML = whyChips(q); }); }
function qRow(q) {
  const why = `<span class="whychips">${whyChips(q)}</span>`
    + `<button type="button" class="link whyai" data-act="explainQ" data-needs-ai ${S.sample ? '' : 'hidden'}>Let Claude work it out</button><div class="aiw"></div>`;
  return `<div class="qrow${isPart(q.q) ? ' part' : ''}" data-q="${esc(q.id)}">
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
  return `${q.photos.length ? `<button type="button" class="btn small ghost" data-act="tagPhoto" data-needs-img ${S.sample && S.lim?.images ? '' : 'hidden'}>Suggest topic from photo</button>` : ''}`;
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
  row.querySelector('.why b').textContent = `Lost ${r1(lost)} – why? (optional)`;
  row.classList.toggle('part', isPart(q.q));
  row.querySelector('[data-f=got]').classList.toggle('bad', g != null && m != null && g > m);
}
function syncAllRows() { const d = S.draft; if (!d) return; $$('.qrow').forEach(r => { const q = d.questions.find(x => x.id === r.dataset.q); if (q) syncRow(r, q); }); syncTotals(); refreshPartControls(); }
// Tapping into a question shows its "+ Part" button.
// While a mouse button or finger is down, wait until it's lifted: moving the button straight away shifts
// the page under the pointer, and the tap that moved focus (say, on a reason chip) would be lost.
let pointerIsDown = false, pendingPart = null;
document.addEventListener('pointerdown', () => { pointerIsDown = true; }, true);
const pointerDone = () => { pointerIsDown = false; if (pendingPart != null) { const b = pendingPart; pendingPart = null; setTimeout(() => { if (b !== partFocus) showPartFor(b); }, 0); } };
document.addEventListener('pointerup', pointerDone, true);
document.addEventListener('pointercancel', pointerDone, true);
document.addEventListener('focusin', e => { const row = e.target.closest?.('#qlist .qrow'); if (!row) return; const q = S.draft?.questions.find(x => x.id === row.dataset.q); if (!q || qBase(q.q) === partFocus) return; if (pointerIsDown) pendingPart = qBase(q.q); else showPartFor(qBase(q.q)); });
function syncTotals() {
  const d = S.draft; if (!d || !$('#tsc')) return;
  const p = cleanPaper(d), s = score(p), pd = paperDef(p);
  $('#tsc').textContent = s.max ? `${s.got} / ${s.max}` : '–';
  $('#tpc').textContent = s.pct != null ? s.pct + '%' : '';
  $('#tgr').textContent = s.grade ? 'Grade ' + s.grade : '';
  $('#tnx').textContent = s.next ? `${s.next.need} more ${s.next.need === 1 ? 'mark' : 'marks'} for ${s.next.grade === '8' ? 'an' : 'a'} ${s.next.grade}` : '';
  const w = $('#sumwarn');
  const ti = $('#ed input[data-d=total]');
  if (ti && d.wrongOnly) ti.placeholder = `${score(Object.assign({}, p, { total: null })).got} – worked out for you`;
  if (w) w.textContent = !d.quick && !d.wrongOnly && pd?.max && s.max && s.max !== pd.max ? `Questions so far add up to ${s.max} marks; this paper is out of ${pd.max}.${s.max < pd.max ? ' Add the rest so your grade is accurate.' : ''}` : '';
}
// The next part of question `label`, in the paper's own style (AQA 01.1, 01.2; others 3a or 3(a)).
// For a question with no parts yet, `first` is what it becomes when it's split.
function partAfter(label, dotted) {
  const t = String(label || '').trim(); let m;
  if ((m = /^(\d+)\.(\d+)$/.exec(t))) return { part: `${m[1]}.${+m[2] + 1}` };
  if ((m = /^(\d+)\s*(\()?([a-y])\)?$/i.exec(t))) { const nl = String.fromCharCode(m[3].charCodeAt(0) + 1); return { part: m[2] ? `${m[1]}(${nl})` : m[1] + nl }; }
  if ((m = /^(\d+)$/.exec(t))) { const n = m[1]; return dotted ? { part: n.padStart(2, '0') + '.2', first: n.padStart(2, '0') + '.1' } : { part: +n + 'b', first: +n + 'a' }; }
  return null;
}
const qBase = l => (/^(\d+)/.exec(String(l || '').trim()) || [])[1]?.replace(/^0+(?=\d)/, '') ?? '';
// One "+ Part" button under each question (after its last part). Only the one for the question
// you're working on shows: the latest question, or the one you last tapped into.
function refreshPartControls() {
  const list = $('#qlist'), d = S.draft; if (!list || !d) return;
  $$('.addpart', list).forEach(e => e.remove());
  const dotted = subj(d.subjectId)?.board === 'AQA', qs = d.questions;
  qs.forEach((q, i) => {
    const b = qBase(q.q), next = qs[i + 1];
    if (next && b !== '' && qBase(next.q) === b) return;
    const plan = partAfter(q.q, dotted); if (!plan) return;
    const row = list.querySelector(`.qrow[data-q="${q.id}"]`); if (!row) return;
    row.insertAdjacentHTML('afterend', `<div class="addpart${next ? '' : ' last'}" data-base="${esc(b)}" data-after="${esc(q.id)}"><button type="button" class="link" data-act="addPartTo" data-q="${esc(q.id)}">${esc(plan.first ? `+ Split ${q.q} into parts (${plan.first}, ${plan.part})` : `+ Part ${plan.part}`)}</button></div>`);
  });
  showPartFor(partFocus);
}
let partFocus = '';
function showPartFor(base) {
  partFocus = base || '';
  $$('#qlist .addpart').forEach(e => e.classList.toggle('on', e.classList.contains('last') || (!!partFocus && e.dataset.base === partFocus)));
}
function addPartTo(id) {
  const d = S.draft, i = d.questions.findIndex(x => x.id === id); if (i < 0) return;
  const q = d.questions[i], plan = partAfter(q.q, subj(d.subjectId)?.board === 'AQA'); if (!plan) return;
  const list = $('#qlist'), row = list.querySelector(`.qrow[data-q="${q.id}"]`);
  if (plan.first) { q.q = plan.first; row.querySelector('.qn').value = q.q; row.classList.add('part'); }
  const nq = newQ(plan.part); d.questions.splice(i + 1, 0, nq);
  row.insertAdjacentHTML('afterend', qRow(nq)); syncRow(row.nextElementSibling, nq);
  persistDraft(); syncTotals(); refreshAddButtons(); showPartFor(qBase(nq.q)); refreshPartControls();
  $(`.qrow[data-q="${nq.id}"] .topic`)?.focus();
}
// What the next question and the next part would be called, in the paper's own style
// (AQA numbers parts 01.1, 01.2; other boards use 3a, 3b or 3(a), 3(b)).
function labelPlan() {
  const qs = S.draft?.questions || [], prev = qs[qs.length - 1], t = String(prev?.q || '').trim();
  const dotted = subj(S.draft?.subjectId)?.board === 'AQA';
  let m;
  if (!prev) return { next: dotted ? '01' : '1', part: null };
  if ((m = /^(\d+)\.(\d+)$/.exec(t))) return { next: String(+m[1] + 1).padStart(m[1].length, '0') + '.1', part: `${m[1]}.${+m[2] + 1}` };
  if ((m = /^(\d+)\s*(\()?([a-y])\)?$/i.exec(t))) { const nl = String.fromCharCode(m[3].charCodeAt(0) + 1); return { next: String(+m[1] + 1), part: m[2] ? `${m[1]}(${nl})` : m[1] + nl }; }
  if ((m = /^(\d+)$/.exec(t))) {
    const n = m[1];
    return dotted ? { next: String(+n + 1).padStart(n.length, '0'), part: n.padStart(2, '0') + '.2', first: n.padStart(2, '0') + '.1' } : { next: String(+n + 1), part: +n + 'b', first: +n + 'a' };
  }
  return { next: String(qs.length + 1), part: null };
}
const partText = (plan, prev) => !plan.part ? '' : plan.first ? `+ Split ${prev.q} into parts (${plan.first}, ${plan.part})` : `+ Part ${plan.part}`;
function refreshAddButtons() {
  const a = $('#addQ'); if (!a || !S.draft) return;
  a.textContent = '+ Question ' + labelPlan().next;
  refreshPartControls();
}
function nextLabel(part) {
  const plan = labelPlan();
  if (!part || !plan.part) return plan.next;
  if (plan.first) {
    const prev = S.draft.questions[S.draft.questions.length - 1]; prev.q = plan.first;
    const row = $(`.qrow[data-q="${prev.id}"]`); if (row) { row.querySelector('.qn').value = prev.q; row.classList.add('part'); }
  }
  return plan.part;
}
function addQuestions(k, part) {
  const d = S.draft, list = $('#qlist'); let last;
  for (let i = 0; i < k; i++) { const q = newQ(nextLabel(part && i === 0)); d.questions.push(q); list.insertAdjacentHTML('beforeend', qRow(q)); last = q; syncRow(list.lastElementChild, q); }
  partFocus = ''; persistDraft(); syncTotals(); refreshAddButtons();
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
  const recent = [...new Set([...d.questions.filter(x => x !== q && x.topic).map(x => x.topic), ...recentTopics(s.id)])].slice(0, 8), extra = extraTopics(s.id);
  const draw = () => {
    const term = $('#pq').value.trim(), lt = term.toLowerCase();
    const syn = lt.length < 3 ? [] : Object.entries(SPEC.aliases).filter(([k]) => k === lt || (lt.length >= 4 && k.startsWith(lt))).flatMap(([, v]) => v);
    const hit = (t, name) => { const x = t.toLowerCase(); return x.includes(lt) || name.toLowerCase().includes(lt) || syn.some(w => x.includes(w)); };
    const direct = t => t.toLowerCase().includes(lt);
    const f = (name, ts) => { const list = lt ? ts.filter(t => hit(t, name)).sort((x, y) => direct(y) - direct(x)) : ts; return list.length ? `<h4>${esc(name)}</h4><div class="opts">${list.map(t => `<button type="button" data-t="${esc(t)}" class="${t === q.topic ? 'cur' : ''}">${esc(t)}</button>`).join('')}</div>` : ''; };
    const all = [...specTopics(s), ...extra];
    let html = '';
    if (!lt && recent.length) html += f('Recently used', recent);
    html += here.map(g => f(g.name, g.topics)).join('');
    if (extra.length) html += f('Your own topics', extra);
    if (other.length) { const o = other.map(g => f(g.name, g.topics)).join(''); if (o) html += `<h4 style="margin-top:22px;color:var(--ink)">Other parts of the course</h4>` + o; }
    if (term && !all.some(t => t.toLowerCase() === lt)) html += `<div class="opts" style="margin-top:${html ? 22 : 12}px">${html ? '<h4>Not listed?</h4>' : ''}<button type="button" class="new" data-t="${esc(term)}">Add “${esc(term)}” as a new topic</button></div>`;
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
  // A topic you add yourself is kept with your own topics, so every paper offers it from then on.
  const pick = b => { if (b.classList.contains('new') && !specTopics(s).concat(extraTopics(s.id)).includes(b.dataset.t)) saveProfile(p => { p.customTopics[s.id] = [...new Set([...(p.customTopics[s.id] || []), b.dataset.t])]; }); choose(b.dataset.t); };
  $('#pq').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('#plist button[data-t]'); if (b) pick(b); } });
  $('#plist').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) pick(b); });
  draw();
  if (matchMedia('(pointer:fine)').matches) $('#pq').focus();
}

// ---------- photos ----------
async function shrink(file, max = 1600) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', 0.82));
  } catch { return file; }
}
const photoBlobs = new Map();

// ---------- the whole paper (PDF or photos of the pages) ----------
const FILE_MAX = 25 * 1024 * 1024, FILE_COUNT = 20;
const ICON_CLIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 12.5l6-6a3 3 0 0 1 4.2 4.2l-7.8 7.8a5 5 0 0 1-7.1-7.1l7.3-7.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const ICON_DOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2.8h8l4 4v14.4H6zM14 2.8v4h4M9 12h6M9 15.5h6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const fileSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB';
const ICON_PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 19.5l1-4.6L15.6 4.8a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L9.1 18.5ZM13.6 6.8l3.6 3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function wpChips(files, editable, pid) {
  return files.map(f => `<span class="wpf">${ICON_DOC}<a href="/_blob/${encodeURIComponent(f.id)}" target="_blank" rel="noopener" title="Open ${esc(f.name)}">${esc(f.name)}</a><span class="xs mut">${f.kind === 'pdf' ? 'PDF' : 'Photo'} · ${fileSize(f.size)}</span>${editable ? `<button type="button" class="x" data-act="${pid ? 'rmPFile' : 'rmFile'}"${pid ? ` data-p="${esc(pid)}"` : ''} data-id="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">×</button>` : ''}</span>`).join('');
}
function wpHtml(d) {
  if (!S.assets) return '';
  const files = d.files || [], up = d._uploading || 0;
  const input = '<input type="file" accept="application/pdf,image/*" multiple data-wp hidden>';
  if (!files.length && !up) return `<label class="wpdrop" id="wpdrop">${ICON_CLIP}<span><b>Attach the whole paper</b><span class="mut"> – a PDF or photos of the pages. Optional.</span></span>${input}</label>`;
  return `<div class="wplist" id="wpdrop"><span class="wph">${ICON_CLIP}The paper</span>${wpChips(files, true)}${up ? `<span class="wpf busy" role="status">Uploading ${up === 1 ? 'a file' : up + ' files'}…</span>` : ''}${files.length < FILE_COUNT ? `<label class="link wpadd">+ Add more${input}</label>` : ''}</div>`;
}
function refreshWp() { const el = $('#wp'); if (el && S.draft) el.innerHTML = wpHtml(S.draft); }
async function addPaperFiles(list) {
  const d = S.draft; if (!d || !S.assets) return;
  d.files = d.files || [];
  const all = [...(list || [])], files = all.slice(0, Math.max(0, FILE_COUNT - d.files.length));
  if (!files.length) { if (all.length) toast(`Up to ${FILE_COUNT} files per paper`); return; }
  d._uploading = (d._uploading || 0) + files.length; refreshWp();
  let added = 0;
  for (const f of files) {
    try { const rec = await uploadPaperFile(f); d.files.push(rec); d.newAssets.push(rec.id); added++; } catch (e) { fileErr(f, e); }
    d._uploading--; persistDraft(); refreshWp();
  }
  if (added) toast(added === 1 ? 'Added to the paper' : `${added} files added to the paper`);
}
async function uploadPaperFile(f) {
  const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
  if (!pdf && !/^image\//.test(f.type)) throw { code: 'unsupported_type', message: `${f.name} isn't a PDF or a photo` };
  if (pdf && f.size > FILE_MAX) throw { code: 'too_big' };
  const blob = pdf ? (f.type === 'application/pdf' ? f : new Blob([f], { type: 'application/pdf' })) : await shrink(f, 2400);
  const res = await S.assets.upload(blob);
  return { id: res.id, name: String(f.name || (pdf ? 'paper.pdf' : 'page.jpg')).slice(0, 80), kind: pdf ? 'pdf' : 'img', size: res.sizeBytes || blob.size };
}
const fileErr = (f, e) => toast(e?.code === 'too_big' ? `${f.name} is over 25 MB – try a smaller scan` : e?.code === 'unsupported_type' ? (e.message || 'Use a PDF or a photo') : e?.code === 'quota_exceeded' ? 'Storage is full – remove some files first' : `Couldn't upload ${f.name}`);
// Upload the paper (a PDF or photos of its pages) straight onto a saved paper.
const paperUp = new Map();
async function attachToPaper(pid, list) {
  const p = S.papers.get(pid); if (!p || !S.assets) return;
  const all = [...(list || [])], files = all.slice(0, Math.max(0, FILE_COUNT - (p.files || []).length));
  if (!files.length) { if (all.length) toast(`Up to ${FILE_COUNT} files per paper`); return; }
  const redraw = () => { if (S.route === 'paper' && S.arg === pid) render(); };
  paperUp.set(pid, (paperUp.get(pid) || 0) + files.length); redraw();
  const added = [];
  for (const f of files) {
    try { added.push(await uploadPaperFile(f)); } catch (e) { fileErr(f, e); }
    paperUp.set(pid, paperUp.get(pid) - 1);
  }
  if (!paperUp.get(pid)) paperUp.delete(pid);
  const cur = S.papers.get(pid);
  if (added.length && !cur) added.forEach(x => S.assets.delete(x.id).catch(() => {}));
  else if (added.length) {
    const np = clone(cur); np.files = [...(np.files || []), ...added];
    try { await Store.putPaper(np); toast(added.length === 1 ? 'Added to the paper' : `${added.length} files added to the paper`); }
    catch (e) { added.forEach(x => S.assets.delete(x.id).catch(() => {})); saveErr(e); }
  }
  redraw();
}
// Drop files onto the "Attach the whole paper" line (or its list).
const dropZone = e => e.target.closest?.('#wpdrop') || (S.route === 'paper' && S.papers.has(S.arg) ? document.body : null);
document.addEventListener('dragover', e => { const z = dropZone(e); if (z && S.assets && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); if (z.id === 'wpdrop') z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest?.('#wpdrop'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', e => {
  const z = dropZone(e); if (!z || !S.assets) return;
  e.preventDefault(); z.classList.remove('over');
  if (S.route === 'paper') attachToPaper(S.arg, e.dataTransfer?.files); else if (z.id === 'wpdrop') addPaperFiles(e.dataTransfer?.files);
});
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
async function explainQ(q, row) {
  const d = S.draft, s = subj(d.subjectId), pd = paperDef(d), out = row.querySelector('.aiw');
  const g = num(q.got), m = num(q.max);
  if (!s || !out) return;
  if (g == null || m == null) return toast('Type in your marks for this question first');
  if (g >= m) return toast('Full marks on this one');
  let blobs = [];
  try { blobs = await Promise.all(q.photos.slice(0, S.lim?.images?.maxCount || 2).map(ph => photoBlob(ph.id))); } catch { blobs = []; }
  const ans = q.photos.some(p => p.kind === 'answer'), opts = [...REASONS, ...detailReasons(s.id), ...ownReasons(s.id)], web = d.kind === 'past' && !!d.year;
  out.innerHTML = '<div class="ai"><b>Claude is working out where the marks went…</b><span class="sm mut">This can take a minute.</span></div>';
  const prompt = `A UK GCSE student scored ${g}/${m} on question ${q.q} of ${examLine(d, s, pd)}${q.topic ? ' (topic: ' + q.topic + ')' : ''}.${q.note ? ' Their note: "' + q.note + '".' : ''}
${blobs.length ? `The attached photo${blobs.length > 1 ? 's show the question and/or their answer' : ' shows ' + (ans ? 'their answer' : 'the question')}.` : 'There is no photo of their answer.'}
${web ? 'Find the official mark scheme for this question online and use it.' : "Use the exam board's usual mark scheme expectations."}
Work out the most likely reasons they lost ${r1(m - g)} mark${m - g === 1 ? '' : 's'}${ans ? ', judging their answer against the mark scheme' : '. Without their answer, give the reasons students most often lose marks on this question'}.
Choose 1 to 3 reason ids from this list: ${opts.map(R => R.id + ' = ' + R.label).join('; ')}.
Reply with only JSON: {"why": ["id"], "explanation": "2-3 sentences to the student: what the mark scheme wanted and where their marks went", "fix": "one sentence: what to do next time", "basedOnAnswer": true or false}`;
  let r;
  try { r = await S.sample.json(prompt, Object.assign({ webSearch: web }, blobs.length ? { images: blobs } : {})); }
  catch (e) {
    if (blobs.length && web && e?.code !== 'cancelled') { try { r = await S.sample.json(prompt, { images: blobs }); } catch (e2) { e = e2; } }
    if (!r) { const msg = aiErr(e); out.innerHTML = msg ? `<div class="ai">${esc(msg)}</div>` : ''; return; }
  }
  if (!row.isConnected) return;
  const ids = (Array.isArray(r?.why) ? r.why : []).filter(id => opts.some(R => R.id === id)).slice(0, 3);
  if (ids.length) {
    q.why = [...new Set([...q.why, ...ids])];
    $$('[data-act=why]', row).forEach(c => c.setAttribute('aria-pressed', q.why.includes(c.dataset.r)));
    if (ids.some(id => ['knowledge', 'blank'].includes(reasonParent(id))) && !q.redoTouched) { q.redo = true; const c = row.querySelector('[data-f=redo]'); if (c) c.checked = true; }
  }
  if (r?.fix && !q.note) { q.note = String(r.fix).slice(0, 200); const n = row.querySelector('[data-f=note]'); if (n) n.value = q.note; }
  persistDraft();
  out.innerHTML = `<div class="ai"><span class="qtext"></span>${r?.fix ? '<span class="sm"><b>Next time:</b> <span class="fix"></span></span>' : ''}<span class="xs mut">${r?.basedOnAnswer ? 'From your answer and the mark scheme.' : 'Without a photo of your answer these are the usual reasons – add one (under ⋯) for a proper check.'} Claude ticked the reasons above; change them if they're wrong.</span></div>`;
  out.querySelector('.qtext').textContent = String(r?.explanation || '');
  if (r?.fix) out.querySelector('.fix').textContent = String(r.fix);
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
  const reasons = Object.entries(o.reasons).filter(([k]) => k !== 'none').map(([k, v]) => `${reasonLabel(k)}: ${r1(v)} marks`).join(', ');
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

// ---------- your own subjects ----------
const PROW_CSS = '<style>.prow,.prow-h{display:grid;grid-template-columns:minmax(0,1fr) 76px 76px 44px;gap:8px;align-items:center}.prow-h{margin-bottom:6px;letter-spacing:.08em;text-transform:uppercase}.prow-n{display:none;margin-bottom:6px;letter-spacing:.08em;text-transform:uppercase}@media (max-width:560px){.prow-n{display:block}.prow{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 44px}.prow [data-pf=name]{grid-column:1/-1}.prow-h{display:none}#ns-papers{gap:16px!important}}</style>';
function paperRow(p, locked) {
  return `<div class="prow" data-id="${esc(p?.id || '')}">
    <input data-pf="name" maxlength="60" value="${esc(p?.name || '')}" placeholder="Paper name, e.g. Paper 1 Listening" aria-label="Paper name">
    <input data-pf="max" inputmode="numeric" maxlength="3" value="${esc(p?.max ?? '')}" placeholder="Marks" aria-label="Total marks">
    <input data-pf="mins" inputmode="numeric" maxlength="3" value="${esc(p?.mins ?? '')}" placeholder="Minutes" aria-label="Minutes">
    ${locked ? '<span class="xs mut" style="text-align:center" title="You\'ve logged this paper, so it can be renamed but not removed">logged</span>' : '<button type="button" class="x" data-rm aria-label="Remove this paper">×</button>'}
  </div>`;
}
const loggedPaper = (sid, pid) => [...S.papers.values()].some(lp => lp.subjectId === sid && lp.paperId === pid);
function subjectDialog(sub, ctx) {
  const topics = sub ? sub.groups.flatMap(g => g.topics) : [];
  const rows = sub ? sub.papers.map(p => paperRow(p, loggedPaper(sub.id, p.id))).join('') : paperRow(null);
  openDlg(`<div class="dlg"><header><h2>${sub ? 'Edit ' + esc(sub.name) : 'Add your own subject'}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
    <div class="body form">
      <label class="f">Subject name<input id="ns-name" autofocus maxlength="60" value="${esc(sub?.name || '')}" placeholder="e.g. Spanish" autocomplete="off"></label>
      <div class="two"><label class="f">Exam board (optional)<input id="ns-board" maxlength="30" value="${esc(sub?.board || '')}" placeholder="e.g. AQA"></label>
        <label class="f">Spec code (optional)<input id="ns-code" maxlength="20" value="${esc(sub?.code || '')}" placeholder="e.g. 8698"></label></div>
      ${PROW_CSS}<div><div class="xs mut prow-h"><span>Papers</span><span>Marks</span><span>Minutes</span><span></span></div><div class="xs mut prow-n">Papers</div>
        <div id="ns-papers" style="display:grid;gap:8px">${rows}</div>
        <div class="chips" style="margin-top:10px"><button type="button" class="btn small ghost" id="ns-addp">+ Add a paper</button></div>
        <p class="xs mut" style="margin-top:6px">Marks and minutes are optional.</p></div>
      <label class="f">Topics – one per line (optional)<textarea id="ns-topics" placeholder="Identity and culture&#10;Local area, holiday and travel">${esc(topics.join('\n'))}</textarea></label>
      <p class="xs mut" style="margin-top:-6px">You tag each question with a topic, so your weakest ones can be ranked. You can add more later.</p>
    </div>
    <footer><button type="button" class="btn ghost" data-act="close">Cancel</button><button type="button" class="btn pri" id="ns-save">${sub ? 'Save changes' : 'Add subject'}</button></footer></div>`);
  const list = $('#ns-papers');
  list.addEventListener('click', e => { const rm = e.target.closest('[data-rm]'); if (rm) rm.closest('.prow').remove(); });
  $('#ns-addp').onclick = () => { if (list.children.length >= 12) return toast('Up to 12 papers'); list.insertAdjacentHTML('beforeend', paperRow(null)); list.lastElementChild.querySelector('input').focus(); };
  $('#ns-save').onclick = () => saveSubject(sub, ctx);
}
async function saveSubject(sub, ctx) {
  const name = $('#ns-name').value.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!name) { toast('Give the subject a name'); $('#ns-name').focus(); return; }
  if (allSubjects().some(x => x.id !== sub?.id && x.name.toLowerCase() === name.toLowerCase())) { toast('You already have a subject called ' + name); return; }
  const int = (v, hi) => { const n = parseInt(String(v).trim(), 10); return n > 0 && n <= hi ? n : null; };
  let papers = $$('#ns-papers .prow').map(r => ({ id: r.dataset.id || null, name: $('[data-pf=name]', r).value.trim().replace(/\s+/g, ' ').slice(0, 60), max: int($('[data-pf=max]', r).value, 999), mins: int($('[data-pf=mins]', r).value, 600) }))
    .filter(p => p.id || p.name || p.max != null || p.mins != null);
  papers.forEach((p, i) => { if (!p.name) p.name = 'Paper ' + (i + 1); });
  if (!papers.length) papers = [{ id: null, name: 'Paper 1', max: null, mins: null }];
  const used = new Set(sub ? sub.papers.map(p => p.id) : []); let n = 0;
  papers.forEach(p => { if (!p.id) { do { p.id = 'p' + (++n); } while (used.has(p.id)); used.add(p.id); } });
  const topics = [...new Set($('#ns-topics').value.split('\n').map(t => t.trim().slice(0, 80)).filter(Boolean))].slice(0, 300);
  const rec = { id: sub?.id || 'c_' + newId(), name, board: $('#ns-board').value.trim().slice(0, 30), code: $('#ns-code').value.trim().slice(0, 20), tier: '', papers, groups: topics.length ? [{ name: 'Topics', topics }] : [] };
  const ok = await saveProfile(p => { const i = p.custom.findIndex(x => x.id === rec.id); if (i >= 0) p.custom[i] = rec; else p.custom.push(rec); p.hidden = p.hidden.filter(x => x !== rec.id); });
  if (!ok) return;
  closeDlg(); toast(sub ? 'Saved' : name + ' added');
  if (ctx === 'ed' && S.draft) {
    const d = S.draft; d.subjectId = rec.id; d.paperId = ''; d.questions = []; d.bounds = {}; persistDraft();
    if (rec.papers.length === 1) return acts.dpaper({ dataset: { p: rec.papers[0].id } });
  }
  render();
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
      <p class="lede">${lostTopics.length ? 'Most marks lost on ' + lostTopics.map(x => `<b>${esc(x.t)}</b> (−${r1(x.l)})`).join(', ') + '.' : p.quick ? 'Logged as a total score only.' : p.wrongOnly && sc.max && sc.got < sc.max ? 'Logged as a total – add the questions you lost marks on to see which topics to fix.' : sc.max && sc.got >= sc.max ? 'Full marks – nothing to fix.' : 'No marks lost – nice.'}</p>
      <div class="chips" style="margin-top:16px"><a class="btn pri" href="#edit-${esc(p.id)}">${ICON_PEN}Edit paper</a>${S.assets ? `<button type="button" class="btn" data-act="pfilePick" data-p="${esc(p.id)}">${ICON_CLIP}${p.files?.length ? 'Add another file' : 'Upload the PDF'}</button>` : ''}<button class="btn" data-act="delPaper" data-p="${esc(p.id)}">Delete</button></div></div>
    <div class="figs"><div class="fig"><b class="num">${sc.got}/${sc.max}</b><span>marks</span></div><div class="fig"><b>${sc.pct ?? '–'}%</b><span>score</span></div>
      <div class="fig" style="display:flex;gap:12px;align-items:center">${gradeHtml(sc.grade, 'lg')}<span>${sc.grade ? 'grade' : 'add boundaries to see a grade'}</span></div>
      <div class="fig"><b>${sc.next ? sc.next.need : '–'}</b><span>${sc.next ? 'marks to a ' + esc(sc.next.grade) : sc.grade ? 'top grade reached' : 'marks to next grade'}</span></div></div>
  </div></section>
  ${p.files?.length || paperUp.get(p.id) ? `<section class="section"><div class="wrap"><div class="wplist" id="wpdrop" data-p="${esc(p.id)}"><span class="wph">${ICON_CLIP}The paper</span>${wpChips(p.files || [], !!S.assets, p.id)}${paperUp.get(p.id) ? `<span class="wpf busy" role="status">Uploading ${paperUp.get(p.id) === 1 ? 'a file' : paperUp.get(p.id) + ' files'}…</span>` : ''}</div></div></section>` : ''}
  ${rows.length ? `<section class="section"><div class="wrap">
    ${Object.keys(acc).length ? `<div class="sechead"><h2>Why you lost marks</h2></div>${tallBar(acc)}${detailHtml(detailTotals(rows))}<div style="height:28px"></div>` : ''}
    <div class="sechead"><h2>${p.wrongOnly ? 'Questions you lost marks on' : 'Question by question'}</h2><p class="mut">Tap a question to change it.</p></div>
    <table class="stack qedit"><thead><tr><th>Question</th><th>Topic</th><th class="r">Marks</th><th>Why marks were lost</th><th>Redo</th><th><span class="vh">Change</span></th></tr></thead><tbody>
    ${(p.questions || []).map(q => { const lost = num(q.max) != null && num(q.got) != null ? num(q.max) - num(q.got) : 0;
      return `<tr class="click" data-act="editQ" data-p="${esc(p.id)}" data-q="${esc(q.id)}" tabindex="0" aria-label="Change question ${esc(q.q)}"><td><b>${esc(q.q)}</b></td><td>${esc(q.topic || '–')}${q.note ? `<div class="xs mut">${esc(q.note)}</div>` : ''}${q.photos?.length ? `<div class="photos" style="margin-top:6px">${q.photos.map(ph => `<img src="/_blob/${encodeURIComponent(ph.id)}" alt="${ph.kind === 'answer' ? 'Your answer' : 'The question'}" data-act="viewImg" loading="lazy" style="width:56px;height:56px">`).join('')}</div>` : ''}</td>
      <td class="r num">${q.got ?? '–'}/${q.max ?? '–'}${lost > 0 ? ` <span class="down">−${r1(lost)}</span>` : ''}</td>
      <td>${(q.why || []).map(w => `<span class="tag red">${esc(reasonLabel(w))}</span>`).join('')}</td>
      <td>${q.redo ? (q.done ? 'Redone ✓' : 'To redo') : ''}</td><td class="r"><span class="pen">${ICON_PEN}</span></td></tr>`; }).join('')}
    </tbody></table></div></section>` : ''}
  ${p.notes ? `<section class="section"><div class="wrap"><h2>Notes</h2><p style="margin-top:8px;white-space:pre-wrap">${esc(p.notes)}</p></div></section>` : ''}`;
}

// ---------- papers list ----------
function vPapers() {
  const f = F(), list = papersF(f).reverse();
  const matching = p => (p.questions || []).filter(q => qOk(q, f)).length;
  return `<section class="band"><div class="wrap"><h1>Your papers</h1><p class="lede">${plural(S.papers.size, 'paper')} logged${S.papers.size ? ', newest first. Open one to see it question by question or edit it.' : '.'}</p>${S.papers.size ? fbar() : ''}</div></section>
  <section class="section"><div class="wrap">
  ${list.length ? `<table class="stack"><thead><tr><th>Sat</th><th>Subject</th><th>Paper</th><th>Series</th><th class="r">Score</th><th class="r">Grade</th></tr></thead><tbody>
    ${list.map(p => { const sc = score(p); return `<tr class="click" data-act="openPaper" data-p="${esc(p.id)}" tabindex="0"><td class="num">${esc(fmtDay(p.date))}</td><td>${dot(p.subjectId)} ${esc(subj(p.subjectId)?.name || '?')}</td><td><a href="#paper-${esc(p.id)}">${esc(shortPaper(p))}</a>${qLevel(f) ? `<div class="sm mut">${plural(matching(p), 'matching question')}</div>` : ''}</td><td>${esc(seriesLabel(p))}</td><td class="r num">${sc.got}/${sc.max} · <b>${sc.pct ?? '–'}%</b></td><td class="r">${sc.grade ? gradeHtml(sc.grade, 'sm') : '<span class="mut">–</span>'}</td></tr>`; }).join('')}
  </tbody></table>` : S.papers.size ? fNone('papers') : `<div class="empty"><p>No papers here yet.</p><a class="btn pri" href="#log">Log a paper</a></div>`}
  </div></section>`;
}

// ---------- topics ----------
function vTopics() {
  const f = F(), sort = S.ui.topicSort;
  let list = topicStats(f);
  list = sort === 'pct' ? list.sort((a, b) => a.pct - b.pct || b.lost - a.lost) : list.sort((a, b) => b.lost - a.lost || a.pct - b.pct);
  const s = f.s !== 'all' ? subj(f.s) : null;
  const tested = new Set(topicStats(f.s).map(o => o.topic));
  const untested = s ? specTopics(s).filter(t => !tested.has(t)) : [];
  const bySub = subjects().map(x => ({ s: x, acc: reasonTotals(Object.assign({}, f, { s: x.id })) })).filter(x => Object.keys(x.acc).length);
  const qs = qLevel(f) ? qrows(f).sort((a, b) => (b.p.date || '').localeCompare(a.p.date || '') || (b.p.createdAt || 0) - (a.p.createdAt || 0)) : [];
  const accF = reasonTotals(f);
  return `<section class="band"><div class="wrap"><h1>${s ? esc(s.name) + ' topics' : 'Topics'}</h1><p class="lede">Every topic you've been tested on, ${sort === 'pct' ? 'lowest score first' : 'most marks lost first'}. Trend compares your earlier and more recent questions on the topic.</p>${S.papers.size ? fbar() : ''}</div></section>
  <section class="section"><div class="wrap">
    <div class="chips"><button class="chip" data-act="ui" data-k="topicSort" data-v="lost" aria-pressed="${sort === 'lost'}">Most marks lost</button><button class="chip" data-act="ui" data-k="topicSort" data-v="pct" aria-pressed="${sort === 'pct'}">Lowest score</button></div>
    <div style="height:16px"></div>
    ${list.length ? `<table class="stack"><thead><tr><th>Topic</th>${f.s === 'all' ? '<th>Subject</th>' : ''}<th style="min-width:140px">Scored</th><th class="r">Lost</th><th class="r">Questions</th><th>Main reason</th><th>Trend</th><th></th></tr></thead><tbody>
      ${list.map(o => `<tr><td><b>${esc(o.topic)}</b></td>${f.s === 'all' ? `<td>${dot(o.subjectId)} ${esc(subj(o.subjectId)?.name || '')}</td>` : ''}<td><div class="num sm">${r1(o.got)}/${r1(o.max)} · ${o.pct}%</div>${segBar(o.got, o.max)}</td><td class="r num ${o.lost > 0 ? 'down' : ''}">${o.lost > 0 ? '−' + o.lost : '0'}</td><td class="r num">${o.n}</td><td>${o.mainReason ? esc(o.mainReason.label) : ''}</td><td>${o.trend != null ? `<span class="${o.trend >= 0 ? 'up' : 'down'}">${o.trend >= 0 ? '↑ +' : '↓ '}${o.trend} pts</span>` : '<span class="mut xs">needs 2+</span>'}</td><td>${S.sample && o.lost > 0 ? `<button class="btn small ghost" data-act="practise" data-k="${esc(o.key)}">Practise</button>` : ''}</td></tr>`).join('')}
    </tbody></table>` : fOn(f) && qrows('all').length ? fNone('questions') : `<div class="empty"><p>No question-level marks${s ? ' for ' + esc(s.name) : ''} yet.</p><a class="btn pri" href="#log">Log a paper</a></div>`}
  </div></section>
  ${qs.length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>The questions</h2><p class="mut">${plural(qs.length, 'question')} ${esc(fDesc(f))}, newest first. Open one to see the whole paper.</p></div>
    <table class="stack"><thead><tr><th>Sat</th><th>Paper</th><th>Question</th><th>Topic</th><th class="r">Marks</th><th>Why</th></tr></thead><tbody>
    ${qs.slice(0, 150).map(r => `<tr class="click" data-act="openPaper" data-p="${esc(r.p.id)}" tabindex="0"><td class="num">${esc(fmtDay(r.p.date))}</td><td>${dot(r.p.subjectId)} <a href="#paper-${esc(r.p.id)}">${esc(shortPaper(r.p))}</a> <span class="mut sm">${esc(seriesLabel(r.p))}</span></td><td class="num">Q${esc(r.q.q)}</td><td>${esc(qTopic(r.q))}</td><td class="r num">${r1(r.got)}/${r1(r.max)}${r.lost > 0 ? ` <span class="down">−${r1(r.lost)}</span>` : ''}</td><td>${(r.q.why || []).map(w => `<span class="tag red">${esc(reasonLabel(w))}</span>`).join('') || '<span class="mut">–</span>'}</td></tr>`).join('')}
    </tbody></table></div></section>` : ''}
  ${s && specTopics(s).length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Course coverage</h2><p class="mut">You've been tested on ${specTopics(s).length - untested.length} of ${specTopics(s).length} ${esc(s.name)} spec topics.</p></div>
    <div class="seg" style="height:12px;max-width:520px"><i class="g" style="width:${(1 - untested.length / specTopics(s).length) * 100}%"></i><i style="flex:1;background:var(--line);border-radius:4px"></i></div>
    ${untested.length ? `<details style="margin-top:14px"><summary><b>Not tested yet (${untested.length})</b> – topics no logged paper has covered</summary><div style="margin-top:10px">${untested.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div></details>` : ''}</div></section>` : ''}
  ${f.s !== 'all' && Object.keys(accF).length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Why you lose marks in ${esc(s?.name || '')}</h2></div><p class="insight">${esc(reasonInsight(accF, ' in ' + (s?.name || '')))}</p>${tallBar(accF)}</div></section>` : ''}
  ${f.s === 'all' && bySub.length ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Why you lose marks, by subject</h2></div>${bySub.map(x => `<div style="margin-bottom:22px"><h3 style="margin-bottom:8px">${dot(x.s.id)} ${esc(x.s.name)}</h3>${tallBar(x.acc)}</div>`).join('')}</div></section>` : ''}`;
}

// ---------- redo ----------
function vRedo() {
  const f = F(), done = S.ui.redoDone;
  const all = redoItems(f);
  const list = all.filter(x => !!x.q.done === done);
  const nOpen = all.filter(x => !x.q.done).length, nDone = all.length - nOpen;
  return `<section class="band"><div class="wrap"><h1>Redo list</h1><p class="lede">Questions you flagged to try again. Redo them without the mark scheme, then mark them off. Tick “Add to my redo list” on any question while logging; it's ticked for you when you didn't know the content or didn't attempt it.</p>${S.papers.size ? fbar() : ''}</div></section>
  <section class="section"><div class="wrap">
    <div class="chips"><button class="chip" data-act="ui" data-k="redoDone" data-v="0" aria-pressed="${!done}">To redo (${nOpen})</button><button class="chip" data-act="ui" data-k="redoDone" data-v="1" aria-pressed="${done}">Done (${nDone})</button></div>
    <div style="display:grid;gap:14px;margin-top:16px">
    ${list.length ? list.map(({ p, q }) => { const s = subj(p.subjectId); const lost = num(q.max) != null && num(q.got) != null ? num(q.max) - num(q.got) : null;
      return `<div class="redo" data-p="${esc(p.id)}" data-q="${esc(q.id)}"><div class="h">${dot(p.subjectId)}<b>${esc(s?.name || '')} · Q${esc(q.q)}</b><span class="mut sm">${esc(shortPaper(p))} · ${esc(seriesLabel(p))}</span></div>
        <div>${esc(q.topic || 'Untagged')} · <span class="num">${q.got ?? '–'}/${q.max ?? '–'}</span>${lost > 0 ? ` <span class="down">−${r1(lost)}</span>` : ''}${q.tries ? ` · <span class="mut sm">tried ${plural(q.tries, 'more time', 'more times')}</span>` : ''}</div>
        ${(q.why || []).length ? `<div>${q.why.map(w => `<span class="tag red">${esc(reasonLabel(w))}</span>`).join('')}</div>` : ''}
        ${q.note ? `<p class="sm">${esc(q.note)}</p>` : ''}
        ${photosHtml(Object.assign({ photos: [] }, q), 'redo')}
        <div class="chips">${done ? `<button class="btn small ghost" data-act="redoBack">Move back to redo</button>` : `<button class="btn small pri" data-act="redoDone">Got it right now</button><button class="btn small ghost" data-act="redoStuck">Still stuck</button>`}<a class="btn small ghost" href="#paper-${esc(p.id)}">Open paper</a></div>
        <div class="aiq"></div></div>`; }).join('') : !all.length && fOn(f) && redoItems().length ? fNone('flagged questions') : `<div class="empty"><p>${done ? 'Nothing marked as redone yet.' : all.length ? 'All clear – nothing left to redo here.' : 'No questions flagged yet. Tick “Add to my redo list” when logging a paper.'}</p></div>`}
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
  const f = F(), subs = subjects().map(s => ({ s, sm: progressSummary(s.id) })).filter(x => x.sm.n);
  return `<section class="band"><div class="wrap"><h1>Progress over time</h1><p class="lede">${f.topic ? `Your score on ${esc(afterBar(f.topic))} in every paper that tested it, in the order you sat them.` : 'Your score on every paper, by subject, in the order you sat them.'} Hover or tap a point for the paper and grade.</p>${S.papers.size ? fbar() : ''}</div></section>
  <section class="section"><div class="wrap">
  ${subs.length ? `<div class="mult">${subs.map(({ s, sm }) => `<div class="chartbox"><div class="row">${dot(s.id)}<h3 style="flex:1">${esc(s.name)}</h3><span class="sm mut">${plural(sm.n, 'paper')} · last 3 avg <b style="color:var(--ink)">${sm.avg}%</b></span></div><svg data-chart="${esc(s.id)}" role="img" aria-label="${esc(s.name)} scores over time: ${sm.list.map(x => x.s.pct + '%').join(', ')}"></svg></div>`).join('')}</div>
  <details style="margin-top:22px"><summary><b>Show as a table</b></summary><table class="stack" style="margin-top:10px"><thead><tr><th>Subject</th><th>Sat</th><th>Paper</th><th class="r">Score</th><th class="r">Grade</th></tr></thead><tbody>
    ${subs.flatMap(({ s, sm }) => sm.list.map(({ p, s: sc }) => `<tr><td>${esc(s.name)}</td><td>${esc(fmtDay(p.date))}</td><td>${esc(shortPaper(p))} · ${esc(seriesLabel(p))}</td><td class="r num">${sc.pct}%</td><td class="r">${esc(sc.grade || '–')}</td></tr>`)).join('')}
  </tbody></table></details>` : S.papers.size && fOn(f) ? fNone('papers') : `<div class="empty"><p>Log a paper to start your progress charts.</p><a class="btn pri" href="#log">Log a paper</a></div>`}
  </div></section>`;
}
const chartRO = new ResizeObserver(entries => entries.forEach(e => drawChart(e.target)));
function drawCharts() { chartRO.disconnect(); $$('svg[data-chart]').forEach(svg => { chartRO.observe(svg); drawChart(svg); }); }
function drawChart(svg) {
  const sid = svg.dataset.chart, sm = progressSummary(sid);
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
function showTip(el, e) { tip.style.whiteSpace = 'pre-line'; tip.textContent = el.dataset.tip; tip.removeAttribute('aria-hidden'); tip.style.opacity = 1; moveTip(e); }
function moveTip(e) { const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, e.clientX - w / 2)) + 'px'; tip.style.top = Math.max(8, e.clientY - h - 14) + 'px'; }
let tipT;
const hideTip = () => { clearTimeout(tipT); tip.style.opacity = 0; tip.setAttribute('aria-hidden', 'true'); };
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
  for (const o of weakest('all').slice(0, 30)) lines.push(`- ${subj(o.subjectId)?.name} | ${o.topic}: lost ${o.lost} of ${r1(o.max)} (${o.pct}% scored) over ${o.n} questions; reasons: ${Object.entries(o.reasons).map(([k, v]) => (k === 'none' ? 'unspecified' : reasonShort(k)) + ' ' + r1(v)).join(', ')}${o.trend != null ? '; trend ' + (o.trend >= 0 ? '+' : '') + o.trend + ' pts' : ''}`);
  lines.push('\nWHY MARKS ARE LOST, BY SUBJECT:');
  for (const s of subjects()) { const a = reasonTotals(s.id); if (Object.keys(a).length) lines.push(`- ${s.name}: ` + Object.entries(a).map(([k, v]) => (k === 'none' ? 'unspecified' : reasonShort(k)) + ' ' + r1(v)).join(', ')); }
  const rd = redoItems().filter(x => !x.q.done);
  { const dt = Object.entries(detailTotals(qrows('all'))).sort((a, b) => b[1] - a[1]).slice(0, 8); if (dt.length) lines.push('\nMOST COMMON SPECIFIC MISTAKES: ' + dt.map(([k, v]) => DETAIL.get(k).label + ' ' + r1(v) + ' marks').join('; ') + '.'); }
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
    ${arr(p.priorities).length ? `<div><h3 style="margin-bottom:10px">Priorities</h3><div class="fix">${arr(p.priorities).map((x, i) => `<div class="fixrow"><span class="rk">${roman(i + 1)}</span><span class="t">${tx(x?.topic)} <span class="mut sm">${tx(x?.subject)}</span></span><div class="meta" style="color:var(--ink)">${tx(x?.why)}</div><ul class="sm" style="grid-column:2">${arr(x?.actions).map(a => `<li>${tx(a)}</li>`).join('')}</ul></div>`).join('')}</div></div>` : ''}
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
  return `<section class="band"><div class="wrap"><h1>Subjects</h1><p class="lede">Set target grades, add your own topics and hide subjects you don't take. Taking something that isn't listed? Add it as your own subject.</p>
    <div class="chips" style="margin-top:16px"><button type="button" class="btn pri" data-act="newSubj">Add your own subject</button></div></div></section>
  <section class="section"><div class="wrap"><div class="cards">${allSubjects().map(s => { const hid = S.profile.hidden.includes(s.id); const ex = extraTopics(s.id);
    return `<div class="card" style="cursor:default" data-s="${esc(s.id)}"><div class="row">${emblem(s.id)}<h3>${esc(s.name)}</h3>${hid ? '<span class="tag">Hidden</span>' : ''}</div>
      <span class="sm mut">${esc(subjCode(s))}</span>
      <ul class="sm" style="margin:0;padding-left:18px">${s.papers.map(p => `<li>${esc(p.name)}${p.max ? ` – ${p.max} marks` : ''}${p.mins ? `, ${p.mins} min` : ''}</li>`).join('')}</ul>
      <label class="f">Target grade<select data-target="${esc(s.id)}"><option value="">Not set</option>${GRADES.map(g => `<option ${S.profile.targets[s.id] === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <span class="sm">${specTopics(s).length} spec topics${ex.length ? ` + ${ex.length} of your own` : ''}</span>
      <div style="display:flex;gap:8px"><input placeholder="Add a topic" data-newtopic="${esc(s.id)}" aria-label="New topic for ${esc(s.name)}"><button class="btn small ghost" data-act="addTopic" data-s="${esc(s.id)}">Add</button></div>
      <div class="chips"><button class="btn small ghost" data-act="toggleHide" data-s="${esc(s.id)}">${hid ? 'Show' : 'Hide'}</button>${s.id.startsWith('c_') ? `<button class="btn small ghost" data-act="editSubj" data-s="${esc(s.id)}">Edit</button><button class="btn small ghost red" data-act="delSubj" data-s="${esc(s.id)}">Delete</button>` : ''}</div></div>`; }).join('')}
    <div class="card" style="cursor:default;align-content:start"><div class="row"><h3>Your own subject</h3></div><span class="sm mut">Any GCSE that isn't listed: History, Geography, a language, RE, Art… Give it its papers and topics, then log papers for it like any other.</span><div class="chips"><button type="button" class="btn small pri" data-act="newSubj">Add a subject</button></div></div></div></div></section>
  ${myReasons().some(r => !r.off) ? `<section class="section"><div class="wrap"><div class="sechead"><h2>Your own reasons for losing marks</h2><p class="mut">Rename them or choose where they're offered. Add more while logging with “+ Your own” under any question.</p></div>
    <div class="ownwhy">${myReasons().filter(r => !r.off).map(r => `<div class="owr"><input value="${esc(r.label)}" maxlength="40" data-rlabel="${esc(r.id)}" aria-label="Name of your reason ${esc(r.label)}"><select data-rscope="${esc(r.id)}" aria-label="Where “${esc(r.label)}” is offered"><option value="">Every subject</option>${allSubjects().map(x => `<option value="${esc(x.id)}" ${r.sid === x.id ? 'selected' : ''}>${esc(x.name)} only</option>`).join('')}</select><button type="button" class="x" data-act="rmWhy" data-id="${esc(r.id)}" aria-label="Remove ${esc(r.label)}">×</button></div>`).join('')}</div></div></section>` : ''}
  ${SELF ? '<section class="section"><div class="wrap narrow" id="aiset"></div></section>' : ''}
  ${SELF ? `<section class="section"><div class="wrap"><h2>Use it on all your devices</h2><p class="mut" style="margin:8px 0 16px;max-width:70ch">Every device shows the same papers when you sign in with the same username.</p>
    <div class="days">
      <div><b>Android tablet or phone</b><ol class="sm" style="margin-top:8px"><li>Open this tracker's address in Chrome and sign in.</li><li>Tap ⋮, then <b>Add to home screen</b>.</li></ol></div>
      <div><b>Linux, Windows or Mac</b><ol class="sm" style="margin-top:8px"><li>Open the address in Chrome or Edge and sign in.</li><li>⋮, then Cast, save and share, then <b>Install page as app</b>.</li></ol></div>
      <div><b>iPhone or iPad</b><ol class="sm" style="margin-top:8px"><li>Open the address in Safari and sign in.</li><li>Tap Share, then <b>Add to Home Screen</b>.</li></ol></div>
    </div></div></section>
` : `  <section class="section"><div class="wrap"><h2>Use it on all your devices</h2><p class="mut" style="margin:8px 0 16px;max-width:70ch">Every device shows the same papers, as long as you're signed in to the same Claude account.</p>
    <div class="days">
      <div><b>Android tablet or phone</b><ol class="sm" style="margin-top:8px"><li>Open this page's link in Chrome, signed in to claude.ai.</li><li>Tap ⋮, then <b>Add to home screen</b>, then <b>Install</b> or <b>Add</b>.</li><li>Open it from the new home-screen icon.</li></ol><p class="xs mut" style="margin-top:6px">Samsung Internet: ≡, then Add page to, then Home screen.</p><p class="sm" style="margin-top:8px">Prefer an app from the app drawer? <a href="https://github.com/ata-crtl/my-first-game-/raw/claude/cool-wozniak-czpbi9/gcse-tracker/android/gcse-paper-tracker.apk">Download the Android app (APK)</a>. It opens this tracker in Chrome, so it syncs too.</p></div>
      <div><b>Linux, Windows or Mac</b><ol class="sm" style="margin-top:8px"><li>Open this page in the Claude desktop app.</li><li>Click <b>Install as app</b> at the top.</li><li>Ctrl+N logs a paper; Ctrl+1 to 7 switch tabs (⌘ on a Mac).</li></ol><p class="xs mut" style="margin-top:6px">No desktop app? In Chrome: ⋮, then Cast, save and share, then Create shortcut, and tick Open as window.</p></div>
      <div><b>iPhone or iPad</b><ol class="sm" style="margin-top:8px"><li>Open the link in Safari, signed in.</li><li>Tap Share, then <b>Add to Home Screen</b>.</li></ol></div>
    </div></div></section>
`}
  <section class="section"><div class="wrap narrow"><h2>Backup</h2><p style="margin:8px 0 14px">${S.mode === 'cloud' ? (SELF ? 'Your papers sync to your account on this tracker and are private to you.' : 'Your papers sync to your Claude account and are private to you.') : 'Your papers are saved in this browser only.'} Copy a backup now and then, and keep it somewhere safe. Photos stay in the tracker and aren't in the backup.</p>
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
  gotoTopics: a => { setFilter('s', a.dataset.s, true); location.hash = 'topics'; },
  fclear: a => setFilter(a.dataset.k, a.dataset.k === 's' ? 'all' : ''),
  fclearall: () => { S.ui.f = Object.assign({}, BLANK_F); saveUi(); render(); },
  ui: a => { const k = a.dataset.k; let v = a.dataset.v; if (k === 'redoDone') v = v === '1'; if (k === 'planIdx') v = +v; S.ui[k] = v; saveUi(); render(); },
  openPaper: a => location.hash = 'paper-' + a.dataset.p,
  practise: a => practise(a.dataset.k),
  dsubj: async a => { const d = S.draft; if (d.subjectId === a.dataset.s) return; if (draftHasContent(d) && !(await ask('Change subject?', 'This clears the questions you have entered for this paper.', 'Change'))) return; d.subjectId = a.dataset.s; d.paperId = ''; d.questions = []; d.bounds = {}; persistDraft(); render(); },
  dpaper: a => { const d = S.draft; d.paperId = a.dataset.p; const pd = subj(d.subjectId)?.papers.find(p => p.id === d.paperId);
    if (!d.questions.some(q => q.topic || num(q.got) != null || num(q.max) != null)) { if (pd?.qs && !d.wrongOnly) applyTemplate(pd); else { d.questions = []; d.questions = [newQ(labelPlan().next)]; } }
    fillBounds(); persistDraft(); render(); },
  template: async () => { const pd = paperDef(S.draft); if (!pd?.qs) return; if (draftHasContent(S.draft) && !(await ask('Use the standard layout?', 'This replaces the questions you have entered.', 'Replace'))) return; applyTemplate(pd); persistDraft(); render(); },
  addQ: () => { const q = addQuestions(1); $(`.qrow[data-q="${q.id}"] .topic`)?.focus(); },
  addPart: () => { const q = addQuestions(1, true); $(`.qrow[data-q="${q.id}"] .topic`)?.focus(); },
  addPartTo: a => addPartTo(a.dataset.q),
  add5: () => addQuestions(5),
  lmode: a => {
    const d = S.draft, m = a.dataset.m; if (!d) return;
    d.quick = m === 'total'; d.wrongOnly = m === 'wrong';
    if ((d.quick || d.wrongOnly) && !d.outOf) d.outOf = paperDef(d)?.max || '';
    if (!d.quick && !d.questions.length) { const pd = paperDef(d); if (pd?.qs && m === 'all') applyTemplate(pd); else d.questions = [newQ(labelPlan().next)]; }
    S.ui.logMode = m; saveUi(); persistDraft(); render();
  },
  addMany: () => {
    const n = Math.min(80, Math.max(0, parseInt($('#nq')?.value, 10) || 0));
    if (!n) { toast('Type how many questions to add'); $('#nq')?.focus(); return; }
    const d = S.draft, only = d.questions.length === 1 ? d.questions[0] : null;
    if (only && !only.topic && num(only.got) == null && num(only.max) == null) { d.questions = []; $('#qlist').innerHTML = ''; }
    addQuestions(n); $('#nq').value = ''; toast(`Added ${plural(n, 'question')}`);
  },
  explainQ: a => { const [row, q] = rowQ(a); if (q) explainQ(q, row); },
  pick: a => { const [, q] = rowQ(a); if (q) openPicker(q.id); },
  more: a => { const row = a.closest('.qrow'); const ex = row.querySelector('.extra'); ex.hidden = !ex.hidden; a.setAttribute('aria-expanded', !ex.hidden); },
  why: a => { const [row, q] = rowQ(a); if (!q) return; const r = a.dataset.r; const on = !q.why.includes(r);
    q.why = on ? [...q.why, r] : q.why.filter(x => x !== r); a.setAttribute('aria-pressed', on);
    if (on && ['knowledge', 'blank'].includes(reasonParent(r)) && !q.redoTouched) { q.redo = true; const c = row.querySelector('[data-f=redo]'); if (c) c.checked = true; }
    persistDraft(); },
  addWhy: a => {
    const f = document.createElement('span'); f.className = 'whyform';
    const sn = subj(S.draft?.subjectId)?.name;
    f.innerHTML = `<input maxlength="40" placeholder="e.g. Forgot to convert units" aria-label="Your own reason for losing marks" data-newwhy><span class="whyopts">${sn ? `<label class="check"><input type="checkbox" data-whyall> Every subject, not just ${esc(sn)}</label>` : ''}<button type="button" class="btn small" data-act="saveWhy">Add</button><button type="button" class="link" data-act="cancelWhy">Cancel</button></span>`;
    a.replaceWith(f); f.querySelector('input').focus();
  },
  cancelWhy: a => { const [row, q] = rowQ(a); if (!q) return; row.querySelector('.whychips').innerHTML = whyChips(q); row.querySelector('[data-act=addWhy]')?.focus(); },
  saveWhy: async a => {
    const [row, q] = rowQ(a); if (!q) return;
    const f = a.closest('.whyform'), inp = f.querySelector('[data-newwhy]');
    const label = inp.value.replace(/\s+/g, ' ').trim().slice(0, 40), low = label.toLowerCase();
    if (!label) { inp.focus(); return toast('Type your reason first'); }
    const sid = f.querySelector('[data-whyall]')?.checked ? '' : (S.draft?.subjectId || '');
    const builtIn = [...REASONS, ...detailReasons(S.draft?.subjectId)].find(R => R.label.toLowerCase() === low);
    let id = builtIn?.id;
    if (!id) {
      const same = myReasons().find(r => r.label.toLowerCase() === low);
      if (!same && myReasons().filter(r => !r.off).length >= 40) return toast('You can have up to 40 of your own reasons – remove some in Subjects');
      const ok = await saveProfile(p => {
        const ex = p.reasons.find(r => r.label.toLowerCase() === low);
        if (ex) { ex.off = false; if (ex.sid && ex.sid !== sid) ex.sid = ''; }
        else { let nid; do nid = 'own_' + Math.random().toString(36).slice(2, 9); while (p.reasons.some(r => r.id === nid)); p.reasons.push({ id: nid, label, sid }); }
      });
      if (!ok) return;
      id = myReasons().find(r => r.label.toLowerCase() === low)?.id;
    }
    if (!id) return;
    if (!q.why.includes(id)) q.why = [...q.why, id];
    persistDraft(); row.querySelector('.whychips').innerHTML = whyChips(q); refreshWhy();
    row.querySelector(`[data-act=why][data-r="${CSS.escape(id)}"]`)?.focus();
    toast(builtIn ? `“${builtIn.label}” is already there – ticked it` : `Added “${label}” – it's offered on every question${sid ? ' in ' + (subj(sid)?.name || 'this subject') : ''} now`);
  },
  rmWhy: async a => {
    const r = customR(a.dataset.id); if (!r) return;
    let n = 0; for (const p of S.papers.values()) for (const q of p.questions || []) if ((q.why || []).includes(r.id)) n++;
    if (!(await ask(`Remove “${r.label}”?`, n ? `It's ticked on ${plural(n, 'question')}. They keep it, and it stays in your charts; it just won't be offered when you log.` : "It won't be offered when you log any more.", 'Remove'))) return;
    if (await saveProfile(p => { const x = p.reasons.find(y => y.id === r.id); if (!x) return; if (n) x.off = true; else p.reasons = p.reasons.filter(y => y.id !== r.id); })) { toast('Reason removed'); render(); }
  },
  delQ: a => { const [row, q] = rowQ(a); if (!q) return; const d = S.draft; const i = d.questions.indexOf(q); d.questions.splice(i, 1); row.remove(); persistDraft(); syncTotals(); refreshAddButtons();
    toast(`Question ${q.q} deleted`, () => { d.questions.splice(i, 0, q); if (S.draft === d) { render(); } }); },
  rmFile: a => {
    const d = S.draft, id = a.dataset.id; if (!d) return;
    d.files = (d.files || []).filter(f => f.id !== id);
    if (d.newAssets.includes(id)) { S.assets?.delete(id).catch(() => {}); d.newAssets = d.newAssets.filter(x => x !== id); }
    persistDraft(); refreshWp();
  },
  rmPhoto: a => { const [row, q] = rowQ(a); if (!q) return; q.photos = q.photos.filter(p => p.id !== a.dataset.id); row.querySelector('.extra').innerHTML = extraHtml(q); persistDraft(); },
  viewImg: a => openDlg(`<div class="dlg imgview"><header><h2>${esc(a.alt)}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="body"><img src="${esc(a.getAttribute('src'))}" alt="${esc(a.alt)}"></div></div>`),
  tagPhoto: a => { const [row, q] = rowQ(a); if (q) tagFromPhoto(q, row.querySelector('.aiq')); },
  findBounds: () => findBounds(),
  editQ: a => { S.editFocus = a.dataset.q; location.hash = 'edit-' + a.dataset.p; },
  // The file box lives outside #view: if a sync redraws the page while you pick a file, the upload still goes ahead.
  pfilePick: a => {
    const pid = a.dataset.p; document.getElementById('pfile')?.remove();
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/pdf,image/*', multiple: true, hidden: true, id: 'pfile' });
    inp.addEventListener('change', () => { attachToPaper(pid, inp.files); setTimeout(() => inp.remove(), 0); });
    document.body.append(inp); inp.click();
  },
  rmPFile: async a => {
    const p = S.papers.get(a.dataset.p), id = a.dataset.id, f = (p?.files || []).find(x => x.id === id); if (!f) return;
    if (!(await ask('Remove this file?', `${f.name} will be removed from this paper.`, 'Remove'))) return;
    const cur = S.papers.get(p.id); if (!cur) return;
    const np = clone(cur); np.files = (np.files || []).filter(x => x.id !== id);
    try { await Store.putPaper(np); S.assets?.delete(id).catch(() => {}); toast('File removed'); } catch (e) { saveErr(e); }
    if (S.route === 'paper') render();
  },
  save: async a => {
    const d = S.draft; if (!d) return;
    if (!d.subjectId) return toast('Pick a subject first');
    if (!d.paperId) return toast('Pick which paper');
    const p = cleanPaper(d);
    if (!p.quick && !p.questions.length && !(p.wrongOnly && p.total != null)) return toast(p.wrongOnly ? 'Add a question you lost marks on, or type your total' : 'Add at least one question, or choose “Just the total”');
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
  plan: a => writePlan(a),
  addTopic: a => { const sid = a.dataset.s; const inp = $(`[data-newtopic="${sid}"]`); const t = inp.value.trim(); if (!t) return;
    saveProfile(p => { p.customTopics[sid] = [...new Set([...(p.customTopics[sid] || []), t])]; }).then(ok => { if (ok) { toast('Topic added'); render(); } }); },
  toggleHide: a => { const sid = a.dataset.s; saveProfile(p => { p.hidden = p.hidden.includes(sid) ? p.hidden.filter(x => x !== sid) : [...p.hidden, sid]; }).then(() => render()); },
  delSubj: async a => { const sid = a.dataset.s; if (!(await ask('Delete this subject?', 'Papers already logged for it stay in your list.'))) return; saveProfile(p => { p.custom = p.custom.filter(s => s.id !== sid); }).then(() => render()); },
  newSubj: async a => {
    if (a.dataset.ctx === 'ed' && S.draft && draftHasContent(S.draft) && !(await ask('Change subject?', 'Adding a subject switches this paper to it, which clears the questions you have entered.', 'Continue'))) return;
    subjectDialog(null, a.dataset.ctx);
  },
  editSubj: a => { const sub = S.profile.custom.find(x => x.id === a.dataset.s); if (sub) subjectDialog(sub); },
  copyBackup: async () => {
    const data = JSON.stringify({ app: 'gcse-paper-tracker', v: 1, at: new Date().toISOString(), profile: S.profile, papers: [...S.papers.values()], focus: Object.fromEntries(S.focus) });
    try { await navigator.clipboard.writeText(data); toast('Backup copied – paste it into a note or file'); }
    catch { openDlg(`<div class="dlg"><header><h2>Backup</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="body"><p class="sm" style="margin-bottom:8px">Select all of this text and copy it.</p><textarea readonly style="min-height:240px" id="bk"></textarea></div></div>`); $('#bk').value = data; $('#bk').select(); }
  },
  restore: async () => {
    let d; try { d = JSON.parse($('#restore').value); } catch { return toast("That doesn't look like a backup"); }
    const list = Array.isArray(d?.papers) ? d.papers.filter(p => p && typeof p.id === 'string' && /^[\w-]{1,60}$/.test(p.id) && typeof p.subjectId === 'string') : [];
    const pr = d?.profile && typeof d.profile === 'object' ? d.profile : {};
    const subs = (Array.isArray(pr.custom) ? pr.custom : []).map(cleanCustomSubject).filter(Boolean);
    const days = d?.focus && typeof d.focus === 'object' ? Object.entries(d.focus).filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v.sessions === 'object') : [];
    if (!list.length) return toast('No papers found in that backup');
    if (!(await ask('Restore papers?', `${plural(list.length, 'paper')} will be added or replaced${subs.length ? `, with ${plural(subs.length, 'subject')} of your own` : ''}. Targets, topics and focus time you don't have yet are added too.`, 'Restore'))) return;
    try {
      // Your own subjects first, so restored papers have somewhere to go. One with the same name as
      // a subject you already have becomes that subject.
      const remap = {};
      const okProfile = await saveProfile(p => {
        for (const c of subs) {
          const same = allSubjects().find(x => x.id === c.id || x.name.toLowerCase() === c.name.toLowerCase());
          if (same) { if (same.id !== c.id) remap[c.id] = same.id; } else p.custom.push(c);
        }
        const str = t => typeof t === 'string' ? t.trim().slice(0, 80) : '';
        for (const [sid, ts] of Object.entries(pr.customTopics || {})) if (/^[\w-]{1,60}$/.test(sid) && Array.isArray(ts)) { const to = remap[sid] || sid; p.customTopics[to] = [...new Set([...(p.customTopics[to] || []), ...ts.map(str).filter(Boolean)])].slice(0, 300); }
        for (const r of Array.isArray(pr.reasons) ? pr.reasons : []) if (r && typeof r.id === 'string' && /^own_[a-z0-9]{1,12}$/.test(r.id) && typeof r.label === 'string' && r.label.trim() && !p.reasons.some(x => x.id === r.id)) p.reasons.push({ id: r.id, label: r.label.replace(/\s+/g, ' ').trim().slice(0, 40), sid: typeof r.sid === 'string' && /^[\w-]{0,60}$/.test(r.sid) ? (remap[r.sid] || r.sid) : '', off: !!r.off });
        for (const [sid, g] of Object.entries(pr.targets || {})) { const to = remap[sid] || sid; if (GRADES.includes(g) && !p.targets[to]) p.targets[to] = g; }
        for (const [k, b] of Object.entries(pr.bank || {})) if (!p.bank[k] && b && typeof b === 'object') { const v = Object.fromEntries(Object.entries(b).filter(([g, n]) => GRADES.includes(g) && Number.isFinite(n))); if (Object.keys(v).length) p.bank[k] = v; }
        if (!p.examDate && typeof pr.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pr.examDate)) p.examDate = pr.examDate;
        if (!p.hours && Number.isFinite(+pr.hours) && +pr.hours > 0) p.hours = String(Math.min(24, +pr.hours));
      });
      if (!okProfile) return;
      for (const p of list) { const c = clone(p); if (remap[c.subjectId]) c.subjectId = remap[c.subjectId]; await Store.putPaper(c); }
      let n = 0;
      for (const [date, doc] of days) for (const [id, x] of Object.entries(doc.sessions)) {
        if (!/^[\w-]{1,40}$/.test(id) || !x || !Number.isFinite(x.mins) || x.mins <= 0 || x.mins > 600 || S.focus.get(date)?.sessions?.[id]) continue;
        await Store.addSession(Object.assign({}, x, { id, date, mins: x.mins })); n++;
      }
      toast(`Restored ${plural(list.length, 'paper')}${subs.length ? ` and ${plural(subs.length, 'subject')}` : ''}${n ? `, plus ${plural(n, 'focus session')}` : ''}`); $('#restore').value = ''; render();
    } catch (e) { saveErr(e); }
  }
};
// A subject of your own from a backup, keeping only the fields the tracker uses.
function cleanCustomSubject(x) {
  if (!x || typeof x.id !== 'string' || !/^c_[\w-]{1,40}$/.test(x.id) || typeof x.name !== 'string' || !x.name.trim()) return null;
  const str = (v, n) => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, n) : '';
  const int = (v, hi) => Number.isFinite(v) && v > 0 ? Math.min(hi, Math.round(v)) : null;
  const papers = (Array.isArray(x.papers) ? x.papers : []).filter(p => p && typeof p.id === 'string' && /^[\w-]{1,20}$/.test(p.id)).slice(0, 12)
    .map(p => ({ id: p.id, name: str(p.name, 60) || 'Paper', max: int(p.max, 999), mins: int(p.mins, 600) }));
  const topics = [...new Set((Array.isArray(x.groups) ? x.groups : []).flatMap(g => Array.isArray(g?.topics) ? g.topics : []).map(t => str(t, 80)).filter(Boolean))].slice(0, 300);
  return { id: x.id, name: str(x.name, 60), board: str(x.board, 30), code: str(x.code, 20), tier: '', papers: papers.length ? papers : [{ id: 'p1', name: 'Paper 1', max: null, mins: null }], groups: topics.length ? [{ name: 'Topics', topics }] : [] };
}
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
  if (e.key === 'Enter' && e.target.matches('tr[data-act]')) acts[e.target.dataset.act]?.(e.target);
  if (e.target.matches?.('[data-newwhy]')) { if (e.key === 'Enter') { e.preventDefault(); acts.saveWhy(e.target); } else if (e.key === 'Escape') { e.preventDefault(); acts.cancelWhy(e.target); } }
  if (e.key === 'Enter' && e.target.matches('.qrow [data-f=max]')) { e.preventDefault(); const nx = e.target.closest('.qrow').nextElementSibling; if (nx) nx.querySelector('[data-f=got]').focus(); else { const q = addQuestions(1); $(`.qrow[data-q="${q.id}"] .topic`)?.focus(); } }
});
document.addEventListener('input', e => {
  const t = e.target, d = S.draft;
  if (t.dataset.tf && t.type !== 'checkbox' && t.tagName !== 'SELECT') { T[t.dataset.tf] = t.value; tSave(); const h = $('#fhead'); if (h) h.textContent = headline(); return; }
  if (d && t.dataset.f && t.closest('.qrow')) {
    const [row, q] = rowQ(t); if (!q) return;
    if (t.type !== 'checkbox') q[t.dataset.f] = t.value;
    if (t.dataset.f === 'got' || t.dataset.f === 'max') { syncRow(row, q); syncTotals(); }
    if (t.dataset.f === 'q') { row.classList.toggle('part', isPart(q.q)); refreshAddButtons(); }
    persistDraft();
  } else if (d && t.dataset.d && t.type !== 'checkbox' && t.tagName !== 'SELECT') { d[t.dataset.d] = t.value; persistDraft(); if (t.dataset.d === 'total' || t.dataset.d === 'outOf') syncTotals(); }
  else if (d && t.dataset.b) { d.bounds[t.dataset.b] = t.value; persistDraft(); syncTotals(); }
});
document.addEventListener('change', e => {
  const t = e.target, d = S.draft;
  if (t.matches('input[data-tdur]')) {
    if (T.running || T.startedAt) { t.value = T.dur[T.mode]; return toast('Reset the timer to change its length'); }
    const v = Math.round(Number(t.value));
    if (!(v >= 1 && v <= 240)) { t.value = T.dur[T.mode]; return toast('Choose a length from 1 to 240 minutes'); }
    T.dur[T.mode] = v; setMode(T.mode); render(); return;
  }
  if (t.matches('select[data-filt]')) return setFilter(t.dataset.filt, t.value);
  if (t.matches('input[data-rlabel]')) {
    const id = t.dataset.rlabel, r = customR(id), label = t.value.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!r || label === r.label) return;
    const clash = !label ? 'Give it a name' : [...REASONS, ...myReasons().filter(x => x.id !== id)].some(x => x.label.toLowerCase() === label.toLowerCase()) ? 'You already have a reason with that name' : '';
    if (clash) { t.value = r.label; return toast(clash); }
    saveProfile(p => { const x = p.reasons.find(y => y.id === id); if (x) x.label = label; }).then(ok => ok && toast('Renamed'));
    return;
  }
  if (t.matches('select[data-rscope]')) { const id = t.dataset.rscope; saveProfile(p => { const x = p.reasons.find(y => y.id === id); if (x) x.sid = t.value; }).then(ok => ok && toast(t.value ? `Offered in ${subj(t.value)?.name || 'that subject'} only` : 'Offered in every subject')); return; }
  if (t.matches('select[data-tchime]')) {
    if (t.value === 'custom' && !T.chimeName) { t.value = T.chime; $('input[data-tchimefile]')?.click(); return; }
    T.chime = t.value; tSave(); ensureAudio(); chime();
    const play = $('[data-act=tchimeplay]'); if (play) play.disabled = T.chime === 'none';
    if (T.chime === 'custom' || $('[data-act=tchimepick]')) render();
    return;
  }
  if (t.matches('input[data-tchimefile]')) { const f = t.files?.[0]; t.value = ''; return setCustomChime(f); }
  if (t.dataset.tf) {
    const k = t.dataset.tf; T[k] = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'paper') { if (!T.running) setMode('paper'); }
    if (k === 'subjectId') T.topic = '';
    tSave(); if (k === 'paper' || k === 'subjectId') render(); else paintTimer();
    return;
  }
  if (t.matches('input[data-photo]')) return handlePhoto(t);
  if (t.matches('input[data-wp]')) { addPaperFiles(t.files); t.value = ''; return; }
  if (d && t.dataset.f === 'redo') { const [, q] = rowQ(t); if (q) { q.redo = t.checked; q.redoTouched = true; persistDraft(); } return; }
  if (d && t.dataset.d && (t.tagName === 'SELECT' || t.type === 'checkbox')) {
    d[t.dataset.d] = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.d === 'quick' && t.checked && !d.outOf) d.outOf = paperDef(d)?.max || '';
    if (t.dataset.d === 'quick' && !t.checked && !d.questions.length) { const pd = paperDef(d); if (pd?.qs) applyTemplate(pd); else { d.questions = []; d.questions = [newQ(labelPlan().next)]; } }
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
if (!T.chime) T.chime = T.sound === false ? 'none' : 'bells';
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
// Built-in chimes, made with Web Audio so they need no files.
function tone(f, at, dur, vol = 0.2, type = 'sine') {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(actx.destination); o.start(at); o.stop(at + dur + 0.05);
}
const CHIMES = {
  bells: ['Bells', t => [[659.25, 0], [783.99, 0.2], [1046.5, 0.4]].forEach(([f, d]) => tone(f, t + d, 1.8, 0.22))],
  soft: ['Soft chime', t => { tone(523.25, t, 3, 0.16); tone(1046.5, t, 2.2, 0.05); tone(659.25, t + 0.9, 3, 0.12); tone(1318.5, t + 0.9, 2, 0.03); }],
  tower: ['Clock tower', t => { for (let i = 0; i < 3; i++) { const b = t + i * 1.6; tone(196, b, 3.2, 0.22); tone(392, b, 2.4, 0.08); tone(470.4, b, 1.8, 0.05); tone(588, b, 1.2, 0.04); } }],
  wood: ['Wood block', t => { for (let i = 0; i < 3; i++) { tone(880, t + i * 0.28, 0.12, 0.3, 'triangle'); tone(1320, t + i * 0.28, 0.07, 0.08, 'square'); } }],
};
// Your own sound is stored in this browser (IndexedDB), so it stays on this device.
const idb = {
  open() { return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('gcse-tracker', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async put(k, v) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(v, k); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); },
  async get(k) { const db = await this.open(); return new Promise((ok, no) => { const r = db.transaction('files').objectStore('files').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
};
let customBuf = null;
async function playCustom(t0) {
  try {
    if (!customBuf) { const rec = await idb.get('chime'); if (!rec?.blob) return false; customBuf = await actx.decodeAudioData(await rec.blob.arrayBuffer()); }
    const src = actx.createBufferSource(), g = actx.createGain(), len = Math.min(customBuf.duration, 20);
    src.buffer = customBuf; g.gain.setValueAtTime(0.9, t0); g.gain.setValueAtTime(0.9, t0 + Math.max(0, len - 0.6)); g.gain.linearRampToValueAtTime(0.0001, t0 + len);
    src.connect(g).connect(actx.destination); src.start(t0); src.stop(t0 + len + 0.05);
    return true;
  } catch { return false; }
}
async function chime() {
  try { navigator.vibrate?.([180, 90, 180]); } catch {}
  if (T.chime === 'none' || !actx) return;
  try {
    const t0 = actx.currentTime + 0.05;
    if (T.chime === 'custom' && await playCustom(t0)) return;
    (CHIMES[T.chime] || CHIMES.bells)[1](t0);
  } catch {}
}
async function setCustomChime(file) {
  if (!file) return;
  if (!/^audio\//.test(file.type) && !/\.(mp3|wav|ogg|oga|m4a|aac|flac|opus)$/i.test(file.name)) return toast("That isn't a sound file – try an MP3 or WAV");
  if (file.size > 5 * 1024 * 1024) return toast('Choose a sound under 5 MB');
  ensureAudio();
  let buf;
  try { buf = await actx.decodeAudioData(await file.arrayBuffer()); } catch { return toast("Couldn't play that sound – try an MP3 or WAV"); }
  try { await idb.put('chime', { name: file.name, blob: file }); } catch { return toast("Couldn't keep the sound on this device"); }
  customBuf = buf; T.chime = 'custom'; T.chimeName = String(file.name).slice(0, 60); tSave();
  render(); chime(); toast('Your sound is set – it plays when a session ends');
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
  if (!silent) { chime(); notify(msg); toast(msg); celebrate(); }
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
  const left = tLeft(), frac = T.total ? left / T.total : 0, busy = T.running || !!T.startedAt;
  $$('.stepper button, .stepper input').forEach(e => { e.disabled = busy; });
  const clock = $('#fclock');
  if (clock) {
    const brk = T.mode === 'short' || T.mode === 'long', sd = sectorD(frac);
    $('#fsec1').setAttribute('d', sd); $('#fsec2').setAttribute('d', sd);
    $('#fhandg').setAttribute('transform', `rotate(${(frac * 360).toFixed(2)} ${WX} ${WY})`);
    $('#fsub').setAttribute('transform', `rotate(${(Math.ceil(left) % 60) * 6} ${WX} ${SUBY})`);
    const tt = $('#ftime'); tt.textContent = fmtT(left); tt.classList.toggle('long', left >= 3600);
    $('#flbl').textContent = T.running && brk ? (Date.now() % 8000 < 4000 ? 'Breathe in' : 'Breathe out') : MODE_NAME[T.mode] + (T.running ? '' : T.startedAt ? ' · paused' : '');
    clock.classList.toggle('brk', brk); clock.classList.toggle('run', T.running);
    clock.classList.toggle('paused', !T.running && !!T.startedAt); clock.classList.toggle('idle', !T.running && !T.startedAt);
    $('#fband')?.classList.toggle('brk', brk);
    const st = $('#sandT'), sb = $('#sandB'), ss = $('#sandS');
    if (st) {
      const ht = 46 * frac, hb = 50 * (1 - frac);
      st.setAttribute('y', (64 - ht).toFixed(1)); st.setAttribute('height', ht.toFixed(1));
      sb.setAttribute('y', (120 - hb).toFixed(1)); sb.setAttribute('height', hb.toFixed(1));
      ss.setAttribute('y2', (120 - hb).toFixed(1)); ss.setAttribute('opacity', T.running && frac > .002 ? 1 : 0);
    }
    const go = $('#tgo'); if (go) go.textContent = T.running ? 'Pause' : T.startedAt ? 'Resume' : 'Start';
    const h = $('#fhead'); if (h) h.textContent = headline();
  }
  const chip = $('#tchip'); const active = T.running || !!T.startedAt;
  chip.hidden = !active || S.route === 'focus';
  if (!chip.hidden) { chip.lastElementChild.textContent = `${MODE_NAME[T.mode]} ${fmtT(left)}`; chip.classList.toggle('on', T.running); }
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
  return `<section class="study" id="fband">${curtainSvg('l')}${curtainSvg('r')}<div class="wrap focus">
    <div class="clockwrap">${windowSvg()}${watchSvg()}</div>
    <div class="fctl">
      <p class="sm mut">Focus timer</p>
      <h1 id="fhead" class="keep">${esc(headline())}</h1>
      <div class="chips">${modes}</div>
      ${T.mode === 'paper'
        ? `<label class="f">Paper to sit<select id="tpaper" data-tf="paper"><option value="">Choose a paper…</option>${papers}</select></label>`
        : `<div class="stepper" aria-label="Session length"><button type="button" data-act="tadj" data-d="-1" aria-label="Shorter" ${idle ? '' : 'disabled'}>−</button><label class="tmin"><input type="number" data-tdur min="1" max="240" step="1" inputmode="numeric" value="${T.dur[T.mode]}" aria-label="${MODE_NAME[T.mode]} length in minutes" ${idle ? '' : 'disabled'}><span>min</span></label><button type="button" data-act="tadj" data-d="1" aria-label="Longer" ${idle ? '' : 'disabled'}>+</button></div>`}
      ${T.mode === 'focus' ? `<div class="two"><label class="f">Subject<select id="tsubj" data-tf="subjectId"><option value="">Any subject</option>${subjects().map(x => `<option value="${esc(x.id)}" ${x.id === T.subjectId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label class="f">Working on<input id="ttopic" data-tf="topic" list="tlist" value="${esc(T.topic)}" placeholder="e.g. Circle theorems" autocomplete="off"></label><datalist id="tlist">${(s ? specTopics(s) : []).map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
        ${weak.length ? `<div class="chips"><span class="sm" style="align-self:center">Your weakest:</span>${weak.map(o => `<button type="button" class="chip" data-act="tweak" data-k="${esc(o.key)}">${dot(o.subjectId)}${esc(o.topic)}</button>`).join('')}</div>` : ''}` : ''}
      <div class="chips keep"><button type="button" class="btn pri lg" id="tgo" data-act="ttoggle">Start</button><button type="button" class="btn" data-act="treset">Reset</button><button type="button" class="btn" data-act="tskip">Skip</button><button type="button" class="btn" data-act="tzen" id="tzen">Focus mode</button></div>
      <div class="chips"><label class="check"><input type="checkbox" data-tf="auto" ${T.auto ? 'checked' : ''}> Start the next one automatically</label><span class="tsound"><label for="tchime">Sound</label><select id="tchime" data-tchime>${Object.entries(CHIMES).map(([k, [n]]) => `<option value="${k}" ${T.chime === k ? 'selected' : ''}>${n}</option>`).join('')}<option value="custom" ${T.chime === 'custom' ? 'selected' : ''}>${T.chimeName ? 'Your own: ' + esc(T.chimeName) : 'Your own sound…'}</option><option value="none" ${T.chime === 'none' ? 'selected' : ''}>None</option></select><button type="button" class="btn small ghost" data-act="tchimeplay" aria-label="Play the sound" ${T.chime === 'none' ? 'disabled' : ''}>▶</button>${T.chime === 'custom' ? '<button type="button" class="link" data-act="tchimepick">Change</button>' : ''}<input type="file" accept="audio/*" data-tchimefile hidden aria-label="Choose your own sound"></span></div>
      ${lp ? `<div class="resume"><b>Finished ${esc(lp.s.name)} ${esc(lp.p.name.split(':')[0])}?</b><button class="btn small pri" data-act="tlog">Mark it and log it</button><button class="link" data-act="tlogx">Not now</button></div>` : ''}
    </div>
  </div>${deskHtml()}</section>
  <section class="section"><div class="wrap">
    <div class="sechead"><h2>Your focus time</h2><p class="mut">Focus sessions and timed papers, synced across your devices.</p></div>
    <div class="stats4"><div class="stat"><b>${st.today}</b><span>minutes today</span></div><div class="stat"><b>${st.weekTotal}</b><span>minutes this week</span></div><div class="stat"><b>${studyStreak().cur}</b><span>day study streak</span></div><div class="stat"><b>${st.list.length}</b><span>sessions today</span></div></div>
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
  tadj: a => { if (T.running || T.startedAt) return toast('Reset the timer to change its length'); const m = T.mode, step = m === 'short' ? 1 : 5; T.dur[m] = Math.min(240, Math.max(1, Math.round((T.dur[m] + step * +a.dataset.d) / (m === 'short' ? 1 : step)) * (m === 'short' ? 1 : step) || 1)); setMode(m); render(); },
  tchimeplay: () => { ensureAudio(); chime(); },
  tchimepick: () => $('input[data-tchimefile]')?.click(),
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

// ---------- focus timer art: a pocket watch in a Victorian study ----------
const WX = 210, WY = 270, SUBY = WY + 64, APY = WY - 64;
const sectorD = frac => {
  const r = 146;
  if (frac <= 0.0005) return '';
  if (frac >= 0.9995) return `M${WX} ${WY - r}A${r} ${r} 0 1 1 ${WX} ${WY + r}A${r} ${r} 0 1 1 ${WX} ${WY - r}Z`;
  const a = frac * 2 * Math.PI;
  return `M${WX} ${WY}L${WX} ${WY - r}A${r} ${r} 0 ${frac > .5 ? 1 : 0} 1 ${(WX + r * Math.sin(a)).toFixed(2)} ${(WY - r * Math.cos(a)).toFixed(2)}Z`;
};
function gearD(cx, cy, n, ro, ri) {
  let d = ''; const st = 2 * Math.PI / n;
  for (let k = 0; k < n; k++) {
    const a = k * st;
    [[ri, a - st * .5], [ro, a - st * .22], [ro, a + st * .22], [ri, a + st * .5]].forEach(([r, t], j) => { d += (k || j ? 'L' : 'M') + (cx + r * Math.sin(t)).toFixed(1) + ' ' + (cy - r * Math.cos(t)).toFixed(1); });
  }
  return d + 'Z';
}
const plaque = (x0, x1, y0, y1, n) => `M${x0 + n} ${y0}H${x1 - n}Q${x1 - n} ${y0 + n} ${x1} ${y0 + n}V${y1 - n}Q${x1 - n} ${y1 - n} ${x1 - n} ${y1}H${x0 + n}Q${x0 + n} ${y1 - n} ${x0} ${y1 - n}V${y0 + n}Q${x0 + n} ${y0 + n} ${x0 + n} ${y0}Z`;
function watchSvg() {
  const C = WX, Y = WY, P = (r, a, cy = Y) => [(C + r * Math.sin(a)).toFixed(1), (cy - r * Math.cos(a)).toFixed(1)];
  let beads = '', ticks = '', nums = '', sub = '';
  for (let i = 0; i < 80; i++) { const [x, y] = P(172, i * Math.PI / 40); beads += `<circle cx="${x}" cy="${y}" r="2.1"/>`; }
  for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, mj = i % 5 === 0, [x1, y1] = P(mj ? 133 : 139, a), [x2, y2] = P(146, a); ticks += `<line${mj ? ' class="mj"' : ''} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { const [x, y] = P(112, i * Math.PI / 6); nums += `<text class="num-r" x="${x}" y="${(+y + 8).toFixed(1)}">${t}</text>`; });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, [x1, y1] = P(i % 3 ? 21 : 17, a, SUBY), [x2, y2] = P(25, a, SUBY); sub += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }
  const done = (T.cycle || 0) % 4;
  return `<svg id="fclock" viewBox="0 0 420 592" role="img" aria-label="Focus timer, drawn as a pocket watch">
<defs>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#86672a"/><stop offset=".28" stop-color="#e4c97f"/><stop offset=".5" stop-color="#a47c34"/><stop offset=".74" stop-color="#ead18c"/><stop offset="1" stop-color="#755620"/></linearGradient>
<radialGradient id="gold2" cx="40%" cy="34%"><stop offset="0" stop-color="#f2dda0"/><stop offset="1" stop-color="#a27a32"/></radialGradient>
<radialGradient id="enamel" cx="45%" cy="36%" r="72%"><stop offset="0" stop-color="#fffbf3"/><stop offset=".78" stop-color="#f4ecd9"/><stop offset="1" stop-color="#e3d5b7"/></radialGradient>
<pattern id="hx" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="#7a1f24" stroke-width="1" stroke-opacity=".55"/></pattern>
<pattern id="hv" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="#2f6b5c" stroke-width="1" stroke-opacity=".55"/></pattern>
<linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="ap"><circle cx="${C}" cy="${APY}" r="27"/></clipPath><clipPath id="dialc"><circle cx="${C}" cy="${Y}" r="150"/></clipPath>
</defs>
<path d="M243 30 C300 8 352 50 440 26" fill="none" stroke="url(#gold)" stroke-width="5" stroke-dasharray="7 3.4" stroke-linecap="round"/>
<ellipse cx="${C}" cy="36" rx="33" ry="26" fill="none" stroke="url(#gold)" stroke-width="9"/><ellipse cx="${C}" cy="36" rx="38" ry="31" fill="none" stroke="#5b4318" stroke-width=".7"/><ellipse cx="${C}" cy="36" rx="28.5" ry="21.5" fill="none" stroke="#5b4318" stroke-width=".7"/>
<rect x="${C - 19}" y="58" width="38" height="16" rx="4" fill="url(#gold)" stroke="#5b4318"/>
<path d="M${C - 14} 59 V73 M${C - 8} 59 V73 M${C - 2} 59 V73 M${C + 4} 59 V73 M${C + 10} 59 V73 M${C + 15} 60 V72" stroke="#5b4318" stroke-width=".8"/>
<path d="M${C - 12} 74 H${C + 12} L${C + 16} 92 H${C - 16}Z" fill="url(#gold)" stroke="#5b4318"/>
<circle cx="${C}" cy="${Y}" r="182" fill="url(#gold)" stroke="#5b4318" stroke-width="1.5"/>
<g fill="#f4dc98" stroke="#6e5221" stroke-width=".5">${beads}</g>
<circle cx="${C}" cy="${Y}" r="164" fill="url(#gold2)" stroke="#6e5221"/><circle cx="${C}" cy="${Y}" r="157" fill="none" stroke="#6e5221" stroke-width=".8" stroke-dasharray="1 2.4"/>
<circle cx="${C}" cy="${Y}" r="150" fill="url(#enamel)" stroke="#8a6a2c" stroke-width="1.2"/>
<path class="sec1" id="fsec1" d=""/><path class="sec2" id="fsec2" d=""/>
<circle cx="${C}" cy="${Y}" r="146" fill="none" stroke="#2a211b" stroke-width=".9"/><circle cx="${C}" cy="${Y}" r="139" fill="none" stroke="#2a211b" stroke-width=".5"/><circle cx="${C}" cy="${Y}" r="128" fill="none" stroke="#2a211b" stroke-width=".6"/>
<g class="tk">${ticks}</g>${nums}
<g clip-path="url(#ap)"><circle cx="${C}" cy="${APY}" r="27" fill="#2b2016"/>
<path class="gear" d="${gearD(C + 15, APY + 8, 16, 20, 16.5)}" fill="#c9a75a" stroke="#5b4318" stroke-width=".6"/><circle cx="${C + 15}" cy="${APY + 8}" r="5" fill="#8a6a2c"/><circle cx="${C + 15}" cy="${APY + 8}" r="1.8" fill="#a3122a"/>
<g class="bal"><circle cx="${C - 7}" cy="${APY - 4}" r="14" fill="none" stroke="#dcc07a" stroke-width="2.6"/><path d="M${C - 7} ${APY - 18} V${APY + 10} M${C - 19} ${APY + 3} L${C + 5} ${APY - 11} M${C - 19} ${APY - 11} L${C + 5} ${APY + 3}" stroke="#dcc07a" stroke-width="1.1"/><circle cx="${C - 7}" cy="${APY - 4}" r="2.6" fill="#a3122a"/></g>
<path d="M${C - 7} ${APY - 4} m0 -3 a3 3 0 1 1 -3 3 a6 6 0 1 1 6 6 a9 9 0 1 1 -9 -9" fill="none" stroke="#e8d8a8" stroke-width=".6"/></g>
<circle cx="${C}" cy="${APY}" r="27" fill="none" stroke="#8a6a2c" stroke-width="2.2"/><circle cx="${C}" cy="${APY}" r="30.5" fill="none" stroke="#2a211b" stroke-width=".6"/>
<circle cx="${C}" cy="${SUBY}" r="27" fill="#f7f0e1" stroke="#2a211b" stroke-width=".8"/><circle cx="${C}" cy="${SUBY}" r="24" fill="none" stroke="#2a211b" stroke-width=".4"/><g stroke="#2a211b" stroke-width=".8">${sub}</g>
<line id="fsub" x1="${C}" y1="${SUBY + 5}" x2="${C}" y2="${SUBY - 22}" stroke="#24324f" stroke-width="1.4" stroke-linecap="round"/><circle cx="${C}" cy="${SUBY}" r="2.2" fill="#24324f"/>
<g id="fhandg"><path d="M${C - 1.8} ${Y + 26} L${C - 2.7} ${Y - 92} L${C} ${Y - 137} L${C + 2.7} ${Y - 92} L${C + 1.8} ${Y + 26}Z" fill="#24324f"/><circle cx="${C}" cy="${Y - 101}" r="7" fill="none" stroke="#24324f" stroke-width="2.6"/><circle cx="${C}" cy="${Y + 31}" r="5.6" fill="#24324f"/><path d="M${C - .6} ${Y - 20} L${C - .9} ${Y - 90}" stroke="#7d93c2" stroke-width=".6"/></g>
<circle cx="${C}" cy="${Y}" r="7.6" fill="url(#gold2)" stroke="#5b4318"/><circle cx="${C}" cy="${Y}" r="2.6" fill="#a3122a"/>
<g clip-path="url(#dialc)"><path d="M${C - 128} ${Y - 72} A150 150 0 0 1 ${C + 42} ${Y - 140}" fill="none" stroke="#fff" stroke-width="12" stroke-opacity=".3" stroke-linecap="round"/><rect class="glint" x="${C - 60}" y="${Y - 170}" width="44" height="340" fill="url(#gl)" transform="rotate(25 ${C} ${Y})"/></g>
<path d="${plaque(C - 146, C + 146, 466, 556, 18)}" fill="#fbf6ea" stroke="#a8803a" stroke-width="1.6"/><path d="${plaque(C - 139, C + 139, 472, 550, 15)}" fill="none" stroke="#8b7558" stroke-width=".7"/>
<text class="time" id="ftime" x="${C}" y="526">–</text>
${[0, 1, 2, 3].map(i => `<path class="cyc${i < done ? ' on' : ''}" d="M${C - 33 + i * 22} 537 l4.5 4.5 l-4.5 4.5 l-4.5 -4.5z"/>`).join('')}
<text class="lbl" id="flbl" x="${C}" y="582"></text>
</svg>`;
}
function windowSvg() {
  const cloud = '<path d="M0 40 C0 26 16 20 26 25 C30 9 56 7 64 21 C72 11 94 15 94 31 C106 31 110 44 98 48 H6 C0 48 0 44 0 40Z" fill="#2b3442" stroke="#6b7a92" stroke-width=".8"/><path d="M14 40 C24 36 34 38 40 42 M56 36 C66 33 76 35 84 40" fill="none" stroke="#56647a" stroke-width=".6"/><path d="M26 25 C30 13 50 9 60 18" fill="none" stroke="#c9d3e3" stroke-opacity=".5" stroke-width="1"/>';
  const stars = [[120, 150, 1.4, 0], [180, 230, 1, 1.2], [240, 120, 1.6, .5], [520, 140, 1.2, 2], [470, 260, 1, 1.6], [150, 330, 1.2, 2.6], [510, 360, 1.4, .8], [210, 400, 1, 3], [360, 260, 1, 2.2], [450, 410, 1.1, 1]].map(([x, y, r, d]) => `<circle class="twk" cx="${x}" cy="${y}" r="${r}" fill="#f4ecd2" style="animation-delay:-${d}s"/>`).join('');
  const lit = [[126, 600], [158, 626], [196, 588], [206, 626], [258, 560], [266, 590], [312, 578], [318, 612], [346, 606], [404, 618], [440, 590], [452, 622], [484, 596], [500, 630]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="7" fill="#e9c46a" opacity=".9"/>`).join('');
  const motes = [[330, 360, 0], [362, 420, 1.5], [300, 470, 3], [390, 520, 4.5], [346, 560, 6], [410, 450, 2.2], [280, 400, 5.2], [372, 330, 7]].map(([x, y, d]) => `<circle class="mote" cx="${x}" cy="${y}" r="${(1.3 + (x % 3) * .5).toFixed(1)}" fill="#cfdaeb" style="animation-delay:-${d}s"/>`).join('');
  return `<svg class="window" viewBox="0 0 600 700" aria-hidden="true" focusable="false">
<defs><clipPath id="wclip"><path d="M70 690 V300 A230 230 0 0 1 530 300 V690Z"/></clipPath>
<linearGradient id="wsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d131c"/><stop offset=".62" stop-color="#1c2633"/><stop offset="1" stop-color="#3a3a38"/></linearGradient>
<linearGradient id="wbeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfdaeb" stop-opacity=".28"/><stop offset="1" stop-color="#cfdaeb" stop-opacity="0"/></linearGradient>
<radialGradient id="mglow"><stop offset="0" stop-color="#f4ecd2" stop-opacity=".55"/><stop offset="1" stop-color="#f4ecd2" stop-opacity="0"/></radialGradient>
<pattern id="whx" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(60)"><line x1="0" y1="0" x2="0" y2="3" stroke="#2a3442" stroke-width=".55"/></pattern></defs>
<g clip-path="url(#wclip)"><rect width="600" height="700" fill="url(#wsky)"/>${stars}
<circle cx="440" cy="170" r="90" fill="url(#mglow)"/><circle cx="440" cy="170" r="32" fill="#f2ead2"/><circle cx="430" cy="160" r="6" fill="#ddd2b4"/><circle cx="450" cy="182" r="4.5" fill="#ddd2b4"/><circle cx="446" cy="156" r="3" fill="#ddd2b4"/>
<g transform="translate(0 110)"><g class="cloud">${cloud}</g></g><g transform="translate(0 210) scale(.8)"><g class="cloud c2">${cloud}</g></g><g transform="translate(0 60) scale(.65)"><g class="cloud c3">${cloud}</g></g>
<path d="M70 690 V610 H108 V588 H114 V566 H122 V588 H150 V616 H188 V574 L204 548 L220 574 V614 H248 V524 L262 452 L276 524 V600 H300 V566 H338 V594 H356 V544 H364 V504 L376 486 L388 504 V544 H396 V604 H430 V578 H468 V560 H476 V578 H530 V690Z" fill="#121821"/>
<path d="M70 690 V610 H108 V588 H114 V566 H122 V588 H150 V616 H188 V574 L204 548 L220 574 V614 H248 V524 L262 452 L276 524 V600 H300 V566 H338 V594 H356 V544 H364 V504 L376 486 L388 504 V544 H396 V604 H430 V578 H468 V560 H476 V578 H530 V690Z" fill="url(#whx)" stroke="#3b4656" stroke-width=".8"/>${lit}
<circle cx="376" cy="522" r="12" fill="#f3e3a6" opacity=".25"/><circle cx="376" cy="522" r="8" fill="#f3e3a6" stroke="#5a4a3a" stroke-width=".8"/><path d="M376 522 V516 M376 522 L380 524" stroke="#3a2c22" stroke-width=".9"/>
<path d="M300 140 L560 140 L600 700 L120 700Z" fill="url(#wbeam)"/>${motes}</g>
<path d="M70 690 V300 A230 230 0 0 1 530 300 V690" fill="none" stroke="#5b3a22" stroke-width="16"/><path d="M58 690 V300 A242 242 0 0 1 542 300 V690" fill="none" stroke="#2a211b" stroke-width="1"/><path d="M78 690 V300 A222 222 0 0 1 522 300 V690" fill="none" stroke="#2a211b" stroke-width=".8"/>
<path d="M300 70 V690 M70 300 H530 M70 500 H530" stroke="#5b3a22" stroke-width="8"/><path d="M185 92 V690 M415 92 V690 M70 400 H530 M70 600 H530" stroke="#5b3a22" stroke-width="2.4"/>
<path d="M40 690 H560 V706 H40Z" fill="#5b3a22" stroke="#2a211b"/>
</svg>`;
}
function curtainSvg(side) {
  return `<svg class="curtain ${side}" viewBox="0 0 150 800" preserveAspectRatio="none" aria-hidden="true" focusable="false">
<defs><pattern id="cx${side}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(80)"><line x1="0" y1="0" x2="0" y2="3" stroke="#3d1013" stroke-width=".7"/></pattern></defs>
<path d="M0 0 H150 C140 140 120 300 70 470 C112 560 128 680 132 800 H0Z" fill="#7a1f24"/><path d="M0 0 H150 C140 140 120 300 70 470 C112 560 128 680 132 800 H0Z" fill="url(#cx${side})" opacity=".45"/>
<path d="M30 0 C34 160 40 320 44 470 M70 0 C80 150 86 300 62 470 M110 0 C116 120 104 300 66 470 M40 500 C48 600 60 700 70 800 M80 500 C92 600 104 700 110 800" fill="none" stroke="#4c1013" stroke-width="1.2" vector-effect="non-scaling-stroke"/>
<path d="M150 0 C140 140 120 300 70 470 C112 560 128 680 132 800" fill="none" stroke="#c9a75a" stroke-width="2" vector-effect="non-scaling-stroke"/>
<path d="M0 456 C30 470 60 474 76 470" fill="none" stroke="#c9a75a" stroke-width="4" vector-effect="non-scaling-stroke"/>
</svg>`;
}
function deskHtml() {
  const s = (cls, vb, inner) => `<svg class="it ${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const hatch = id => `<defs><pattern id="${id}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="#2a211b" stroke-width=".55"/></pattern></defs>`;
  return `<div class="desk">
${s('candle', '0 0 110 170', `<defs><radialGradient id="cg"><stop offset="0" stop-color="#f7d58a" stop-opacity=".85"/><stop offset="1" stop-color="#f7d58a" stop-opacity="0"/></radialGradient></defs>
<circle class="cglow" cx="50" cy="30" r="48" fill="url(#cg)"/><path d="M42 58 V150 H58 V58Z" fill="#fbf3e1" stroke="#2a211b" stroke-width="1"/><path d="M42 64 C46 72 48 70 50 64 C52 74 55 74 58 66" fill="#fbf3e1" stroke="#2a211b" stroke-width=".8"/><path d="M50 58 V50" stroke="#2a211b" stroke-width="1.2"/>
<path class="flame" d="M50 50 C43 42 45 30 50 18 C55 30 57 42 50 50Z" fill="#eba83a" stroke="#a3611d" stroke-width=".7"/><path class="flame" d="M50 48 C47 44 47 38 50 32 C53 38 53 44 50 48Z" fill="#fff2c2"/>
<ellipse cx="50" cy="152" rx="38" ry="8" fill="#c9a75a" stroke="#5b4318"/><ellipse cx="50" cy="150" rx="16" ry="4" fill="#a47c34" stroke="#5b4318" stroke-width=".7"/><path d="M86 150 C104 150 104 134 90 134" fill="none" stroke="#a47c34" stroke-width="3.5"/>`)}
${s('books', '0 0 240 100', `${hatch('dbh')}<rect x="10" y="62" width="220" height="30" rx="2" fill="#5c2a1e" stroke="#2a211b"/><rect x="10" y="62" width="220" height="30" rx="2" fill="url(#dbh)" opacity=".35"/><path d="M22 62 V92 M218 62 V92 M28 62 V92" stroke="#c9a75a" stroke-width="1.2"/><rect x="100" y="71" width="40" height="11" fill="#e8d6ad" stroke="#2a211b" stroke-width=".7"/>
<rect x="24" y="36" width="190" height="26" rx="2" fill="#2f4b3e" stroke="#2a211b"/><path d="M36 36 V62 M202 36 V62" stroke="#c9a75a" stroke-width="1.2"/><rect x="98" y="44" width="40" height="10" fill="#e8d6ad" stroke="#2a211b" stroke-width=".7"/>
<path d="M60 36 C80 20 110 18 128 30 C146 18 176 20 196 36 Z" fill="#fbf6ea" stroke="#2a211b"/><path d="M128 30 V36 M76 30 C90 26 104 26 118 30 M138 30 C152 26 166 26 182 30" stroke="#8b7558" stroke-width=".7" fill="none"/>`)}
${s('letter', '0 0 150 80', `<path d="M8 70 L22 14 L142 22 L130 76Z" fill="#fbf6ea" stroke="#2a211b"/><path d="M22 14 L80 50 L142 22" fill="none" stroke="#8b7558"/><circle cx="80" cy="50" r="9" fill="#7a1f24" stroke="#4c1013"/><path d="M76 50 h8 M80 46 v8" stroke="#f3dccd" stroke-width=".8"/>`)}
${s('specs', '0 0 120 50', `<ellipse cx="34" cy="30" rx="20" ry="15" fill="#f6f1e4" fill-opacity=".6" stroke="#5b4318" stroke-width="1.6"/><ellipse cx="86" cy="30" rx="20" ry="15" fill="#f6f1e4" fill-opacity=".6" stroke="#5b4318" stroke-width="1.6"/><path d="M54 28 C58 22 62 22 66 28 M14 26 C6 22 2 18 0 10 M106 26 C112 20 116 16 118 8" fill="none" stroke="#5b4318" stroke-width="1.4"/><path d="M26 22 C30 20 34 20 38 22" stroke="#fff" stroke-width="1.2"/>`)}
${s('hourglass', '0 0 90 130', `<defs><clipPath id="hgT"><path d="M15 10 C15 44 38 52 45 64 C52 52 75 44 75 10Z"/></clipPath><clipPath id="hgB"><path d="M15 120 C15 86 38 76 45 64 C52 76 75 86 75 120Z"/></clipPath></defs>
<rect x="4" y="2" width="82" height="9" rx="2" fill="#5b3a22" stroke="#2a211b"/><rect x="4" y="119" width="82" height="9" rx="2" fill="#5b3a22" stroke="#2a211b"/><path d="M10 11 V119 M80 11 V119" stroke="#5b3a22" stroke-width="4"/>
<g clip-path="url(#hgT)"><rect id="sandT" x="10" y="20" width="70" height="44" fill="#d7b06a"/></g><g clip-path="url(#hgB)"><rect id="sandB" x="10" y="120" width="70" height="0" fill="#d7b06a"/></g>
<line id="sandS" class="stream" x1="45" y1="64" x2="45" y2="118" stroke="#c49a50" stroke-width="1.6" opacity="0"/>
<path d="M15 10 C15 44 38 52 45 64 C52 52 75 44 75 10 M15 120 C15 86 38 76 45 64 C52 76 75 86 75 120" fill="none" stroke="#2a211b" stroke-width="1.1"/><path d="M22 16 C22 36 30 44 36 50" stroke="#fff" stroke-opacity=".8" stroke-width="1.6" fill="none"/>`)}
${s('ink', '0 0 150 120', `${hatch('dih')}<path d="M20 112 V82 C20 76 26 74 32 74 H60 C66 74 70 76 70 82 V112Z" fill="#2a211b"/><path d="M20 112 V82 C20 76 26 74 32 74 H60 C66 74 70 76 70 82 V112Z" fill="url(#dih)" opacity=".4"/><rect x="32" y="66" width="26" height="9" fill="#a47c34" stroke="#2a211b"/>
<path d="M46 68 C66 48 94 26 146 4" fill="none" stroke="#2a211b" stroke-width="1.2"/><path d="M78 50 C92 32 116 14 146 4 C126 20 104 36 88 56Z" fill="#f6efdd" stroke="#2a211b" stroke-width=".9"/><path d="M92 46 l8 -1 M100 39 l8 -1.5 M108 33 l8 -2 M116 27 l8 -2.5 M124 21 l8 -3 M84 50 l-2 -7 M92 44 l-2 -7 M100 38 l-2 -7 M108 32 l-1 -7" stroke="#8b7558" stroke-width=".6"/>`)}
</div>`;
}
function celebrate() {
  const c = $('#fclock'), s = $('#fband');
  c?.classList.remove('chime'); s?.classList.remove('flare');
  void c?.getBoundingClientRect();
  c?.classList.add('chime'); s?.classList.add('flare');
  setTimeout(() => { c?.classList.remove('chime'); s?.classList.remove('flare'); }, 1800);
}

// ---------- desktop app ----------
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><radialGradient id="pap" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#44261b"/><stop offset=".65" stop-color="#2a1711"/><stop offset="1" stop-color="#1a0d09"/></radialGradient><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a6a2c"/><stop offset=".3" stop-color="#e3c77c"/><stop offset=".55" stop-color="#a47c34"/><stop offset=".78" stop-color="#e8cf8a"/><stop offset="1" stop-color="#7a5a22"/></linearGradient><radialGradient id="wax" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#a8363f"/><stop offset=".55" stop-color="#7a1f24"/><stop offset="1" stop-color="#511317"/></radialGradient></defs><rect x="16" y="16" width="480" height="480" rx="92" fill="url(#pap)" stroke="#5a3d22" stroke-width="2"/><rect x="44" y="44" width="424" height="424" rx="66" fill="none" stroke="#8a6a3a" stroke-width="3"/><rect x="58" y="58" width="396" height="396" rx="54" fill="none" stroke="url(#gold)" stroke-width="6"/><rect x="68" y="68" width="376" height="376" rx="46" fill="none" stroke="#a8803a" stroke-width="1.4" stroke-dasharray="2 6"/><g transform="translate(98 98)"><path d="M0 -14 L14 0 L0 14 L-14 0Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.2"/><circle r="3.4" fill="#7a1f24"/></g><g transform="translate(414 98)"><path d="M0 -14 L14 0 L0 14 L-14 0Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.2"/><circle r="3.4" fill="#7a1f24"/></g><g transform="translate(98 414)"><path d="M0 -14 L14 0 L0 14 L-14 0Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.2"/><circle r="3.4" fill="#7a1f24"/></g><g transform="translate(414 414)"><path d="M0 -14 L14 0 L0 14 L-14 0Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.2"/><circle r="3.4" fill="#7a1f24"/></g><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M230.0 330.0 L150 430" stroke="#dccba8" stroke-width="5"/><path d="M150 430 l-7 14 l14 -6 Z" fill="#c9a75a" stroke="#c9a75a" stroke-width="2"/><path d="M418.0 96.0 Q289.7 166.2 230.0 330.0 Q367.7 228.9 418.0 96.0Z" fill="#f7f0df" stroke="#3a2c22" stroke-width="3"/><path d="M380.4 142.8 L374.0 121.2 M380.4 142.8 L399.6 144.4 M361.6 166.2 L351.9 142.0 M361.6 166.2 L383.3 169.8 M342.8 189.6 L329.8 162.8 M342.8 189.6 L367.0 195.2 M324.0 213.0 L311.0 186.2 M324.0 213.0 L348.2 218.6 M305.2 236.4 L295.5 212.2 M305.2 236.4 L326.9 240.0 M286.4 259.8 L280.0 238.2 M286.4 259.8 L305.6 261.4 M267.6 283.2 L264.4 264.3 M267.6 283.2 L284.3 282.8 " stroke="#8b7558" stroke-width="1.8"/><path d="M418.0 96.0 L230.0 330.0" stroke="#3a2c22" stroke-width="3"/></g><path d="M226 344 L262 356 L234 470 L216 450 L198 468Z" fill="#6b1a1f" stroke="#c9a75a" stroke-width="2.5" stroke-linejoin="round"/><path d="M286 344 L250 356 L278 470 L296 450 L314 468Z" fill="#7a1f24" stroke="#c9a75a" stroke-width="2.5" stroke-linejoin="round"/><path d="M232 380 L246 384 M270 384 L282 380" stroke="#3f0e11" stroke-width="1.5"/><path d="M380.0 262.0 L379.2 264.9 L376.9 267.8 L373.7 270.4 L370.5 272.9 L368.0 275.4 L366.9 277.9 L367.2 280.7 L368.9 283.8 L371.3 287.1 L373.6 290.5 L375.0 293.9 L375.0 296.9 L373.3 299.5 L370.3 301.6 L366.6 303.2 L362.8 304.7 L359.7 306.4 L357.9 308.5 L357.5 311.3 L358.2 314.7 L359.6 318.6 L360.8 322.5 L361.2 326.1 L360.3 329.0 L358.0 331.1 L354.6 332.2 L350.5 332.7 L346.4 333.1 L343.0 333.8 L340.6 335.3 L339.5 337.9 L339.2 341.4 L339.4 345.4 L339.5 349.6 L338.9 353.2 L337.2 355.7 L334.4 357.0 L330.8 357.1 L326.7 356.5 L322.7 355.7 L319.2 355.4 L316.6 356.2 L314.7 358.3 L313.5 361.6 L312.6 365.6 L311.4 369.5 L309.8 372.8 L307.5 374.8 L304.5 375.2 L301.0 374.3 L297.2 372.6 L293.6 370.7 L290.3 369.4 L287.6 369.5 L285.2 371.0 L283.1 373.8 L281.1 377.3 L278.9 380.8 L276.4 383.5 L273.6 384.7 L270.6 384.3 L267.5 382.5 L264.4 379.7 L261.5 376.9 L258.7 374.8 L256.0 374.0 L253.3 374.8 L250.5 376.9 L247.6 379.7 L244.5 382.5 L241.4 384.3 L238.4 384.7 L235.6 383.5 L233.1 380.8 L230.9 377.3 L228.9 373.8 L226.8 371.0 L224.4 369.5 L221.7 369.4 L218.4 370.7 L214.8 372.6 L211.0 374.3 L207.5 375.2 L204.5 374.8 L202.2 372.8 L200.6 369.5 L199.4 365.6 L198.5 361.6 L197.3 358.3 L195.4 356.2 L192.8 355.4 L189.3 355.7 L185.3 356.5 L181.2 357.1 L177.6 357.0 L174.8 355.7 L173.1 353.2 L172.5 349.6 L172.6 345.4 L172.8 341.4 L172.5 337.9 L171.4 335.3 L169.0 333.8 L165.6 333.1 L161.5 332.7 L157.4 332.2 L154.0 331.1 L151.7 329.0 L150.8 326.1 L151.2 322.5 L152.4 318.6 L153.8 314.7 L154.5 311.3 L154.1 308.5 L152.3 306.4 L149.2 304.7 L145.4 303.2 L141.7 301.6 L138.7 299.5 L137.0 296.9 L137.0 293.9 L138.4 290.5 L140.7 287.1 L143.1 283.8 L144.8 280.7 L145.1 277.9 L144.0 275.4 L141.5 272.9 L138.3 270.4 L135.1 267.8 L132.8 264.9 L132.0 262.0 L132.8 259.1 L135.1 256.2 L138.3 253.6 L141.5 251.1 L144.0 248.6 L145.1 246.1 L144.8 243.3 L143.1 240.2 L140.7 236.9 L138.4 233.5 L137.0 230.1 L137.0 227.1 L138.7 224.5 L141.7 222.4 L145.4 220.8 L149.2 219.3 L152.3 217.6 L154.1 215.5 L154.5 212.7 L153.8 209.3 L152.4 205.4 L151.2 201.5 L150.8 197.9 L151.7 195.0 L154.0 192.9 L157.4 191.8 L161.5 191.3 L165.6 190.9 L169.0 190.2 L171.4 188.7 L172.5 186.1 L172.8 182.6 L172.6 178.6 L172.5 174.4 L173.1 170.8 L174.8 168.3 L177.6 167.0 L181.2 166.9 L185.3 167.5 L189.3 168.3 L192.8 168.6 L195.4 167.8 L197.3 165.7 L198.5 162.4 L199.4 158.4 L200.6 154.5 L202.2 151.2 L204.5 149.2 L207.5 148.8 L211.0 149.7 L214.8 151.4 L218.4 153.3 L221.7 154.6 L224.4 154.5 L226.8 153.0 L228.9 150.2 L230.9 146.7 L233.1 143.2 L235.6 140.5 L238.4 139.3 L241.4 139.7 L244.5 141.5 L247.6 144.3 L250.5 147.1 L253.3 149.2 L256.0 150.0 L258.7 149.2 L261.5 147.1 L264.4 144.3 L267.5 141.5 L270.6 139.7 L273.6 139.3 L276.4 140.5 L278.9 143.2 L281.1 146.7 L283.1 150.2 L285.2 153.0 L287.6 154.5 L290.3 154.6 L293.6 153.3 L297.2 151.4 L301.0 149.7 L304.5 148.8 L307.5 149.2 L309.8 151.2 L311.4 154.5 L312.6 158.4 L313.5 162.4 L314.7 165.7 L316.6 167.8 L319.2 168.6 L322.7 168.3 L326.7 167.5 L330.8 166.9 L334.4 167.0 L337.2 168.3 L338.9 170.8 L339.5 174.4 L339.4 178.6 L339.2 182.6 L339.5 186.1 L340.6 188.7 L343.0 190.2 L346.4 190.9 L350.5 191.3 L354.6 191.8 L358.0 192.9 L360.3 195.0 L361.2 197.9 L360.8 201.5 L359.6 205.4 L358.2 209.3 L357.5 212.7 L357.9 215.5 L359.7 217.6 L362.8 219.3 L366.6 220.8 L370.3 222.4 L373.3 224.5 L375.0 227.1 L375.0 230.1 L373.6 233.5 L371.3 236.9 L368.9 240.2 L367.2 243.3 L366.9 246.1 L368.0 248.6 L370.5 251.1 L373.7 253.6 L376.9 256.2 L379.2 259.1 L380.0 262.0Z" fill="none" stroke="#c9a75a" stroke-width="7" stroke-opacity=".9"/><path d="M380.0 262.0 L379.2 264.9 L376.9 267.8 L373.7 270.4 L370.5 272.9 L368.0 275.4 L366.9 277.9 L367.2 280.7 L368.9 283.8 L371.3 287.1 L373.6 290.5 L375.0 293.9 L375.0 296.9 L373.3 299.5 L370.3 301.6 L366.6 303.2 L362.8 304.7 L359.7 306.4 L357.9 308.5 L357.5 311.3 L358.2 314.7 L359.6 318.6 L360.8 322.5 L361.2 326.1 L360.3 329.0 L358.0 331.1 L354.6 332.2 L350.5 332.7 L346.4 333.1 L343.0 333.8 L340.6 335.3 L339.5 337.9 L339.2 341.4 L339.4 345.4 L339.5 349.6 L338.9 353.2 L337.2 355.7 L334.4 357.0 L330.8 357.1 L326.7 356.5 L322.7 355.7 L319.2 355.4 L316.6 356.2 L314.7 358.3 L313.5 361.6 L312.6 365.6 L311.4 369.5 L309.8 372.8 L307.5 374.8 L304.5 375.2 L301.0 374.3 L297.2 372.6 L293.6 370.7 L290.3 369.4 L287.6 369.5 L285.2 371.0 L283.1 373.8 L281.1 377.3 L278.9 380.8 L276.4 383.5 L273.6 384.7 L270.6 384.3 L267.5 382.5 L264.4 379.7 L261.5 376.9 L258.7 374.8 L256.0 374.0 L253.3 374.8 L250.5 376.9 L247.6 379.7 L244.5 382.5 L241.4 384.3 L238.4 384.7 L235.6 383.5 L233.1 380.8 L230.9 377.3 L228.9 373.8 L226.8 371.0 L224.4 369.5 L221.7 369.4 L218.4 370.7 L214.8 372.6 L211.0 374.3 L207.5 375.2 L204.5 374.8 L202.2 372.8 L200.6 369.5 L199.4 365.6 L198.5 361.6 L197.3 358.3 L195.4 356.2 L192.8 355.4 L189.3 355.7 L185.3 356.5 L181.2 357.1 L177.6 357.0 L174.8 355.7 L173.1 353.2 L172.5 349.6 L172.6 345.4 L172.8 341.4 L172.5 337.9 L171.4 335.3 L169.0 333.8 L165.6 333.1 L161.5 332.7 L157.4 332.2 L154.0 331.1 L151.7 329.0 L150.8 326.1 L151.2 322.5 L152.4 318.6 L153.8 314.7 L154.5 311.3 L154.1 308.5 L152.3 306.4 L149.2 304.7 L145.4 303.2 L141.7 301.6 L138.7 299.5 L137.0 296.9 L137.0 293.9 L138.4 290.5 L140.7 287.1 L143.1 283.8 L144.8 280.7 L145.1 277.9 L144.0 275.4 L141.5 272.9 L138.3 270.4 L135.1 267.8 L132.8 264.9 L132.0 262.0 L132.8 259.1 L135.1 256.2 L138.3 253.6 L141.5 251.1 L144.0 248.6 L145.1 246.1 L144.8 243.3 L143.1 240.2 L140.7 236.9 L138.4 233.5 L137.0 230.1 L137.0 227.1 L138.7 224.5 L141.7 222.4 L145.4 220.8 L149.2 219.3 L152.3 217.6 L154.1 215.5 L154.5 212.7 L153.8 209.3 L152.4 205.4 L151.2 201.5 L150.8 197.9 L151.7 195.0 L154.0 192.9 L157.4 191.8 L161.5 191.3 L165.6 190.9 L169.0 190.2 L171.4 188.7 L172.5 186.1 L172.8 182.6 L172.6 178.6 L172.5 174.4 L173.1 170.8 L174.8 168.3 L177.6 167.0 L181.2 166.9 L185.3 167.5 L189.3 168.3 L192.8 168.6 L195.4 167.8 L197.3 165.7 L198.5 162.4 L199.4 158.4 L200.6 154.5 L202.2 151.2 L204.5 149.2 L207.5 148.8 L211.0 149.7 L214.8 151.4 L218.4 153.3 L221.7 154.6 L224.4 154.5 L226.8 153.0 L228.9 150.2 L230.9 146.7 L233.1 143.2 L235.6 140.5 L238.4 139.3 L241.4 139.7 L244.5 141.5 L247.6 144.3 L250.5 147.1 L253.3 149.2 L256.0 150.0 L258.7 149.2 L261.5 147.1 L264.4 144.3 L267.5 141.5 L270.6 139.7 L273.6 139.3 L276.4 140.5 L278.9 143.2 L281.1 146.7 L283.1 150.2 L285.2 153.0 L287.6 154.5 L290.3 154.6 L293.6 153.3 L297.2 151.4 L301.0 149.7 L304.5 148.8 L307.5 149.2 L309.8 151.2 L311.4 154.5 L312.6 158.4 L313.5 162.4 L314.7 165.7 L316.6 167.8 L319.2 168.6 L322.7 168.3 L326.7 167.5 L330.8 166.9 L334.4 167.0 L337.2 168.3 L338.9 170.8 L339.5 174.4 L339.4 178.6 L339.2 182.6 L339.5 186.1 L340.6 188.7 L343.0 190.2 L346.4 190.9 L350.5 191.3 L354.6 191.8 L358.0 192.9 L360.3 195.0 L361.2 197.9 L360.8 201.5 L359.6 205.4 L358.2 209.3 L357.5 212.7 L357.9 215.5 L359.7 217.6 L362.8 219.3 L366.6 220.8 L370.3 222.4 L373.3 224.5 L375.0 227.1 L375.0 230.1 L373.6 233.5 L371.3 236.9 L368.9 240.2 L367.2 243.3 L366.9 246.1 L368.0 248.6 L370.5 251.1 L373.7 253.6 L376.9 256.2 L379.2 259.1 L380.0 262.0Z" fill="url(#wax)" stroke="#3f0e11" stroke-width="2"/><g fill="#9a3540"><circle cx="357.0" cy="262.0" r="2.6"/><circle cx="354.1" cy="286.2" r="2.6"/><circle cx="345.4" cy="308.9" r="2.6"/><circle cx="331.6" cy="329.0" r="2.6"/><circle cx="313.4" cy="345.1" r="2.6"/><circle cx="291.8" cy="356.4" r="2.6"/><circle cx="268.2" cy="362.3" r="2.6"/><circle cx="243.8" cy="362.3" r="2.6"/><circle cx="220.2" cy="356.4" r="2.6"/><circle cx="198.6" cy="345.1" r="2.6"/><circle cx="180.4" cy="329.0" r="2.6"/><circle cx="166.6" cy="308.9" r="2.6"/><circle cx="157.9" cy="286.2" r="2.6"/><circle cx="155.0" cy="262.0" r="2.6"/><circle cx="157.9" cy="237.8" r="2.6"/><circle cx="166.6" cy="215.1" r="2.6"/><circle cx="180.4" cy="195.0" r="2.6"/><circle cx="198.6" cy="178.9" r="2.6"/><circle cx="220.2" cy="167.6" r="2.6"/><circle cx="243.8" cy="161.7" r="2.6"/><circle cx="268.2" cy="161.7" r="2.6"/><circle cx="291.8" cy="167.6" r="2.6"/><circle cx="313.4" cy="178.9" r="2.6"/><circle cx="331.6" cy="195.0" r="2.6"/><circle cx="345.4" cy="215.1" r="2.6"/><circle cx="354.1" cy="237.8" r="2.6"/></g><circle cx="256" cy="262" r="91" fill="none" stroke="#4c1013" stroke-width="3.5"/><circle cx="256" cy="262" r="87" fill="none" stroke="#b44a53" stroke-width="2"/><path d="M206 238 L196 194 L228 214 C246 206 266 206 284 214 L316 194 L306 238 C318 264 310 300 256 324 C202 300 194 264 206 238Z" fill="#8f2a31" stroke="#4c1013" stroke-width="2.5" stroke-linejoin="round"/><path d="M214 228 C230 219 244 221 254 233 M298 228 C282 219 268 221 258 233" fill="none" stroke="#d29a90" stroke-width="2.4" stroke-linecap="round"/><circle cx="232" cy="250" r="22" fill="#6a1a1f" stroke="#d29a90" stroke-width="3"/><circle cx="280" cy="250" r="22" fill="#6a1a1f" stroke="#d29a90" stroke-width="3"/><circle cx="232" cy="252" r="9.5" fill="#24090b"/><circle cx="280" cy="252" r="9.5" fill="#24090b"/><circle cx="236" cy="246" r="3.2" fill="#f0d2c8"/><circle cx="284" cy="246" r="3.2" fill="#f0d2c8"/><path d="M249 272 H263 L256 293Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.5" stroke-linejoin="round"/><path d="M234 302 l8 6 l8 -6 M262 302 l8 6 l8 -6" fill="none" stroke="#4c1013" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="206" cy="188" rx="40" ry="13" transform="rotate(-32 206 188)" fill="#ffffff" fill-opacity=".15"/></svg>';
let desk = null, badge = null;
function iconPng() {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(img, 0, 0, 256, 256); ok(c.toDataURL('image/png')); };
    img.onerror = fail;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ICON_SVG);
  });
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
    iconPng().then(u => desk.app?.dock?.setIcon(u)).catch(() => {});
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
