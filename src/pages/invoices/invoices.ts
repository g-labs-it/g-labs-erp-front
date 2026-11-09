import { isAxiosError } from "axios";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

export interface Invoice {
  id: number;
  order_id: number;
  code: string;
  issued_at: string;
  created_at: string;
  order: {
    id: number;
    code: string;
    status: number;
    status_label: string;
    delivery_method: number;
    delivery_method_label: string;
    payment_method: number;
    payment_method_label: string;
    payment_status: number;
    payment_status_label: string;
    recipient_name: string;
    total: string;
    paid_amount: string;
    customer?: { id: number; code: string; name: string } | null;
  };
  created_by?: { id: number; name: string } | null;
}

// The order's invoice as the order endpoints return it
export interface OrderInvoice {
  id: number;
  order_id: number;
  code: string;
}

// The PDF is fetched as a blob, so a JSON error body arrives as a Blob too
async function readError(err: unknown, fallback: string): Promise<string> {
  if (isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      const body = JSON.parse(await err.response.data.text());
      if (typeof body?.errors === "string") return body.errors;
      return body?.message || fallback;
    } catch {
      return fallback;
    }
  }
  return Object.values(fieldErrors(err))[0] || errorMessage(err, fallback);
}

/**
 * Opens an invoice PDF in a new tab. The tab is opened before any request, so the browser
 * doesn't treat it as a pop-up; `invoiceId` may be a promise, e.g. while the invoice is generated.
 * Resolves with an error message when it fails, or null.
 */
export async function openInvoicePdf(invoiceId: number | Promise<number>): Promise<string | null> {
  const tab = window.open("", "_blank");
  try {
    const id = await invoiceId;
    const res = await api.get(`/invoices/${id}/pdf`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    if (tab) tab.location.href = url;
    else window.location.href = url;
    // Long enough for the tab to load it
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  } catch (err) {
    tab?.close();
    console.error("Failed to open the invoice", err);
    return readError(err, "Failed to open the invoice");
  }
}

// Saves an invoice PDF as <code>.pdf. Resolves with an error message when it fails, or null.
export async function downloadInvoicePdf(invoice: Pick<Invoice, "id" | "code">): Promise<string | null> {
  try {
    const res = await api.get(`/invoices/${invoice.id}/pdf`, { params: { download: 1 }, responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${invoice.code}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return null;
  } catch (err) {
    console.error("Failed to download the invoice", err);
    return readError(err, "Failed to download the invoice");
  }
}

// Generates the order's invoice (or gets the one it has) and returns its ID
export async function generateInvoice(orderId: number): Promise<number> {
  const res = await api.post(`/orders/${orderId}/invoice`);
  return res.data?.data?.id;
}

// "2026-11-09" → "Nov 9, 2026", without a time zone shift
export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric",
  });
}
