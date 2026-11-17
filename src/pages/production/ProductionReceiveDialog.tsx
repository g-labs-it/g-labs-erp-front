import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatQty } from "@/pages/catalogue/catalogue";
import { PRODUCTION_STATUS_COMPLETED, ProductionOrder } from "./production";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productionOrder: ProductionOrder;
  onSaved: () => void;
}

const today = () => new Date().toLocaleDateString("en-CA");
const roundQty = (value: number) => Math.round(value * 1000) / 1000;

// Records finished products (made in-house, or delivered back by a supplier). The products go into stock
// at once; receiving the last of the quantity completes the production order
export default function ProductionReceiveDialog({ open, onOpenChange, productionOrder, onSaved }: Props) {
  // A supplier's step means the products come back from a supplier
  const outsourced = (productionOrder.costs || []).some((cost) => cost.supplier_id);
  const unit = productionOrder.product_variant?.product?.unit ?? "";
  const ordered = Number(productionOrder.quantity);
  const received = Number(productionOrder.received_quantity);
  const remaining = roundQty(Math.max(0, ordered - received));

  const [quantity, setQuantity] = useState("");
  const [receivedDate, setReceivedDate] = useState(today());
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setQuantity(String(remaining));
    setReceivedDate(today());
    setReference("");
    setRemarks("");
    setErrors({});
  }, [open, remaining]);

  const amount = Number(quantity) || 0;
  const completes = amount > 0 && roundQty(amount) >= remaining;

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (amount <= 0) nextErrors.quantity = "Enter a quantity above zero";
    else if (roundQty(amount) > remaining) nextErrors.quantity = `Only ${formatQty(remaining)} more can be received`;
    if (!receivedDate) nextErrors.received_date = "Enter the date";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      setSaving(true);
      const res = await api.post(`/production-orders/${productionOrder.id}/receipts`, {
        quantity: amount,
        received_date: receivedDate,
        reference: reference.trim() || null,
        remarks: remarks.trim() || null,
      });
      const completed = res.data?.data?.status === PRODUCTION_STATUS_COMPLETED;
      toast.success(completed ? "Products received and production completed" : "Products received and added to stock");
      if (res.data?.data?.order_note) toast.info(res.data.data.order_note);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to receive products", err);
      const errs = fieldErrors(err);
      setErrors(errs);
      toast.error(errs.quantity || errs.status || errorMessage(err, "Failed to receive products"));
    } finally {
      setSaving(false);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{outsourced ? "Receive Products" : "Record Finished Units"}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {productionOrder.code} · {formatQty(received)} of {formatQty(ordered)} {unit} received, {formatQty(remaining)} to come
          </p>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-4 pt-2"
        >
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="receive-quantity">
                Quantity <span className="text-red-500">*</span>
              </Label>
              <div className="flex items-center gap-1.5">
                <Input
                  id="receive-quantity"
                  type="number"
                  min="0"
                  step="any"
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    setErrors((current) => ({ ...current, quantity: "" }));
                  }}
                  className={errorClass("quantity")}
                />
                <span className="text-xs text-muted-foreground">{unit}</span>
              </div>
              {errors.quantity && <p className="text-xs text-destructive">{errors.quantity}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="receive-date">
                Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="receive-date"
                type="date"
                max={today()}
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className={errorClass("received_date")}
              />
              {errors.received_date && <p className="text-xs text-destructive">{errors.received_date}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="receive-reference">Delivery note no.</Label>
            <Input
              id="receive-reference"
              placeholder="Optional"
              maxLength={100}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className={errorClass("reference")}
            />
            {errors.reference && <p className="text-xs text-destructive">{errors.reference}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="receive-remarks">Remarks</Label>
            <Input
              id="receive-remarks"
              placeholder={outsourced ? "e.g. 2 damaged, kept aside" : "e.g. Finished by the night shift"}
              maxLength={255}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className={errorClass("remarks")}
            />
            {errors.remarks && <p className="text-xs text-destructive">{errors.remarks}</p>}
          </div>

          <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {completes
              ? "This is the last of the quantity, so the production order will be completed."
              : "The products are added to stock now. Record the rest when it arrives, or complete the order short."}
          </p>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {completes ? "Receive & Complete" : "Receive"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
