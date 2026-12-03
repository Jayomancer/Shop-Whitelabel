import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import shop from '@shop';
import { errorText, matches } from '../core/format';
import { FULFILLMENT, orderLabel, type Order, type OrderItem } from '../core/orders';
import { listOrders, staffRequest } from '../data/orders';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { useLoad } from '../ui/use-load';
import { OrderDialog } from './OrderDialog';
import { showDateTime } from '../core/dates';
import { SearchBox } from '../ui/SearchBox';

export function Orders() {
  const { flags } = useApp();
  const { data: orders, error, reload } = useLoad(listOrders);
  const [query, setQuery] = useState('');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const setStatus = (value: string) => setParams(value ? { status: value } : {}, { replace: true });
  const [fulfillment, setFulfillment] = useState('');
  const [limit, setLimit] = useState(50);
  const [openId, setOpenId] = useState('');
  const [slip, setSlip] = useState<{ order: Order; items: OrderItem[] } | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const donePrinting = useCallback(() => setSlip(null), []);

  // New orders appear without refreshing the page.
  useEffect(() => {
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void reload(), 30000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const open = orders?.find((o) => o.id === openId);
  const pending = orders?.filter((o) => o.status === 'pending').length ?? 0;
  const shown = (orders ?? []).filter(
    (o) => (!status || o.status === status) && (!fulfillment || o.fulfillment === fulfillment) && matches(query, o.orderNo, o.customerName, o.phone, o.email, o.invoiceNo),
  );

  async function restocks() {
    try {
      setMessage({ text: await staffRequest('/api/restock-notify'), bad: false });
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
  }

  return (
    <>
      <Banner title="Online orders">{orders ? `${pending} waiting for you, ${orders.length} in total` : 'Orders from your online store'}</Banner>
      <div className="filters">
        <SearchBox label="Search orders" placeholder="Search order, customer or phone" value={query} onChange={(text) => setQuery(text)} />
        <select aria-label="Order status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All orders</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select aria-label="Fulfillment" value={fulfillment} onChange={(e) => setFulfillment(e.target.value)}>
          <option value="">All fulfillment</option>
          {FULFILLMENT.map((f) => <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
        </select>
        <button onClick={() => void reload()}>Refresh</button>
        {flags.wishlist && <button onClick={() => void restocks()}>Check restocks</button>}
      </div>
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!orders && !error && <p className="muted">Loading orders…</p>}
      {orders && !shown.length && <p className="card sales-none muted">{orders.length ? 'No orders match.' : 'No online orders yet.'}</p>}
      {shown.length > 0 && (
        <div className="table-wrap card">
          <table className="exp-table">
            <caption className="sr-only">Online orders</caption>
            <thead><tr><th>Date</th><th>Customer</th><th>Order</th><th>Status</th><th className="num">Total</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {shown.slice(0, limit).map((o) => (
                <tr key={o.id}>
                  <td className="k-date">{showDateTime(o.createdAt)}</td>
                  <td className="k-what"><strong>{o.customerName}</strong><small className="muted">{o.phone}</small></td>
                  <td className="k-cat">{o.orderNo}</td>
                  <td className="k-method"><span className={o.status === 'pending' ? 'tag ready' : 'tag'}>{orderLabel(o)}{o.status === 'completed' ? `, ${o.fulfillment}` : ''}</span></td>
                  <td className="num k-amt"><strong className="price">{amount(o.total)}</strong></td>
                  <td className="k-actions"><button onClick={() => setOpenId(o.id)}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more</button>}
      {open && (
        <OrderDialog
          key={open.id}
          order={open}
          onClose={() => setOpenId('')}
          onChanged={async (gone) => {
            if (gone) {
              setOpenId('');
              setMessage({ text: `${open.orderNo} was deleted.`, bad: false });
            }
            await reload();
          }}
          onPrint={(items) => {
            setSlip({ order: open, items });
            setOpenId('');
          }}
        />
      )}
      {slip && (
        <Print onDone={donePrinting}>
          <div className="receipt">
            <img src={shop.logo} alt="" />
            <h1>{shop.name}</h1>
            <p>
              Packing slip {slip.order.orderNo}<br />
              {slip.order.customerName}<br />
              {slip.order.phone}<br />
              {slip.order.address}
            </p>
            <table>
              <thead><tr><th>Item</th><th>Code</th><th className="num">Qty</th></tr></thead>
              <tbody>
                {slip.items.map((i) => <tr key={i.id}><td>{i.name}</td><td>{i.sku}</td><td className="num">{i.quantity}</td></tr>)}
              </tbody>
            </table>
            {slip.order.notes && <p>{slip.order.notes}</p>}
          </div>
        </Print>
      )}
    </>
  );
}
