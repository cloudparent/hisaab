import Link from 'next/link';
import type { Metadata } from 'next';
import { AddTransaction } from '@/components/forms';
import { Ledger } from '@/components/ledger';
import { INCOME, LABELS, SPEND } from '@/lib/categories';
import { getTransactions } from '@/lib/data';
import { today } from '@/lib/date';
import { requireWorkspace } from '@/lib/session';

export const metadata: Metadata = { title: 'Passbook' };

export default async function Passbook({ searchParams }: { searchParams: Promise<{ category?: string | string[]; page?: string | string[] }> }) {
  const ws = await requireWorkspace(), q = await searchParams;
  const category = typeof q.category === 'string' && Object.hasOwn(LABELS, q.category) ? q.category : undefined;
  const asked = typeof q.page === 'string' && /^\d{1,4}$/.test(q.page) ? Number(q.page) : 1;
  const list = await getTransactions(ws, { category, page: asked });
  const link = (page: number) => `/app/transactions?${new URLSearchParams({ ...(category && { category }), page: String(page) })}`;
  return (
    <>
      <h1 className="title">Passbook</h1>
      <section aria-labelledby="h-add"><h2 id="h-add">Add an entry</h2><AddTransaction today={today()} /></section>
      <section aria-labelledby="h-all">
        <div className="bar-row"><h2 id="h-all">{list.count} {list.count === 1 ? 'entry' : 'entries'}{category && ` in ${LABELS[category]}`}</h2>
          <form className="filter"><label htmlFor="f">Category</label>
            <select id="f" name="category" defaultValue={category ?? ''} key={category}><option value="">All categories</option>
              {Object.entries({ ...SPEND, ...INCOME }).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <button className="button quiet">Show</button></form></div>
        <Ledger rows={list.rows} editable />
        {list.pages > 1 && <nav className="pages" aria-label="Pages">
          {list.page > 1 && <Link href={link(list.page - 1)}>Newer entries</Link>}<span>Page {list.page} of {list.pages}</span>
          {list.page < list.pages && <Link href={link(list.page + 1)}>Older entries</Link>}</nav>}
      </section>
    </>
  );
}
