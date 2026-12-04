// Shared types, constants and formatters for the catalogue pages.
// Constants must match ProductConstant / StockMovementConstant on the backend.

// A product can be bought (is_purchasable), made (is_manufacturable), or both
export const PRODUCT_SOURCE_STYLES = {
  purchasable: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  manufacturable: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
};

// The source filter on the product and stock lists, and the query parameter each value sends
export const PRODUCT_SOURCE_FILTERS: Record<string, { label: string; param: string }> = {
  purchasable: { label: "Purchasable", param: "is_purchasable" },
  manufacturable: { label: "Manufacturable", param: "is_manufacturable" },
};

export const UNITS = ["pcs", "set", "pair", "box", "roll", "m", "cm", "yd", "kg", "g", "l", "ml"];

export const MAX_OPTIONS = 3;

export const MOVEMENT_STOCK_IN = 2;
export const MOVEMENT_ADJUSTMENT = 3;

// Must match ProductBatchConstant on the backend
export const BATCH_STATUS_OPEN = "open";
export const BATCH_STATUS_EMPTY = "empty";
export const BATCH_STATUS_MERGED = "merged";
export const MAX_BATCH_MERGE = 20;

export const BATCH_STATUS_STYLES: Record<string, string> = {
  [BATCH_STATUS_OPEN]: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  [BATCH_STATUS_EMPTY]: "bg-muted text-muted-foreground",
  [BATCH_STATUS_MERGED]: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
};

export const selectClass =
  "flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export interface ProductCategory {
  id: number;
  name: string;
  description: string | null;
  is_active: number;
  products_count?: number;
  created_at: string;
}

export interface OptionValue {
  id: number;
  product_option_id: number;
  value: string;
}

export interface ProductOption {
  id: number;
  name: string;
  values: OptionValue[];
}

export interface ProductVariant {
  id: number;
  product_id: number;
  sku: string;
  name: string | null;
  image: string | null;
  image_url: string | null;
  selling_price: string | null;
  wholesale_price: string | null;
  compare_at_price: string | null;
  // Weighted average unit cost of the stock on hand
  average_cost: string;
  stock_quantity: string;
  is_active: number;
  option_values?: OptionValue[];
  product?: { id: number; code: string; name: string; is_purchasable: number; is_manufacturable: number; unit: string };
}

export interface Product {
  id: number;
  code: string;
  name: string;
  is_purchasable: number;
  is_manufacturable: number;
  unit: string;
  product_category_id: number | null;
  description: string | null;
  remarks: string | null;
  is_active: number;
  created_at: string;
  category?: { id: number; name: string } | null;
  options?: ProductOption[];
  variants?: ProductVariant[];
}

export interface StockMovement {
  id: number;
  type: number;
  type_label: string;
  quantity: string;
  balance_after: string;
  // What one unit moved at: the cost of the batch it went into or came out of
  unit_cost: string | null;
  remarks: string | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
  // Movements recorded before batches existed have none
  product_batch?: { id: number; code: string } | null;
}

// Stock of one variant from one source, at its own cost. Sales take their order's production batch
// first, then the oldest batch
export interface ProductBatch {
  id: number;
  product_variant_id: number;
  code: string;
  origin: number;
  origin_label: string;
  production_order_id: number | null;
  purchase_item_id: number | null;
  // What its source put in, and what is still in it
  quantity: string;
  quantity_left: string;
  unit_cost: string;
  received_at: string;
  merged_into_id: number | null;
  merged_at: string | null;
  remarks: string | null;
  status: string;
  status_label: string;
  production_order?: { id: number; code: string; status: number } | null;
  purchase_item?: { id: number; purchase_id: number; purchase?: { id: number; code: string } | null } | null;
  merged_into?: { id: number; code: string } | null;
}

// Where a batch came from, e.g. "Production MFG-00012"
export function batchSource(batch: ProductBatch): string {
  if (batch.production_order) return `Production ${batch.production_order.code}`;
  if (batch.purchase_item?.purchase) return `Purchase ${batch.purchase_item.purchase.code}`;
  return batch.origin_label;
}

// A batch's age in whole days
export function batchAgeDays(batch: ProductBatch): number {
  return Math.max(0, Math.floor((Date.now() - new Date(batch.received_at).getTime()) / 86400000));
}

export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "-";
  return Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "Wallet - Black / Small", or just the product name for a product without options
export function variantTitle(variant: ProductVariant): string {
  return variant.name ? `${variant.product?.name} - ${variant.name}` : variant.product?.name || variant.sku;
}

// Stock can be fractional for units like m or kg (2.5 m), so trailing zeros are dropped
export function formatQty(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "-";
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 3 });
}
