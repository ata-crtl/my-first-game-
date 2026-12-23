#!/usr/bin/env node
// Stands in for Claude Code: same stream-json lines as the real one.
const fs = require('fs'), log = process.env.FAKE_CLAUDE_LOG || '/tmp/fake-claude.log';
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit(0); }
let input = '';
process.stdin.on('data', d => input += d).on('end', async () => {
  const msg = JSON.parse(input.trim());
  const parts = msg.message.content, text = parts.find(p => p.type === 'text').text, nimg = parts.filter(p => p.type === 'image').length;
  fs.appendFileSync(log, JSON.stringify({ args, nimg, text: text.slice(0, 80) }) + '\n');
  const out = o => process.stdout.write(JSON.stringify(o) + '\n');
  out({ type: 'system', subtype: 'init' });
  if (text.includes('SIGNEDOUT')) { out({ type: 'result', subtype: 'success', is_error: true, result: 'Invalid API key · Please run /login' }); return; }
  let answer;
  if (/Reply with only this JSON: \{"ok": true\}/.test(text)) answer = '{"ok": true}';
  else if (/Which topic from this list/.test(text)) answer = `Here you go:\n\`\`\`json\n{"topic": "Half-life", "question": "Photo read (${nimg} image)", "maxMarks": 4}\n\`\`\``;
  else if (/revision plan/.test(text)) answer = JSON.stringify({ headline: 'Fix half-life first', summary: 'From fake Claude Code.', priorities: [{ subject: 'Physics', topic: 'Half-life', why: 'Lost most marks', actions: ['Redo Q1'] }], week: [{ day: 'Day 1', tasks: [{ subject: 'Physics', topic: 'Half-life', task: 'Redo', minutes: 30 }] }], tips: ['Show working'] });
  else answer = 'KEY POINTS\n1. Half-life is the time for half the nuclei to decay.\nTRAPS\n1. Forgetting units.\nPRACTICE\n1. (2 marks) ...\nMARK SCHEME\n1. ...';
  out({ type: 'stream_event', event: { type: 'message_start' } });
  for (let i = 0; i < answer.length; i += 20) { out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: answer.slice(i, i + 20) } } }); await new Promise(r => setTimeout(r, 15)); }
  out({ type: 'assistant', message: { content: [{ type: 'text', text: answer }] } });
  out({ type: 'result', subtype: 'success', is_error: false, result: answer });
});
