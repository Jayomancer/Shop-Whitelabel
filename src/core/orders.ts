export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export const FULFILLMENT = ['pending', 'packed', 'shipped', 'delivered'] as const;
export type Fulfillment = (typeof FULFILLMENT)[number];

export interface Order {
  id: string;
  orderNo: string;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  total: number;
  status: OrderStatus;
  invoiceStatus: string;
  invoiceNo: string;
  refundStatus: string;
  refundTotal: number;
  fulfillment: Fulfillment;
  packedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  adminNote: string;
  createdAt: string;
  /** When it was marked as paid. Left out until database update 0009 has been run. */
  paidAt?: string | null;
}

export interface OrderItem {
  id: number;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  imageUrl: string | null;
}

export interface Refund {
  id: number;
  sku: string;
  quantity: number;
  amount: number;
  reason: string;
  createdAt: string;
}

export type OrderAction = 'confirm' | 'complete' | 'cancel' | 'delete' | 'refund';

/** Which buttons an order offers. The database enforces the same rules. */
export function orderActions(order: Pick<Order, 'status' | 'refundStatus'>): OrderAction[] {
  switch (order.status) {
    case 'pending':
      return ['confirm', 'cancel', 'delete'];
    case 'confirmed':
      return ['complete', 'cancel'];
    case 'completed':
      return order.refundStatus === 'refunded' ? [] : ['refund'];
    case 'cancelled':
      return ['delete'];
    default:
      return [];
  }
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function orderLabel(order: Pick<Order, 'status' | 'refundStatus' | 'paidAt'>): string {
  if (order.refundStatus === 'refunded') return 'Refunded';
  if (order.refundStatus === 'partially_refunded') return 'Partly refunded';
  if (order.status === 'confirmed' && order.paidAt) return 'Confirmed, paid';
  return capital(order.status);
}

/** The next and previous fulfillment steps, once an order is completed. */
export function fulfillmentMoves(order: Pick<Order, 'status' | 'fulfillment'>): { next?: Fulfillment; back?: Fulfillment } {
  if (order.status !== 'completed') return {};
  const at = FULFILLMENT.indexOf(order.fulfillment);
  return { next: FULFILLMENT[at + 1], back: FULFILLMENT[at - 1] };
}

/** How many of each ordered item can still be refunded. */
export function refundable(items: OrderItem[], refunds: Refund[]) {
  const bySku = new Map<string, { sku: string; name: string; left: number; unitPrice: number }>();
  for (const item of items) {
    const row = bySku.get(item.sku) ?? { sku: item.sku, name: item.name, left: 0, unitPrice: item.unitPrice };
    row.left += item.quantity;
    bySku.set(item.sku, row);
  }
  for (const refund of refunds) {
    const row = bySku.get(refund.sku);
    if (row) row.left = Math.max(0, row.left - refund.quantity);
  }
  return [...bySku.values()];
}
