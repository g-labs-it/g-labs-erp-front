import { cn } from "@/lib/utils";

const styles: Record<string, string> = {
  // Boolean / Active statuses
  ACTIVE: "bg-success-soft text-success ring-success/20",
  INACTIVE: "bg-muted text-muted-foreground ring-border",
  SUSPENDED: "bg-destructive/10 text-destructive ring-destructive/20",

  // User statuses
  PENDING: "bg-warning-soft text-warning ring-warning/20",
  APPROVED: "bg-success-soft text-success ring-success/20",
  REJECTED: "bg-destructive/10 text-destructive ring-destructive/20",
  DELETED: "bg-destructive/10 text-destructive ring-destructive/20",
};

export function StatusBadge({ status }: { status: string | boolean }) {
  // Map boolean true/false to ACTIVE/INACTIVE
  let normalizedStatus = String(status);
  if (status === "1" || status === true) normalizedStatus = "ACTIVE";
  if (status === "0" || status === false) normalizedStatus = "INACTIVE";

  const style = styles[normalizedStatus] || "bg-muted text-muted-foreground ring-border";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        style
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {normalizedStatus}
    </span>
  );
}
