import { deleteTransaction } from '@/app/actions';
import { LABELS } from '@/lib/categories';
import type { Transaction } from '@/lib/data';
import { showDate } from '@/lib/date';
import { ledger } from '@/lib/money';
import { Submit } from './forms';

export function Ledger({ rows, editable = false }: { rows: Transaction[]; editable?: boolean }) {
  if (!rows.length) return <p className="empty">No entries here yet. Add one and it will show up in this passbook.</p>;
  return (
    <table className="ledger">
      <thead><tr><th scope="col">Date</th><th scope="col">Particulars</th><th scope="col" className="num">Withdrawal</th><th scope="col" className="num">Deposit</th><th scope="col" className="num">Balance</th>{editable && <th><span className="sr">Delete</span></th>}</tr></thead>
      <tbody>{rows.map((t) => (
        <tr key={t.id}>
          <td className="date">{showDate(t.date)}</td>
          <td className="what">{t.note}<span>{LABELS[t.category]}{t.recurring && ', added automatically'}</span></td>
          <td className="num" data-label="Withdrawal">{t.kind === 'out' ? ledger(t.amount) : ''}</td>
          <td className="num in" data-label="Deposit">{t.kind === 'in' ? ledger(t.amount) : ''}</td>
          <td className="num bal" data-label="Balance">{ledger(t.balance)}</td>
          {editable && <td className="del"><form action={deleteTransaction}><input type="hidden" name="id" value={t.id} /><Submit className="link" busy="Deleting…" label={`Delete ${t.note}, ${showDate(t.date)}`}>Delete</Submit></form></td>}
        </tr>))}
      </tbody>
    </table>
  );
}
