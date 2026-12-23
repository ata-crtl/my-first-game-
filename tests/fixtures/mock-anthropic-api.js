// Stands in for api.anthropic.com: models list for key checks, streaming messages with a paused web search.
const http = require('http'), fs = require('fs'), LOG = process.env.MOCK_LOG || '/tmp/mock-api.log';
const GOOD = 'sk-ant-api03-goodkey000000000000000000000000';
const keyOf = req => (req.headers['x-api-key'] || (req.headers.authorization || '').replace(/^Bearer /, ''));
const err = (res, status, type) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify({ type: 'error', error: { type, message: type } })); };
http.createServer((req, res) => {
  let body = ''; req.on('data', d => body += d); req.on('end', () => {
    const key = keyOf(req), url = new URL(req.url, 'http://x');
    fs.appendFileSync(LOG, JSON.stringify({ m: req.method, p: url.pathname, q: url.search, key: key.slice(-4), beta: req.headers['anthropic-beta'] || '', body: body ? JSON.parse(body) : null }) + '\n');
    if (key !== GOOD && key !== 'sk-ant-api03-nocredit00000000000000000000000') return err(res, 401, 'authentication_error');
    if (url.pathname === '/v1/models') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'claude-opus-5-6', type: 'model', display_name: 'x', created_at: '2026-01-01T00:00:00Z' }], has_more: false, first_id: 'claude-opus-5-6', last_id: 'claude-opus-5-6' })); }
    if (key !== GOOD) return err(res, 402, 'billing_error');
    if (url.pathname !== '/v1/messages') return err(res, 404, 'not_found_error');
    const b = JSON.parse(body), prompt = b.messages[0].content.at(-1).text, web = !!b.tools?.length;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(Object.assign({ type }, data))}\n\n`);
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: b.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } });
    if (web && b.messages.length === 1) { // first round: pause mid web search
      ev('content_block_start', { index: 0, content_block: { type: 'server_tool_use', id: 'srvtoolu_01', name: 'web_search', input: {} } });
      ev('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"aqa physics"}' } });
      ev('content_block_stop', { index: 0 });
      ev('message_delta', { delta: { stop_reason: 'pause_turn', stop_sequence: null, container: { id: 'container_01', expires_at: '2027-01-01T00:00:00Z' } }, usage: { output_tokens: 5 } });
      ev('message_stop', {}); return res.end();
    }
    let answer = /Reply with only this JSON: \{"ok": true\}/.test(prompt) ? '{"ok": true}'
      : /grade boundaries/.test(prompt) ? 'Found them. {"outOf": 100, "perPaper": true, "boundaries": {"9": 80, "8": 72, "7": 64, "6": 55, "5": 46, "4": 37, "3": 25, "2": 14, "1": 4}, "sourceUrl": "https://www.aqa.org.uk/x", "note": "from mock API (resumed after pause)"}'
      : 'KEY POINTS\n1. From the mock API.\nMARK SCHEME\n1. ...';
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    for (let i = 0; i < answer.length; i += 25) ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: answer.slice(i, i + 25) } });
    ev('content_block_stop', { index: 0 });
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 20 } });
    ev('message_stop', {}); res.end();
  });
}).listen(8799, '127.0.0.1', () => console.log('mock api on 8799'));
