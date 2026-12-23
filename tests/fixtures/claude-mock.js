// Test stand-in for the claude.ai runtime (window.claude): an in-memory db, a user, Claude (sample) with
// canned answers, photo uploads and the desktop API. Set window.__aiError = 'rate_limited' (etc.) to make Claude fail.
(() => {
  const store = new Map(); const subs = new Set();
  const segs = p => p.split('/');
  const notify = () => setTimeout(() => subs.forEach(f => f()), 5);
  const snapDoc = (path) => { const d = store.get(path); return { id: segs(path).pop(), exists: !!d, data: () => d && JSON.parse(JSON.stringify(d)), metadata: { fromCache: false, hasPendingWrites: false } }; };
  const docRef = path => ({ id: segs(path).pop(), path,
    get: async () => snapDoc(path),
    set: async v => { store.set(path, JSON.parse(JSON.stringify(v))); notify(); },
    update: async v => { const cur = store.get(path); if (!cur) throw { code: 'invalid_argument', message: 'missing' }; const deep = (t, u) => { for (const k in u) { if (u[k] && typeof u[k] === 'object' && !Array.isArray(u[k]) && t[k] && typeof t[k] === 'object') deep(t[k], u[k]); else t[k] = JSON.parse(JSON.stringify(u[k])); } return t; }; store.set(path, deep(cur, v)); window.__updates = (window.__updates || 0) + 1; notify(); },
    delete: async () => { store.delete(path); notify(); },
    onSnapshot(next) { const f = () => next(snapDoc(path)); subs.add(f); setTimeout(f, 30); return () => subs.delete(f); },
    collection: c => colRef(path + '/' + c) });
  const colRef = (path, ord) => { const q = {
    path, doc: id => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
    orderBy: (f, dir) => colRef(path, [f, dir]), limit: () => q, where: () => q,
    _docs() { let ds = [...store.keys()].filter(k => k.startsWith(path + '/') && segs(k).length === segs(path).length + 1).map(snapDoc); if (ord) ds.sort((a, b) => (a.data()[ord[0]] - b.data()[ord[0]]) * (ord[1] === 'desc' ? -1 : 1)); return ds; },
    get: async () => { const docs = q._docs(); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } }; },
    onSnapshot(next) { const f = () => { const docs = q._docs(); next({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }); }; subs.add(f); setTimeout(f, 30); return () => subs.delete(f); } }; return q; };
  const db = { doc: docRef, collection: p => colRef(p) }; window.__store = store;
  const user = { id: async () => 'u_test', isOwner: async () => true, canEdit: async () => true, can: async () => true };
  window.__calls = [];
  const fail = () => { if (window.__aiError) throw { code: window.__aiError }; };
  const sample = async (input, opts = {}) => { window.__calls.push({ input, opts }); fail(); const text = 'KEY POINTS\n1. The angle at the centre is twice the angle at the circumference.\n2. Angles in the same segment are equal.\n\nPRACTICE\n1. Find angle x. [3]\n\nMARK SCHEME\n1. x = 54° [3]'; opts.onText?.({ text, delta: text }); return { text, truncated: false }; };
  sample.limits = async () => ({ maxPromptBytes: 262144, webSearch: true, images: { maxCount: 4, maxInputBytes: 2e7, mediaTypes: ['image/jpeg'] } });
  sample.json = async (input, opts = {}) => { window.__calls.push({ input, opts, json: true }); fail();
    if (/list every question part/.test(input)) return { found: true, questions: [{ q: '1(a)', marks: 2, topic: 'Ratio' }, { q: '1(b)', marks: 3, topic: 'Kinematics (speed, velocity & acceleration)' }, { q: '2', marks: 4, topic: 'not a real topic' }, { q: '3(a)', marks: 5, topic: 'Circle theorems' }, { q: '', marks: 3 }, { q: '4', marks: 99 }], sourceUrl: 'https://www.ocr.org.uk/qp.pdf', note: 'mock' };
    if (/most likely reasons they lost/.test(input)) return { why: ['m_working', 'careless', 'bogus_id'], explanation: 'The mark scheme gave method marks for showing the ratio split; you wrote only the final answer.', fix: 'Write every step, even when it feels obvious.', basedOnAnswer: /attached photo/.test(input) && opts.images?.length > 0 };
    if (/grade boundaries/.test(input)) return { outOf: 100, perPaper: true, boundaries: { 9: 78, 8: 68, 7: 58, 6: 47, 5: 36, 4: 25, 3: 19 }, sourceUrl: 'https://www.ocr.org.uk/boundaries.pdf', note: 'June 2023 component boundaries' };
    if (/revision plan/.test(input)) return { headline: 'Fix circle theorems and stop careless slips', summary: 'You lose most marks on circle theorems.', priorities: [{ subject: 'Maths', topic: 'Circle theorems', why: 'Biggest loss', actions: ['Learn the 8 theorems', 'Do 10 exam questions'] }], week: [{ day: 'Day 1', tasks: [{ subject: 'Maths', task: 'Circle theorems flashcards', mins: 30 }] }], technique: ['Check arithmetic'], redoFirst: ['Paper 4 Q7'] };
    return { questionPaperUrl: 'https://www.ocr.org.uk/qp.pdf', markSchemeUrl: 'https://www.ocr.org.uk/ms.pdf', examinerReportUrl: '', question: 'Q7 asks for an angle using circle theorems.', topic: 'Circle theorems', maxMarks: 4, confidence: 'medium', note: '<b>not html</b>' }; };
  const assets = { upload: async b => ({ id: 'a' + Math.random().toString(36).slice(2, 8), url: '/x', sizeBytes: b.size, contentType: 'image/jpeg' }), delete: async () => {}, list: async () => ({ assets: [] }) };
  window.__desk = { icon: null, menu: null, badges: [] };
  let installed = false;
  const install = { state: async () => installed ? 'installed' : 'available', request: async () => { installed = true; return 'installed'; }, open: async () => 'opened' };
  const desktop = window.__deskMode === 'app'
    ? { install, window: {}, app: { dock: { setIcon: async u => { window.__desk.icon = u; return { written: true }; }, setBadge: async t => { window.__desk.badges.push(t); return true; } } }, Menu: { setApplicationMenu: async m => { window.__desk.menu = m; } } }
    : window.__deskMode === 'browser' ? { install } : null;
  const caps = { db, user, sample, assets, desktop };
  window.claude = { use: async n => (await new Promise(r => setTimeout(r, 50)), caps[n] ?? null) };
})();
