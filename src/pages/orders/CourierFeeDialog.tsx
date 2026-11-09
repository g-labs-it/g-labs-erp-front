import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney } from "@/pages/catalogue/catalogue";
import { courierFee } from "./orders";

interface CourierFeeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courierName: string;
  firstKgFee: number;
  additionalKgFee: number;
  // The weight already on the order, to start from
  initialWeight: string;
  onApply: (weight: number, fee: number) => void;
}

// Works out the courier fee from the package weight and puts it in the order's delivery fee
export default function CourierFeeDialog({
  open,
  onOpenChange,
  courierName,
  firstKgFee,
  additionalKgFee,
  initialWeight,
  onApply,
}: CourierFeeDialogProps) {
  const [weight, setWeight] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setWeight(initialWeight);
    setError(null);
  }, [open, initialWeight]);

  const weightValue = weight === "" || isNaN(Number(weight)) ? 0 : Number(weight);
  const fee = courierFee(weightValue, firstKgFee, additionalKgFee);
  const extraKgs = weightValue > 0 ? Math.max(0, Math.ceil(Math.round(weightValue * 1000) / 1000) - 1) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // The dialog is portalled, but React still bubbles submit to the order form
    e.stopPropagation();
    if (!(weightValue > 0)) {
      setError("Enter a weight above zero.");
      return;
    }
    if (weightValue > 1000) {
      setError("The weight can't be more than 1,000 kg.");
      return;
    }
    onApply(weightValue, fee);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Calculate Delivery Fee</DialogTitle>
          <DialogDescription>
            {courierName}: Rs. {formatMoney(firstKgFee)} for the first kg, Rs. {formatMoney(additionalKgFee)} for each kg after.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="courier-fee-weight">Package Weight (kg)</Label>
            <Input
              id="courier-fee-weight"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="e.g. 1.5"
              value={weight}
              onChange={(e) => {
                const value = e.target.value.replace(/[^\d.]/g, "");
                if (/^\d*\.?\d{0,3}$/.test(value)) {
                  setWeight(value);
                  setError(null);
                }
              }}
              className={error ? "border-red-500 focus-visible:ring-red-500" : ""}
            />
            {error ? (
              <p className="text-xs text-destructive">{error}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Part of a kg is charged as a full kg.</p>
            )}
          </div>

          <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">First kg</span>
              <span>{weightValue > 0 ? formatMoney(firstKgFee) : "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Additional {extraKgs} kg × {formatMoney(additionalKgFee)}
              </span>
              <span>{weightValue > 0 ? formatMoney(extraKgs * additionalKgFee) : "-"}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
              <span>Delivery fee</span>
              <span>{weightValue > 0 ? `Rs. ${formatMoney(fee)}` : "-"}</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              Use This Fee
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
