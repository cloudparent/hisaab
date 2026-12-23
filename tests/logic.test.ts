import { afterEach, describe, expect, it, vi } from 'vitest';
import { addMonths, isDate, nextOccurrence, today } from '@/lib/date';
import { parseRupees, rupees } from '@/lib/money';
import { askGemini, buildFacts, isGrounded, makeInsights, ruleInsights } from '@/lib/insights';
import type { Overview } from '@/lib/data';

const month = (start: string, i = 0, o = 0) => ({ start, in: i, out: o });
const overview: Overview = {
  today: '2026-12-23',
  months: [month('2026-07-01'), month('2026-08-01'), month('2026-09-01'), month('2026-10-01'), month('2026-11-01', 6200000, 4500000), month('2026-12-01', 6200000, 3100000)],
  categories: [
    { category: 'food', now: 620000, before: 500000, budget: 500000 },
    { category: 'transport', now: 120000, before: 90000, budget: null },
  ], inBefore: 6200000, outBefore: 3500000,
};

describe('dates', () => {
  it('uses the Indian date', () => expect(today(new Date('2026-12-22T19:00:00Z'))).toBe('2026-12-23'));
  it('clamps short months and crosses years', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-05', 1)).toBe('2027-01-05');
    expect(addMonths('2026-01-05', -1)).toBe('2025-12-05');
  });
  it('finds the next occurrence, today included', () => {
    expect(nextOccurrence(23, '2026-12-23')).toBe('2026-12-23');
    expect(nextOccurrence(5, '2026-12-23')).toBe('2027-01-05');
  });
  it('rejects impossible dates', () => { expect(isDate('2026-02-30')).toBe(false); expect(isDate('2026-02-28')).toBe(true); });
});

describe('money', () => {
  it('reads rupees as whole paise', () => { expect(parseRupees('₹1,250.50')).toBe(125050); expect(parseRupees('0.1')).toBe(10); });
  it.each(['', '-5', '0', '1.234', 'abc', '1e5', '99999999'])('rejects %j', (s) => expect(parseRupees(s)).toBeNull());
  it('uses Indian grouping', () => expect(rupees(12500000)).toBe('₹1,25,000'));
});

describe('figure check', () => {
  const facts = buildFacts(overview);
  const check = (detail: string, ids = ['spend_food', 'budget_food']) => isGrounded({ title: 'Eating out', detail, facts: ids }, facts);
  it('accepts figures in the cited facts', () => expect(check('You spent ₹6,200, which is 124% of the budget.')).toBe(true));
  it('rejects an invented figure', () => expect(check('You spent ₹7,000.')).toBe(false));
  it('rejects a real figure from a fact that was not cited', () => expect(check('You spent ₹900.')).toBe(false));
  it('rejects the wrong unit', () => expect(check('You spent ₹124.')).toBe(false));
  it('rejects scaled figures', () => expect(check('You spent ₹6,200 lakh.')).toBe(false));
  it('rejects a made-up fact ID', () => expect(check('Fine.', ['spend_food', 'nope'])).toBe(false));
  it('passes every rule-based insight', () => {
    const items = ruleInsights(overview);
    expect(items).toHaveLength(3);
    for (const i of items) expect(isGrounded(i, facts), i.detail).toBe(true);
  });
});

describe('Gemini', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const answer = (insights: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ insights }) }] } }] }));
  it('keeps checked insights and drops the rest', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test');
    vi.stubGlobal('fetch', vi.fn(async () => answer([
      { title: 'Eating out is over', detail: 'It is ₹1,200 over.', facts: ['budget_food'] },
      { title: 'Transport doubled', detail: 'It is up 200%.', facts: ['spend_transport'] },
    ])));
    const r = await makeInsights(overview);
    expect(r).toMatchObject({ source: 'gemini', dropped: 1 });
    expect(r.items).toHaveLength(1);
  });
  it('falls back to rules when Gemini fails', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test'); vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })));
    expect((await makeInsights(overview)).source).toBe('rules');
  });
  it('sends the key in a header, not the address', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'secret-key');
    const f = vi.fn(async (_u: string, _o: RequestInit) => answer([{ title: 'a', detail: 'b', facts: ['income'] }]));
    vi.stubGlobal('fetch', f);
    await askGemini(buildFacts(overview));
    expect(f.mock.calls[0][0]).not.toContain('secret-key');
  });
});
