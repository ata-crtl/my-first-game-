import { test, expect, request, type Page, type BrowserContext } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

// The self-hosted tracker (gcse-tracker/server): accounts, privacy, sync, photos and both Claude routes.
// Started by tests/fixtures/selfhost-server.js with no accounts and the one-time setup code "test-setup".
test.describe.configure({ mode: 'serial' });

const PW = 'long password 1', SETUP = 'test-setup';
const GOOD_KEY = 'sk-ant-api03-goodkey000000000000000000000000';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const H = { 'x-tracker': '1', 'content-type': 'application/json' };
const logs = () => JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'tracker-test-logs.json'), 'utf8'));
const lines = (f: string) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];

// Sign-in attempts are limited per visitor; give each test its own address so they don't share the limit.
let n = 0;
const asVisitor = (ctx: BrowserContext) => ctx.setExtraHTTPHeaders({ 'cf-connecting-ip': `10.9.${n >> 8}.${++n & 255}` });

async function signUp(page: Page, name: string, pw = PW) {
  await page.goto('/');
  await page.click('[data-mode=up]');
  await page.fill('#au', name); await page.fill('#ap', pw);
  await page.click('#ago');
}
async function signIn(page: Page, name: string, pw = PW) {
  await page.goto('/');
  await page.fill('#au', name); await page.fill('#ap', pw);
  await page.click('#ago');
  await expect(page.locator('.whoami')).toHaveText(`Signed in as ${name}`);
  await expect(page.locator('#sync')).toContainText('Synced');
}
const me = (page: Page) => page.evaluate(async () => (await (await fetch('/api/me')).json()).user);

test.beforeAll(async ({ browser }) => {
  // A brand-new tracker: only the first account, which becomes the owner, needs the one-time setup code.
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8790', extraHTTPHeaders: { 'cf-connecting-ip': '10.8.0.1' } });
  const page = await ctx.newPage();
  expect(await (await ctx.request.get('/api/signup-info')).json()).toEqual({ needsSetup: true });
  await page.goto('/');
  await expect(page.locator('#view h1')).toHaveText('Create your account');
  await expect(page.locator('#asetup')).toBeVisible();
  await page.fill('#au', 'owner'); await page.fill('#ap', PW); await page.fill('#asetup', 'wrong');
  await page.click('#ago');
  await expect(page.locator('#aerr')).toContainText('That setup code is not right');
  await page.fill('#asetup', SETUP); await page.click('#ago');
  await expect(page.locator('.whoami')).toHaveText('Signed in as owner');
  expect((await me(page)).role).toBe('owner');
  // From now on nobody needs a code.
  expect(await (await ctx.request.get('/api/signup-info')).json()).toEqual({ needsSetup: false });
  const r = await ctx.request.post('/api/signup', { headers: { 'x-tracker': '1' }, data: { username: 'nocode', password: PW, setup: SETUP } });
  expect((await r.json()).user.role).toBe('member');
  await ctx.close();
});
test.beforeEach(async ({ context }) => asVisitor(context));

test('anyone can sign up with no code; usernames and passwords are checked', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#view h1')).toHaveText('Sign in');
  await page.click('[data-mode=up]');
  await expect(page.locator('#asetup, #ai')).toHaveCount(0);
  await expect(page.getByText(/invite code/i)).toHaveCount(0);
  await page.fill('#au', 'x!'); await page.fill('#ap', PW); await page.click('#ago');
  await expect(page.locator('#aerr')).toContainText('Usernames are 3–32');
  await page.fill('#au', 'friend'); await page.fill('#ap', 'short'); await page.click('#ago');
  await expect(page.locator('#aerr')).toContainText('at least 8 characters');
  await page.fill('#ap', PW); await page.click('#ago');
  await expect(page.locator('.whoami')).toHaveText('Signed in as friend');
  await expect(page.getByRole('link', { name: 'Log your first paper' })).toBeVisible();
  expect((await me(page)).role).toBe('member');
  await page.click('#signout');
  await expect(page.locator('#auth')).toBeVisible();
  await page.fill('#au', 'friend'); await page.fill('#ap', 'not the password'); await page.click('#ago');
  await expect(page.locator('#aerr')).toHaveText('Wrong username or password.');
});

