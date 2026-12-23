import { addMonths, monthStart, nextOccurrence } from './date';
import { kindOf } from './categories';
import { query } from './db';

type Entry = { date: string; note: string; category: string; rupees: number };

/** Invented figures. Every demo account gets the same story, ending on today's date. */
export function sampleEntries(today: string): Entry[] {
  const out: Entry[] = [];
  for (let back = 5; back >= 0; back--) {
    const month = addMonths(monthStart(today), -back).slice(0, 8);
    const n = 5 - back;
    const add = (day: number, note: string, category: string, rupees: number) =>
      out.push({ date: month + String(day).padStart(2, '0'), note, category, rupees });
    add(1, 'Monthly salary', 'salary', 62000);
    add(2, 'Flat rent', 'rent', 17000);
    add(3, 'Weekly groceries', 'groceries', 1840 + n * 35);
    add(4, 'Metro card top-up', 'transport', 800);
    add(5, 'Broadband', 'bills', 799);
    add(6, 'Dinner with friends', 'food', 1250 + n * 190);
    add(8, 'Electricity', 'bills', [2380, 2140, 1760, 1420, 1310, 1180][n]);
    add(9, 'Lunch deliveries', 'food', 940 + n * 160);
    add(10, 'Weekly groceries', 'groceries', 1610 + n * 28);
    add(12, 'Pharmacy', 'health', [420, 0, 615, 280, 0, 390][n]);
    add(13, 'Film tickets', 'fun', 720);
    add(15, 'Cab rides', 'transport', 1130 + n * 45);
    add(16, 'Clothes', 'shopping', [2200, 1450, 3100, 1800, 5200, 2600][n]);
    add(17, 'Weekly groceries', 'groceries', 1725 + n * 30);
    add(18, 'Music and video plans', 'fun', 349);
    add(20, 'Weekend brunch', 'food', 1480 + n * 120);
    add(22, 'Online course', 'education', [0, 1499, 0, 0, 1499, 0][n]);
    add(24, 'Weekly groceries', 'groceries', 1690);
    add(25, 'Freelance design work', 'other_income', [0, 6000, 0, 8500, 0, 5000][n]);
    add(27, 'Gifts', 'other', [0, 1200, 600, 0, 2400, 900][n]);
  }
  return out.filter((e) => e.rupees > 0 && e.date <= today);
}

export async function createWorkspace(today: string): Promise<string> {
  const [{ id }] = await query<{ id: string }>('INSERT INTO workspaces DEFAULT VALUES RETURNING id');
  const rows = sampleEntries(today).map((e) => ({ ...e, kind: kindOf(e.category), amount: e.rupees * 100 }));
  await query(
    `INSERT INTO transactions (workspace_id, date, note, category, kind, amount)
     SELECT $1::uuid, date, note, category, kind, amount
     FROM jsonb_to_recordset($2::text::jsonb) AS t(date date, note text, category text, kind text, amount integer)`,
    [id, JSON.stringify(rows)]);
  const budgets = { groceries: 7500, food: 5000, transport: 2500, shopping: 3000, fun: 1500 };
  await query(
    `INSERT INTO budgets (workspace_id, category, amount)
     SELECT $1::uuid, key, value::integer * 100 FROM jsonb_each_text($2::text::jsonb)`, [id, JSON.stringify(budgets)]);
  // The first posting is always in the future, because the sample already covers today.
  const recurring = [
    ['Monthly salary', 'salary', 62000, 1], ['Flat rent', 'rent', 17000, 2], ['Broadband', 'bills', 799, 5],
  ].map(([note, category, r, day]) => {
    const next = nextOccurrence(day as number, today);
    return { note, category, kind: kindOf(category as string), amount: (r as number) * 100, day, next_date: next === today ? addMonths(next, 1) : next };
  });
  await query(
    `INSERT INTO recurring (workspace_id, note, category, kind, amount, day, next_date)
     SELECT $1::uuid, note, category, kind, amount, day, next_date
     FROM jsonb_to_recordset($2::text::jsonb) AS t(note text, category text, kind text, amount integer, day integer, next_date date)`,
    [id, JSON.stringify(recurring)]);
  return id;
}
