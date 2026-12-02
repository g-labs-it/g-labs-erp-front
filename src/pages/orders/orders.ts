// Shared types, constants and helpers for the order pages.
// Constants must match OrderConstant on the backend.
import { printPdf } from "@/lib/pdf";
import type { OrderInvoice } from "@/pages/invoices/invoices";
import type { ItemCustomization } from "@/pages/customizations/customizations";

// Numbered in the order an order moves through them, so listing them by value follows the flow
export const STATUS_PENDING = 1;
export const STATUS_CONFIRMED = 2;
export const STATUS_IN_PRODUCTION = 3;
export const STATUS_READY_TO_DISPATCH = 4;
export const STATUS_DISPATCHED = 5;
export const STATUS_DELIVERED = 6;
export const STATUS_CANCELLED = 7;
export const STATUS_RETURNED = 8;

export const ORDER_STATUSES: Record<number, string> = {
  [STATUS_PENDING]: "Pending",
  [STATUS_CONFIRMED]: "Confirmed",
  [STATUS_IN_PRODUCTION]: "In Production",
  [STATUS_READY_TO_DISPATCH]: "Ready to Dispatch",
  [STATUS_DISPATCHED]: "Dispatched",
  [STATUS_DELIVERED]: "Delivered",
  [STATUS_CANCELLED]: "Cancelled",
  [STATUS_RETURNED]: "Returned",
};

