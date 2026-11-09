// Shared types, constants and formatters for the catalogue pages.
// Constants must match ProductConstant / StockMovementConstant on the backend.

export const PRODUCT_TYPE_PURCHASED = 1;
export const PRODUCT_TYPE_MANUFACTURED = 2;

export const PRODUCT_TYPES: Record<number, string> = {
  [PRODUCT_TYPE_PURCHASED]: "Purchased",
  [PRODUCT_TYPE_MANUFACTURED]: "Manufactured",
};

export const PRODUCT_TYPE_STYLES: Record<number, string> = {
  [PRODUCT_TYPE_PURCHASED]: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  [PRODUCT_TYPE_MANUFACTURED]: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
};

export const UNITS = ["pcs", "set", "pair", "box", "roll", "m", "cm", "kg", "g", "l", "ml"];

export const MAX_OPTIONS = 3;

export const MOVEMENT_STOCK_IN = 2;
export const MOVEMENT_ADJUSTMENT = 3;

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
  stock_quantity: string;
  is_active: number;
  option_values?: OptionValue[];
  product?: { id: number; code: string; name: string; type: number; unit: string };
}

export interface Product {
  id: number;
  code: string;
  name: string;
  type: number;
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
  remarks: string | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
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