test('papers and photos sync between your devices and stay private to you', async ({ page, browser }) => {
  await signIn(page, 'owner');
  await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
  await page.locator('#ed button.chip', { hasText: 'Physics' }).click();
  await page.locator('[data-act=dpaper]').first().click();
  const row = page.locator('.qrow').first();
  await row.locator('.topic').click(); await page.fill('#pq', 'Half'); await page.click('#plist button[data-t="Half-life"]');
  await row.locator('[data-f=got]').fill('2'); await row.locator('[data-f=max]').fill('5');
  await row.locator('[data-act=more]').click();
  await row.locator('input[data-photo=question]').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: PNG });
  const photo = await row.locator('.photos img').getAttribute('src');
  await page.click('[data-act=save]');
  await expect(page.getByText('Question by question')).toBeVisible();
  const owner = await me(page);

  // Another device, same account.
  const tablet = await (await browser.newContext({ viewport: { width: 800, height: 1280 }, extraHTTPHeaders: { 'cf-connecting-ip': '10.7.0.2' } })).newPage();
  await signIn(tablet, 'owner');
  await expect(tablet.locator('#view h1')).toHaveText('Half-life is costing you the most marks');

  // A friend sees none of it.
  const friend = await (await browser.newContext({ extraHTTPHeaders: { 'cf-connecting-ip': '10.7.0.3' } })).newPage();
  await signIn(friend, 'friend');
  await expect(friend.getByRole('link', { name: 'Log your first paper' })).toBeVisible();
  const probes = await friend.evaluate(async ([id, img]) => {
    const h = { 'x-tracker': '1', 'content-type': 'application/json' };
    return [
      (await fetch('/api/col?path=' + encodeURIComponent(`data/users/${id}/lists/papers`))).status,
      (await fetch('/api/doc?path=' + encodeURIComponent(`data/users/${id}/profile`), { method: 'PUT', headers: h, body: '{"x":1}' })).status,
      (await fetch(img!)).status,
      (await fetch('/api/doc?path=' + encodeURIComponent('data/users/../../etc/passwd'))).status,
    ];
  }, [owner.id, photo] as const);
  expect(probes, 'read their papers / write their profile / their photo / path trick').toEqual([403, 403, 404, 403]);
  expect(await page.evaluate(async img => (await fetch(img!)).status, photo)).toBe(200);
});

