// Self-hosted edition: a sign-in screen, then a stand-in for the claude.ai runtime
// (window.claude.use) backed by this server, so app.js runs unchanged.
(() => {
  'use strict';
  window.TRACKER_SELFHOST = true;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const codeFor = s => s === 401 ? 'unauthenticated' : s === 404 || s === 400 ? 'invalid_argument' : s === 409 ? 'quota_exceeded' : s === 413 || s === 429 ? 'resource_exhausted' : s === 415 ? 'unsupported_type' : 'unavailable';
  async function api(method, url, body, rawType) {
    const headers = { 'x-tracker': '1' };
    if (rawType) headers['content-type'] = rawType; else if (body !== undefined) headers['content-type'] = 'application/json';
    let r;
    try { r = await fetch(url, { method, credentials: 'same-origin', headers, body: body === undefined ? undefined : rawType ? body : JSON.stringify(body) }); }
    catch { throw { code: 'unavailable', message: 'Network error' }; }
    let j = null; try { j = await r.json(); } catch {}
    if (r.status === 401 && signedIn) { location.reload(); }
    if (!r.ok) throw { code: j?.code && j.code !== 'forbidden' ? j.code : codeFor(r.status), message: j?.error || r.statusText, status: r.status };
    return j;
  }
  const q = p => encodeURIComponent(p);

  // ---- a small document store with live-ish snapshots (polling) ----
  const subs = new Set();
  const snapDoc = (id, data) => ({ id, exists: data != null, data: () => data == null ? undefined : clone(data), metadata: { fromCache: false, hasPendingWrites: false } });
  async function fetchCol(path, ord, lim) {
    const r = await api('GET', '/api/col?path=' + q(path));
    let docs = r.docs;
    if (ord) { const [f, dir] = ord; docs = docs.slice().sort((a, b) => { const x = a.data?.[f], y = b.data?.[f]; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'desc' ? -1 : 1); }); }
    else docs = docs.slice().sort((a, b) => a.id < b.id ? -1 : 1);
    if (lim) docs = docs.slice(0, lim);
    const snaps = docs.map(d => snapDoc(d.id, d.data));
    return { docs: snaps, size: snaps.length, empty: !snaps.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
  }
  async function refresh(s) {
    try {
      const snap = s.kind === 'doc' ? await docRef(s.path).get() : await fetchCol(s.path, s.ord, s.lim);
      const key = JSON.stringify(s.kind === 'doc' ? snap.data() ?? null : snap.docs.map(d => [d.id, d.data()]));
      if (s.alive && key !== s.last) { s.last = key; s.next(snap); }
    } catch (e) { if (s.alive && !s.reported && e.code !== 'unavailable') { s.reported = true; s.err?.(e); } }
  }
  function subscribe(path, kind, opts, next, err) {
    const s = Object.assign({ path, kind, next, err, alive: true, last: null }, opts);
    subs.add(s); refresh(s);
    return () => { s.alive = false; subs.delete(s); };
  }
  function poke(path) {
    const parent = path.split('/').slice(0, -1).join('/');
    for (const s of subs) if (s.path === path || s.path === parent) refresh(s);
  }
  setInterval(() => { if (document.visibilityState === 'visible') subs.forEach(refresh); }, 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') subs.forEach(refresh); });
  function docRef(path) {
    const id = path.split('/').pop();
    return {
      id, path,
      get: async () => { const r = await api('GET', '/api/doc?path=' + q(path)); return snapDoc(id, r.exists ? r.data : null); },
      set: async v => { await api('PUT', '/api/doc?path=' + q(path), v); poke(path); },
      update: async v => { await api('PATCH', '/api/doc?path=' + q(path), v); poke(path); },
      delete: async () => { await api('DELETE', '/api/doc?path=' + q(path)); poke(path); },
      onSnapshot: (next, err) => subscribe(path, 'doc', {}, next, err),
      collection: c => colRef(path + '/' + c)
    };
  }
  function colRef(path, ord, lim) {
    const c = {
      path,
      doc: id => docRef(path + '/' + (id || rid())),
      add: async v => { const r = c.doc(); await r.set(v); return r; },
      orderBy: (f, dir) => colRef(path, [f, dir || 'asc'], lim),
      limit: n => colRef(path, ord, n),
      where: () => { throw new TypeError('where() is not available in the self-hosted edition'); },
      get: () => fetchCol(path, ord, lim),
      onSnapshot: (next, err) => subscribe(path, 'col', { ord, lim }, next, err)
    };
    return c;
  }
  const db = { doc: docRef, collection: p => colRef(p) };

  let me = null, signedIn = false;
  const user = {
    id: async () => me?.id ?? null,
    me: async () => ({ id: me?.id ?? null, name: me?.username || '', email: null, isOwner: me?.role === 'owner', canEdit: true, avatarUrl: '', color: '#7a1f24' }),
    isOwner: async () => me?.role === 'owner', canEdit: async () => true, can: async () => true,
    profiles: async ids => Object.fromEntries([].concat(ids).map(i => [i, { id: i, name: i === me?.id ? me.username : '', isMe: i === me?.id, avatarUrl: '', color: '#7a1f24', email: null, guest: false, roles: null }])),
    search: async () => []
  };
  const assets = {
    upload: async blob => api('POST', '/api/assets', blob, blob.type || 'application/octet-stream'),
    delete: async id => { await api('DELETE', '/api/assets/' + q(id)); },
    list: async () => ({ assets: [], usage: null })
  };
  window.claude = { use: async name => ({ db, user, assets })[name] ?? null };

  // ---- sign in ----
  const style = document.createElement('style');
  style.textContent = `input[type=password]{font-size:17px;min-height:46px;border:1px solid var(--rule);border-radius:1px;background:#fdf9f0;color:#2a211b;padding:0 12px;width:100%;box-shadow:inset 0 1px 3px rgba(80,55,25,.14)}
.whoami{font:italic 15px var(--bd);color:#c2b192}.authbox{max-width:480px;margin-top:22px}.authbox .chips{margin-bottom:6px}`;
  document.head.append(style);
  function showSignIn(mode = 'in', msg = '') {
    const st = $('#sync'); if (st) { st.className = ''; st.lastElementChild.textContent = 'Not signed in'; }
    $('#view').innerHTML = `<section class="band"><div class="wrap"><h1>${mode === 'in' ? 'Sign in' : 'Create your account'}</h1>
      <p class="lede">Your papers are private to your account and sync wherever you sign in.</p>
      <form class="form authbox" id="auth" novalidate>
        <div class="chips"><button type="button" class="chip" data-mode="in" aria-pressed="${mode === 'in'}">Sign in</button><button type="button" class="chip" data-mode="up" aria-pressed="${mode === 'up'}">Create account</button></div>
        <label class="f">Username<input id="au" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label class="f">Password<input id="ap" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required></label>
        ${mode === 'up' ? '<label class="f">Invite code<input id="ai" autocomplete="off" autocapitalize="none" spellcheck="false" required></label><p class="sm mut">Ask whoever runs this tracker for the invite code.</p>' : ''}
        <p class="warnline" id="aerr" role="alert">${esc(msg)}</p>
        <div><button class="btn pri" id="ago">${mode === 'in' ? 'Sign in' : 'Create account'}</button></div>
      </form></div></section>`;
    $('#auth').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) showSignIn(b.dataset.mode); });
    $('#auth').addEventListener('submit', async e => {
      e.preventDefault();
      const go = $('#ago'); go.disabled = true; $('#aerr').textContent = '';
      try {
        const body = { username: $('#au').value, password: $('#ap').value };
        if (mode === 'up') body.invite = $('#ai').value.trim();
        const r = await api('POST', mode === 'in' ? '/api/login' : '/api/signup', body);
        start(r.user);
      } catch (err) { $('#aerr').textContent = err.message || 'Something went wrong – try again.'; go.disabled = false; }
    });
    setTimeout(() => $('#au')?.focus(), 50);
  }
  function start(u) {
    me = u; signedIn = true;
    const head = $('claude-header');
    head.insertAdjacentHTML('afterbegin', `<span class="whoami">Signed in as ${esc(u.username)}</span><button type="button" class="btn small ghost" id="signout">Sign out</button>`);
    $('#signout').onclick = async () => { try { await api('POST', '/api/logout', {}); } catch {} location.hash = ''; location.reload(); };
    $('#view').innerHTML = '<div class="loading">Opening the ledger…</div>';
    const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s);
  }
  fetch('/api/me', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(j => j?.user ? start(j.user) : showSignIn()).catch(() => showSignIn('in', "Can't reach the tracker right now."));
})();
