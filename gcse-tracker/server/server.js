#!/usr/bin/env node
// Self-hosted GCSE paper tracker: serves the same app as the claude.ai version, with
// accounts (anyone with the link can sign up) and each person's papers stored privately on this machine.
// Needs Node.js 20 or newer, and `npm install` once (for the Anthropic SDK).
'use strict';
const http = require('http'), fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto');
const ai = require('./ai');

const APP = path.resolve(__dirname, '..');
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PORT = +process.env.PORT || 8787;
const HOST = process.env.HOST || '127.0.0.1';
const LIMIT = { doc: 256 * 1024, asset: 8 * 1024 * 1024, pdf: 25 * 1024 * 1024, docs: 5000, userBytes: 20 * 1024 * 1024, assetBytes: 150 * 1024 * 1024 };
// Sign-ups can be opened to anyone (the owner's choice), so the server protects itself either way.
const MAX_ACCOUNTS = +process.env.MAX_ACCOUNTS || 300;
const MIN_FREE = { photos: 1024 ** 3, papers: 200 * 1024 ** 2 }; // stop accepting new data well before the disk fills
const SESSION_MS = 30 * 24 * 3600 * 1000;
const FILE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };
// A file must really be what it says it is: checked from its first bytes, not just its label.
const MAGIC = {
  jpg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  gif: b => b.subarray(0, 4).toString('latin1') === 'GIF8',
  webp: b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  pdf: b => b.subarray(0, 5).toString('latin1') === '%PDF-',
};

// ---------- storage: JSON files, written atomically one at a time ----------
for (const d of ['docs', 'assets']) fs.mkdirSync(path.join(DATA, d), { recursive: true, mode: 0o700 });
const readJson = (file, def) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return def; } };
const queues = new Map();
function writeJson(file, obj) {
  const body = JSON.stringify(obj);
  const next = (queues.get(file) || Promise.resolve()).catch(() => {}).then(async () => {
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, body, { mode: 0o600 }); await fsp.rename(tmp, file);
  });
  queues.set(file, next);
  return next;
}
const F = { config: path.join(DATA, 'config.json'), users: path.join(DATA, 'users.json'), sessions: path.join(DATA, 'sessions.json'), keys: path.join(DATA, 'keys.json') };
const config = readJson(F.config, {});
delete config.invite; delete config.openSignup; // sign-ups no longer need an invite code
const users = readJson(F.users, { list: [] });
// Anyone can sign up. Only the very first account (which becomes the owner) needs a one-time setup code,
// shown where the tracker was started, so a stranger can't claim a brand-new tracker first.
if (users.list.length) delete config.setupCode;
else config.setupCode = process.env.OWNER_SETUP_CODE || config.setupCode || crypto.randomBytes(6).toString('base64url');
writeJson(F.config, config);
const sessions = readJson(F.sessions, {});
const keys = readJson(F.keys, {}); // uid -> that person's own Anthropic API key; never sent back to a browser
for (const [k, s] of Object.entries(sessions)) if (s.exp < Date.now()) delete sessions[k];

const docCache = new Map();
const docFile = uid => path.join(DATA, 'docs', uid + '.json');
const docsOf = uid => { if (!docCache.has(uid)) docCache.set(uid, readJson(docFile(uid), {})); return docCache.get(uid); };
const saveDocs = uid => writeJson(docFile(uid), docsOf(uid));

