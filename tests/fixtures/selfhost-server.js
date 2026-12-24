// Starts the self-hosted tracker for tests: a fresh data folder, a stand-in for Anthropic's API
// (port 8799) and a stand-in for Claude Code, so no real Claude usage or credit is spent.
const { spawn, execSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.resolve(__dirname, '../..'), srv = path.join(root, 'gcse-tracker/server');
if (!fs.existsSync(path.join(srv, 'node_modules/@anthropic-ai/sdk'))) execSync('npm ci --omit=dev --no-audit --no-fund', { cwd: srv, stdio: 'inherit' });
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-test-'));
const logs = { MOCK_LOG: path.join(data, 'anthropic-api.log'), FAKE_CLAUDE_LOG: path.join(data, 'claude-code.log') };
const kids = [
  spawn(process.execPath, [path.join(__dirname, 'mock-anthropic-api.js')], { env: { ...process.env, ...logs }, stdio: 'inherit' }),
  spawn(process.execPath, ['server.js'], {
    cwd: srv, stdio: 'inherit',
    env: { ...process.env, ...logs, DATA_DIR: path.join(data, 'data'), PORT: '8790', HOST: '127.0.0.1', OWNER_SETUP_CODE: 'test-setup',
      CLAUDE_BIN: path.join(__dirname, 'fake-claude.js'), ANTHROPIC_BASE_URL: 'http://127.0.0.1:8799', ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '' },
  }),
];
fs.writeFileSync(path.join(os.tmpdir(), 'tracker-test-logs.json'), JSON.stringify(logs));
const stop = () => { for (const k of kids) k.kill(); fs.rmSync(data, { recursive: true, force: true }); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
for (const k of kids) k.on('exit', code => { if (code) { console.error('test server stopped', code); stop(); } });
