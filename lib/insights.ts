import { z } from 'zod';
import type { Overview } from './data';
import { LABELS } from './categories';
import { monthName, addMonths } from './date';
import { rupees } from './money';

export type Fact = { id: string; text: string };
export type Insight = { title: string; detail: string; facts: string[] };
export type InsightSet = { source: 'gemini' | 'rules'; items: Insight[]; dropped: number };

const pct = (part: number, whole: number) => Math.round((part / whole) * 100);

/**
 * Everything the model is told. These are totals the database worked out, using our own category names.
 * Notes typed by the user are never included, so they stay private and can't carry instructions to the model.
 */
export function buildFacts(o: Overview): Fact[] {
  const now = o.months[5], month = monthName(o.today), last = monthName(addMonths(now.start, -1));
  const facts: Fact[] = [
    { id: 'income', text: `Income so far in ${month} is ${rupees(now.in)}.` },
    { id: 'spending', text: `Spending so far in ${month} is ${rupees(now.out)}. By the same date in ${last} it was ${rupees(o.outBefore)}.` },
  ];
  if (now.in > 0) {
    const kept = now.in - now.out;
    facts.push({ id: 'kept', text: kept >= 0
      ? `${rupees(kept)} of this month's income is unspent, which is ${pct(kept, now.in)}% of it.`
      : `Spending is ${rupees(-kept)} more than income so far this month.` });
  }
  for (const c of o.categories) {
    const name = LABELS[c.category];
    if (c.now > 0 || c.before > 0) {
      const d = c.now - c.before;
      const change = d === 0 ? 'the same as' : `${rupees(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than`;
      facts.push({ id: `spend_${c.category}`, text: `${name}: ${rupees(c.now)} so far this month, ${change} by the same date last month (${rupees(c.before)}).` });
    }
    if (c.budget) {
      const left = c.budget - c.now;
      facts.push({ id: `budget_${c.category}`, text: `${name} budget is ${rupees(c.budget)}. ${pct(c.now, c.budget)}% is used, ${left >= 0 ? `${rupees(left)} left` : `${rupees(-left)} over`}.` });
    }
  }
  return facts;
}

/** Turns "₹1,250" into "money:1250" and "42%" into "percent:42", so units have to match as well as values. */
function figures(text: string): string[] {
  return [...text.matchAll(/(₹|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d+)?)\s*(%|percent\b|per cent\b)?/gi)].map(([, money, n, percent]) =>
    `${money ? 'money' : percent ? 'percent' : 'plain'}:${parseFloat(n.replace(/,/g, ''))}`);
}

/** True only when every fact cited exists and every figure written appears in one of those facts. */
export function isGrounded(item: Insight, facts: Fact[]): boolean {
  const cited = facts.filter((f) => item.facts.includes(f.id));
  if (!cited.length || cited.length !== new Set(item.facts).size) return false;
  const text = `${item.title} ${item.detail}`;
  if (/\d\s*(k|lakhs?|lacs?|crores?|cr|million|m)\b/i.test(text)) return false;
  const allowed = new Set(cited.flatMap((f) => figures(f.text)));
  return figures(text).every((f) => allowed.has(f));
}

/** Plain calculations, used when Gemini isn't set up, is unavailable, or gives nothing that passes the check. */
export function ruleInsights(o: Overview): Insight[] {
  const items: Insight[] = [], known = new Set(buildFacts(o).map((f) => f.id));
  const over = o.categories.filter((c) => c.budget && c.now > c.budget).sort((a, b) => (b.now - b.budget!) - (a.now - a.budget!))[0];
  if (over) items.push({ title: `${LABELS[over.category]} is over budget`, facts: [`budget_${over.category}`],
    detail: `You're ${rupees(over.now - over.budget!)} past the ${rupees(over.budget!)} you set.` });
  const rise = o.categories.filter((c) => c.before > 0 && c.now > c.before && c !== over).sort((a, b) => (b.now - b.before) - (a.now - a.before))[0];
  if (rise) items.push({ title: `${LABELS[rise.category]} is up on last month`, facts: [`spend_${rise.category}`],
    detail: `${rupees(rise.now)} so far, against ${rupees(rise.before)} by the same date last month.` });
  const m = o.months[5];
  if (m.in > 0) items.push(m.in >= m.out
    ? { title: `You still have ${rupees(m.in - m.out)} of this month's income`, facts: ['kept'], detail: `That's ${pct(m.in - m.out, m.in)}% of what came in.` }
    : { title: 'You have spent more than you earned', facts: ['kept'], detail: `Spending is ${rupees(m.out - m.in)} ahead of income this month.` });
  return items.filter((i) => i.facts.every((f) => known.has(f)));
}

const reply = z.object({ insights: z.array(z.object({
  title: z.string().trim().min(1).max(90), detail: z.string().trim().min(1).max(300), facts: z.array(z.string()).min(1).max(4),
})).min(1).max(6) });

const replySchema = {
  type: 'object', required: ['insights'],
  properties: { insights: { type: 'array', items: {
    type: 'object', required: ['title', 'detail', 'facts'],
    properties: {
      title: { type: 'string', description: 'What was noticed, in under 10 words' },
      detail: { type: 'string', description: 'One or two short sentences' },
      facts: { type: 'array', items: { type: 'string' }, description: 'IDs of the facts used' },
    },
  } } },
};

export async function askGemini(facts: Fact[]): Promise<Insight[]> {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const prompt = `You help someone in India understand their own spending this month.
Write exactly 3 insights from the facts below. Choose what is most useful to notice, and link facts together where it helps.

Rules:
- Use only these facts. List the ID of every fact you use.
- Copy figures exactly as written, including the ₹ sign and commas. Do not calculate, round or estimate new figures.
- Do not guess why something happened.
- You may suggest one small everyday step. Do not mention investments, loans, tax or insurance.
- Speak to the person as "you". Use plain, friendly words and don't scold.

Facts:
${facts.map((f) => `[${f.id}] ${f.text}`).join('\n')}`;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: replySchema } } },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Gemini returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
  return reply.parse(JSON.parse(text)).insights;
}

export async function makeInsights(o: Overview): Promise<InsightSet> {
  if (process.env.GEMINI_API_KEY) {
    try {
      const facts = buildFacts(o), items = await askGemini(facts);
      const good = items.filter((i) => isGrounded(i, facts)).slice(0, 3);
      if (good.length) return { source: 'gemini', items: good, dropped: items.length - items.filter((i) => isGrounded(i, facts)).length };
      console.warn('Every Gemini insight failed the figure check; using rules.');
    } catch (e) {
      console.error('Gemini insights failed; using rules.', e instanceof Error ? e.message : e);
    }
  }
  return { source: 'rules', items: ruleInsights(o), dropped: 0 };
}
