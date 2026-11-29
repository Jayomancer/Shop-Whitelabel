export type Role = 'superadmin' | 'admin' | 'staff';
export type SaleStatus = 'Reserved' | 'Paid' | 'Voided';
export type DiscountType = 'none' | 'fixed' | 'percent';

export interface Item {
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  price: number;
  stock: number;
  isConsigned: boolean;
  supplierName: string;
  consignPercent: number | null;
  description: string;
  imageUrl: string;
}

export interface CartLine {
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
  stock: number;
  discountType: DiscountType;
  discountValue: number;
}

export interface SaleRow {
  id: number;
  invoiceNo: string;
  date: string;
  customerName: string;
  sku: string;
  itemName: string;
  quantity: number;
  totalPrice: number;
  status: SaleStatus;
  comments: string;
}
