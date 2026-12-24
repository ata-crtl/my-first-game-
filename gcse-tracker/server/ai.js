// Claude for the self-hosted tracker. Two routes:
//  - the owner's account runs through Claude Code on this computer, so it uses the
//    owner's own Claude plan (sign in once with `claude`);
//  - everyone else adds their own Anthropic API key, used only for their account.
'use strict';
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.CLAUDE_API_MODEL || 'claude-opus-5-6';
const SYSTEM = 'You are a careful, encouraging UK GCSE tutor helping one student who tracks their past-paper marks. ' +
  'Follow the output format the student asks for exactly. When asked for JSON, reply with that JSON only.';
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const TIMEOUT_MS = 4 * 60e3;

class AiError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

// ---------- Claude Code (owner only) ----------
// Looked for in the background, so the tracker answers straight away even on a slow server.
const versionOf = bin => new Promise(ok => execFile(bin, ['--version'], { timeout: 15000, encoding: 'utf8' }, (e, out) => ok(e ? null : String(out).trim())));
async function findClaude() {
  const tries = [process.env.CLAUDE_BIN, path.join(os.homedir(), '.local/bin/claude'), path.join(os.homedir(), '.claude/local/claude'), 'claude'].filter(Boolean);
  for (const bin of tries) { const v = await versionOf(bin); if (v) return { bin, version: v }; }
  return null;
}
let claudeCode = null, checking = null;
const recheck = () => checking || (checking = findClaude().then(c => { claudeCode = c; checking = null; return c; }));
const ready = recheck();

let codeRunning = 0;
function runClaudeCode({ prompt, images, web, onText, signal, workDir }) {
  if (!claudeCode) throw new AiError('not_available', 'Claude Code is not installed on this computer');
  if (codeRunning >= 2) throw new AiError('rate_limited', 'Claude is busy – try again in a moment');
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    // Only web search, and only when the feature needs it: nothing that can run commands or touch files.
    '--tools', web ? 'WebSearch' : '', '--permission-mode', 'dontAsk', '--strict-mcp-config', '--no-session-persistence',
    '--disable-slash-commands', '--system-prompt', SYSTEM];
  if (web) args.push('--allowedTools', 'WebSearch');
  if (process.env.CLAUDE_CODE_MODEL) args.push('--model', process.env.CLAUDE_CODE_MODEL);
  const env = Object.assign({}, process.env);
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; // use the signed-in Claude plan, not a key
  fs.mkdirSync(workDir, { recursive: true, mode: 0o700 });
  const content = images.map(im => ({ type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } })).concat({ type: 'text', text: prompt });

  return new Promise((resolve, reject) => {
    codeRunning++;
    const child = spawn(claudeCode.bin, args, { cwd: workDir, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '', text = '', result = null, settled = false, stderr = '';
    const finish = (err, val) => {
      if (settled) return; settled = true; codeRunning--;
      clearTimeout(timer); signal?.removeEventListener('abort', onAbort);
      if (child.exitCode === null) child.kill('SIGTERM');
      err ? reject(err) : resolve(val);
    };
    const onAbort = () => finish(new AiError('cancelled'));
    const timer = setTimeout(() => finish(new AiError('timeout', 'Claude took too long')), TIMEOUT_MS);
    signal?.addEventListener('abort', onAbort);
    child.on('error', e => finish(new AiError(e.code === 'ENOENT' ? 'not_available' : 'unavailable', e.message)));
    child.stderr.on('data', d => { if (stderr.length < 4000) stderr += d; });
    child.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e.type === 'stream_event' && e.event?.type === 'message_start') text = '';
        else if (e.type === 'stream_event' && e.event?.type === 'content_block_delta' && e.event.delta?.type === 'text_delta') { text += e.event.delta.text; onText?.(text); }
        else if (e.type === 'result') result = e;
      }
    });
    child.on('close', code => {
      if (result && !result.is_error && result.subtype === 'success') return finish(null, String(result.result ?? text));
      const msg = String(result?.result || stderr || `Claude Code exited with ${code}`);
      if (/log ?in|logged out|invalid api key|oauth|credential|authenticat/i.test(msg)) return finish(new AiError('session_expired', msg));
      if (/usage limit|rate limit|limit reached|overloaded/i.test(msg)) return finish(new AiError('rate_limited', msg));
      finish(new AiError('unavailable', msg.slice(0, 300)));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
  });
}

