import type { Metadata } from 'next';
import { deleteRecurring } from '@/app/actions';
import { AddRecurring, BudgetRow, Submit } from '@/components/forms';
import { LABELS, SPEND } from '@/lib/categories';
import { getBudgets, getRecurring } from '@/lib/data';
import { showDate } from '@/lib/date';
import { lastJobRun } from '@/lib/jobs';
import { rupees } from '@/lib/money';
import { requireWorkspace } from '@/lib/session';

export const metadata: Metadata = { title: 'Budgets and recurring' };

export default async function Plan() {
  const ws = await requireWorkspace();
  const [budgets, recurring, ran] = await Promise.all([getBudgets(ws), getRecurring(ws), lastJobRun()]);
  const limit = new Map(budgets.map((b) => [b.category, b.amount]));
  return (
    <>
      <h1 className="title">Budgets and recurring entries</h1>
      <div className="split">
        <section aria-labelledby="h-b"><h2 id="h-b">Monthly budgets</h2><p>Set a limit in rupees, or clear the box to remove it.</p>
          {Object.entries(SPEND).map(([k, label]) => <BudgetRow key={k} category={k} label={label} amount={limit.get(k)} />)}</section>
        <section aria-labelledby="h-r"><h2 id="h-r">Added every month</h2>
          <p>Each entry goes into your passbook overnight, on or just after its date. {ran
            ? `Last checked ${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(ran)}.` : 'The first nightly check hasn’t run yet.'}</p>
          {recurring.length ? <ul className="recurring">{recurring.map((r) => (
            <li key={r.id}><div><b>{r.note}</b><span>{LABELS[r.category]}, next on {showDate(r.next_date)}</span></div>
              <span className={r.kind === 'in' ? 'num in' : 'num'}>{r.kind === 'in' ? '+' : '−'}{rupees(r.amount)}</span>
              <form action={deleteRecurring}><input type="hidden" name="id" value={r.id} /><Submit className="link" busy="Deleting…" label={`Delete ${r.note}`}>Delete</Submit></form></li>))}</ul>
            : <p className="empty">Nothing recurring yet. Add your rent or salary to save typing it each month.</p>}
          <h3>Add another</h3><AddRecurring /></section>
      </div>
    </>
  );
}