test('requests from other sites, without the app header, or after sign-out are refused', async ({ page }) => {
  await signIn(page, 'friend');
  const id = (await me(page)).id;
  const res = await page.evaluate(async uid => {
    const doc = '/api/doc?path=' + encodeURIComponent(`data/users/${uid}/profile`);
    return [
      (await fetch(doc, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status,
      (await fetch(doc, { method: 'PUT', headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: JSON.stringify({ x: 'y'.repeat(300000) }) })).status,
      (await fetch('/api/assets', { method: 'POST', headers: { 'x-tracker': '1', 'content-type': 'text/html' }, body: '<script>alert(1)</script>' })).status,
    ];
  }, id);
  expect(res, 'no app header / too large / not an image').toEqual([403, 413, 415]);
  const cookies = await page.context().cookies();
  const api = await request.newContext({ baseURL: 'http://127.0.0.1:8790', extraHTTPHeaders: { ...H, origin: 'https://evil.example', cookie: cookies.map(c => `${c.name}=${c.value}`).join('; ') } });
  expect((await api.put('/api/doc?path=' + encodeURIComponent(`data/users/${id}/profile`), { data: {} })).status(), 'from another site').toBe(403);
  await page.click('#signout');
  await expect(page.locator('#auth')).toBeVisible();
  const after = await request.newContext({ baseURL: 'http://127.0.0.1:8790', extraHTTPHeaders: { cookie: cookies.map(c => `${c.name}=${c.value}`).join('; ') } });
  expect((await after.get('/api/me')).status(), 'old session after sign-out').toBe(401);
});

test('password guessing is locked out', async ({ page }) => {
  await page.goto('/');
  const codes = await page.evaluate(async () => {
    const out = [];
    for (let i = 0; i < 12; i++) out.push((await fetch('/api/login', { method: 'POST', headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: JSON.stringify({ username: 'owner', password: 'guess' + i }) })).status);
    return out;
  });
  expect(codes).toEqual([401, 401, 401, 401, 401, 401, 401, 401, 401, 401, 429, 429]);
});

test('the owner’s Claude features run through Claude Code', async ({ page }) => {
  const before = lines(logs().FAKE_CLAUDE_LOG).length;
  await signIn(page, 'owner');
  expect((await me(page)).ai).toBe('code');
  await page.evaluate(() => { location.hash = 'subjects'; });
  await expect(page.locator('#aiset')).toContainText('Connected through Claude Code');
  await page.click('#aitest');
  await expect(page.locator('#aimsg')).toHaveText('Working – Claude answered.');
  const signedOut = await page.evaluate(async () => (await fetch('/api/ai', { method: 'POST', headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: '{"prompt":"SIGNEDOUT","json":true}' })).text());
  expect(JSON.parse(signedOut)).toEqual({ error: 'session_expired' });
  const calls = lines(logs().FAKE_CLAUDE_LOG).slice(before);
  expect(calls.length).toBe(2);
  // Locked down: no tools unless the feature searches the web, nothing that runs commands.
  for (const c of calls) { expect(c.args).toContain('dontAsk'); expect(c.args[c.args.indexOf('--tools') + 1]).toBe(''); }
});

test('friends use their own API key, which is never shown again', async ({ page }) => {
  const claudeBefore = lines(logs().FAKE_CLAUDE_LOG).length;
  await signIn(page, 'friend');
  expect((await me(page)).ai).toBeNull();
  expect((await page.evaluate(async () => (await fetch('/api/ai', { method: 'POST', headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: '{"prompt":"hi"}' })).status))).toBe(403);
  await page.evaluate(() => { location.hash = 'subjects'; });
  await page.fill('#akey', 'not-a-key'); await page.click('#aksave');
  await expect(page.locator('#aimsg')).toContainText('starts with sk-ant-');
  await page.fill('#akey', 'sk-ant-api03-wrongkey0000000000000000000000'); await page.click('#aksave');
  await expect(page.locator('#aimsg')).toContainText("didn’t accept that key");
  await page.fill('#akey', GOOD_KEY); await page.click('#aksave');
  await expect(page.locator('#aitest')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#aiset')).toContainText('key ending 0000');
  expect(JSON.stringify(await page.evaluate(async () => (await fetch('/api/ai/status')).json()))).not.toContain('goodkey');
  await page.click('#aitest');
  await expect(page.locator('#aimsg')).toHaveText('Working – Claude answered.');

  // A web search that pauses and resumes, through the official SDK.
  await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
  await page.locator('#ed button.chip', { hasText: 'Maths' }).click();
  await page.locator('[data-act=dpaper]').first().click();
  await page.selectOption('select[data-d=year]', '2023');
  await page.click('[data-act=findBounds]');
  await expect(page.locator('#bdout b')).toContainText('9: 80');
  const msgs = lines(logs().MOCK_LOG).filter((x: any) => x.p === '/v1/messages');
  const [first, resumed] = msgs.slice(-2).map((x: any) => x.body);
  expect([first.model, first.fallbacks, first.tools[0].type, first.output_config.effort]).toEqual(['claude-opus-5-6', 'default', 'web_search_20260318', 'medium']);
  expect([resumed.messages.length, resumed.container]).toEqual([2, 'container_01']);
  expect(lines(logs().FAKE_CLAUDE_LOG).length, 'friends never use the owner’s Claude Code').toBe(claudeBefore);

  await page.click('[data-act=discard]');
  await page.evaluate(() => { location.hash = 'subjects'; });
  await page.click('#akdel');
  await expect(page.locator('#akey')).toBeVisible();
});

test('the owner sees how many accounts there are; anyone can join, with limits against spam', async ({ page, browser }) => {
  await signIn(page, 'owner');
  await page.evaluate(() => { location.hash = 'subjects'; });
  const box = page.locator('#signupset');
  await expect(box).toContainText('accounts used');
  await expect(box).toContainText('no invite code');
  await expect(box.locator('[data-open]')).toHaveCount(0);

  // A newcomer needs no invite code.
  const visitor = await (await browser.newContext({ extraHTTPHeaders: { 'cf-connecting-ip': '10.6.0.1' } })).newPage();
  await visitor.goto('/');
  await visitor.click('[data-mode=up]');
  await expect(visitor.locator('#asetup, #ai')).toHaveCount(0);
  await visitor.fill('#au', 'newcomer'); await visitor.fill('#ap', PW); await visitor.click('#ago');
  await expect(visitor.locator('.whoami')).toHaveText('Signed in as newcomer');
  expect((await me(visitor)).role).toBe('member');

  // Bots that fill the hidden field are refused, and one visitor can make at most 5 accounts an hour.
  const codes = await visitor.evaluate(async () => {
    const post = (b: object) => fetch('/api/signup', { method: 'POST', headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.status);
    const out = [await post({ username: 'botty', password: 'long password 1', website: 'http://spam.example' })];
    for (let i = 0; i < 5; i++) out.push(await post({ username: 'person' + i, password: 'long password 1' }));
    return out;
  });
  expect(codes).toEqual([400, 200, 200, 200, 429, 429]);

  // Members can't see the account count, and the old sign-up switch is gone.
  expect(await visitor.evaluate(async () => (await fetch('/api/admin/accounts')).status)).toBe(403);
  expect(await visitor.evaluate(async () => (await fetch('/api/admin/signup', { method: 'PUT', headers: { 'x-tracker': '1', 'content-type': 'application/json' }, body: '{"open":false}' })).status)).toBe(404);
});

test('whole papers: real PDFs are stored and private, fake ones refused', async ({ page, browser }) => {
  await signIn(page, 'owner');
  const r = await page.evaluate(async () => {
    const up = (body: string, type: string) => fetch('/api/assets', { method: 'POST', headers: { 'x-tracker': '1', 'content-type': type }, body }).then(async x => [x.status, await x.json()]);
    const [okStatus, ok] = await up('%PDF-1.4\n%%EOF\n', 'application/pdf');
    const [fakeStatus] = await up('<html><script>alert(1)</script></html>', 'application/pdf');
    const [fakeImg] = await up('<svg onload=alert(1)>', 'image/png');
    const got = await fetch((ok as any).url);
    return { okStatus, url: (ok as any).url, fakeStatus, fakeImg, getStatus: got.status, type: got.headers.get('content-type'), disp: got.headers.get('content-disposition'), sniff: got.headers.get('x-content-type-options'), body: await got.text() };
  });
  expect([r.okStatus, r.fakeStatus, r.fakeImg]).toEqual([200, 415, 415]);
  expect(r.url).toMatch(/^\/_blob\/[a-f0-9]{24}\.pdf$/);
  expect([r.getStatus, r.type, r.disp, r.sniff]).toEqual([200, 'application/pdf', 'inline; filename="paper.pdf"', 'nosniff']);
  expect(r.body.startsWith('%PDF-')).toBe(true);
  const friend = await (await browser.newContext({ extraHTTPHeaders: { 'cf-connecting-ip': '10.5.0.1' } })).newPage();
  await signIn(friend, 'friend');
  expect(await friend.evaluate(async u => (await fetch(u)).status, r.url)).toBe(404);
});

test('a saved paper takes its PDF and changes, and keeps them after a reload', async ({ page }) => {
  await signIn(page, 'owner');
  await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
  await page.locator('#ed button.chip', { hasText: 'Chemistry' }).click();
  await page.locator('[data-act=dpaper]').first().click();
  const row = page.locator('.qrow').first();
  await row.locator('[data-f=got]').fill('1'); await row.locator('[data-f=max]').fill('4');
  await page.click('[data-act=save]');
  await expect(page.locator('#view [data-act=pfilePick]')).toHaveText('Upload the PDF');
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#view [data-act=pfilePick]').click();
  await (await chooser).setFiles({ name: 'chem paper 1.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await expect(page.locator('#view .wplist .wpf')).toHaveCount(1);
  const href = await page.locator('#view .wplist a').getAttribute('href');
  await page.getByRole('row', { name: /^Change question/ }).first().click();
  await page.locator('.qrow').first().locator('[data-f=got]').fill('3');
  await page.click('[data-act=save]');
  await expect(page.locator('.figs')).toContainText('3/4');
  await page.reload();
  await expect(page.locator('#sync')).toContainText('Synced');
  await expect(page.locator('.figs')).toContainText('3/4');
  await expect(page.locator('#view .wplist a')).toHaveText('chem paper 1.pdf');
  const r = await page.evaluate(async u => { const x = await fetch(u!); return [x.status, x.headers.get('content-type')]; }, href);
  expect(r).toEqual([200, 'application/pdf']);
});

test('change your own password: stay signed in here, signed out everywhere else', async ({ page, browser }) => {
  await signUp(page, 'changer');
  await expect(page.locator('.whoami')).toHaveText('Signed in as changer');
  const other = await (await browser.newContext({ extraHTTPHeaders: { 'cf-connecting-ip': '10.5.0.9' } })).newPage();
  await signIn(other, 'changer');
  await page.evaluate(() => { location.hash = 'subjects'; });
  const box = page.locator('#acctset');
  await expect(box).toContainText('Signed in as changer');
  await box.locator('summary', { hasText: 'Change password' }).click();
  await box.locator('#pwcur').fill('not it'); await box.locator('#pwnew').fill('a new long password');
  await box.locator('#pwgo').click();
  await expect(box.locator('#pwmsg')).toHaveText('Your current password isn’t right.');
  await box.locator('#pwcur').fill(PW); await box.locator('#pwnew').fill('short');
  await box.locator('#pwgo').click();
  await expect(box.locator('#pwmsg')).toContainText('at least 8 characters');
  await box.locator('#pwnew').fill('a new long password');
  await box.locator('#pwgo').click();
  await expect(box.locator('#pwok')).toHaveText('Password changed. Signed out on 1 other device.');
  expect((await me(page)).username).toBe('changer');
  // the other device is signed out
  await other.reload();
  await expect(other.locator('#auth')).toBeVisible();
  await other.fill('#au', 'changer'); await other.fill('#ap', PW); await other.click('#ago');
  await expect(other.locator('#aerr')).toHaveText('Wrong username or password.');
  await other.fill('#ap', 'a new long password'); await other.click('#ago');
  await expect(other.locator('.whoami')).toHaveText('Signed in as changer');
});

test('whoever runs the server can reset a forgotten password', async () => {
  const { spawn, spawnSync } = require('child_process');
  const srv = path.resolve(__dirname, '../gcse-tracker/server');
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-reset-'));
  const env = { ...process.env, DATA_DIR: data, PORT: '8795', HOST: '127.0.0.1', OWNER_SETUP_CODE: 'abc', CLAUDE_BIN: path.join(__dirname, 'fixtures/fake-claude.js') };
  const start = async () => {
    const k = spawn(process.execPath, ['server.js'], { cwd: srv, env, stdio: 'ignore' });
    await expect.poll(() => fetch('http://127.0.0.1:8795/api/health').then(r => r.status).catch(() => 0)).toBe(200);
    return k;
  };
  const stop = (k: any) => new Promise(ok => { k.on('exit', ok); k.kill(); });
  const reset = (name: string) => spawnSync(process.execPath, ['server.js', '--reset-password', name], { cwd: srv, env, encoding: 'utf8' });
  const post = (p: string, body: object, cookie = '') => fetch('http://127.0.0.1:8795' + p, { method: 'POST', headers: { 'x-tracker': '1', 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  try {
    let k = await start();
    const r = await post('/api/signup', { username: 'boss', password: PW, setup: 'abc' });
    expect(r.status).toBe(200);
    const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    // refused while the tracker is running
    const busy = reset('boss');
    expect(busy.status).toBe(1);
    expect(busy.stderr).toContain('Stop it first');
    await stop(k);
    const wrong = reset('nobody');
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain('Accounts: boss');
    const ok = reset('boss');
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('(the owner)');
    expect(ok.stdout).toContain('Signed out on 1 device');
    const temp = /:\s+([a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4})/.exec(ok.stdout)?.[1];
    expect(temp).toBeTruthy();
    k = await start();
    expect((await post('/api/login', { username: 'boss', password: PW })).status).toBe(401);
    expect((await fetch('http://127.0.0.1:8795/api/me', { headers: { cookie } })).status).toBe(401);
    const back = await post('/api/login', { username: 'boss', password: temp! });
    expect(back.status).toBe(200);
    expect((await back.json()).user.role).toBe('owner');
    await stop(k);
  } finally { fs.rmSync(data, { recursive: true, force: true }); }
});
