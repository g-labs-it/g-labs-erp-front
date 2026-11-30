import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { CheckCircle2, Factory, FileText, Home, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { PAYMENT_STATUSES, PAYMENT_STATUS_STYLES, formatDate } from "@/pages/orders/orders";
import { CHARGE_SALARY } from "@/pages/cost-types/costTypes";
import {
  PRODUCTION_COST_PER_UNIT,
  PRODUCTION_STEP_STATUSES,
  ProductionOrder,
  ProductionOrderCost,
  currentCostAmount,
} from "./production";

interface Props {
  productionOrder: ProductionOrder;
  canViewCost: boolean;
  onChanged: () => void;
}

const today = () => new Date().toLocaleDateString("en-CA");

// The batch's production steps (cutting, sewing, printing...), in-house or by a supplier. Each is
// marked done as it finishes: an in-house step only for tracking, a supplier's step is owed from
// then and is billed on the Supplier Bills page. Steps still open when the order is completed are
// marked done for what was received
export default function ProductionSteps({ productionOrder, canViewCost, onChanged }: Props) {
  const navigate = useNavigate();
  const canMoveStock = usePermission("update production order status");
  const canBill = usePermission("create supplier bill");
  const [doneFor, setDoneFor] = useState<ProductionOrderCost | null>(null);
  const [undoingId, setUndoingId] = useState<number | null>(null);

  const steps = productionOrder.costs || [];
  const unit = productionOrder.product_variant?.product?.unit ?? "";
  const canChange = canMoveStock && PRODUCTION_STEP_STATUSES.includes(productionOrder.status);
  const suppliers = productionOrder.supplier_summary || [];

  if (steps.length === 0) return null;

  const undo = async (step: ProductionOrderCost) => {
    try {
      setUndoingId(step.id);
      await api.delete(`/production-orders/${productionOrder.id}/steps/${step.id}/done`);
      toast.success(`${step.cost_type?.name ?? "Step"} marked not done`);
      onChanged();
    } catch (err) {
      console.error("Failed to undo the step", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to undo the step"));
    } finally {
      setUndoingId(null);
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Production Steps</h3>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Step</th>
              <th className="px-4 py-2 font-medium">Done By</th>
              {canViewCost && <th className="px-4 py-2 font-medium text-right">Charge</th>}
              <th className="px-4 py-2 font-medium">Status</th>
              {canViewCost && <th className="px-4 py-2 font-medium">Supplier Bill</th>}
              {canChange && <th className="px-2 py-2"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {steps.map((step) => {
              const perUnit = step.type === PRODUCTION_COST_PER_UNIT;
              const isDone = Boolean(step.done_date);
              const bySupplier = Boolean(step.supplier_id);
              return (
                <tr key={step.id}>
                  <td className="px-4 py-2">
                    <div className="font-medium">{step.cost_type?.name ?? "Step"}</div>
                    {step.quantity !== null && Number(step.quantity) !== Number(productionOrder.quantity) && (
                      <div className="text-xs text-muted-foreground">{formatQty(step.quantity)} of {formatQty(productionOrder.quantity)} {unit}</div>
                    )}
                    {step.description && <div className="text-xs text-muted-foreground">{step.description}</div>}
                  </td>
                  <td className="px-4 py-2">
                    {bySupplier ? (
                      <div className="flex items-center gap-1.5">
                        <Factory className="h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
                        <span>{step.supplier?.name ?? "Supplier"}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Home className="h-3.5 w-3.5 shrink-0" />
                        <span>In-house</span>
                      </div>
                    )}
                  </td>
                  {canViewCost && (
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <div>{formatMoney(currentCostAmount(step))}</div>
                      <div className="text-xs text-muted-foreground">
                        {step.type === CHARGE_SALARY ? "salary" : perUnit ? `${formatMoney(step.unit_amount)} each` : "per batch"}
                      </div>
                    </td>
                  )}
                  <td className="px-4 py-2">
                    {isDone ? (
                      <div>
                        <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Done{perUnit && step.done_quantity !== null ? ` · ${formatQty(step.done_quantity)} ${unit}` : ""}
                        </span>
                        <div className="text-xs text-muted-foreground">{formatDate(step.done_date!)}</div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Not done yet</span>
                    )}
                  </td>
                  {canViewCost && (
                    <td className="px-4 py-2 whitespace-nowrap">
                      {!bySupplier ? (
                        <span className="text-muted-foreground">-</span>
                      ) : step.supplier_bill ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5"
                          onClick={() => navigate(`/supplier-bills?view=${step.supplier_bill!.id}`)}
                          title="Open the bill"
                        >
                          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-mono text-primary hover:underline">{step.supplier_bill.code}</span>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${PAYMENT_STATUS_STYLES[step.supplier_bill.payment_status] || ""}`}>
                            {PAYMENT_STATUSES[step.supplier_bill.payment_status]}
                          </span>
                        </button>
                      ) : isDone ? (
                        <span className="text-amber-600 dark:text-amber-400">Not billed · {formatMoney(step.owed_amount)}</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  )}
                  {canChange && (
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {isDone ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2"
                          onClick={() => undo(step)}
                          disabled={undoingId === step.id || Boolean(step.supplier_bill_id)}
                          title={step.supplier_bill_id ? "On a supplier bill. Cancel the bill first." : "Marked by mistake"}
                        >
                          {undoingId === step.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Undo2 className="mr-1 h-3.5 w-3.5" /> Undo</>}
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => setDoneFor(step)}>
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Mark Done
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {canViewCost && suppliers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suppliers.map((line) => {
            const unbilled = Math.round((line.owed - line.billed) * 100) / 100;
            return (
              <div key={line.supplier?.id ?? "unknown"} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border px-3 py-2 text-xs">
                <span className="font-medium text-foreground">{line.supplier?.name ?? "Supplier"}</span>
                <span className="text-muted-foreground">Owed {formatMoney(line.owed)}</span>
                <span className="text-muted-foreground">Billed {formatMoney(line.billed)}</span>
                {unbilled > 0 && canBill && line.supplier && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-xs"
                    onClick={() => navigate(`/supplier-bills?new=${line.supplier!.id}`)}
                  >
                    <FileText className="mr-1 h-3 w-3" /> Bill {formatMoney(unbilled)}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <StepDoneDialog
        step={doneFor}
        productionOrder={productionOrder}
        onOpenChange={(open) => !open && setDoneFor(null)}
        onSaved={onChanged}
      />
    </div>
  );
}

interface StepDoneDialogProps {
  step: ProductionOrderCost | null;
  productionOrder: ProductionOrder;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

// Marks a step done: how many were done (per-unit steps) and when
function StepDoneDialog({ step, productionOrder, onOpenChange, onSaved }: StepDoneDialogProps) {
  const [quantity, setQuantity] = useState("");
  const [doneDate, setDoneDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // A split line covers part of the batch; done can't be more than that part
  const batch = step?.quantity !== null && step?.quantity !== undefined ? Number(step.quantity) : Number(productionOrder.quantity);
  const perUnit = step?.type === PRODUCTION_COST_PER_UNIT;
  const unit = productionOrder.product_variant?.product?.unit ?? "";
  const bySupplier = Boolean(step?.supplier_id);

  useEffect(() => {
    if (!step) return;
    setQuantity(String(batch));
    setDoneDate(today());
    setErrors({});
  }, [step, batch]);

  const submit = async () => {
    if (!step) return;
    const nextErrors: Record<string, string> = {};
    const amount = Number(quantity) || 0;
    if (perUnit && (amount <= 0 || amount > batch)) nextErrors.done_quantity = `Enter how many were done, up to ${formatQty(batch)}`;
    if (!doneDate) nextErrors.done_date = "Enter the date";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      setSaving(true);
      await api.post(`/production-orders/${productionOrder.id}/steps/${step.id}/done`, {
        done_quantity: perUnit ? amount : null,
        done_date: doneDate,
      });
      toast.success(`${step.cost_type?.name ?? "Step"} marked done`);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to mark the step done", err);
      const errs = fieldErrors(err);
      setErrors(errs);
      toast.error(Object.values(errs)[0] || errorMessage(err, "Failed to mark the step done"));
    } finally {
      setSaving(false);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");

  return (
    <Dialog open={step !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Mark {step?.cost_type?.name ?? "Step"} Done</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {bySupplier ? step?.supplier?.name : "In-house"}
            {bySupplier && (perUnit ? ` · ${formatMoney(step?.unit_amount)} for each one done` : ` · ${formatMoney(step?.amount)} for the batch`)}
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
            {perUnit && (
              <div className="space-y-2">
                <Label htmlFor="step-quantity">How many done <span className="text-red-500">*</span></Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id="step-quantity"
                    type="number"
                    min="0"
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className={errorClass("done_quantity")}
                  />
                  <span className="text-xs text-muted-foreground">{unit}</span>
                </div>
                {errors.done_quantity && <p className="text-xs text-destructive">{errors.done_quantity}</p>}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="step-date">Date <span className="text-red-500">*</span></Label>
              <Input
                id="step-date"
                type="date"
                max={today()}
                value={doneDate}
                onChange={(e) => setDoneDate(e.target.value)}
                className={errorClass("done_date")}
              />
              {errors.done_date && <p className="text-xs text-destructive">{errors.done_date}</p>}
            </div>
          </div>
          {bySupplier && (
            <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {step?.supplier?.name} will be owed{" "}
              {formatMoney(perUnit ? (Number(quantity) || 0) * Number(step?.unit_amount ?? 0) : Number(step?.amount ?? 0))}
              {" "}for this step. Bill it on the Supplier Bills page.
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Mark Done
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
