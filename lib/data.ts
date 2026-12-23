import { query } from './db';
import { addMonths, monthStart } from './date';
import type { Kind } from './categories';

export type Month = { start: string; in: number; out: number };
export type CategorySpend = { category: string; now: number; before: number; budget: number | null };
export type Overview = { today: string; months: Month[]; categories: CategorySpend[]; inBefore: number; outBefore: number };
export type Transaction = { id: string; date: string; note: string; category: string; kind: Kind; amount: number; balance: number; recurring: boolean };
export type Recurring = { id: string; note: string; category: string; kind: Kind; amount: number; day: number; next_date: string };

/** This month so far, compared with last month up to the same date, plus six months of totals. */
export async function getOverview(ws: string, today: string): Promise<Overview> {
  const start = monthStart(today), lastStart = addMonths(start, -1), lastSame = addMonths(today, -1), first = addMonths(start, -5);
  const [monthly, cats, before] = await Promise.all([
    query<{ m: string; kind: Kind; total: number }>(
      `SELECT to_char(date,'YYYY-MM-01') m, kind, sum(amount)::float8 total FROM transactions
       WHERE workspace_id=$1 AND date BETWEEN $2::date AND $3::date GROUP BY 1,2`, [ws, first, today]),
    query<CategorySpend>(
      `WITH spend AS (
         SELECT category, coalesce(sum(amount) FILTER (WHERE date >= $2::date),0)::float8 now,
                coalesce(sum(amount) FILTER (WHERE date <= $3::date),0)::float8 before
         FROM transactions WHERE workspace_id=$1 AND kind='out'
           AND (date BETWEEN $2::date AND $4::date OR date BETWEEN $5::date AND $3::date) GROUP BY category),
       limits AS (SELECT category, amount::float8 budget FROM budgets WHERE workspace_id=$1)
       SELECT category, coalesce(now,0) now, coalesce(before,0) before, budget
       FROM spend FULL JOIN limits USING (category) ORDER BY 2 DESC, 1`, [ws, start, lastSame, today, lastStart]),
    query<{ i: number; o: number }>(
      `SELECT coalesce(sum(amount) FILTER (WHERE kind='in'),0)::float8 i, coalesce(sum(amount) FILTER (WHERE kind='out'),0)::float8 o
       FROM transactions WHERE workspace_id=$1 AND date BETWEEN $2::date AND $3::date`, [ws, lastStart, lastSame]),
  ]);
  const total = (m: string, k: Kind) => monthly.find((r) => r.m === m && r.kind === k)?.total ?? 0;
  const months = [5, 4, 3, 2, 1, 0].map((n) => { const s = addMonths(start, -n); return { start: s, in: total(s, 'in'), out: total(s, 'out') }; });
  return { today, months, categories: cats, inBefore: before[0].i, outBefore: before[0].o };
}

export const PAGE_SIZE = 25;

/** Newest first. The running balance is worked out over every entry before any filter is applied. */
export async function getTransactions(ws: string, opts: { category?: string; page?: number; limit?: number } = {}) {
  const limit = opts.limit ?? PAGE_SIZE, page = Math.max(1, opts.page ?? 1), category = opts.category || null;
  const [rows, [{ n }]] = await Promise.all([
    query<Transaction>(
      `SELECT id::text id, date::text date, note, category, kind, amount, recurring_id IS NOT NULL recurring, balance::float8 balance
       FROM (SELECT *, sum(CASE kind WHEN 'in' THEN amount ELSE -amount END) OVER (ORDER BY date, id) balance
             FROM transactions WHERE workspace_id=$1) t
       WHERE $2::text IS NULL OR category=$2 ORDER BY t.date DESC, t.id DESC LIMIT $3 OFFSET $4`,
      [ws, category, limit, (page - 1) * limit]),
    query<{ n: number }>(`SELECT count(*)::int n FROM transactions WHERE workspace_id=$1 AND ($2::text IS NULL OR category=$2)`, [ws, category]),
  ]);
  return { rows, count: n, page, pages: Math.max(1, Math.ceil(n / limit)) };
}

export const getRecurring = (ws: string) => query<Recurring>(
  `SELECT id, note, category, kind, amount, day, next_date::text next_date FROM recurring WHERE workspace_id=$1 ORDER BY next_date, note`, [ws]);
export const getBudgets = (ws: string) => query<{ category: string; amount: number }>(
  'SELECT category, amount FROM budgets WHERE workspace_id=$1', [ws]);
