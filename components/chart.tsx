import type { Month } from '@/lib/data';
import { monthShort, monthName } from '@/lib/date';
import { rupees } from '@/lib/money';

/** Money in and out for six months. Bars are plain HTML; the same numbers are in the table underneath. */
export function MonthsChart({ months }: { months: Month[] }) {
  const top = Math.max(1, ...months.flatMap((m) => [m.in, m.out]));
  const raw = top / 100, mag = 10 ** Math.floor(Math.log10(raw));
  const ceiling = ([1, 2, 4, 5, 8, 10].find((s) => s * mag >= raw) ?? 10) * mag * 100;
  const h = (v: number) => `${(v / ceiling) * 100}%`;
  return (
    <div>
      <ul className="legend"><li><i className="k-in" />Money in</li><li><i className="k-out" />Money out</li></ul>
      <div className="chart">
        <div className="grid" aria-hidden="true">{[1, 0.5, 0].map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}><b>{rupees(ceiling * g)}</b></span>)}</div>
        <div className="bars">{months.map((m) => (
          <div className="month" key={m.start} tabIndex={0} aria-label={`${monthName(m.start)}: ${rupees(m.in)} in, ${rupees(m.out)} out`}>
            <div className="bar k-in" style={{ height: h(m.in) }} /><div className="bar k-out" style={{ height: h(m.out) }} />
            <div className="tip" aria-hidden="true"><b>{monthName(m.start)}</b>In {rupees(m.in)}<br />Out {rupees(m.out)}</div>
          </div>))}
        </div>
      </div>
      <div className="axis" aria-hidden="true">{months.map((m) => <span key={m.start}>{monthShort(m.start)}</span>)}</div>
      <details><summary>Show as a table</summary>
        <table className="plain"><thead><tr><th scope="col">Month</th><th scope="col" className="num">In</th><th scope="col" className="num">Out</th></tr></thead>
          <tbody>{months.map((m) => <tr key={m.start}><td>{monthName(m.start)}</td><td className="num">{rupees(m.in)}</td><td className="num">{rupees(m.out)}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}
