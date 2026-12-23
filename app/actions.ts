'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { LABELS, SPEND, kindOf } from '@/lib/categories';
import { isDate, nextOccurrence, today } from '@/lib/date';
import { getOverview } from '@/lib/data';
import { query, withinLimit } from '@/lib/db';
import { buildFacts, makeInsights } from '@/lib/insights';
import { parseRupees } from '@/lib/money';
import { createWorkspace } from '@/lib/sample';
import { clearWorkspace, currentWorkspace, requireWorkspace, setWorkspace } from '@/lib/session';

export type FormState = { error?: string; ok?: string };

const amount = z.string().transform((s, ctx) => {
  const p = parseRupees(s);
  if (p === null) { ctx.addIssue({ code: 'custom', message: 'Enter an amount between ₹0.01 and ₹1 crore, such as 1250 or 1250.50.' }); return z.NEVER; }
  return p;
});
const note = z.string().trim().min(1, 'Say what this was for.').max(80, 'Keep the description under 80 characters.');
const category = z.string().refine((c) => Object.hasOwn(LABELS, c), 'Choose a category.');

function read<T extends z.ZodType>(schema: T, form: FormData): { data: z.output<T>; error?: undefined } | { data?: undefined; error: string } {
  const r = schema.safeParse(Object.fromEntries(form));
  return r.success ? { data: r.data } : { error: r.error.issues[0].message };
}

export async function startDemo() {
  if (!(await currentWorkspace())) {
    if (!(await withinLimit('demo', 300, today()))) redirect('/?busy=1');
    await setWorkspace(await createWorkspace(today()));
  }
  redirect('/app');
}

export async function endDemo() {
  const ws = await currentWorkspace();
  if (ws) await query('DELETE FROM workspaces WHERE id=$1', [ws]);
  await clearWorkspace();
  redirect('/');
}

export async function addTransaction(_: FormState, form: FormData): Promise<FormState> {
  const ws = await requireWorkspace();
  const { data, error } = read(z.object({ amount, note, category,
    date: z.string().refine((d) => isDate(d) && d <= today() && d >= '2000-01-01', 'Choose a date that is today or earlier.') }), form);
  if (error !== undefined) return { error };
  const added = await query(
    `INSERT INTO transactions (workspace_id, date, note, category, kind, amount)
     SELECT $1::uuid,$2::date,$3::text,$4::text,$5::text,$6::integer WHERE (SELECT count(*) FROM transactions WHERE workspace_id=$1::uuid) < 1000 RETURNING id`,
    [ws, data.date, data.note, data.category, kindOf(data.category), data.amount]);
  if (!added.length) return { error: 'This demo account is full at 1,000 entries. Delete some to add more.' };
  revalidatePath('/app', 'layout');
  return { ok: `Added ${data.note}.` };
}

export async function deleteTransaction(form: FormData) {
  const ws = await requireWorkspace();
  const t = z.string().regex(/^\d{1,18}$/).safeParse(form.get('id'));
  if (t.success) await query('DELETE FROM transactions WHERE id=$1::bigint AND workspace_id=$2', [t.data, ws]);
  revalidatePath('/app', 'layout');
}

export async function saveBudget(_: FormState, form: FormData): Promise<FormState> {
  const ws = await requireWorkspace();
  const cat = String(form.get('category'));
  if (!Object.hasOwn(SPEND, cat)) return { error: 'Choose a spending category.' };
  if (!String(form.get('amount') ?? '').trim()) {
    await query('DELETE FROM budgets WHERE workspace_id=$1 AND category=$2', [ws, cat]);
    revalidatePath('/app', 'layout');
    return { ok: 'Budget removed.' };
  }
  const { data, error } = read(z.object({ amount }), form);
  if (error !== undefined) return { error };
  await query(`INSERT INTO budgets (workspace_id, category, amount) VALUES ($1,$2,$3)
    ON CONFLICT (workspace_id, category) DO UPDATE SET amount=excluded.amount`, [ws, cat, data.amount]);
  revalidatePath('/app', 'layout');
  return { ok: 'Saved.' };
}

export async function addRecurring(_: FormState, form: FormData): Promise<FormState> {
  const ws = await requireWorkspace();
  const { data, error } = read(z.object({ amount, note, category, day: z.coerce.number().int().min(1, 'Choose a day from 1 to 28.').max(28, 'Choose a day from 1 to 28.') }), form);
  if (error !== undefined) return { error };
  const t = today(), next = nextOccurrence(data.day, t);
  const added = await query(
    `INSERT INTO recurring (workspace_id, note, category, kind, amount, day, next_date)
     SELECT $1::uuid,$2::text,$3::text,$4::text,$5::integer,$6::integer,$7::date WHERE (SELECT count(*) FROM recurring WHERE workspace_id=$1::uuid) < 30 RETURNING id`,
    [ws, data.note, data.category, kindOf(data.category), data.amount, data.day, next]);
  if (!added.length) return { error: 'You can have up to 30 recurring entries. Delete one to add another.' };
  revalidatePath('/app/plan');
  return { ok: `${data.note} will be added every month.` };
}

export async function deleteRecurring(form: FormData) {
  const ws = await requireWorkspace();
  const r = z.uuid().safeParse(form.get('id'));
  if (r.success) await query('DELETE FROM recurring WHERE id=$1::uuid AND workspace_id=$2', [r.data, ws]);
  revalidatePath('/app/plan');
}

export async function refreshInsights(_: FormState): Promise<FormState> {
  const ws = await requireWorkspace(), t = today();
  // The person's own limit is checked first, so one visitor can't use up everyone's share.
  if (!(await withinLimit(`ai:${ws}`, 5, t))) return { error: 'You have used today’s 5 insight requests. They reset at midnight.' };
  if (!(await withinLimit('ai:all', 200, t))) return { error: 'This demo has reached its insight limit for today. Try again tomorrow.' };
  const o = await getOverview(ws, t), set = await makeInsights(o);
  if (set.source === 'rules') return { error: 'Gemini didn’t give a usable answer, so these insights are calculated instead. Try again in a minute.' };
  await query(`INSERT INTO insights (workspace_id, body) VALUES ($1,$2::text::jsonb)
    ON CONFLICT (workspace_id) DO UPDATE SET body=excluded.body, created_at=now()`,
    [ws, JSON.stringify({ ...set, facts: buildFacts(o) })]);
  revalidatePath('/app');
  return {};
}
