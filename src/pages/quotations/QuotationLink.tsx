import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { usePermission } from "@/hooks/usePermission";
import { openQuotationPdf } from "./quotations";

interface QuotationLinkProps {
  quotation: { id: number; code: string };
  className?: string;
}

// The code of the quotation an order was made from; opens the quotation PDF for users who can view quotations
export default function QuotationLink({ quotation, className = "" }: QuotationLinkProps) {
  const canView = usePermission("view quotation");
  const [busy, setBusy] = useState(false);

  if (!canView) return <span className={`font-mono ${className}`}>{quotation.code}</span>;

  const handleClick = async () => {
    setBusy(true);
    const error = await openQuotationPdf(quotation.id);
    if (error) toast.error(error);
    setBusy(false);
  };

  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1 font-mono text-primary hover:underline disabled:opacity-60 ${className}`}
      onClick={handleClick}
      disabled={busy}
      title={`View quotation ${quotation.code}`}
    >
      {quotation.code}
      {busy && <Loader2 className="h-3 w-3 animate-spin" />}
    </button>
  );
}
