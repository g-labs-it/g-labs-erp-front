import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Factory, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, formatQty, selectClass } from "@/pages/catalogue/catalogue";
import { formatDate } from "@/pages/orders/orders";
import { SUPPLIER_TYPE_MANUFACTURING } from "@/pages/purchases/purchases";
import { PRODUCTION_COST_PER_UNIT } from "@/pages/production/production";
import { BillStep, SUPPLIER_BILL_MAX_LINES, stepProductTitle } from "./supplierBills";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Opens with this supplier chosen (from a production order's "Bill" button)
  initialSupplierId?: number | null;
  onSaved: (supplierBillId: number) => void;
}

const today = () => new Date().toLocaleDateString("en-CA");

// Makes a bill for a supplier: pick the supplier, tick its done steps that aren't billed yet (from
// one production order, or several together), and save
export default function NewSupplierBillDialog({ open, onOpenChange, initialSupplierId, onSaved }: Props) {
  const [suppliers, setSuppliers] = useState<{ id: number; name: string; code: string }[]>([]);
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [steps, setSteps] = useState<BillStep[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loadingSteps, setLoadingSteps] = useState(false);
  const [billDate, setBillDate] = useState(today());
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setSupplierId(initialSupplierId ?? null);
    setSteps([]);
    setSelected(new Set());
    setBillDate(today());
    setRemarks("");
    setErrors({});
    api.get("/suppliers", { params: { type: SUPPLIER_TYPE_MANUFACTURING } })
      .then((res) => setSuppliers(res.data?.data || []))
      .catch((err) => console.error("Failed to load suppliers", err));
  }, [open, initialSupplierId]);

  useEffect(() => {
    if (!open || !supplierId) {
      setSteps([]);
      return;
    }
    let cancelled = false;
    setLoadingSteps(true);
    api.get("/supplier-bills/unbilled", { params: { supplier_id: supplierId } })
      .then((res) => {
        if (cancelled) return;
        const list: BillStep[] = res.data?.data || [];
        setSteps(list);
        // Everything is ticked to start with; untick what this bill shouldn't cover
        setSelected(new Set(list.map((step) => step.id)));
      })
      .catch((err) => {
        console.error("Failed to load unbilled steps", err);
        toast.error(errorMessage(err, "Failed to load the supplier's steps"));
      })
      .finally(() => !cancelled && setLoadingSteps(false));
    return () => {
      cancelled = true;
    };
  }, [open, supplierId]);

  // Steps grouped by production order, so a bill for one order is a click away
  const groups = useMemo(() => {
    const byOrder = new Map<number, BillStep[]>();
    steps.forEach((step) => byOrder.set(step.production_order_id, [...(byOrder.get(step.production_order_id) || []), step]));
    return Array.from(byOrder.values());
  }, [steps]);

  const total = steps.filter((step) => selected.has(step.id)).reduce((sum, step) => sum + Number(step.owed_amount ?? 0), 0);

  const toggle = (ids: number[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (!supplierId) nextErrors.supplier_id = "Select a supplier";
    if (selected.size === 0) nextErrors.production_order_cost_ids = "Choose at least one step to bill";
    if (selected.size > SUPPLIER_BILL_MAX_LINES) nextErrors.production_order_cost_ids = `A bill can have up to ${SUPPLIER_BILL_MAX_LINES} steps`;
    if (!billDate) nextErrors.bill_date = "Enter the bill date";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      setSaving(true);
      const res = await api.post("/supplier-bills", {
        supplier_id: supplierId,
        bill_date: billDate,
        remarks: remarks.trim() || null,
        production_order_cost_ids: Array.from(selected),
      });
      toast.success(`Bill ${res.data?.data?.code ?? ""} created`);
      onOpenChange(false);
      onSaved(res.data?.data?.id);
    } catch (err) {
      console.error("Failed to create the bill", err);
      const errs = fieldErrors(err);
      setErrors(errs);
      toast.error(Object.values(errs)[0] || errorMessage(err, "Failed to create the bill"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[860px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Supplier Bill</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Bill a supplier for its production steps that are done. Tick one order's steps for a bill per order, or
            several orders' to bill them together.
          </p>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_170px] gap-4">
            <div className="space-y-2">
              <Label htmlFor="bill-supplier">Supplier <span className="text-red-500">*</span></Label>
              <select
                id="bill-supplier"
                value={supplierId ?? ""}
                onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : null)}
                className={`${selectClass} ${errors.supplier_id ? "border-red-500" : "border-input"}`}
              >
                <option value="">Select a manufacturing supplier...</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.name} ({supplier.code})</option>
                ))}
              </select>
              {errors.supplier_id && <p className="text-xs text-destructive">{errors.supplier_id}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="bill-date">Bill Date <span className="text-red-500">*</span></Label>
              <Input
                id="bill-date"
                type="date"
                max={today()}
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className={errors.bill_date ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {errors.bill_date && <p className="text-xs text-destructive">{errors.bill_date}</p>}
            </div>
          </div>

          {supplierId && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground text-xs">
                  <tr>
                    <th className="px-3 py-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        checked={steps.length > 0 && selected.size === steps.length}
                        onChange={(e) => toggle(steps.map((step) => step.id), e.target.checked)}
                      />
                    </th>
                    <th className="px-3 py-2 font-medium">PRODUCTION</th>
                    <th className="px-3 py-2 font-medium">STEP</th>
                    <th className="px-3 py-2 font-medium text-right">DONE</th>
                    <th className="px-3 py-2 font-medium text-right">RATE</th>
                    <th className="px-3 py-2 font-medium text-right">AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingSteps ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center">
                        <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
                      </td>
                    </tr>
                  ) : steps.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        Nothing to bill. Steps appear here once they are marked done on a production order.
                      </td>
                    </tr>
                  ) : (
                    groups.map((group) => {
                      const ids = group.map((step) => step.id);
                      const allOn = ids.every((id) => selected.has(id));
                      return group.map((step, index) => {
                        const perUnit = step.type === PRODUCTION_COST_PER_UNIT;
                        return (
                          <tr key={step.id} className={selected.has(step.id) ? "" : "opacity-60"}>
                            <td className="px-3 py-2 align-top">
                              <input
                                type="checkbox"
                                aria-label={`Bill ${step.cost_type?.name ?? "step"}`}
                                checked={selected.has(step.id)}
                                onChange={(e) => toggle([step.id], e.target.checked)}
                              />
                            </td>
                            <td className="px-3 py-2 align-top">
                              {index === 0 ? (
                                <div>
                                  <div className="font-mono font-medium">{step.production_order?.code}</div>
                                  <div className="text-xs text-muted-foreground">{stepProductTitle(step)}</div>
                                  {group.length > 1 && (
                                    <button type="button" className="text-xs text-primary hover:underline" onClick={() => toggle(ids, !allOn)}>
                                      {allOn ? "Untick this order" : "Tick this order"}
                                    </button>
                                  )}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-3 py-2 align-top">
                              {step.cost_type?.name ?? "Step"}
                              {step.done_date && <div className="text-xs text-muted-foreground">Done {formatDate(step.done_date)}</div>}
                            </td>
                            <td className="px-3 py-2 align-top text-right whitespace-nowrap">
                              {perUnit ? `${formatQty(step.done_quantity ?? 0)} ${step.production_order?.product_variant?.product?.unit ?? ""}` : "Batch"}
                            </td>
                            <td className="px-3 py-2 align-top text-right whitespace-nowrap text-muted-foreground">
                              {formatMoney(perUnit ? step.unit_amount : step.amount)}
                            </td>
                            <td className="px-3 py-2 align-top text-right whitespace-nowrap font-medium">{formatMoney(step.owed_amount)}</td>
                          </tr>
                        );
                      });
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
          {errors.production_order_cost_ids && <p className="text-xs text-destructive">{errors.production_order_cost_ids}</p>}

          <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-4 items-end">
            <div className="space-y-2">
              <Label htmlFor="bill-remarks">Remarks</Label>
              <Textarea
                id="bill-remarks"
                rows={2}
                maxLength={1000}
                placeholder="Optional, printed on the bill"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
            <div className="rounded-lg bg-muted/40 px-4 py-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5"><Factory className="h-3.5 w-3.5" /> Steps</span>
                <span>{selected.size}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Bill total</span>
                <span>{formatMoney(total)}</span>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={saving || selected.size === 0}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Create Bill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
