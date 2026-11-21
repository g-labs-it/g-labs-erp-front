import { ProductVariant } from "@/pages/catalogue/catalogue";
import { LinkedOrder } from "@/pages/production/production";

// GET /dashboard (DashboardService). A section is null when the user can't view that module.

export interface DashboardOrderRow {
  id: number;
  code: string;
  status: number;
  status_label: string;
  recipient_name: string;
  delivery_method: number;
  delivery_date?: string | null;
  total: string;
  payment_status: number;
  payment_status_label: string;
  created_at?: string;
  customer?: { id: number; code: string; name: string } | null;
}

export interface SalesDay {
  date: string;
  order_count: number;
  sales: number;
}

export interface DashboardProductionRow {
  id: number;
  code: string;
  status: number;
  status_label: string;
  quantity: string;
  product_variant?: ProductVariant | null;
  order?: LinkedOrder | null;
}

export interface LowStockRawMaterial {
  id: number;
  code: string;
  name: string;
  unit: string;
  stock_quantity: string;
  reorder_level: string;
}

export interface Dashboard {
  today: string;
  due_by: string;
  collection_alert_days: number;
  orders: {
    created_today: { count: number; total: number };
    // All orders (cancelled left out) and those created this month
    counts: { total: number; since: number };
    // Open orders by status; a status with none is missing
    status_counts: Record<string, number>;
    due_count: number;
    due: DashboardOrderRow[];
    sales_trend: SalesDay[];
    recent: DashboardOrderRow[];
  } | null;
  // All customers and those added this month
  customers: { total: number; since: number } | null;
  production: {
    status_counts: Record<string, number>;
    due: DashboardProductionRow[];
  } | null;
  raw_materials: {
    low_stock: { count: number; items: LowStockRawMaterial[] };
  } | null;
}

export const countOf = (counts: Record<string, number> | undefined, ...statuses: number[]) =>
  statuses.reduce((sum, status) => sum + (counts?.[status] ?? 0), 0);
