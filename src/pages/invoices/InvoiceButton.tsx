import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/usePermission";
import { PAYMENT_CLOSED_STATUSES } from "@/pages/orders/orders";
import { generateInvoice, openInvoicePdf, OrderInvoice } from "./invoices";

interface InvoiceButtonProps {
  order: { id: number; status: number; invoice?: OrderInvoice | null };
  // "icon" for the order list's action column, "button" for the order details
  variant?: "icon" | "button";
  // Called after a new invoice is generated, so the caller can reload the order
  onGenerated?: () => void;
}

// Opens the order's invoice, generating it first when the order has none yet
export default function InvoiceButton({ order, variant = "icon", onGenerated }: InvoiceButtonProps) {
  const canView = usePermission("view invoice");
  const canCreate = usePermission("create invoice");
  const [busy, setBusy] = useState(false);

  const invoice = order.invoice;
  // A cancelled or returned order can't get a new invoice, but one it already has still opens
  const canGenerate = canCreate && !PAYMENT_CLOSED_STATUSES.includes(order.status);
  if (!canView || (!invoice && !canGenerate)) return null;

  const label = invoice ? `View Invoice ${invoice.code}` : "Generate Invoice";

  const handleClick = async () => {
    try {
      setBusy(true);
      const id = invoice ? invoice.id : generateInvoice(order.id);
      const error = await openInvoicePdf(id);
      if (error) toast.error(error);
      if (!invoice && !error) {
        toast.success("Invoice generated");
        onGenerated?.();
      }
    } finally {
      setBusy(false);
    }
  };

  if (variant === "button") {
    return (
      <Button size="sm" variant="outline" onClick={handleClick} disabled={busy}>
        {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileText className="mr-1.5 h-4 w-4" />}
        {invoice ? `Invoice ${invoice.code}` : "Generate Invoice"}
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      className={`h-8 w-8 border border-border rounded-lg transition-colors ${
        invoice
          ? "text-violet-600 hover:text-violet-700 hover:bg-violet-50 dark:hover:bg-violet-900/30 hover:border-violet-200 dark:hover:border-violet-800"
          : "text-muted-foreground hover:text-foreground"
      }`}
      onClick={handleClick}
      disabled={busy}
      title={label}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
    </Button>
  );
}
