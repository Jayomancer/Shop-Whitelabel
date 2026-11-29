import { useState, type ReactNode } from 'react';

const SHORT = 10;

/** A table that starts short. The first column is the name of the row. */
export function Table({ head, rows, empty }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; empty: string }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {(all ? rows : rows.slice(0, SHORT)).map((row) => (
              <tr key={row.key}>
                {row.cells.map((cell, i) => (i === 0 ? <th scope="row" key={i}>{cell}</th> : <td key={i}>{cell}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHORT && <button type="button" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </>
  );
}
