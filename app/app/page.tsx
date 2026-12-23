import Link from 'next/link';
import type { Metadata } from 'next';
import { AskGemini } from '@/components/forms';
import { Ledger } from '@/components/ledger';
import { MonthsChart } from '@/components/chart';
import { LABELS } from '@/lib/categories';
import { getOverview, getTransactions } from '@/lib/data';
import { monthName, today } from '@/lib/date';
import { query } from '@/lib/db';
import { buildFacts, ruleInsights, type Fact, type InsightSet } from '@/lib/insights';
import { rupees } from '@/lib/money';
import { requireWorkspace } from '@/lib/session';

export const metadata: Metadata = { title: 'This month' };

export default async function ThisMonth() {
  const ws = await requireWorkspace(), t = today();
  const [o, recent, saved] = await Promise.all([
    getOverview(ws, t), getTransactions(ws, { limit: 6 }),
    query<{ body: InsightSet & { facts: Fact[] }; created_at: Date }>('SELECT body, created_at FROM insights WHERE workspace_id=$1', [ws]),
  ]);
  const now = o.months[5], left = now.in - now.out, ai = saved[0];
  const facts = ai?.body.facts ?? buildFacts(o), items = ai?.body.items ?? ruleInsights(o);
  const text = new Map(facts.map((f) => [f.id, f.text]));
  const hasKey = !!process.env.GEMINI_API_KEY;
  const spending = o.categories.filter((c) => c.now > 0 || c.budget);
  return (
    <>
      <h1 className="headline">{now.in > 0
        ? `${rupees(now.in)} came in this ${monthName(t)} and ${rupees(now.out)} has gone out, ${left >= 0 ? `so ${rupees(left)} is left.` : `so you are ${rupees(-left)} over.`}`
        : `${rupees(now.out)} has gone out this ${monthName(t)}, and nothing has come in yet.`}</h1>
      <div className="split">
        <section aria-labelledby="h-ins">
          <h2 id="h-ins">What stands out</h2>
          {items.length ? <ol className="insights">{items.map((i) => (
            <li key={i.title}><h3>{i.title}</h3><p>{i.detail}</p>
              <details><summary>See the figures behind this</summary><ul>{i.facts.map((f) => <li key={f}>{text.get(f)}</li>)}</ul></details>
            </li>))}</ol> : <p className="empty">Add a few entries and insights will appear here.</p>}
          <p className="small">{ai
            ? `Written by Gemini on ${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ai.created_at))}. Any insight with a figure that didn’t match the facts it cites was left out.`
            : hasKey ? 'These are calculated from your entries. Gemini can look for links between them. It gets category totals only, never your descriptions.'
              : 'These are calculated from your entries. Gemini isn’t connected.'}</p>
          {hasKey && <AskGemini again={!!ai} />}
        </section>
        <section aria-labelledby="h-spend">
          <h2 id="h-spend">Where it went</h2>
          {spending.length ? <ul className="spend">{spending.map((c) => {
            const over = c.budget !== null && c.now > c.budget;
            return (
              <li key={c.category}>
                <div><span>{LABELS[c.category]}</span><b>{rupees(c.now)}</b></div>
                {c.budget && <div className="meter"><i className={over ? 'over' : ''} style={{ width: `${Math.min(1, c.now / c.budget) * 100}%` }} /></div>}
                <p>{c.budget ? over ? `Over the ${rupees(c.budget)} budget by ${rupees(c.now - c.budget)}` : `${rupees(c.budget - c.now)} left of ${rupees(c.budget)}` : 'No budget set'}</p>
              </li>);
          })}</ul> : <p className="empty">Nothing spent yet this month.</p>}
          <Link href="/app/plan">Change budgets</Link>
        </section>
      </div>
      <section aria-labelledby="h-six"><h2 id="h-six">Last six months</h2><MonthsChart months={o.months} /></section>
      <section aria-labelledby="h-rec"><h2 id="h-rec">Latest entries</h2><Ledger rows={recent.rows} /><p className="after"><Link href="/app/transactions">Open the full passbook</Link></p></section>
    </>
  );
}
