import { describe, expect, it } from 'vitest';
import { query, withinLimit } from '@/lib/db';
import { getOverview, getTransactions } from '@/lib/data';
import { runDailyJob } from '@/lib/jobs';
import { createWorkspace, sampleEntries } from '@/lib/sample';

const day = '2026-12-23';
describe('database', () => {
  it('fills a new account and keeps accounts apart', async () => {
    const a = await createWorkspace(day), b = await createWorkspace(day);
    await query(`INSERT INTO transactions (workspace_id,date,note,category,kind,amount) VALUES ($1,'2026-12-20','Only in A','other','out',100)`, [a]);
    const n = sampleEntries(day).length;
    expect((await getTransactions(a)).count).toBe(n + 1);
    expect((await getTransactions(b)).count).toBe(n);
  });
  it('totals match the entries, and the latest balance matches the sum', async () => {
    const ws = await createWorkspace(day), o = await getOverview(ws, day), e = sampleEntries(day);
    const sum = (f: (x: (typeof e)[0]) => boolean) => e.filter(f).reduce((s, x) => s + x.rupees * 100, 0);
    const income = (c: string) => c === 'salary' || c === 'other_income';
    expect(o.months[5].out).toBe(sum((x) => x.date >= '2026-12-01' && !income(x.category)));
    expect(o.outBefore).toBe(sum((x) => x.date >= '2026-11-01' && x.date <= '2026-11-23' && !income(x.category)));
    expect((await getTransactions(ws)).rows[0].balance).toBe(sum((x) => income(x.category)) - sum((x) => !income(x.category)));
    const filtered = await getTransactions(ws, { category: 'rent' });
    expect(filtered.rows.every((r) => r.category === 'rent')).toBe(true);
  });
  it('adds recurring entries once, catches up missed months, and can run twice', async () => {
    const ws = await createWorkspace(day), before = (await getTransactions(ws)).count;
    await runDailyJob('2027-02-03');
    const after = (await getTransactions(ws)).count;
    expect(after - before).toBe(5); // salary and rent twice, broadband (5th) once
    await query(`UPDATE recurring SET next_date='2027-01-01' WHERE workspace_id=$1 AND day=1`, [ws]);
    await runDailyJob('2027-02-03');
    expect((await getTransactions(ws)).count).toBe(after);
  });
  it('deletes accounts unused for 7 days, with their entries', async () => {
    const ws = await createWorkspace(day);
    await query(`UPDATE workspaces SET last_seen = now() - interval '8 days' WHERE id=$1`, [ws]);
    await runDailyJob(day);
    expect((await getTransactions(ws)).count).toBe(0);
  });
  it('counts daily limits', async () => {
    expect([await withinLimit('x', 2, day), await withinLimit('x', 2, day), await withinLimit('x', 2, day)]).toEqual([true, true, false]);
  });
});
