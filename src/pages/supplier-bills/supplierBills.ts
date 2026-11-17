// Shared types and constants for supplier bills: bills the tenant makes for its suppliers' finished
// production steps (one production order's, or several orders' together), then prints and pays.
// Constants must match SupplierBillConstant on the backend.
import { OrderPayment } from "@/pages/orders/orders";
import { ProductionOrderCost } from "@/pages/production/production";

export const SUPPLIER_BILL_STATUS_ACTIVE = 1;
export const SUPPLIER_BILL_STATUS_CANCELLED = 2;

export const SUPPLIER_BILL_STATUSES: Record<number, string> = {
  [SUPPLIER_BILL_STATUS_ACTIVE]: "Active",
  [SUPPLIER_BILL_STATUS_CANCELLED]: "Cancelled",
};

export const SUPPLIER_BILL_MAX_LINES = 200;

// A done production step of a supplier, with its production order and product
export type BillStep = ProductionOrderCost & {
  production_order_id: number;
  production_order?: {
    id: number;
    code: string;
    quantity: string;
    status: number;
    product_variant?: {
      id: number;
      sku: string;
      name: string | null;
      product?: { id: number; name: string; unit: string } | null;
    } | null;
  } | null;
};

export interface SupplierBill {
  id: number;
  code: string;
  supplier_id: number;
  bill_date: string;
  status: number;
  status_label: string;
  // What its steps were owed when the bill was made
  total: string;
  paid_amount: string;
  payment_status: number;
  payment_status_label: string;
  remarks: string | null;
  cancelled_at: string | null;
  lines_count?: number;
  lines?: BillStep[];
  payments?: OrderPayment[];
  supplier?: {
    id: number;
    code: string;
    name: string;
    contact_person?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    city?: string | null;
    deleted_at?: string | null;
  } | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}

export const billBalance = (bill: Pick<SupplierBill, "total" | "paid_amount">) =>
  Math.max(0, Math.round((Number(bill.total) - Number(bill.paid_amount)) * 100) / 100);

// "Tote Bag - Blue" for a step's product
export const stepProductTitle = (step: BillStep) => {
  const variant = step.production_order?.product_variant;
  const name = variant?.product?.name ?? "Product";
  return variant?.name ? `${name} - ${variant.name}` : name;
};
