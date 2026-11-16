import api from "@/lib/api";
import { downloadPdf, openPdf } from "@/lib/pdf";
import { pdfPath } from "@/pages/customizations/customizations";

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
    // The quotation the order was made from
    quotation?: { id: number; order_id: number; code: string } | null;
  };
  created_by?: { id: number; name: string } | null;
}

// The order's invoice as the order endpoints return it
export interface OrderInvoice {
  id: number;
  order_id: number;
  code: string;
}

// Opens an invoice PDF in a new tab; `invoiceId` may be a promise, e.g. while the invoice is generated.
// Resolves with an error message when it fails, or null.
export function openInvoicePdf(invoiceId: number | Promise<number>): Promise<string | null> {
  return openPdf(
    Promise.resolve(invoiceId).then((id) => pdfPath(`/invoices/${id}/pdf`)),
    "Failed to open the invoice"
  );
}

// Saves an invoice PDF as <code>.pdf. Resolves with an error message when it fails, or null.
export function downloadInvoicePdf(invoice: Pick<Invoice, "id" | "code">): Promise<string | null> {
  return downloadPdf(pdfPath(`/invoices/${invoice.id}/pdf`), `${invoice.code}.pdf`, "Failed to download the invoice");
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
