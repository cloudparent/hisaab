'use client';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { addRecurring, addTransaction, refreshInsights, saveBudget, type FormState } from '@/app/actions';
import { INCOME, SPEND } from '@/lib/categories';

export function Submit({ children, busy, className = 'button', label }: { children: React.ReactNode; busy: string; className?: string; label?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending} aria-label={label}>{pending ? busy : children}</button>;
}
const Message = ({ state }: { state: FormState }) =>
  <p className={state.error ? 'message bad' : 'message'} role="status">{state.error ?? state.ok ?? ''}</p>;

function Categories({ id, value = 'food' }: { id: string; value?: string }) {
  return (
    <select id={id} name="category" defaultValue={value}>
      <optgroup label="Money out">{Object.entries(SPEND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
      <optgroup label="Money in">{Object.entries(INCOME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
    </select>
  );
}
/** React clears a form after it is sent. This keeps what was typed when there is something to fix. */
function useKeptForm(action: (s: FormState, f: FormData) => Promise<FormState>) {
  return useActionState(async (prev: FormState & { form?: FormData; n?: number }, form: FormData) => {
    const next = await action({}, form);
    return { ...next, form: next.error ? form : undefined, n: (prev.n ?? 0) + 1 };
  }, {} as FormState & { form?: FormData; n?: number });
}

export function AddTransaction({ today }: { today: string }) {
  const [state, action] = useKeptForm(addTransaction);
  const was = (k: string) => state.form?.get(k)?.toString();
  return (
    <form action={action} className="fields">
      <label htmlFor="t-note">What was it for?<input key={`n${state.n}`} id="t-note" name="note" required maxLength={80} defaultValue={was('note')} /></label>
      <label htmlFor="t-amount">Amount (₹)<input key={`a${state.n}`} id="t-amount" name="amount" inputMode="decimal" required defaultValue={was('amount')} /></label>
      <label htmlFor="t-cat">Category<Categories key={`c${state.n}`} id="t-cat" value={was('category')} /></label>
      <label htmlFor="t-date">Date<input key={`d${state.n}`} id="t-date" name="date" type="date" required max={today} defaultValue={was('date') ?? today} /></label>
      <Submit busy="Adding…">Add entry</Submit>
      <Message state={state} />
    </form>
  );
}

export function AddRecurring() {
  const [state, action] = useKeptForm(addRecurring);
  const was = (k: string) => state.form?.get(k)?.toString();
  return (
    <form action={action} className="fields">
      <label htmlFor="r-note">What is it for?<input key={`n${state.n}`} id="r-note" name="note" required maxLength={80} defaultValue={was('note')} /></label>
      <label htmlFor="r-amount">Amount (₹)<input key={`a${state.n}`} id="r-amount" name="amount" inputMode="decimal" required defaultValue={was('amount')} /></label>
      <label htmlFor="r-cat">Category<Categories key={`c${state.n}`} id="r-cat" value={was('category')} /></label>
      <label htmlFor="r-day">Day of the month (1 to 28)<input key={`d${state.n}`} id="r-day" name="day" type="number" min={1} max={28} required defaultValue={was('day') ?? 1} /></label>
      <Submit busy="Adding…">Add recurring entry</Submit>
      <Message state={state} />
    </form>
  );
}

export function BudgetRow({ category, label, amount }: { category: string; label: string; amount?: number }) {
  const [state, action] = useKeptForm(saveBudget);
  return (
    <form action={action} className="budget-row">
      <input type="hidden" name="category" value={category} />
      <label htmlFor={`b-${category}`}>{label}</label>
      <input key={`${state.n}-${amount}`} id={`b-${category}`} name="amount" inputMode="decimal" placeholder="No limit"
        defaultValue={state.form?.get('amount')?.toString() ?? (amount ? String(amount / 100) : '')} />
      <Submit className="button quiet" busy="Saving…" label={`Save ${label} budget`}>Save</Submit>
      <Message state={state} />
    </form>
  );
}

export function AskGemini({ again }: { again: boolean }) {
  const [state, action] = useActionState(refreshInsights, {} as FormState);
  return (
    <form action={action}>
      <Submit className="button quiet" busy="Reading your month…">{again ? 'Get fresh insights' : 'Ask Gemini for insights'}</Submit>
      {state.error && <p className="message bad" role="status">{state.error}</p>}
    </form>
  );
}
