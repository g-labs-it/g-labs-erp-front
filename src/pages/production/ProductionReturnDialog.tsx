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
import { Layers, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatQty } from "@/pages/catalogue/catalogue";
import { ProductionOrder } from "./production";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productionOrder: ProductionOrder;
  onSaved: () => void;
}

const today = () => new Date().toLocaleDateString("en-CA");
const roundQty = (value: number) => Math.round(value * 1000) / 1000;

// Puts unused raw materials back into stock at the cost they left at: what a supplier gave
// back, or what was left over in-house. It lowers the batch's cost
export default function ProductionReturnDialog({ open, onOpenChange, productionOrder, onSaved }: Props) {
  const outsourced = (productionOrder.costs || []).some((cost) => cost.supplier_id);
  const items = (productionOrder.items || [])
    .map((item) => ({ item, returnable: roundQty(Number(item.quantity) - Number(item.returned_quantity)) }))
    .filter((line) => line.returnable > 0);

  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [returnedDate, setReturnedDate] = useState(today());
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setQuantities({});
    setReturnedDate(today());
    setRemarks("");
    setErrors({});
  }, [open]);

  const lines = items
    .map(({ item }) => ({ production_order_item_id: item.id, quantity: Number(quantities[item.id]) || 0 }))
    .filter((line) => line.quantity > 0);

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    items.forEach(({ item, returnable }) => {
      const value = Number(quantities[item.id]) || 0;
      if (value < 0) nextErrors[`item.${item.id}`] = "Can't be negative";
      else if (roundQty(value) > returnable) nextErrors[`item.${item.id}`] = `Only ${formatQty(returnable)} can be returned`;
    });
    if (lines.length === 0) nextErrors.items = "Enter the quantity of at least one raw material";
    if (!returnedDate) nextErrors.returned_date = "Enter the date";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      setSaving(true);
      await api.post(`/production-orders/${productionOrder.id}/material-returns`, {
        returned_date: returnedDate,
        remarks: remarks.trim() || null,
        items: lines,
      });
      toast.success("Raw materials returned to stock");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to return raw materials", err);
      const errs = fieldErrors(err);
      // Line errors come back by the position sent; show them on the matching raw material
      const mapped: Record<string, string> = {};
      Object.entries(errs).forEach(([key, message]) => {
        const match = key.match(/^items\.(\d+)\./);
        if (match && lines[Number(match[1])]) mapped[`item.${lines[Number(match[1])].production_order_item_id}`] = message;
        else mapped[key] = message;
      });
      setErrors(mapped);
      toast.error(Object.values(mapped)[0] || errorMessage(err, "Failed to return raw materials"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Return Unused Raw Materials</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {outsourced
              ? "What came back unused (from a supplier or your workshop). It goes back into stock at the cost it left at."
              : "What was left over. It goes back into stock at the cost it was issued at."}
          </p>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-4 pt-2"
        >
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground text-xs">
                <tr>
                  <th className="px-4 py-2 font-medium">RAW MATERIAL</th>
                  <th className="px-4 py-2 font-medium text-right">{outsourced ? "SENT" : "ISSUED"}</th>
                  <th className="px-4 py-2 font-medium w-40">RETURN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map(({ item, returnable }) => {
                  const key = `item.${item.id}`;
                  const unit = item.raw_material?.unit ?? "";
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-2 align-top">
                        <div className="flex items-center gap-2">
                          <Layers className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          <div className="min-w-0">
                            <div className="font-medium">{item.raw_material?.name ?? "Unknown raw material"}</div>
                            <div className="text-xs text-muted-foreground font-mono">{item.raw_material?.code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 align-top text-right whitespace-nowrap text-muted-foreground">
                        {formatQty(item.quantity)} {unit}
                        {Number(item.returned_quantity) > 0 && (
                          <div className="text-xs">{formatQty(item.returned_quantity)} returned</div>
                        )}
                      </td>
                      <td className="px-4 py-2 align-top">
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            aria-label={`Return ${item.raw_material?.name ?? "raw material"}`}
                            className={`h-8 ${errors[key] ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                            value={quantities[item.id] ?? ""}
                            onChange={(e) => {
                              setQuantities((current) => ({ ...current, [item.id]: e.target.value }));
                              setErrors((current) => ({ ...current, [key]: "", items: "" }));
                            }}
                          />
                          <span className="text-xs text-muted-foreground">{unit}</span>
                        </div>
                        <button
                          type="button"
                          className="mt-1 text-xs text-primary hover:underline"
                          onClick={() => setQuantities((current) => ({ ...current, [item.id]: String(returnable) }))}
                        >
                          All {formatQty(returnable)}
                        </button>
                        {errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {errors.items && <p className="text-xs text-destructive">{errors.items}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-4">
            <div className="space-y-2">
              <Label htmlFor="return-date">
                Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="return-date"
                type="date"
                max={today()}
                value={returnedDate}
                onChange={(e) => setReturnedDate(e.target.value)}
                className={errors.returned_date ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {errors.returned_date && <p className="text-xs text-destructive">{errors.returned_date}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="return-remarks">Remarks</Label>
              <Input
                id="return-remarks"
                maxLength={255}
                placeholder="e.g. Offcuts returned with the last delivery"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Return to Stock
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