// ---------- Anthropic API with the person's own key ----------
const clientFor = key => new Anthropic({ apiKey: key, authToken: null, maxRetries: 2, timeout: TIMEOUT_MS });
async function checkKey(key) {
  try { await clientFor(key).models.list({ limit: 1 }); return null; }
  catch (e) { return apiCode(e); }
}
function apiCode(e) {
  if (e instanceof Anthropic.APIUserAbortError) return 'cancelled';
  if (e instanceof Anthropic.AuthenticationError) return 'bad_key';
  if (e instanceof Anthropic.PaymentRequiredError) return 'billing';
  if (e instanceof Anthropic.PermissionDeniedError) return 'bad_key';
  if (e instanceof Anthropic.RateLimitError) return 'rate_limited';
  if (e instanceof Anthropic.APIConnectionError) return 'unavailable';
  if (e instanceof Anthropic.APIError) return e.type === 'billing_error' ? 'billing' : e.type === 'rate_limit_error' ? 'rate_limited' : 'unavailable';
  return 'unavailable';
}
async function runApi({ key, prompt, images, web, onText, signal }) {
  const client = clientFor(key);
  const messages = [{ role: 'user', content: images.map(im => ({ type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } })).concat({ type: 'text', text: prompt }) }];
  const base = {
    model: MODEL, max_tokens: 16000, system: SYSTEM,
    thinking: { type: 'adaptive' }, output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default'
  };
  if (web) base.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 6 }];
  let all = '', container;
  try {
    for (let turn = 0; turn < 6; turn++) {
      const params = Object.assign({ messages }, base, container ? { container } : {});
      const stream = client.beta.messages.stream(params, { signal });
      let cur = '';
      stream.on('text', d => { cur += d; onText?.(all + cur); });
      const msg = await stream.finalMessage();
      if (msg.container?.id) container = msg.container.id;
      if (msg.stop_reason === 'refusal') throw new AiError('refused');
      all += msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
      if (msg.stop_reason !== 'pause_turn') return all;
      messages.push({ role: 'assistant', content: msg.content }); // the server resumes a paused web search
    }
    throw new AiError('timeout', 'Claude was still searching after several rounds');
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (signal?.aborted) throw new AiError('cancelled');
    throw new AiError(apiCode(e), e.message);
  }
}

// ---------- shared helpers ----------
function parseJson(text) {
  const t = String(text || '').replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(t); } catch {}
  for (let end = t.lastIndexOf('}'); end > 0; end = t.lastIndexOf('}', end - 1)) {
    for (let start = t.lastIndexOf('{', end); start >= 0; start = t.lastIndexOf('{', start - 1)) {
      try { const v = JSON.parse(t.slice(start, end + 1)); if (v && typeof v === 'object') return v; } catch {}
    }
  }
  throw new AiError('invalid_json');
}
function cleanImages(list) {
  if (!Array.isArray(list)) return [];
  if (list.length > 4) throw new AiError('images_unavailable', 'At most 4 photos at a time');
  return list.map(im => {
    if (!im || !IMAGE_TYPES.has(im.type) || typeof im.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(im.data)) throw new AiError('image_rejected');
    return { type: im.type, data: im.data };
  });
}

module.exports = { AiError, runClaudeCode, runApi, checkKey, parseJson, cleanImages, claudeCodeInfo: () => claudeCode, recheck, ready, MODEL };