export const ORDER_STATUS_STYLES: Record<number, string> = {
  [STATUS_PENDING]: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  [STATUS_CONFIRMED]: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  [STATUS_IN_PRODUCTION]: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  [STATUS_READY_TO_DISPATCH]: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
  [STATUS_DISPATCHED]: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  [STATUS_DELIVERED]: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  [STATUS_CANCELLED]: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  [STATUS_RETURNED]: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

// Where an order may move next (OrderConstant::TRANSITIONS)
export const STATUS_TRANSITIONS: Record<number, number[]> = {
  [STATUS_PENDING]: [STATUS_CONFIRMED, STATUS_CANCELLED],
  [STATUS_CONFIRMED]: [STATUS_IN_PRODUCTION, STATUS_READY_TO_DISPATCH, STATUS_CANCELLED],
  [STATUS_IN_PRODUCTION]: [STATUS_READY_TO_DISPATCH, STATUS_CANCELLED],
  [STATUS_READY_TO_DISPATCH]: [STATUS_DISPATCHED, STATUS_CANCELLED],
  [STATUS_DISPATCHED]: [STATUS_DELIVERED, STATUS_RETURNED],
  [STATUS_DELIVERED]: [STATUS_RETURNED],
  [STATUS_CANCELLED]: [],
  [STATUS_RETURNED]: [],
};

// Where an order may move next (OrderConstant::transitionsFor): a collected order goes from
// ready straight to delivered, skipping the courier
export function transitionsFor(status: number, deliveryMethod: number): number[] {
  const next = STATUS_TRANSITIONS[status] || [];
  if (deliveryMethod === DELIVERY_METHOD_PICKUP && status === STATUS_READY_TO_DISPATCH) {
    return next.map((nextStatus) => (nextStatus === STATUS_DISPATCHED ? STATUS_DELIVERED : nextStatus));
  }
  return next;
}

// Statuses whose items are out of stock (OrderConstant::STOCK_HOLDING_STATUSES)
export const STOCK_HOLDING_STATUSES = [
  STATUS_CONFIRMED,
  STATUS_IN_PRODUCTION,
  STATUS_READY_TO_DISPATCH,
  STATUS_DISPATCHED,
  STATUS_DELIVERED,
];
// Statuses in which a courier order can be booked (OrderConstant::COURIER_BOOKABLE_STATUSES)
export const COURIER_BOOKABLE_STATUSES = [STATUS_CONFIRMED, STATUS_IN_PRODUCTION, STATUS_READY_TO_DISPATCH];
// Statuses a courier order can only move to once it has a waybill (OrderConstant::COURIER_BOOKING_REQUIRED_STATUSES)
export const COURIER_BOOKING_REQUIRED_STATUSES = [STATUS_READY_TO_DISPATCH, STATUS_DISPATCHED, STATUS_DELIVERED];
// In production too, so a customer can still change quantities while it's being made
export const EDITABLE_STATUSES = [STATUS_PENDING, STATUS_CONFIRMED, STATUS_IN_PRODUCTION];
export const DELETABLE_STATUSES = [STATUS_PENDING, STATUS_CANCELLED];

// Must match OrderConstant::DELIVERY_METHODS
export const DELIVERY_METHOD_FARDAR = 1;
export const DELIVERY_METHOD_PICKUP = 2;

export const DELIVERY_METHODS: Record<number, string> = {
  [DELIVERY_METHOD_FARDAR]: "Fardar Express",
  [DELIVERY_METHOD_PICKUP]: "Store Pickup",
};

export const DELIVERY_METHOD_STYLES: Record<number, string> = {
  [DELIVERY_METHOD_FARDAR]: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400",
  [DELIVERY_METHOD_PICKUP]: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
};

// A delivery method as GET /orders/delivery-options returns it; couriers carry their fee rates
export interface DeliveryOption {
  value: number;
  label: string;
  is_courier: boolean;
  is_connected?: boolean;
  first_kg_fee?: number;
  additional_kg_fee?: number;
}

// Courier fee: the first kg, then each started kg after it (1.2 kg is charged as 2 kg).
// Anything up to 1 kg is charged as 1 kg.
export function courierFee(weight: number, firstKgFee: number, additionalKgFee: number): number {
  if (!(weight > 0)) return 0;
  const extraKgs = Math.max(0, Math.ceil(Math.round(weight * 1000) / 1000) - 1);
  return Math.round((firstKgFee + extraKgs * additionalKgFee) * 100) / 100;
}

export const PAYMENT_METHOD_COD = 1;
export const PAYMENT_METHOD_PREPAID = 2;

export const PAYMENT_METHODS: Record<number, string> = {
  [PAYMENT_METHOD_COD]: "Cash on Delivery",
  [PAYMENT_METHOD_PREPAID]: "Prepaid",
};

// How a payment towards an order was made (OrderPaymentConstant::METHODS)
export const PAYMENT_TYPE_CASH = 1;
export const PAYMENT_TYPE_BANK_TRANSFER = 2;
export const PAYMENT_TYPE_CARD = 3;
export const PAYMENT_TYPE_CHEQUE = 4;

export const PAYMENT_TYPES: Record<number, string> = {
  [PAYMENT_TYPE_CASH]: "Cash",
  [PAYMENT_TYPE_BANK_TRANSFER]: "Bank Transfer",
  [PAYMENT_TYPE_CARD]: "Card",
  [PAYMENT_TYPE_CHEQUE]: "Cheque",
};

// What the reference holds for each payment type, for the field's placeholder
export const PAYMENT_REFERENCE_HINTS: Record<number, string> = {
  [PAYMENT_TYPE_CASH]: "Receipt no. (optional)",
  [PAYMENT_TYPE_BANK_TRANSFER]: "Transaction or slip no.",
  [PAYMENT_TYPE_CARD]: "Approval code or last 4 digits",
  [PAYMENT_TYPE_CHEQUE]: "Cheque no.",
};

// Statuses in which an order takes no more payments (OrderConstant::PAYMENT_CLOSED_STATUSES)
export const PAYMENT_CLOSED_STATUSES = [STATUS_CANCELLED, STATUS_RETURNED];

// An order can be edited while pending or confirmed, until it is booked with the courier
// (the courier already has its details and amount)
export const canEditOrder = (order: Pick<Order, "status" | "courier_waybill">) =>
  EDITABLE_STATUSES.includes(order.status) && !order.courier_waybill;

// A COD order booked with the courier has its collect amount fixed at booking, so its payments
// can't be added or deleted any more (the backend refuses them too)
export const paymentsLockedByCourier = (order: Pick<Order, "payment_method" | "courier_waybill">) =>
  order.payment_method === PAYMENT_METHOD_COD && !!order.courier_waybill;

export const PAYMENT_STATUS_UNPAID = 1;
export const PAYMENT_STATUS_PARTIAL = 2;
export const PAYMENT_STATUS_PAID = 3;

export const PAYMENT_STATUSES: Record<number, string> = {
  [PAYMENT_STATUS_UNPAID]: "Unpaid",
  [PAYMENT_STATUS_PARTIAL]: "Partially Paid",
  [PAYMENT_STATUS_PAID]: "Paid",
};

export const PAYMENT_STATUS_STYLES: Record<number, string> = {
  [PAYMENT_STATUS_UNPAID]: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  [PAYMENT_STATUS_PARTIAL]: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  [PAYMENT_STATUS_PAID]: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
};

export const PRICE_TYPE_RETAIL = 1;
export const PRICE_TYPE_WHOLESALE = 2;

export const PRICE_TYPES: Record<number, string> = {
  [PRICE_TYPE_RETAIL]: "Retail",
  [PRICE_TYPE_WHOLESALE]: "Wholesale",
};

export interface CustomerSummary {
  id: number;
  code: string;
  name: string;
  phone?: string;
  phone_other?: string | null;
  address?: string | null;
  city?: string | null;
}

// A customer added on the order page; it is created on the backend together with the order
export interface NewCustomer {
  name: string;
  phone: string;
  phone_other: string;
  email: string;
  address: string;
  city: string;
  remarks: string;
}

export const DISCOUNT_TYPE_AMOUNT = 1;
export const DISCOUNT_TYPE_PERCENTAGE = 2;

export interface OrderItem {
  id: number;
  product_variant_id: number;
  product_name: string;
  variant_name: string | null;
  sku: string;
  price_type: number;
  price_type_label: string;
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
    product_id: number;
    image_url: string | null;
    selling_price: string | null;
    wholesale_price: string | null;
    stock_quantity: string;
    is_active: number;
    deleted_at: string | null;
    product?: { id: number; unit: string; is_manufacturable: number } | null;
  } | null;
}

