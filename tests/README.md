# Tests

Browser tests for the GCSE paper tracker, with [Playwright Test](https://playwright.dev).

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

Two projects run together (about a minute):

- **tracker**: the page itself, served from `gcse-tracker/`. Tests load a stand-in for the claude.ai
  runtime (`fixtures/claude-mock.js`) with canned Claude answers, and `fixtures/seed-papers.js` for
  sample papers. Any error the page logs fails the test.
- **self-hosted**: the version with accounts in `gcse-tracker/server`, started fresh by
  `fixtures/selfhost-server.js` with stand-ins for Claude Code and Anthropic's API. Nothing real is
  called and no credit is spent.

| File | Covers |
| --- | --- |
| `spec-data.spec.ts` | Paper marks, timings and codes against the exam boards' specifications; topics, templates and reasons |
| `navigation.spec.ts` | Every page, tabs, back/forward, unknown links, "saved on this device" mode |
| `logging.spec.ts` | Logging papers, grades from boundaries, totals, warnings, drafts, editing, deleting, question numbering |
| `insights.spec.ts` | Topic search, your own topics, subject-specific reasons, charts, overview, topics, redo, progress, plan |
| `subjects-focus.spec.ts` | Your own subjects, targets, hiding, the focus timer, timed papers and the study streak |
| `backup.spec.ts` | Backup and restore into a fresh tracker, bad input |
| `claude.spec.ts` | Every Claude feature, unsafe answers being dropped, error messages |
| `accessibility.spec.ts` | WCAG 2.2 A/AA checks (axe-core) on every page and dialog |
| `layout.spec.ts` | Phone and Tab S10 FE+ sizes, text selection, keyboard, reduced motion |
| `selfhost.spec.ts` | Accounts, privacy, sync, photos, security limits, Claude Code for the owner, API keys for friends |

`seed.spec.ts` is the starting point for the Playwright agents in `.claude/agents`: ask Claude Code to
use the planner to plan new tests, the generator to write them and the healer to fix any that break.
