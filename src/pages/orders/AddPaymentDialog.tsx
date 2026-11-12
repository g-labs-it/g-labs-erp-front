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
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import { PAYMENT_REFERENCE_HINTS, PAYMENT_TYPES, PAYMENT_TYPE_CASH } from "./orders";

interface AddPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Where the payment is posted, e.g. /orders/12/payments or /purchases/4/payments
  paymentsUrl: string;
  // What the payment is for, shown under the title, e.g. "Order ORD-00012"
  documentLabel: string;
  // What is still due; the amount starts here and can't go past it
  balance: number;
  onSaved: () => void;
}

// Today as YYYY-MM-DD in the user's own time zone
const today = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const emptyForm = () => ({
  amount: "",
  payment_method: String(PAYMENT_TYPE_CASH),
  reference: "",
  description: "",
  paid_at: today(),
});

// Records a payment received for an order, or made to a supplier for a purchase
export default function AddPaymentDialog({ open, onOpenChange, paymentsUrl, documentLabel, balance, onSaved }: AddPaymentDialogProps) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ ...emptyForm(), amount: balance > 0 ? String(balance) : "" });
    setErrors({});
  }, [open, balance]);

  const set = (field: keyof ReturnType<typeof emptyForm>, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: "" }));
  };

  const validate = () => {
    const next: Record<string, string> = {};
    const amount = Number(form.amount);
    if (form.amount === "" || isNaN(amount) || amount <= 0) next.amount = "Enter an amount above zero.";
    else if (amount > balance) next.amount = `The amount can't be more than the balance of Rs. ${formatMoney(balance)}.`;
    if (!form.paid_at) next.paid_at = "Choose the payment date.";
    else if (form.paid_at > today()) next.paid_at = "The payment date can't be in the future.";
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // The dialog is portalled, but React still bubbles submit to any outer form
    e.stopPropagation();
    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    try {
      setSaving(true);
      await api.post(paymentsUrl, {
        amount: Number(form.amount),
        payment_method: Number(form.payment_method),
        reference: form.reference.trim() || null,
        description: form.description.trim() || null,
        paid_at: form.paid_at,
      });
      toast.success("Payment recorded");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to record the payment", err);
      const serverErrors = fieldErrors(err);
      if (Object.keys(serverErrors).length > 0) setErrors(serverErrors);
      else toast.error(errorMessage(err, "Failed to record the payment"));
    } finally {
      setSaving(false);
    }
  };

  const errorClass = (field: string) => (errors[field] ? "border-red-500 focus-visible:ring-red-500" : "");
  const fieldError = (field: string) =>
    errors[field] ? <p className="text-xs text-destructive">{errors[field]}</p> : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Add Payment</DialogTitle>
          <DialogDescription>
            {documentLabel} · Balance Rs. {formatMoney(balance)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="payment-amount">Amount <span className="text-red-500">*</span></Label>
              <Input
                id="payment-amount"
                type="number"
                min="0"
                step="0.01"
                autoFocus
                value={form.amount}
                onChange={(e) => set("amount", e.target.value)}
                className={errorClass("amount")}
              />
              {fieldError("amount")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-date">Date <span className="text-red-500">*</span></Label>
              <Input
                id="payment-date"
                type="date"
                max={today()}
                value={form.paid_at}
                onChange={(e) => set("paid_at", e.target.value)}
                className={errorClass("paid_at")}
              />
              {fieldError("paid_at")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-method-type">Payment Method <span className="text-red-500">*</span></Label>
              <select
                id="payment-method-type"
                value={form.payment_method}
                onChange={(e) => set("payment_method", e.target.value)}
                className={`${selectClass} ${errors.payment_method ? "border-red-500" : "border-input"}`}
              >
                {Object.entries(PAYMENT_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {fieldError("payment_method")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-reference">Reference</Label>
              <Input
                id="payment-reference"
                maxLength={100}
                placeholder={PAYMENT_REFERENCE_HINTS[Number(form.payment_method)]}
                value={form.reference}
                onChange={(e) => set("reference", e.target.value)}
                className={errorClass("reference")}
              />
              {fieldError("reference")}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="payment-description">Description</Label>
              <Input
                id="payment-description"
                maxLength={255}
                placeholder="e.g. Balance paid at the store"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                className={errorClass("description")}
              />
              {fieldError("description")}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="shadow-[var(--shadow-elegant)]">
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Save Payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
