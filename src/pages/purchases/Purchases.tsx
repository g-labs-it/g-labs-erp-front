import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Search, Plus, Loader2, Eye, Pencil, Trash2, X, Building2, Banknote, Paperclip } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import AddPaymentDialog from "@/pages/orders/AddPaymentDialog";
import { PAYMENT_STATUSES, PAYMENT_STATUS_STYLES, formatDate } from "@/pages/orders/orders";
import PurchaseDetailsDialog from "./PurchaseDetailsDialog";
import {
  PURCHASE_DELETABLE_STATUSES,
  PURCHASE_PAYABLE_STATUSES,
  PURCHASE_STATUSES,
  PURCHASE_STATUS_STYLES,
  Purchase,
  canEditPurchase,
  purchaseBalance,
} from "./purchases";

export default function Purchases() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const navigate = useNavigate();

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Dialog states
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // ?view=<purchaseId> opens a purchase, e.g. from the money out report
  useEffect(() => {
    const viewId = Number(searchParams.get("view"));
    if (!viewId) return;
    setViewingId(viewId);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);
  const [payingPurchase, setPayingPurchase] = useState<Purchase | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [purchaseToDelete, setPurchaseToDelete] = useState<Purchase | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setPurchases([]);
      setLoading(false);
      return;
    }
    fetchPurchases({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, statusFilter, paymentFilter, dateFrom, dateTo]);

  const fetchPurchases = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (statusFilter) params.status = statusFilter;
      if (paymentFilter) params.payment_status = paymentFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/purchases", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setPurchases(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setPurchases(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch purchases", err);
      toast.error(errorMessage(err, "Failed to load purchases"));
    } finally {
      setLoading(false);
    }
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
        pages.push(i);
      } else if (i === currentPage - 2 || i === currentPage + 2) {
        pages.push("...");
      }
    }
    return pages.filter((p, index, arr) => arr.indexOf(p) === index);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchPurchases({ page: 1, per_page: perPage });
  };

  const hasFilters = search || paymentFilter || dateFrom || dateTo;

  const handleClearSearch = () => {
    setSearch("");
    setPaymentFilter("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    if (!paymentFilter && !dateFrom && !dateTo) fetchPurchases({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchPurchases({ page: currentPage, per_page: perPage });

  const canTakePayment = (purchase: Purchase) =>
    PURCHASE_PAYABLE_STATUSES.includes(purchase.status) && purchaseBalance(purchase) > 0;

  const openEdit = (purchaseId: number) => navigate(`/purchases/${purchaseId}/edit`);

  const handleDeleteSubmit = async () => {
    if (!purchaseToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/purchases/${purchaseToDelete.id}`);
      toast.success("Purchase deleted successfully");
      setIsDeleteOpen(false);
      setPurchaseToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete purchase", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete purchase"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Purchases</h1>
        <p className="text-sm text-muted-foreground">Buy stock from suppliers, receive it and track what you owe.</p>
      </div>
      {tenantId && (
        <PermissionGuard requires="create purchase">
          <Button
            onClick={() => navigate("/purchases/create")}
            className="shadow-[var(--shadow-elegant)]"
          >
            <Plus className="mr-1.5 h-4 w-4" /> New Purchase
          </Button>
        </PermissionGuard>
      )}
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its purchases.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        {/* Status tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
          {[["", "All"], ...Object.entries(PURCHASE_STATUSES)].map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => { setStatusFilter(value); setCurrentPage(1); }}
              className={`whitespace-nowrap border-b-2 px-3 pb-2 text-sm font-medium transition-colors ${
                statusFilter === value
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Purchase Code, Supplier or Bill No.
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by purchase code, supplier or bill no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-payment" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment
              </Label>
              <select
                id="filter-payment"
                value={paymentFilter}
                onChange={(e) => { setPaymentFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All Payments</option>
                {Object.entries(PAYMENT_STATUSES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                From
              </Label>
              <Input
                id="filter-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                To
              </Label>
              <Input
                id="filter-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {hasFilters && (
                <Button type="button" variant="destructive" onClick={handleClearSearch}>
                  <X className="mr-1.5 h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">PURCHASE</th>
                <th className="px-6 py-3 font-medium">SUPPLIER</th>
                <th className="px-6 py-3 font-medium">ITEMS</th>
                <th className="px-6 py-3 font-medium">TOTAL</th>
                <th className="px-6 py-3 font-medium">PAYMENT</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">
                    No purchases found.
                  </td>
                </tr>
              ) : (
                purchases.map((purchase, index) => (
                  <tr key={purchase.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <button
                        type="button"
                        className="font-mono text-xs font-medium text-primary hover:underline"
                        onClick={() => setViewingId(purchase.id)}
                      >
                        {purchase.code}
                      </button>
                      {Number(purchase.attachments_count) > 0 && (
                        <span
                          className="ml-1.5 inline-flex items-center gap-0.5 align-middle text-xs text-muted-foreground"
                          title={`${purchase.attachments_count} scanned invoice file(s)`}
                        >
                          <Paperclip className="h-3 w-3" />
                          {purchase.attachments_count}
                        </span>
                      )}
                      <div className="text-xs text-muted-foreground whitespace-nowrap">{formatDate(purchase.purchase_date)}</div>
                      {purchase.supplier_reference && (
                        <div className="text-xs text-muted-foreground whitespace-nowrap">
                          Bill <span className="font-mono">{purchase.supplier_reference}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="font-medium">{purchase.supplier?.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">{purchase.supplier?.code}</div>
                    </td>
                    <td className="px-6 py-4 align-middle">{purchase.items_count ?? "-"}</td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap font-medium">{formatMoney(purchase.total)}</td>
                    <td className="px-6 py-4 align-middle">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[purchase.payment_status] || ""}`}>
                          {purchase.payment_status_label}
                        </span>
                        {purchaseBalance(purchase) > 0 && Number(purchase.paid_amount) > 0 && (
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            Due {formatMoney(purchaseBalance(purchase))}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PURCHASE_STATUS_STYLES[purchase.status] || ""}`}>
                        {purchase.status_label}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors"
                          onClick={() => setViewingId(purchase.id)}
                          title="View Purchase"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canTakePayment(purchase) && (
                          <PermissionGuard requires="create purchase payment">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-900/30 border border-border hover:border-green-200 dark:hover:border-green-800 rounded-lg transition-colors"
                              onClick={() => setPayingPurchase(purchase)}
                              title="Add Payment"
                            >
                              <Banknote className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        )}
                        {canEditPurchase(purchase) && (
                          <PermissionGuard requires="edit purchase">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                              onClick={() => openEdit(purchase.id)}
                              title="Edit Purchase"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        )}
                        {PURCHASE_DELETABLE_STATUSES.includes(purchase.status) && Number(purchase.paid_amount) === 0 && (
                          <PermissionGuard requires="delete purchase">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                              onClick={() => {
                                setPurchaseToDelete(purchase);
                                setIsDeleteOpen(true);
                              }}
                              title="Delete Purchase"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/10">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value={10}>10</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              Page {currentPage} of {totalPages || 1} ({totalRecords} total)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1 || loading}
              >
                &lt;
              </Button>
              {getPageNumbers().map((p, idx) => (
                p === "..." ? (
                  <span key={`ellipsis-${idx}`} className="px-1 text-muted-foreground">...</span>
                ) : (
                  <Button
                    key={`page-${p}`}
                    variant={currentPage === p ? "default" : "outline"}
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCurrentPage(p as number)}
                    disabled={loading || currentPage === p}
                  >
                    {p}
                  </Button>
                )
              ))}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
              >
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <PurchaseDetailsDialog
        open={viewingId !== null}
        onOpenChange={(open) => { if (!open) setViewingId(null); }}
        purchaseId={viewingId}
        onEdit={openEdit}
        onChanged={refetch}
      />

      {payingPurchase && (
        <AddPaymentDialog
          open={payingPurchase !== null}
          onOpenChange={(open) => { if (!open) setPayingPurchase(null); }}
          paymentsUrl={`/purchases/${payingPurchase.id}/payments`}
          documentLabel={`Purchase ${payingPurchase.code}`}
          balance={purchaseBalance(payingPurchase)}
          onSaved={refetch}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Purchase</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete purchase <strong>{purchaseToDelete?.code}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteSubmit();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={submitLoading}
            >
              {submitLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...
                </>
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
