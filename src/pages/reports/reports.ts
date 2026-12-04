// Profit and report types and the period helpers (the API's ReportConstant)

export const REPORT_MAX_RANGE_DAYS = 366;

export interface ReportPeriod {
  from: string;
  to: string;
}

const iso = (date: Date) => date.toLocaleDateString("en-CA");

// Ready-made periods for the report and expense filters
export const PERIOD_PRESETS: { key: string; label: string; range: () => ReportPeriod }[] = [
  { key: "this-month", label: "This Month", range: () => {
    const now = new Date();
    return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  } },
  { key: "last-month", label: "Last Month", range: () => {
    const now = new Date();
    return { from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: iso(new Date(now.getFullYear(), now.getMonth(), 0)) };
  } },
  { key: "last-3-months", label: "Last 3 Months", range: () => {
    const now = new Date();
    return { from: iso(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: iso(now) };
  } },
  { key: "this-year", label: "This Year", range: () => {
    const now = new Date();
    return { from: iso(new Date(now.getFullYear(), 0, 1)), to: iso(now) };
  } },
  { key: "today", label: "Today", range: () => ({ from: iso(new Date()), to: iso(new Date()) }) },
];

export const thisMonth = () => PERIOD_PRESETS[0].range();

export function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? "-" : `${value.toFixed(1)}%`;
}

export interface ProfitReport {
  date_from: string;
  date_to: string;
  sales: { order_count: number; subtotal: number; discount: number; delivery_fee: number; total: number };
  cost_of_sales: { products: number; customizations: number; total: number; uncosted_items: number };
  gross_profit: number;
  gross_margin: number | null;
  expenses: { categories: { expense_category_id: number; name: string; total: number }[]; total: number };
  net_profit: number;
  net_margin: number | null;
}

export interface ProductProfitRow {
  product_variant_id: number;
  product_name: string;
  variant_name: string | null;
  sku: string | null;
  quantity: number;
  order_count: number;
  sales: number;
  cost: number;
  profit: number;
  margin: number | null;
}

export interface ProductProfitReport {
  products: ProductProfitRow[];
  totals: { quantity: number; sales: number; cost: number; profit: number; margin: number | null };
}

export const MONEY_OUT_EXPENSE = "expense";
export const MONEY_OUT_PURCHASE_PAYMENT = "purchase_payment";
export const MONEY_OUT_SUPPLIER_BILL_PAYMENT = "supplier_bill_payment";
export const MONEY_OUT_PRODUCTION_EXTRA = "production_extra";

export interface MoneyOutRow {
  key: string;
  source: string;
  date: string;
  title: string | null;
  document_id: number | null;
  document_code: string | null;
  payment_method_label: string | null;
  reference: string | null;
  note: string | null;
  amount: number;
}

export interface MoneyOutReport {
  sources: { source: string; label: string; total: number; count: number }[];
  total: number;
  rows: MoneyOutRow[];
}

export interface StockValueReport {
  products_total: number;
  raw_materials_total: number;
  total: number;
  uncosted_count: number;
  products: { id: number; product_name: string; variant_name: string | null; sku: string | null; unit: string; stock_quantity: number; average_cost: number | null; value: number }[];
  raw_materials: { id: number; code: string; name: string; unit: string; stock_quantity: number; average_cost: number | null; value: number }[];
}

export interface OrderProfitBatch {
  product_batch_id: number | null;
  code: string | null;
  quantity: number;
  unit_cost: number;
  cost: number;
}

export interface OrderProfit {
  order_id: number;
  is_sold: boolean;
  is_estimate: boolean;
  items: {
    order_item_id: number;
    product_name: string;
    variant_name: string | null;
    quantity: number;
    line_total: number;
    product_cost: number;
    customization_cost: number;
    cost: number;
    profit: number;
    // Once sold: the batches the units came from (no code for stock sold before batches existed)
    batches?: OrderProfitBatch[];
  }[];
  subtotal: number;
  discount: number;
  delivery_fee: number;
  total: number;
  cost: number;
  profit: number;
  margin: number | null;
}

// Green for a profit, red for a loss
export const profitClass = (value: number) => (value < 0 ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400");
