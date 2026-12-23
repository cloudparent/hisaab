import { query } from './db';
import { addMonths } from './date';

/**
 * Runs once a day. Safe to run twice: UNIQUE (recurring_id, date) stops the same payment being added again,
 * and if a day is missed the loop catches up.
 */
export async function runDailyJob(today: string) {
  const due = await query<{ id: string; next_date: string }>(
    'SELECT id, next_date::text next_date FROM recurring WHERE next_date <= $1::date', [today]);
  let posted = 0;
  for (const r of due) {
    let next = r.next_date;
    for (let i = 0; next <= today && i < 24; i++, next = addMonths(next, 1)) {
      const added = await query(
        `INSERT INTO transactions (workspace_id, recurring_id, date, note, category, kind, amount)
         SELECT workspace_id, id, $2::date, note, category, kind, amount FROM recurring WHERE id=$1
         ON CONFLICT (recurring_id, date) DO NOTHING RETURNING id`, [r.id, next]);
      posted += added.length;
    }
    await query('UPDATE recurring SET next_date=$2::date WHERE id=$1', [r.id, next]);
  }
  const removed = (await query(`DELETE FROM workspaces WHERE last_seen < now() - interval '7 days' RETURNING id`)).length;
  await query(`DELETE FROM usage WHERE day < $1::date - 7`, [today]);
  await query('INSERT INTO job_runs (posted, removed) VALUES ($1,$2)', [posted, removed]);
  return { posted, removed };
}

export async function lastJobRun(): Promise<Date | null> {
  const [r] = await query<{ ran_at: Date }>('SELECT ran_at FROM job_runs ORDER BY id DESC LIMIT 1');
  return r ? new Date(r.ran_at) : null;
}
