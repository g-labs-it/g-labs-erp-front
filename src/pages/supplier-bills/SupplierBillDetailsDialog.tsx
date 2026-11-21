import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Ban, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { openPdf } from "@/lib/pdf";
import PermissionGuard from "@/components/PermissionGuard";
import AddPaymentDialog from "@/pages/orders/AddPaymentDialog";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { PAYMENT_STATUS_STYLES, formatDate } from "@/pages/orders/orders";
import { PRODUCTION_COST_PER_UNIT } from "@/pages/production/production";
import { SUPPLIER_BILL_STATUS_ACTIVE, SupplierBill, billBalance, stepProductTitle } from "./supplierBills";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplierBillId: number | null;
  onChanged: () => void;
}

// A supplier bill: its steps (with their production orders), total, payments, and the PDF
export default function SupplierBillDetailsDialog({ open, onOpenChange, supplierBillId, onChanged }: Props) {
  const [bill, setBill] = useState<SupplierBill | null>(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<number | null>(null);
  const [printing, setPrinting] = useState(false);

  const fetchBill = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/supplier-bills/${id}`);
      setBill(res.data?.data);
    } catch (err) {
      console.error("Failed to load the bill", err);
      toast.error(errorMessage(err, "Failed to load the bill"));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setConfirmCancel(false);
    setConfirmDeletePaymentId(null);
    if (open && supplierBillId) fetchBill(supplierBillId);
    else setBill(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, supplierBillId]);

  const refresh = () => {
    if (!bill) return;
    fetchBill(bill.id);
    onChanged();
  };

  const cancelBill = async () => {
    if (!bill) return;
    try {
      setBusy(true);
      await api.put(`/supplier-bills/${bill.id}/cancel`);
      toast.success(`Bill ${bill.code} cancelled. Its steps can be billed again.`);
      setConfirmCancel(false);
      refresh();
    } catch (err) {
      console.error("Failed to cancel the bill", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to cancel the bill"));
    } finally {
      setBusy(false);
    }
  };

  const deletePayment = async (paymentId: number) => {
    if (!bill) return;
    try {
      setBusy(true);
      await api.delete(`/supplier-bills/${bill.id}/payments/${paymentId}`);
      toast.success("Payment deleted");
      setConfirmDeletePaymentId(null);
      refresh();
    } catch (err) {
      console.error("Failed to delete the payment", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the payment"));
    } finally {
      setBusy(false);
    }
  };

  const printBill = async () => {
    if (!bill) return;
    setPrinting(true);
    const error = await openPdf(`/supplier-bills/${bill.id}/pdf`, "Failed to open the bill PDF");
    if (error) toast.error(error);
    setPrinting(false);
  };

  const active = bill?.status === SUPPLIER_BILL_STATUS_ACTIVE;
  const balance = bill ? billBalance(bill) : 0;
  const hasPayments = Number(bill?.paid_amount ?? 0) > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[860px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3">
            {bill ? `Supplier Bill ${bill.code}` : "Supplier Bill"}
            {bill && (
              active ? (
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[bill.payment_status] || ""}`}>
                  {bill.payment_status_label}
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
                  Cancelled
                </span>
              )
            )}
          </DialogTitle>
        </DialogHeader>

        {loading || !bill ? (
          <div className="py-16 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={printBill} disabled={printing}>
                {printing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />} Print / PDF
              </Button>
              {active && balance > 0 && (
                <PermissionGuard requires="create supplier bill payment">
                  <Button size="sm" onClick={() => setPaying(true)}>
                    <Plus className="mr-1.5 h-4 w-4" /> Add Payment
                  </Button>
                </PermissionGuard>
              )}
              {active && (
                <PermissionGuard requires="edit supplier bill">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-red-600 hover:text-red-700"
                    onClick={() => setConfirmCancel(true)}
                    disabled={hasPayments}
                    title={hasPayments ? "Delete the payments before cancelling" : undefined}
                  >
                    <Ban className="mr-1.5 h-4 w-4" /> Cancel Bill
                  </Button>
                </PermissionGuard>
              )}
            </div>

            {confirmCancel && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                <p className="text-sm font-medium">
                  Cancel bill {bill.code}?
                  <span className="ml-1 font-normal text-muted-foreground">Its steps come off it and can be billed again.</span>
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setConfirmCancel(false)} disabled={busy}>Back</Button>
                  <Button variant="destructive" size="sm" onClick={cancelBill} disabled={busy}>
                    {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Cancel Bill
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Supplier</h3>
                <div className="font-medium">{bill.supplier?.name ?? "-"}</div>
                {bill.supplier?.contact_person && <div className="text-muted-foreground">{bill.supplier.contact_person}</div>}
                {bill.supplier?.phone && <div className="text-muted-foreground">{bill.supplier.phone}</div>}
                {bill.supplier?.email && <div className="text-muted-foreground">{bill.supplier.email}</div>}
              </div>
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Bill</h3>
                <div><span className="text-muted-foreground">Date:</span> {formatDate(bill.bill_date)}</div>
                {bill.created_by && <div><span className="text-muted-foreground">By:</span> {bill.created_by.name}</div>}
                {bill.cancelled_at && <div><span className="text-muted-foreground">Cancelled:</span> {formatDate(bill.cancelled_at)}</div>}
                {bill.remarks && <div className="whitespace-pre-wrap pt-1"><span className="text-muted-foreground">Remarks:</span> {bill.remarks}</div>}
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Production</th>
                    <th className="px-4 py-2 font-medium">Step</th>
                    <th className="px-4 py-2 font-medium text-right">Rate</th>
                    <th className="px-4 py-2 font-medium text-right">Qty</th>
                    <th className="px-4 py-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(bill.lines || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-4 text-center text-muted-foreground">
                        {active ? "No steps." : "The steps came off this bill when it was cancelled."}
                      </td>
                    </tr>
                  ) : (
                    (bill.lines || []).map((step) => {
                      const perUnit = step.type === PRODUCTION_COST_PER_UNIT;
                      return (
                        <tr key={step.id}>
                          <td className="px-4 py-2">
                            <div className="font-mono font-medium">{step.production_order?.code}</div>
                            <div className="text-xs text-muted-foreground">{stepProductTitle(step)}</div>
                          </td>
                          <td className="px-4 py-2">{step.cost_type?.name ?? "Step"}</td>
                          <td className="px-4 py-2 text-right whitespace-nowrap text-muted-foreground">{formatMoney(perUnit ? step.unit_amount : step.amount)}</td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">{perUnit ? formatQty(step.done_quantity ?? 0) : "Batch"}</td>
                          <td className="px-4 py-2 text-right whitespace-nowrap font-medium">{formatMoney(step.owed_amount)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              <div className="ml-auto max-w-xs space-y-1 border-t border-border p-4 text-sm">
                <div className="flex justify-between font-semibold"><span>Total</span><span>{formatMoney(bill.total)}</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Paid</span><span>{formatMoney(bill.paid_amount)}</span></div>
                {active && (
                  <div className={`flex justify-between font-medium ${balance > 0 ? "text-red-600 dark:text-red-400" : ""}`}>
                    <span>Balance</span><span>{formatMoney(balance)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Payments</h3>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Date</th>
                      <th className="px-4 py-2 font-medium">Method</th>
                      <th className="px-4 py-2 font-medium">Reference</th>
                      <th className="px-4 py-2 font-medium">Description</th>
                      <th className="px-4 py-2 font-medium text-right">Amount</th>
                      <th className="px-2 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(bill.payments || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-4 text-center text-muted-foreground">No payments yet.</td>
                      </tr>
                    ) : (
                      (bill.payments || []).map((payment) => (
                        <tr key={payment.id}>
                          <td className="px-4 py-2 whitespace-nowrap">
                            {formatDate(payment.paid_at)}
                            {payment.created_by && <div className="text-xs text-muted-foreground">by {payment.created_by.name}</div>}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">{payment.payment_method_label}</td>
                          <td className="px-4 py-2 font-mono text-xs">{payment.reference || <span className="font-sans text-muted-foreground">-</span>}</td>
                          <td className="px-4 py-2 text-muted-foreground">{payment.description || "-"}</td>
                          <td className="px-4 py-2 text-right whitespace-nowrap font-medium">{formatMoney(payment.amount)}</td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">
                            <PermissionGuard requires="delete supplier bill payment">
                              {confirmDeletePaymentId === payment.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <Button size="sm" variant="destructive" className="h-7 px-2" onClick={() => deletePayment(payment.id)} disabled={busy}>
                                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                                  </Button>
                                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setConfirmDeletePaymentId(null)} disabled={busy}>
                                    Keep
                                  </Button>
                                </span>
                              ) : (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-red-500 hover:text-red-600"
                                  title="Delete payment"
                                  onClick={() => setConfirmDeletePaymentId(payment.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </PermissionGuard>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
      {bill && (
        <AddPaymentDialog
          open={paying}
          onOpenChange={setPaying}
          paymentsUrl={`/supplier-bills/${bill.id}/payments`}
          documentLabel={`Bill ${bill.code} · ${bill.supplier?.name ?? "Supplier"}`}
          balance={balance}
          onSaved={refresh}
        />
      )}
    </Dialog>
  );
}
