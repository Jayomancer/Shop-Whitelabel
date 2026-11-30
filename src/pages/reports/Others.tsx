import { showDate } from '../../core/dates';
import type { consignorReport, stockReport, unpaidReport } from '../../core/reports';
import { amount } from '../../ui/money';
import { Stat } from '../../ui/Status';
import { Section } from './parts';
import { Table } from './Table';

export function Unpaid({ unpaid }: { unpaid: ReturnType<typeof unpaidReport> }) {
  return (
    <>
      <div className="grid stats compact-stats">
        <Stat label="Unpaid, all dates" value={amount(unpaid.total)} note={`${unpaid.list.length} waiting for payment`} />
        {unpaid.ages.map((a) => <Stat key={a.label} label={a.label} value={amount(a.total)} note={`${a.count} ${a.count === 1 ? 'sale' : 'sales'}`} />)}
      </div>
      <Section title="Waiting for payment, oldest first">
        <Table
          empty="Nothing waiting for payment."
          head={['Customer', 'Invoice', 'Date', 'Days old', 'Amount']}
          rows={unpaid.list.map((v) => ({ key: v.invoiceNo, cells: [v.customer, v.invoiceNo, showDate(v.day), v.age, amount(v.total)] }))}
        />
      </Section>
    </>
  );
}

/** What each consignor is owed, with a statement to send to each one. */
export function Consignors({ list, onExcel, onPrint }: { list: ReturnType<typeof consignorReport>; onExcel: (name: string) => void; onPrint: (name: string) => void }) {
  return (
    <Section title="Consignors" note={`${amount(list.reduce((n, c) => n + c.open, 0))} still owed`}>
      <p className="muted">The Excel and PDF buttons make a report to send to that consignor. It lists their sales in the dates above, what you owe them and your share.</p>
      <Table
        empty="No consigned sales in these dates."
        head={['Consignor', 'Paid sales', 'Owed', 'Remitted', 'Still owed', 'Not yet paid']}
        rows={list.map((c) => ({
          key: c.name,
          cells: [
            <>
              {c.name}
              <span className="statement">
                <button type="button" aria-label={`Excel report for ${c.name}`} onClick={() => onExcel(c.name)}>Excel</button>
                <button type="button" aria-label={`Print or save PDF for ${c.name}`} onClick={() => onPrint(c.name)}>PDF</button>
              </span>
            </>,
            amount(c.sales), amount(c.owed), amount(c.remitted), amount(c.open), amount(c.pending),
          ],
        }))}
      />
    </Section>
  );
}

export function Stock({ stock, consigned }: { stock: ReturnType<typeof stockReport>; consigned: boolean }) {
  return (
    <>
      <div className="grid stats compact-stats">
        <Stat label="Units in stock" value={String(stock.units)} note={`${stock.soldOut} sold out`} />
        <Stat label="Your stock at cost" value={amount(stock.cost)} note="Money tied up" />
        <Stat label="Your stock at selling price" value={amount(stock.value)} note={`${amount(stock.value - stock.cost)} possible profit`} />
        {consigned && <Stat label="Consigned stock" value={amount(stock.consigned)} note="At selling price" />}
      </div>
      <div className="rep-halves">
        <Section title="Running low" note={String(stock.low.length)}>
          <Table empty="Nothing is running low." head={['Item', 'Code', 'Left']} rows={stock.low.map((i) => ({ key: i.sku, cells: [i.name, i.sku, i.stock] }))} />
        </Section>
        <Section title="No sale in 60 days or more" note={String(stock.slow.length)}>
          <Table
            empty="No slow movers."
            head={['Item', 'In stock', 'Days', 'Money tied up']}
            rows={stock.slow.map((i) => ({ key: i.sku, cells: [<>{i.name}<small className="muted"> {i.sku}</small></>, i.stock, i.sold ? i.days : `${i.days}, never sold`, amount(i.tied)] }))}
          />
        </Section>
      </div>
    </>
  );
}