// ---------- accounts and sessions ----------
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const findUser = name => users.list.find(u => u.username === name);
// Which Claude route an account gets: the owner uses Claude Code on this computer; anyone with their own key uses that.
const aiRoute = u => (u.role === 'owner' && ai.claudeCodeInfo()) ? 'code' : keys[u.id] ? 'key' : null;
const publicUser = u => ({ id: u.id, username: u.username, role: u.role, ai: aiRoute(u) });
async function newSession(res, req, u) {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions[sha(token)] = { uid: u.id, exp: Date.now() + SESSION_MS };
  await writeJson(F.sessions, sessions);
  res.setHeader('Set-Cookie', cookie('gt_session', token, SESSION_MS / 1000, req));
}
function cookie(name, value, maxAge, req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || /https/.test(req.headers['cf-visitor'] || '');
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAge)}${secure ? '; Secure' : ''}`;
}
function sessionUser(req) {
  const m = /(?:^|;\s*)gt_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const s = sessions[sha(m[1])];
  if (!s || s.exp < Date.now()) return null;
  return users.list.find(u => u.id === s.uid) || null;
}

// ---------- guards ----------
const hits = new Map();
function clientIp(req) {
  const a = req.socket.remoteAddress || '';
  const local = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  if (!local) return a;
  // Behind a proxy on this machine: Cloudflare's tunnel sends CF-Connecting-IP; Caddy (on a server) sets X-Forwarded-For.
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  return String(req.headers['cf-connecting-ip'] || '').trim() || fwd || a;
}
function limited(req, key, max, windowMs) {
  const k = key + '|' + clientIp(req), now = Date.now(), h = hits.get(k);
  if (!h || h.reset < now) { hits.set(k, { n: 1, reset: now + windowMs }); return false; }
  return ++h.n > max;
}
const SEG = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;
function ownPath(p, uid, kind) {
  if (typeof p !== 'string' || p.length > 1000) return false;
  const s = p.split('/');
  if (s.length > 16 || s.some(x => !SEG.test(x) || x === '.' || x === '..')) return false;
  if (s[0] !== 'data' || s[1] !== 'users' || s[2] !== uid) return false;
  return kind === 'doc' ? s.length % 2 === 0 : s.length % 2 === 1;
}
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(t, u) { for (const k of Object.keys(u)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; t[k] = isObj(u[k]) && isObj(t[k]) ? merge(t[k], u[k]) : u[k]; } return t; }

// ---------- http plumbing ----------
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-store' }, SEC, extra));
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
const fail = (res, code, error, codeName) => send(res, code, { error, code: codeName });
function readBody(req, max) {
  return new Promise((ok, no) => {
    const chunks = []; let n = 0;
    const onData = c => { n += c.length; if (n > max) { req.off('data', onData); req.resume(); no(Object.assign(new Error('That is too large to save.'), { status: 413 })); } else chunks.push(c); };
    req.on('data', onData);
    req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', no);
  });
}
async function readJsonBody(req, max = LIMIT.doc) {
  const b = await readBody(req, max);
  try { return JSON.parse(b.toString('utf8') || 'null'); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}
const STATIC = { '/app.js': [APP, 'app.js', 'text/javascript'], '/spec.js': [APP, 'spec.js', 'text/javascript'], '/selfhost.js': [__dirname, 'selfhost.js', 'text/javascript'], '/icon.png': [path.join(APP, 'android'), 'icon-512.png', 'image/png'] };
async function serveIndex(res) {
  let html = await fsp.readFile(path.join(APP, 'index.html'), 'utf8');
  html = html.replace('<script src="app.js"></script>', '<script src="selfhost.js"></script>').replace('</title>', '</title>\n<link rel="icon" href="icon.png">');
  send(res, 200, html, 'text/html; charset=utf-8');
}

// ---------- routes ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://local'), p = url.pathname, m = req.method;
  if (m === 'GET' && (p === '/' || p === '/index.html')) return serveIndex(res);
  if (m === 'GET' && STATIC[p]) { const [dir, f, type] = STATIC[p]; return send(res, 200, await fsp.readFile(path.join(dir, f)), type, { 'Cache-Control': 'no-cache' }); }
  if (p === '/api/health') return send(res, 200, { ok: true });

  if (p.startsWith('/api/') && m !== 'GET') {
    if (req.headers['x-tracker'] !== '1') return fail(res, 403, 'Missing request header', 'forbidden');
    const o = req.headers.origin;
    if (o && new URL(o).host !== req.headers.host) return fail(res, 403, 'Cross-site request refused', 'forbidden');
  }
  if (p === '/api/signup-info' && m === 'GET') return send(res, 200, { needsSetup: !users.list.length });
  if (p === '/api/signup' && m === 'POST') {
    if (limited(req, 'auth', 10, 15 * 60e3)) return fail(res, 429, 'Too many attempts. Wait a few minutes.', 'resource_exhausted');
    if (limited(req, 'signup', 5, 60 * 60e3)) return fail(res, 429, 'Too many new accounts from here – try again later.', 'resource_exhausted');
    const { username, password, setup, website } = (await readJsonBody(req, 4096)) || {};
    const name = String(username || '').trim().toLowerCase();
    if (website) return fail(res, 400, 'Couldn’t create that account.', 'invalid_argument'); // a field people never see: only bots fill it
    if (!users.list.length && String(setup || '').trim() !== config.setupCode) return fail(res, 403, 'That setup code is not right. It was shown where the tracker was started.', 'forbidden');
    if (users.list.length >= MAX_ACCOUNTS) return fail(res, 403, 'This tracker is full right now – ask whoever runs it.', 'forbidden');
    if (!/^[a-z0-9_.-]{3,32}$/.test(name)) return fail(res, 400, 'Usernames are 3–32 letters, numbers, dots, dashes or underscores.', 'invalid_argument');
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) return fail(res, 400, 'Passwords need at least 8 characters.', 'invalid_argument');
    if (findUser(name)) return fail(res, 409, 'That username is taken.', 'invalid_argument');
    const salt = crypto.randomBytes(16).toString('hex');
    const u = { id: 'u_' + crypto.randomBytes(9).toString('hex'), username: name, salt, hash: (await scrypt(password, salt)).toString('hex'), role: users.list.length ? 'member' : 'owner', created: Date.now() };
    users.list.push(u); await writeJson(F.users, users);
    if (config.setupCode) { delete config.setupCode; await writeJson(F.config, config); }
    await newSession(res, req, u);
    return send(res, 200, { user: publicUser(u) }, undefined, res.getHeaders());
  }
  if (p === '/api/login' && m === 'POST') {
    if (limited(req, 'auth', 10, 15 * 60e3)) return fail(res, 429, 'Too many attempts. Wait a few minutes.', 'resource_exhausted');
    const { username, password } = (await readJsonBody(req, 4096)) || {};
    const u = findUser(String(username || '').trim().toLowerCase());
    const hash = await scrypt(String(password || ''), u ? u.salt : 'no-such-user');
    if (!u || !crypto.timingSafeEqual(hash, Buffer.from(u.hash, 'hex'))) return fail(res, 401, 'Wrong username or password.', 'unauthenticated');
    await newSession(res, req, u);
    return send(res, 200, { user: publicUser(u) }, undefined, res.getHeaders());
  }
  if (p === '/api/logout' && m === 'POST') {
    const c = /(?:^|;\s*)gt_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '');
    if (c) { delete sessions[sha(c[1])]; await writeJson(F.sessions, sessions); }
    return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': cookie('gt_session', '', 0, req) });
  }

  const u = sessionUser(req);
  if (p === '/api/me') return u ? send(res, 200, { user: publicUser(u) }) : fail(res, 401, 'Not signed in', 'unauthenticated');
  if (!u && (p.startsWith('/api/') || p.startsWith('/_blob/'))) return fail(res, 401, 'Not signed in', 'unauthenticated');

  if (p === '/api/password' && m === 'POST') {
    if (limited(req, 'auth', 10, 15 * 60e3)) return fail(res, 429, 'Too many attempts. Wait a few minutes.', 'resource_exhausted');
    const { current, next } = (await readJsonBody(req, 4096)) || {};
    const hash = await scrypt(String(current || ''), u.salt);
    if (!crypto.timingSafeEqual(hash, Buffer.from(u.hash, 'hex'))) return fail(res, 403, 'Your current password isn’t right.', 'forbidden');
    if (typeof next !== 'string' || next.length < 8 || next.length > 200) return fail(res, 400, 'Passwords need at least 8 characters.', 'invalid_argument');
    if (next === current) return fail(res, 400, 'Choose a password different from your current one.', 'invalid_argument');
    u.salt = crypto.randomBytes(16).toString('hex'); u.hash = (await scrypt(next, u.salt)).toString('hex');
    const mine = sha(/(?:^|;\s*)gt_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '')?.[1] || '');
    let others = 0; for (const [k, s] of Object.entries(sessions)) if (s.uid === u.id && k !== mine) { delete sessions[k]; others++; }
    await writeJson(F.users, users); await writeJson(F.sessions, sessions);
    return send(res, 200, { ok: true, signedOut: others });
  }
  if (p === '/api/col' && m === 'GET') {
    const col = url.searchParams.get('path');
    if (!ownPath(col, u.id, 'col')) return fail(res, 403, 'Not your data', 'forbidden');
    const all = docsOf(u.id), depth = col.split('/').length + 1, out = [];
    for (const [k, v] of Object.entries(all)) if (k.startsWith(col + '/') && k.split('/').length === depth) out.push({ id: k.slice(col.length + 1), data: v });
    return send(res, 200, { docs: out });
  }
  if (p === '/api/doc') {
    const dp = url.searchParams.get('path');
    if (!ownPath(dp, u.id, 'doc')) return fail(res, 403, 'Not your data', 'forbidden');
    const all = docsOf(u.id);
    if (m === 'GET') return send(res, 200, Object.hasOwn(all, dp) ? { exists: true, data: all[dp] } : { exists: false });
    if (m === 'DELETE') { if (Object.hasOwn(all, dp)) { delete all[dp]; await saveDocs(u.id); } return send(res, 200, { ok: true }); }
    if (m === 'PUT' || m === 'PATCH') {
      const body = await readJsonBody(req);
      if (!isObj(body)) return fail(res, 400, 'Documents are JSON objects', 'invalid_argument');
      if (Buffer.byteLength(JSON.stringify(all)) > LIMIT.userBytes) return fail(res, 409, 'Your account is full – delete some old papers first.', 'quota_exceeded');
      if (await freeBytes() < MIN_FREE.papers) return fail(res, 507, 'The tracker is out of space right now.', 'quota_exceeded');
      if (m === 'PATCH') { if (!Object.hasOwn(all, dp)) return fail(res, 404, 'No such document', 'invalid_argument'); merge(all[dp], body); }
      else { if (!Object.hasOwn(all, dp) && Object.keys(all).length >= LIMIT.docs) return fail(res, 409, 'Storage full', 'quota_exceeded'); all[dp] = body; }
      await saveDocs(u.id);
      return send(res, 200, { ok: true });
    }
  }
  if (p === '/api/assets' && m === 'POST') {
    const ext = FILE_TYPES[(req.headers['content-type'] || '').split(';')[0].trim()];
    if (!ext) return fail(res, 415, 'Only PDFs and JPEG, PNG, WebP or GIF images', 'unsupported_type');
    const dir = path.join(DATA, 'assets', u.id); await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
    let used = 0; for (const f of await fsp.readdir(dir)) used += (await fsp.stat(path.join(dir, f))).size;
    const buf = await readBody(req, ext === 'pdf' ? LIMIT.pdf : LIMIT.asset);
    if (!MAGIC[ext](buf)) return fail(res, 415, ext === 'pdf' ? "That file isn't a real PDF" : "That file isn't a real image", 'unsupported_type');
    if (used + buf.length > LIMIT.assetBytes) return fail(res, 409, 'Your file storage is full – remove some photos or papers first', 'quota_exceeded');
    if (await freeBytes() < MIN_FREE.photos) return fail(res, 507, 'The tracker is nearly out of space, so photos are paused.', 'quota_exceeded');
    const id = crypto.randomBytes(12).toString('hex') + '.' + ext;
    await fsp.writeFile(path.join(dir, id), buf, { mode: 0o600 });
    return send(res, 200, { id, url: '/_blob/' + id, sizeBytes: buf.length, contentType: req.headers['content-type'] });
  }
  const am = /^\/(?:_blob|api\/assets)\/([a-f0-9]{24}\.(?:jpg|png|webp|gif|pdf))$/.exec(p);
  if (am) {
    const file = path.join(DATA, 'assets', u.id, am[1]);
    if (m === 'DELETE' && p.startsWith('/api/assets/')) { await fsp.rm(file, { force: true }); return send(res, 200, { ok: true }); }
    if (m === 'GET' && p.startsWith('/_blob/')) {
      try {
        const buf = await fsp.readFile(file), ext = am[1].split('.').pop(), type = Object.keys(FILE_TYPES).find(t => FILE_TYPES[t] === ext);
        // PDFs open in the browser's own viewer, which the page's content rules would block.
        if (ext === 'pdf') { res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': 'inline; filename="paper.pdf"', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' }); return res.end(buf); }
        return send(res, 200, buf, type, { 'Cache-Control': 'private, max-age=86400' });
      }
      catch { return fail(res, 404, 'No such photo', 'not_found'); }
    }
  }
  if (p === '/api/admin/accounts' && m === 'GET') {
    if (u.role !== 'owner') return fail(res, 403, 'Only the owner can see this', 'forbidden');
    return send(res, 200, { accounts: users.list.length, max: MAX_ACCOUNTS, photoMB: LIMIT.assetBytes / 1024 ** 2 });
  }
  if (p === '/api/ai/status' && m === 'GET') {
    if (u.role === 'owner' && !ai.claudeCodeInfo()) await ai.recheck();
    const k = keys[u.id];
    return send(res, 200, { route: aiRoute(u), owner: u.role === 'owner', claudeCode: u.role === 'owner' ? (ai.claudeCodeInfo()?.version || null) : undefined, hasKey: !!k, keyEnd: k ? k.slice(-4) : null, model: ai.MODEL });
  }
  if (p === '/api/ai/key' && m === 'PUT') {
    if (limited(req, 'key', 10, 15 * 60e3)) return fail(res, 429, 'Too many attempts. Wait a few minutes.', 'resource_exhausted');
    const { key } = (await readJsonBody(req, 4096)) || {};
    const k = String(key || '').trim();
    if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(k)) return fail(res, 400, 'That doesn\u2019t look like an Anthropic API key. It starts with sk-ant-.', 'invalid_argument');
    const bad = await ai.checkKey(k);
    if (bad === 'bad_key') return fail(res, 400, 'Anthropic didn\u2019t accept that key. Check you copied all of it.', 'invalid_argument');
    if (bad && bad !== 'rate_limited' && bad !== 'billing') return fail(res, 502, 'Couldn\u2019t reach Anthropic to check the key. Try again.', 'unavailable');
    keys[u.id] = k; await writeJson(F.keys, keys);
    return send(res, 200, { ok: true, keyEnd: k.slice(-4), note: bad === 'billing' ? 'Saved, but your Anthropic account needs credit before it will work.' : '' });
  }
  if (p === '/api/ai/key' && m === 'DELETE') {
    delete keys[u.id]; await writeJson(F.keys, keys);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/ai' && m === 'POST') {
    const route = aiRoute(u);
    if (!route) return fail(res, 403, 'Claude isn\u2019t set up for this account.', 'not_granted');
    if (limited(req, 'ai:' + u.id, 40, 60 * 60e3)) return fail(res, 429, 'That\u2019s a lot of Claude requests – try again later.', 'rate_limited');
    if (aiBusy.has(u.id)) return fail(res, 429, 'Claude is still working on your last request.', 'rate_limited');
    const body = await readJsonBody(req, 12 * 1024 * 1024);
    const prompt = typeof body?.prompt === 'string' ? body.prompt : '';
    if (!prompt || prompt.length > 100000) return fail(res, 400, 'Empty or very long request', 'invalid_argument');
    let images;
    try { images = ai.cleanImages(body.images); } catch (e) { return fail(res, 400, e.message, e.code); }
    const wantJson = !!body.json, web = !!body.web;
    const ctl = new AbortController();
    res.on('close', () => { if (!res.writableFinished) ctl.abort(); });
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }, SEC));
    const line = o => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
    let last = 0;
    const onText = wantJson ? null : t => { const now = Date.now(); if (now - last > 120) { last = now; line({ text: t }); } };
    aiBusy.add(u.id);
    try {
      const opts = { prompt, images, web, onText, signal: ctl.signal };
      const text = route === 'code' ? await ai.runClaudeCode(Object.assign(opts, { workDir: path.join(DATA, 'claude-work') })) : await ai.runApi(Object.assign(opts, { key: keys[u.id] }));
      if (!text.trim()) throw new ai.AiError('empty_completion');
      line(wantJson ? { done: true, json: ai.parseJson(text) } : { done: true, text });
    } catch (e) {
      if (!(e instanceof ai.AiError)) console.error(e);
      line({ error: e instanceof ai.AiError ? e.code : 'unavailable' });
    } finally { aiBusy.delete(u.id); res.end(); }
    return;
  }
  return fail(res, 404, 'Not found', 'not_found');
}
const aiBusy = new Set();
async function freeBytes() { try { const st = await fsp.statfs(DATA); return st.bavail * st.bsize; } catch { return Infinity; } }

const server = http.createServer((req, res) => {
  handle(req, res).catch(e => {
    if (e.status === 413) res.setHeader('Connection', 'close');
    if (!res.headersSent) fail(res, e.status || 500, e.status ? e.message : 'Server error', e.status === 413 ? 'resource_exhausted' : 'unavailable');
    if (!e.status) console.error(e);
  });
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Port ${PORT} is already in use: the tracker is probably running in another terminal.\n  Use that one (to share it publicly, run ./start.sh --public), or stop it there with Ctrl+C.\n`);
  else console.error(e);
  process.exit(1);
});
// ---------- node server.js --reset-password USERNAME ----------
// For whoever runs the server: gives an account a new temporary password and signs it out everywhere.
// The tracker must be stopped first, or it would write its own copy of the accounts back over the change.
async function resetPassword(name) {
  const u = findUser(String(name || '').trim().toLowerCase());
  if (!u) { console.error(name ? `\n  No account called "${name}". Accounts: ${users.list.map(x => x.username).join(', ') || 'none yet'}\n` : '\n  Say which account:  node server.js --reset-password USERNAME\n'); process.exit(1); }
  const running = await new Promise(ok => {
    const r = http.get({ host: '127.0.0.1', port: PORT, path: '/api/health', timeout: 1500 }, res => { res.resume(); ok(true); });
    r.on('error', () => ok(false)); r.on('timeout', () => { r.destroy(); ok(false); });
  });
  if (running) { console.error(`\n  The tracker is running on port ${PORT}. Stop it first (Ctrl+C in its terminal, or: sudo systemctl stop gcse-tracker), then run this again.\n`); process.exit(1); }
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', pick = n => Array.from(crypto.randomBytes(n), b => abc[b % abc.length]).join('');
  const pw = [pick(4), pick(4), pick(4)].join('-');
  u.salt = crypto.randomBytes(16).toString('hex'); u.hash = (await scrypt(pw, u.salt)).toString('hex');
  let n = 0; for (const [k, s] of Object.entries(sessions)) if (s.uid === u.id) { delete sessions[k]; n++; }
  await writeJson(F.users, users); await writeJson(F.sessions, sessions);
  console.log(`\n  New temporary password for "${u.username}"${u.role === 'owner' ? ' (the owner)' : ''}:  ${pw}\n  Signed out on ${n} device${n === 1 ? '' : 's'}. Sign in with it, then choose your own on the Subjects page (Your account → Change password).\n`);
  process.exit(0);
}
if (process.argv[2] === '--reset-password') resetPassword(process.argv[3]);
else server.listen(PORT, HOST, () => {
  console.log(`\n  GCSE paper tracker is running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(config.setupCode ? `  Setup code for the first account, which becomes the owner: ${config.setupCode}\n  (Only needed once. After that anyone with the link can sign up – no code.)` : '  Sign-ups: anyone with the link can make an account.');
  console.log(`  ${users.list.length ? users.list.length + ' account(s) so far.' : 'No accounts yet: the first one you create becomes the owner.'}`);
  console.log(`  Data is kept in ${DATA}`);
  ai.ready.then(cc => console.log(cc ? `  Claude features for the owner's account: Claude Code ${cc.version}\n` : "  Claude Code wasn't found, so the owner's account can't use Claude features yet (see README.md).\n"));
});
