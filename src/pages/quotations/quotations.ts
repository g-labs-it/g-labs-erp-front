// Shared types, constants and helpers for the quotation pages.
// Constants must match QuotationConstant on the backend.
import { downloadPdf, openPdf } from "@/lib/pdf";
import { pdfPath } from "@/pages/customizations/customizations";
import type { CustomerSummary } from "@/pages/orders/orders";
import type { ItemCustomization } from "@/pages/customizations/customizations";

export const QUOTATION_STATUS_DRAFT = 1;
export const QUOTATION_STATUS_SENT = 2;
export const QUOTATION_STATUS_ACCEPTED = 3;
export const QUOTATION_STATUS_REJECTED = 4;
export const QUOTATION_STATUS_CONVERTED = 5;

export const QUOTATION_STATUSES: Record<number, string> = {
  [QUOTATION_STATUS_DRAFT]: "Draft",
  [QUOTATION_STATUS_SENT]: "Sent",
  [QUOTATION_STATUS_ACCEPTED]: "Accepted",
  [QUOTATION_STATUS_REJECTED]: "Rejected",
  [QUOTATION_STATUS_CONVERTED]: "Converted",
};

export const QUOTATION_STATUS_STYLES: Record<number, string> = {
  [QUOTATION_STATUS_DRAFT]: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  [QUOTATION_STATUS_SENT]: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  [QUOTATION_STATUS_ACCEPTED]: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  [QUOTATION_STATUS_REJECTED]: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  [QUOTATION_STATUS_CONVERTED]: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
};

// Statuses a user may set by hand; converted comes only from creating the order
export const QUOTATION_MANUAL_STATUSES = [
  QUOTATION_STATUS_DRAFT,
  QUOTATION_STATUS_SENT,
  QUOTATION_STATUS_ACCEPTED,
  QUOTATION_STATUS_REJECTED,
];

// A rejected quotation has to be reopened before it can become an order
export const QUOTATION_CONVERTIBLE_STATUSES = [
  QUOTATION_STATUS_DRAFT,
  QUOTATION_STATUS_SENT,
  QUOTATION_STATUS_ACCEPTED,
];

// Matches QuotationConstant::DEFAULT_VALIDITY_DAYS
export const QUOTATION_VALIDITY_DAYS = 14;

export interface QuotationItem {
  id: number;
  product_variant_id: number;
  product_name: string;
  variant_name: string | null;
  sku: string;
  price_type: number;
  unit_price: string;
  quantity: string;
  // What the line's customizations add to it (line_total = unit_price × quantity + this - discount)
  customization_total?: string;
  customizations?: ItemCustomization[];
  discount_type: number;
  discount_value: string;
  discount: string;
  line_total: string;
  remarks: string | null;
  product_variant?: {
    id: number;
    image_url: string | null;
    selling_price: string | null;
    wholesale_price: string | null;
    stock_quantity: string;
    is_active: boolean | number;
    deleted_at: string | null;
    product?: { id: number; unit: string; is_manufacturable: number } | null;
  } | null;
}

export interface Quotation {
  id: number;
  code: string;
  customer_id: number;
  status: number;
  status_label: string;
  is_expired: boolean;
  valid_until: string | null;
  subtotal: string;
  discount_type: number;
  discount_value: string;
  discount: string;
  delivery_fee: string;
  total: string;
  remarks: string | null;
  order_id: number | null;
  converted_at: string | null;
  created_at: string;
  items_count?: number;
  customer?: (CustomerSummary & { email?: string | null }) | null;
  items?: QuotationItem[];
  order?: { id: number; code: string; status?: number } | null;
  created_by?: { id: number; name: string } | null;
}

export const canEditQuotation = (quotation: Pick<Quotation, "status">) =>
  quotation.status !== QUOTATION_STATUS_CONVERTED;

export const canConvertQuotation = (quotation: Pick<Quotation, "status">) =>
  QUOTATION_CONVERTIBLE_STATUSES.includes(quotation.status);

// Today plus the default validity, as YYYY-MM-DD in the user's own time zone
export function defaultValidUntil(): string {
  const date = new Date();
  date.setDate(date.getDate() + QUOTATION_VALIDITY_DAYS);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Opens a quotation PDF in a new tab. Resolves with an error message when it fails, or null.
export function openQuotationPdf(quotationId: number): Promise<string | null> {
  return openPdf(pdfPath(`/quotations/${quotationId}/pdf`), "Failed to open the quotation");
}

// Saves a quotation PDF as <code>.pdf. Resolves with an error message when it fails, or null.
export function downloadQuotationPdf(quotation: Pick<Quotation, "id" | "code">): Promise<string | null> {
  return downloadPdf(pdfPath(`/quotations/${quotation.id}/pdf`), `${quotation.code}.pdf`, "Failed to download the quotation");
}
