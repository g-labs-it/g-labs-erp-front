// Shared types, constants and helpers for the supplier and purchase pages.
// Constants must match PurchaseConstant on the backend.
import api from "@/lib/api";
import type { OrderPayment } from "@/pages/orders/orders";

// Numbered in the order a purchase moves through them
// Raw material suppliers sell what purchases buy; manufacturing suppliers make products for you
// (SupplierConstant on the backend)
export const SUPPLIER_TYPE_RAW_MATERIAL = 1;
export const SUPPLIER_TYPE_MANUFACTURING = 2;

export const SUPPLIER_TYPES: Record<number, string> = {
  [SUPPLIER_TYPE_RAW_MATERIAL]: "Raw Material Supplier",
  [SUPPLIER_TYPE_MANUFACTURING]: "Manufacturing Supplier",
};

export const SUPPLIER_TYPE_STYLES: Record<number, string> = {
  [SUPPLIER_TYPE_RAW_MATERIAL]: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  [SUPPLIER_TYPE_MANUFACTURING]: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
};

export const PURCHASE_STATUS_DRAFT = 1;
export const PURCHASE_STATUS_ORDERED = 2;
export const PURCHASE_STATUS_RECEIVED = 3;
export const PURCHASE_STATUS_CANCELLED = 4;

export const PURCHASE_STATUSES: Record<number, string> = {
  [PURCHASE_STATUS_DRAFT]: "Draft",
  [PURCHASE_STATUS_ORDERED]: "Ordered",
  [PURCHASE_STATUS_RECEIVED]: "Received",
  [PURCHASE_STATUS_CANCELLED]: "Cancelled",
};

export const PURCHASE_STATUS_STYLES: Record<number, string> = {
  [PURCHASE_STATUS_DRAFT]: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  [PURCHASE_STATUS_ORDERED]: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  [PURCHASE_STATUS_RECEIVED]: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  [PURCHASE_STATUS_CANCELLED]: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

// Where each status may move next (PurchaseConstant::TRANSITIONS)
export const PURCHASE_TRANSITIONS: Record<number, number[]> = {
  [PURCHASE_STATUS_DRAFT]: [PURCHASE_STATUS_ORDERED, PURCHASE_STATUS_RECEIVED, PURCHASE_STATUS_CANCELLED],
  [PURCHASE_STATUS_ORDERED]: [PURCHASE_STATUS_RECEIVED, PURCHASE_STATUS_CANCELLED],
  [PURCHASE_STATUS_RECEIVED]: [PURCHASE_STATUS_CANCELLED],
  [PURCHASE_STATUS_CANCELLED]: [],
};

// The button for moving a purchase to each status
export const PURCHASE_TRANSITION_LABELS: Record<number, string> = {
  [PURCHASE_STATUS_ORDERED]: "Mark Ordered",
  [PURCHASE_STATUS_RECEIVED]: "Receive Stock",
  [PURCHASE_STATUS_CANCELLED]: "Cancel Purchase",
};

export const PURCHASE_EDITABLE_STATUSES = [PURCHASE_STATUS_DRAFT, PURCHASE_STATUS_ORDERED];
export const PURCHASE_DELETABLE_STATUSES = [PURCHASE_STATUS_DRAFT, PURCHASE_STATUS_CANCELLED];
export const PURCHASE_PAYABLE_STATUSES = [PURCHASE_STATUS_ORDERED, PURCHASE_STATUS_RECEIVED];

export interface SupplierSummary {
  id: number;
  code: string;
  name: string;
  type?: number;
  type_label?: string;
  contact_person?: string | null;
  phone: string | null;
  phone_other?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  deleted_at?: string | null;
}

export interface PurchaseItem {
  id: number;
  // A line is a product variant or a raw material; the other ID is null
  product_variant_id: number | null;
  raw_material_id: number | null;
  product_name: string;
  variant_name: string | null;
  sku: string;
  unit_cost: string;
  quantity: string;
  line_total: string;
  // unit_cost after the purchase discount and delivery fee are shared out; set when received
  landed_cost: string | null;
  product_variant?: {
    id: number;
    image_url: string | null;
    stock_quantity: string;
    is_active: number;
    deleted_at: string | null;
  } | null;
  raw_material?: {
    id: number;
    code: string;
    name: string;
    unit: string;
    stock_quantity: string;
    is_active: number;
    deleted_at: string | null;
  } | null;
}

// A scanned supplier invoice or bill attached to a purchase (PurchaseAttachmentConstant)
export interface PurchaseAttachment {
  id: number;
  purchase_id: number;
  original_name: string;
  mime_type: string;
  size: number;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}

export const ATTACHMENT_MAX_PER_PURCHASE = 10;
export const ATTACHMENT_MAX_SIZE_MB = 5;
export const ATTACHMENT_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";
const ATTACHMENT_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "pdf"];

// Why a picked file can't be uploaded, or null if it can
export function attachmentError(file: File): string | null {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ATTACHMENT_EXTENSIONS.includes(extension)) return `${file.name}: upload a JPG, PNG, WebP or PDF file.`;
  if (file.size > ATTACHMENT_MAX_SIZE_MB * 1024 * 1024) return `${file.name}: each file can be up to ${ATTACHMENT_MAX_SIZE_MB} MB.`;
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Uploads files to a purchase in one request
export function uploadPurchaseAttachments(purchaseId: number, files: File[]) {
  const data = new FormData();
  files.forEach((file) => data.append("files[]", file));
  return api.post(`/purchases/${purchaseId}/attachments`, data);
}

// A payment to the supplier; the same shape as an order payment
export type PurchasePayment = OrderPayment;

export interface Purchase {
  id: number;
  code: string;
  supplier_id: number;
  status: number;
  status_label: string;
  purchase_date: string;
  supplier_reference: string | null;
  subtotal: string;
  discount_type: number;
  discount_value: string;
  discount: string;
  delivery_fee: string;
  total: string;
  paid_amount: string;
  payment_status: number;
  payment_status_label: string;
  received_at: string | null;
  remarks: string | null;
  created_at: string;
  items_count?: number;
  attachments_count?: number;
  supplier?: SupplierSummary | null;
  items?: PurchaseItem[];
  payments?: PurchasePayment[];
  attachments?: PurchaseAttachment[];
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}

export const canEditPurchase = (purchase: Pick<Purchase, "status">) =>
  PURCHASE_EDITABLE_STATUSES.includes(purchase.status);

// What is still owed to the supplier on a purchase
export const purchaseBalance = (purchase: Pick<Purchase, "total" | "paid_amount">) =>
  Math.max(0, Math.round((Number(purchase.total) - Number(purchase.paid_amount)) * 100) / 100);

// Today as YYYY-MM-DD in the user's own time zone
export function todayDate(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
