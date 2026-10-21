import { cn } from "@/lib/utils";
import { QuoteStatus } from "@/lib/mock";

const styles: Record<QuoteStatus, string> = {
  Draft: "bg-muted text-muted-foreground ring-border",
  Sent: "bg-info-soft text-info ring-info/20",
  Paid: "bg-success-soft text-success ring-success/20",
  Expired: "bg-warning-soft text-warning ring-warning/20",
  Invoiced: "bg-primary/10 text-primary ring-primary/20",
};

export function StatusBadge({ status }: { status: QuoteStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        styles[status]
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
