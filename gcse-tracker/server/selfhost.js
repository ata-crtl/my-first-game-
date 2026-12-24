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
  // ---- Claude: the server runs it (Claude Code for the owner, or the person's own API key) ----
  const blobImage = b => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => { const [head, data] = String(r.result).split(','); ok({ type: (/data:([^;]+)/.exec(head) || [])[1] || b.type || 'image/jpeg', data }); };
    r.onerror = () => no({ code: 'image_rejected' }); r.readAsDataURL(b);
  });
  async function ask(prompt, opts = {}, json) {
    const images = opts.images ? await Promise.all([].concat(opts.images).slice(0, 4).map(blobImage)) : [];
    let r;
    try { r = await fetch('/api/ai', { method: 'POST', credentials: 'same-origin', signal: opts.signal, headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: JSON.stringify({ prompt, json, web: !!opts.webSearch, images }) }); }
    catch { throw { code: opts.signal?.aborted ? 'cancelled' : 'unavailable' }; }
    if (!r.ok) { let j = null; try { j = await r.json(); } catch {} throw { code: j?.code || codeFor(r.status), message: j?.error }; }
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '', text = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (!line.trim()) continue;
          const m = JSON.parse(line);
          if (m.error) throw { code: m.error, text };
          if (m.done) { if (!json) opts.onText?.({ text: m.text }); return json ? m.json : m.text; }
          if (typeof m.text === 'string') { text = m.text; opts.onText?.({ text }); }
        }
      }
    } catch (e) { if (opts.signal?.aborted) throw { code: 'cancelled' }; throw e?.code ? e : { code: 'unavailable', text }; }
    throw { code: opts.signal?.aborted ? 'cancelled' : 'unavailable', text };
  }
  const sample = (prompt, opts) => ask(prompt, opts, false);
  sample.json = (prompt, opts) => ask(prompt, opts, true);
  sample.limits = async () => ({ images: { maxCount: 4 } });

  window.claude = { use: async name => name === 'sample' ? (me?.ai ? sample : null) : ({ db, user, assets })[name] ?? null };

  // ---- Subjects page: the "Claude features" settings ----
  const AI_MSG = { bad_key: "Anthropic didn't accept your key.", billing: 'Your Anthropic account needs credit.', rate_limited: "You've hit a usage limit – try again later.", session_expired: 'Claude Code is signed out – run claude on the tracker computer to sign in.', not_available: "Claude Code wasn't found on the tracker computer.", timeout: 'Claude took too long.', refused: "Claude couldn't help with that." };
  async function fillAiSettings(el) {
    el.dataset.ready = '1';
    el.innerHTML = '<h2>Claude features</h2><p class="mut">Checking…</p>';
    let st;
    try { st = await api('GET', '/api/ai/status'); } catch { el.innerHTML = '<h2>Claude features</h2><p class="mut">Couldn\'t check right now.</p>'; return; }
    const what = '<p class="mut" style="margin:8px 0 14px">Finding grade boundaries, reading photos, Let Claude work it out, Practise and the 7-day revision plan.</p>';
    const keyForm = st.hasKey
      ? `<p>Your API key ending <b>${esc(st.keyEnd)}</b> is saved. It's only used for your account, and Anthropic bills you per use.</p>
         <div class="chips" style="margin-top:10px"><button type="button" class="btn" id="aitest">Test it</button><button type="button" class="btn ghost" id="akdel">Remove key</button></div>`
      : `<p>Add your own Anthropic API key to switch these on. It's only used for your account and is billed per use to your Anthropic account, separately from any Claude subscription.</p>
         <ol class="sm" style="margin:8px 0 12px"><li>Sign in at <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a>.</li><li>Add some credit under <b>Billing</b>.</li><li>Create a key under <b>API keys</b> and paste it here.</li></ol>
         <form class="form" id="akform" novalidate style="max-width:480px"><label class="f">API key<input type="password" id="akey" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"></label><div><button class="btn pri" id="aksave">Save key</button></div></form>`;
    let body;
    if (st.route === 'code') body = `<p>Connected through <b>Claude Code</b> on the tracker computer, using your own Claude plan. Only your account uses it; everyone else adds their own key.</p>
      <div class="chips" style="margin-top:10px"><button type="button" class="btn" id="aitest">Test it</button></div>`;
    else if (st.owner && !st.hasKey) body = `<p>To use your Claude plan, install Claude Code on the computer running the tracker, run <code>claude</code> once there to sign in, then restart the tracker.</p><p class="sm mut" style="margin:8px 0 14px">Or use an API key instead:</p>${keyForm}`;
    else body = keyForm;
    el.innerHTML = `<h2>Claude features</h2>${what}${body}<p class="warnline" id="aimsg" role="status" style="margin-top:10px"></p>`;
    const msg = t => { const m = el.querySelector('#aimsg'); if (m) m.textContent = t; };
    el.querySelector('#aitest')?.addEventListener('click', async e => {
      const btn = e.currentTarget; btn.disabled = true; msg('Asking Claude…');
      try { const r = await sample.json('Reply with only this JSON: {"ok": true}'); msg(r?.ok ? 'Working – Claude answered.' : 'Claude answered, but oddly. Try again.'); }
      catch (err) { msg(AI_MSG[err.code] || 'Something went wrong reaching Claude.'); }
      btn.disabled = false;
    });
    el.querySelector('#akdel')?.addEventListener('click', async () => {
      try { await api('DELETE', '/api/ai/key'); location.reload(); } catch (err) { msg(err.message || 'Couldn\'t remove it.'); }
    });
    if (st.owner) fillSignupSettings(el);
    fillAccountSettings(el);
    el.querySelector('#akform')?.addEventListener('submit', async e => {
      e.preventDefault();
      const b = el.querySelector('#aksave'); b.disabled = true; msg('Checking the key with Anthropic…');
      try { const r = await api('PUT', '/api/ai/key', { key: el.querySelector('#akey').value }); msg(r.note || 'Saved. Switching Claude features on…'); setTimeout(() => location.reload(), r.note ? 2500 : 600); }
      catch (err) { msg(err.message || 'Couldn\'t save it.'); b.disabled = false; }
    });
  }
  // Your account: change your password (it signs you out on your other devices).
  function fillAccountSettings(el) {
    const box = document.createElement('div'); box.id = 'acctset'; box.style.marginTop = '32px'; el.append(box);
    box.innerHTML = `<h2>Your account</h2><p class="mut" style="margin:8px 0 12px">Signed in as <b>${esc(me.username)}</b>${me.role === 'owner' ? ' – the owner' : ''}.</p>
      <details><summary><b>Change password</b></summary>
      <form class="form" id="pwform" novalidate style="max-width:420px;margin-top:12px">
        <label class="f">Current password<input type="password" id="pwcur" autocomplete="current-password" required></label>
        <label class="f">New password<input type="password" id="pwnew" autocomplete="new-password" minlength="8" required></label>
        <p class="sm mut">At least 8 characters. You'll stay signed in here and be signed out on your other devices.</p>
        <p class="warnline" id="pwmsg" role="status"></p>
        <div><button class="btn pri" id="pwgo">Change password</button></div>
      </form></details><p class="sm" id="pwok" role="status" style="margin-top:8px"></p>`;
    box.querySelector('#pwform').addEventListener('submit', async e => {
      e.preventDefault();
      const go = box.querySelector('#pwgo'), msg = box.querySelector('#pwmsg'), ok = box.querySelector('#pwok'); go.disabled = true; msg.textContent = ''; ok.textContent = '';
      try {
        const r = await api('POST', '/api/password', { current: box.querySelector('#pwcur').value, next: box.querySelector('#pwnew').value });
        box.querySelector('#pwform').reset(); box.querySelector('details').open = false;
        ok.textContent = r.signedOut ? `Password changed. Signed out on ${r.signedOut} other device${r.signedOut === 1 ? '' : 's'}.` : 'Password changed.';
      } catch (err) { msg.textContent = err.message || 'Couldn’t change it – try again.'; }
      go.disabled = false;
    });
  }
  async function fillSignupSettings(el) {
    const box = document.createElement('div'); box.id = 'signupset'; box.style.marginTop = '32px'; el.append(box);
    let st;
    try { st = await api('GET', '/api/admin/accounts'); }
    catch (err) { box.innerHTML = `<h2>Accounts</h2><p class="warnline">${esc(err.message || "Couldn't load this.")}</p>`; return; }
    box.innerHTML = `<h2>Accounts</h2><p class="mut" style="margin:8px 0 10px">${st.accounts} of ${st.max} accounts used.</p>
      <p class="sm">Anyone with the link can make an account – no invite code. To keep spam down: 5 new accounts per visitor per hour, ${st.max} accounts in all, ${st.photoMB} MB of photos and paper files each, and a trap that catches simple bots.</p>`;
  }
  new MutationObserver(() => { const el = document.getElementById('aiset'); if (el && !el.dataset.ready) fillAiSettings(el); })
    .observe(document.getElementById('view'), { childList: true, subtree: true });

  // ---- sign in ----
  const style = document.createElement('style');
  style.textContent = `input[type=password]{font-size:17px;min-height:46px;border:1px solid var(--rule);border-radius:1px;background:#fdf9f0;color:#2a211b;padding:0 12px;width:100%;box-shadow:inset 0 1px 3px rgba(80,55,25,.14)}
.whoami{font:italic 15px var(--bd);color:#c2b192}.hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}.authbox{max-width:480px;margin-top:22px}.authbox .chips{margin-bottom:6px}`;
  document.head.append(style);
  let needsSetup = false;
  function showSignIn(mode = 'in', msg = '') {
    const st = $('#sync'); if (st) { st.className = ''; st.lastElementChild.textContent = 'Not signed in'; }
    $('#view').innerHTML = `<section class="band"><div class="wrap"><h1>${mode === 'in' ? 'Sign in' : 'Create your account'}</h1>
      <p class="lede">Your papers are private to your account and sync wherever you sign in.</p>
      <form class="form authbox" id="auth" novalidate>
        <div class="chips"><button type="button" class="chip" data-mode="in" aria-pressed="${mode === 'in'}">Sign in</button><button type="button" class="chip" data-mode="up" aria-pressed="${mode === 'up'}">Create account</button></div>
        <label class="f">Username<input id="au" autofocus autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label class="f">Password<input id="ap" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required></label>
        ${mode === 'up' && needsSetup ? '<label class="f">Setup code<input id="asetup" autocomplete="off" autocapitalize="none" spellcheck="false" required></label><p class="sm mut">This is the first account on this tracker, so it becomes the owner. The setup code was shown where the tracker was started (the terminal, or the install summary). Nobody needs a code after this.</p>' : ''}
        ${mode === 'up' ? '<div class="hp" aria-hidden="true"><label>Website<input id="aw" tabindex="-1" autocomplete="off"></label></div>' : ''}
        <p class="warnline" id="aerr" role="alert">${esc(msg)}</p>
        <div><button class="btn pri" id="ago">${mode === 'in' ? 'Sign in' : 'Create account'}</button></div>
      </form></div></section>`;
    $('#auth').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) showSignIn(b.dataset.mode); });
    $('#auth').addEventListener('submit', async e => {
      e.preventDefault();
      const go = $('#ago'); go.disabled = true; $('#aerr').textContent = '';
      try {
        const body = { username: $('#au').value, password: $('#ap').value };
        if (mode === 'up') { body.setup = $('#asetup')?.value.trim() || ''; body.website = $('#aw')?.value || ''; }
        const r = await api('POST', mode === 'in' ? '/api/login' : '/api/signup', body);
        start(r.user);
      } catch (err) { $('#aerr').textContent = err.message || 'Something went wrong – try again.'; go.disabled = false; }
    });
    $('#au')?.focus();
  }
  function start(u) {
    me = u; signedIn = true;
    const head = $('claude-header');
    head.insertAdjacentHTML('afterbegin', `<span class="whoami">Signed in as ${esc(u.username)}</span><button type="button" class="btn small ghost" id="signout">Sign out</button>`);
    $('#signout').onclick = async () => { try { await api('POST', '/api/logout', {}); } catch {} location.hash = ''; location.reload(); };
    $('#view').innerHTML = '<div class="loading">Opening the ledger…</div>';
    const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s);
  }
  fetch('/api/me', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null)
    .then(async j => { if (j?.user) return start(j.user); needsSetup = await fetch('/api/signup-info').then(r => r.json()).then(x => !!x.needsSetup).catch(() => false); showSignIn(needsSetup ? 'up' : 'in'); })
    .catch(() => showSignIn('in', "Can't reach the tracker right now."));
})();
