import type { Fulfillment, Order, OrderAction, OrderItem, Refund } from '../core/orders';
import { supabase } from './supabase';

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

type Nullable = 'orderNo' | 'customerName' | 'phone' | 'email' | 'address' | 'notes' | 'invoiceStatus' | 'invoiceNo' | 'refundStatus' | 'adminNote';

/** When each open order was marked as paid, or null while the database does not have that yet. */
async function loadPaidTimes(): Promise<Map<string, string> | null> {
  const { data, error } = await supabase.from('online_orders').select('id,at:paid_at').in('status', ['pending', 'confirmed']).not('paid_at', 'is', null);
  return error ? null : new Map(data.map((r) => [String(r.id), String(r.at)]));
}

export async function setOrderPaid(orderId: string, paid: boolean): Promise<void> {
  const rows = check(await supabase.from('online_orders').update({ paid_at: paid ? new Date().toISOString() : null }).eq('id', orderId).in('status', ['pending', 'confirmed']).select('id'));
  if (!rows?.length) throw new Error('This order was completed or cancelled in the meantime. Refresh the list.');
}

export async function listOrders(): Promise<Order[]> {
  const [orders, paid] = await Promise.all([readOrders(), loadPaidTimes()]);
  return paid ? orders.map((o) => ({ ...o, paidAt: paid.get(o.id) ?? null })) : orders;
}

async function readOrders(): Promise<Order[]> {
  const rows: Order[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(
      await supabase
        .from('online_orders')
        .select(
          'id,orderNo:order_no,customerName:customer_name,phone,email,address,notes,total,status,invoiceStatus:invoice_status,invoiceNo:sale_invoice_no,refundStatus:refund_status,refundTotal:refund_total,fulfillment:fulfillment_status,packedAt:fulfillment_packed_at,shippedAt:fulfillment_shipped_at,deliveredAt:fulfillment_delivered_at,adminNote:admin_note,createdAt:created_at',
        )
        .order('created_at', { ascending: false })
        .range(from, from + 999),
    ) as unknown as (Omit<Order, Nullable> & Record<Nullable, string | null>)[];
    rows.push(
      ...page.map((o) => ({
        ...o,
        orderNo: o.orderNo ?? '',
        customerName: o.customerName ?? '',
        phone: o.phone ?? '',
        email: o.email ?? '',
        address: o.address ?? '',
        notes: o.notes ?? '',
        invoiceStatus: o.invoiceStatus ?? '',
        invoiceNo: o.invoiceNo ?? '',
        refundStatus: o.refundStatus ?? 'none',
        adminNote: o.adminNote ?? '',
        total: Number(o.total ?? 0),
        refundTotal: Number(o.refundTotal ?? 0),
        fulfillment: o.fulfillment ?? 'pending',
      })),
    );
    if (page.length < 1000) return rows;
  }
}

export async function loadOrderLines(orderId: string): Promise<{ items: OrderItem[]; refunds: Refund[] }> {
  const [items, refunds] = await Promise.all([
    supabase.from('online_order_items').select('id,sku,name:item_name,quantity,unitPrice:unit_price,total:line_total,imageUrl:image_url').eq('order_id', orderId).order('id'),
    supabase.from('online_order_refunds').select('id,sku,quantity,amount:refund_amount,reason,createdAt:created_at').eq('order_id', orderId).order('created_at'),
  ]);
  return { items: check(items) as unknown as OrderItem[], refunds: check(refunds) as unknown as Refund[] };
}

const RPC: Record<Exclude<OrderAction, 'refund'>, string> = {
  confirm: 'confirm_online_order',
  complete: 'record_online_order_sale',
  cancel: 'cancel_online_order',
  delete: 'delete_online_order',
};

export async function runOrderAction(order: Order, action: Exclude<OrderAction, 'refund'>): Promise<void> {
  check(await supabase.rpc(RPC[action], { p_order_id: order.id }));
  // Add the buyer to Customers. The sale is already saved, so a problem here is not reported as a failure.
  if (action === 'complete' && order.customerName.trim()) {
    await supabase
      .from('customers')
      .upsert({ name: order.customerName.trim(), phone: order.phone, email: order.email, address: order.address }, { onConflict: 'name', ignoreDuplicates: true });
  }
}

export async function setFulfillment(orderId: string, step: Fulfillment): Promise<void> {
  check(await supabase.rpc('update_online_order_fulfillment', { p_order_id: orderId, p_fulfillment_status: step }));
}

export async function saveAdminNote(orderId: string, note: string): Promise<void> {
  check(await supabase.rpc('update_online_order_admin_note', { p_order_id: orderId, p_admin_note: note.trim() || null }));
}

export async function recordRefund(orderId: string, items: { sku: string; quantity: number }[], reason: string): Promise<void> {
  check(await supabase.rpc('record_online_order_refund', { p_order_id: orderId, p_items: items, p_reason: reason.trim() }));
}

/** Staff-only server functions need the signed-in user's token. */
export async function staffRequest(path: '/api/restock-notify' | '/api/test-alert'): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(path, { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` } });
  const body = (await response.json().catch(() => null)) as { message?: string; error?: string; ready?: number; skipped?: string } | null;
  if (!response.ok || !body) throw new Error(body?.error ?? 'The server could not do that. Check the shop’s server settings in Vercel.');
  if (body.skipped) return 'This feature is switched off.';
  return body.message ?? `Done. ${body.ready ?? 0} waiting shopper(s) can be told their item is back.`;
}