export interface OrderStatusHistory {
  id: number;
  from_status: number | null;
  to_status: number;
  from_status_label: string | null;
  to_status_label: string;
  remarks: string | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}

export interface OrderPayment {
  id: number;
  amount: string;
  payment_method: number;
  payment_method_label: string;
  reference: string | null;
  description: string | null;
  paid_at: string;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}

// A file attached to an order, such as the customer's artwork (OrderAttachmentConstant)
export interface OrderAttachment {
  id: number;
  order_id: number;
  original_name: string;
  mime_type: string;
  size: number;
  // An image or a PDF the browser can show; anything else (AI, PSD, CDR, SVG, ZIP) is only downloaded
  is_viewable: boolean;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}

export interface Order {
  id: number;
  code: string;
  customer_id: number;
  status: number;
  status_label: string;
  delivery_method: number;
  delivery_method_label: string;
  package_weight: string | null;
  courier_waybill: string | null;
  courier_booked_at: string | null;
  recipient_name: string;
  recipient_phone: string;
  recipient_phone_other: string | null;
  delivery_address: string | null;
  city: string | null;
  delivery_date: string | null;
  payment_method: number;
  payment_method_label: string;
  payment_status: number;
  payment_status_label: string;
  subtotal: string;
  discount_type: number;
  discount_value: string;
  discount: string;
  delivery_fee: string;
  total: string;
  paid_amount: string;
  cod_amount: string;
  remarks: string | null;
  created_at: string;
  items_count?: number;
  attachments_count?: number;
  customer?: CustomerSummary | null;
  items?: OrderItem[];
  status_histories?: OrderStatusHistory[];
  payments?: OrderPayment[];
  attachments?: OrderAttachment[];
  invoice?: OrderInvoice | null;
  // The quotation this order was made from
  quotation?: { id: number; order_id: number; code: string } | null;
  // Production orders making products for this order (made-to-order)
  production_orders?: {
    id: number;
    order_id: number;
    code: string;
    product_variant_id: number;
    status: number;
    status_label: string;
    quantity: string;
    received_quantity: string;
    completed_at: string | null;
  }[];
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}

export function itemTitle(item: Pick<OrderItem, "product_name" | "variant_name">): string {
  return item.variant_name ? `${item.product_name} - ${item.variant_name}` : item.product_name;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

// An order (and a production order making its products) is highlighted when its collection or
// delivery date is this many days away or less, or already passed
export const COLLECTION_ALERT_DAYS = 3;

// Statuses in which the shop still has to get the order ready, so a close collection date matters
export const COLLECTION_ALERT_STATUSES = [STATUS_PENDING, STATUS_CONFIRMED, STATUS_IN_PRODUCTION, STATUS_READY_TO_DISPATCH];

// Days from today to a Y-m-d date (negative once it has passed), counted in local calendar days
export function daysUntil(date: string): number {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  const today = new Date();
  const target = new Date(year, month - 1, day);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

// "Today", "Tomorrow", "In 3 days" or "2 days overdue"
export function dueLabel(date: string): string {
  const days = daysUntil(date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `In ${days} days`;
  return days === -1 ? "1 day overdue" : `${-days} days overdue`;
}

// Whether an order still being prepared is collected (or delivered) within COLLECTION_ALERT_DAYS, or the date has passed
export function isOrderCollectionDue(order: Pick<Order, "status" | "delivery_date">): boolean {
  if (!order.delivery_date || !COLLECTION_ALERT_STATUSES.includes(order.status)) return false;
  return daysUntil(order.delivery_date) <= COLLECTION_ALERT_DAYS;
}

// The most orders whose labels print at once (OrderConstant::LABELS_MAX_PER_PRINT)
export const LABELS_MAX_PER_PRINT = 200;

// Prints the courier labels of the given orders, four to an A4 page. Resolves with an error message when it fails, or null.
export function printOrderLabels(orderIds: number[]): Promise<string | null> {
  const query = orderIds.map((id) => `order_ids[]=${id}`).join("&");
  return printPdf(`/orders/labels?${query}`, "Failed to print the labels");
}
