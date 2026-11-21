import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { selectClass } from "@/pages/catalogue/catalogue";
import { PAYMENT_REFERENCE_HINTS, PAYMENT_TYPES, PAYMENT_TYPE_CASH } from "@/pages/orders/orders";
import { Expense, ExpenseCategory } from "./expenses";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The expense to edit; none adds a new one
  expense: Expense | null;
  categories: ExpenseCategory[];
  onSaved: () => void;
}

const today = () => new Date().toLocaleDateString("en-CA");

// Adds or edits a business expense: category, date, amount, how it was paid, reference and remarks
export default function ExpenseFormDialog({ open, onOpenChange, expense, categories, onSaved }: Props) {
  const [categoryId, setCategoryId] = useState("");
  const [expenseDate, setExpenseDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(String(PAYMENT_TYPE_CASH));
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setCategoryId(expense ? String(expense.expense_category_id) : "");
    setExpenseDate(expense?.expense_date ?? today());
    setAmount(expense ? String(Number(expense.amount)) : "");
    setPaymentMethod(String(expense?.payment_method ?? PAYMENT_TYPE_CASH));
    setReference(expense?.reference ?? "");
    setRemarks(expense?.remarks ?? "");
    setErrors({});
  }, [open, expense]);

  // Active categories, plus this expense's own if it has since been deactivated
  const options = categories.filter(
    (category) => (category.is_active && !category.deleted_at) || category.id === expense?.expense_category_id,
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!categoryId) nextErrors.expense_category_id = "Select a category";
    if (!expenseDate) nextErrors.expense_date = "Enter the date";
    if (!(Number(amount) > 0)) nextErrors.amount = "Enter an amount more than zero";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      expense_category_id: Number(categoryId),
      expense_date: expenseDate,
      amount: Number(amount),
      payment_method: Number(paymentMethod),
      reference: reference.trim() || null,
      remarks: remarks.trim() || null,
    };

    try {
      setSaving(true);
      if (expense) {
        await api.put(`/expenses/${expense.id}`, payload);
        toast.success("Expense updated successfully");
      } else {
        await api.post("/expenses", payload);
        toast.success("Expense created successfully");
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to save the expense", err);
      const errs = fieldErrors(err);
      setErrors(errs);
      toast.error(Object.values(errs)[0] || errorMessage(err, "Failed to save the expense"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{expense ? "Edit Expense" : "Add Expense"}</DialogTitle>
          <DialogDescription>
            Money spent running the business, e.g. electricity, rent or salaries. Production steps and extra costs are
            already in the product cost, so don't add them here.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="expense-category">Category <span className="text-red-500">*</span></Label>
              <select
                id="expense-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={`${selectClass} ${errors.expense_category_id ? "border-red-500" : "border-input"}`}
              >
                <option value="">Select a category...</option>
                {options.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}{!category.is_active ? " (inactive)" : ""}
                  </option>
                ))}
              </select>
              {errors.expense_category_id && <p className="text-xs text-destructive">{errors.expense_category_id}</p>}
              {categories.length === 0 && (
                <p className="text-xs text-muted-foreground">Add a category first with the Categories button.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-date">Date <span className="text-red-500">*</span></Label>
              <Input
                id="expense-date"
                type="date"
                max={today()}
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className={errors.expense_date ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {errors.expense_date && <p className="text-xs text-destructive">{errors.expense_date}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-amount">Amount <span className="text-red-500">*</span></Label>
              <Input
                id="expense-amount"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={errors.amount ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {errors.amount && <p className="text-xs text-destructive">{errors.amount}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-method">Paid By <span className="text-red-500">*</span></Label>
              <select
                id="expense-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={`${selectClass} border-input`}
              >
                {Object.entries(PAYMENT_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="expense-reference">Reference</Label>
            <Input
              id="expense-reference"
              maxLength={100}
              placeholder={PAYMENT_REFERENCE_HINTS[Number(paymentMethod)] || "e.g. bill or receipt number"}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            {errors.reference && <p className="text-xs text-destructive">{errors.reference}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="expense-remarks">Remarks</Label>
            <Textarea
              id="expense-remarks"
              rows={2}
              maxLength={1000}
              placeholder="Optional, e.g. October electricity bill"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {expense ? "Save Changes" : "Add Expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
