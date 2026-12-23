import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

// The course data the tracker is built on (gcse-tracker/spec.js), checked without a browser.
const ctx: any = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../gcse-tracker/spec.js'), 'utf8'), ctx);
const SPEC = ctx.window.SPEC;
const subject = (id: string) => SPEC.subjects.find((s: any) => s.id === id);

// From the exam boards' own specifications (checked December 2026):
// OCR J560 Higher papers 4–6: 100 marks, 1h30 · AQA 8461/8462/8463 Higher: 100 marks, 1h45
// AQA 8700: 80 marks, 1h45 each · AQA 8702: Paper 1 64 marks, 1h45; Paper 2 96 marks, 2h15
// AQA 8132: 90 marks, 1h45 each · OCR J277: 80 marks, 1h30 each
const OFFICIAL: Record<string, { code: string; board: string; papers: [string, number, number][] }> = {
  maths: { code: 'J560', board: 'OCR', papers: [['p4', 100, 90], ['p5', 100, 90], ['p6', 100, 90]] },
  biology: { code: '8461', board: 'AQA', papers: [['p1', 100, 105], ['p2', 100, 105]] },
  chemistry: { code: '8462', board: 'AQA', papers: [['p1', 100, 105], ['p2', 100, 105]] },
  physics: { code: '8463', board: 'AQA', papers: [['p1', 100, 105], ['p2', 100, 105]] },
  englang: { code: '8700', board: 'AQA', papers: [['p1', 80, 105], ['p2', 80, 105]] },
  englit: { code: '8702', board: 'AQA', papers: [['p1', 64, 105], ['p2', 96, 135]] },
  business: { code: '8132', board: 'AQA', papers: [['p1', 90, 105], ['p2', 90, 105]] },
  cs: { code: 'J277', board: 'OCR', papers: [['p1', 80, 90], ['p2', 80, 90]] },
};

test.describe('Course data', () => {
  for (const [id, o] of Object.entries(OFFICIAL)) {
    test(`${id}: board, code, marks and timings match the specification`, () => {
      const s = subject(id);
      expect(s, id).toBeTruthy();
      expect([s.board, s.code]).toEqual([o.board, o.code]);
      expect(s.papers.map((p: any) => [p.id, p.max, p.mins])).toEqual(o.papers);
    });
  }

  test('every subject has topics, with no repeats', () => {
    for (const s of SPEC.subjects) {
      const all = s.groups.flatMap((g: any) => g.topics);
      expect(all.length, s.id).toBeGreaterThan(10);
      expect(new Set(all).size, `${s.id} has a repeated topic`).toBe(all.length);
      for (const g of s.groups) for (const p of g.p || []) expect(s.papers.some((x: any) => x.id === p), `${s.id}/${g.name} names paper ${p}`).toBe(true);
    }
  });

  test('question templates add up to the paper total', () => {
    for (const s of SPEC.subjects) for (const p of s.papers) {
      if (!p.qs) continue;
      const total = p.qs.reduce((a: number, q: any[]) => a + Number(q[2] || 0), 0);
      expect(total, `${s.id} ${p.id}`).toBe(p.max);
      // A blank topic is deliberate: on essay questions you choose the theme or character yourself.
      for (const [, topic] of p.qs.filter((q: any[]) => q[1])) expect(s.groups.some((g: any) => g.topics.includes(topic)), `${s.id} ${p.id} template topic "${topic}"`).toBe(true);
    }
  });

  test('specific reasons all exist and each counts towards a general reason', () => {
    const ids = new Set(SPEC.detail.map((d: any) => d.id));
    expect(ids.size).toBe(SPEC.detail.length);
    for (const d of SPEC.detail) expect(SPEC.reasons.some((r: any) => r.id === d.parent), d.id).toBe(true);
    for (const s of SPEC.subjects) expect(SPEC.detailFor[s.id], `${s.id} has specific reasons`).toBeTruthy();
    for (const list of Object.values<string[]>(SPEC.detailFor)) for (const id of list) expect(ids.has(id), id).toBe(true);
  });

  test('searching "kinematics" finds a topic in Maths and Physics', () => {
    for (const id of ['maths', 'physics']) {
      const all: string[] = subject(id).groups.flatMap((g: any) => g.topics);
      expect(all.some(t => SPEC.aliases.kinematics.some((w: string) => t.toLowerCase().includes(w))), id).toBe(true);
      expect(all.some(t => /kinematics/i.test(t)), id).toBe(true);
    }
  });
});
