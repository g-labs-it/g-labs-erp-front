import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Building2, Eye, Loader2, Plus, Printer, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { openPdf } from "@/lib/pdf";
import PermissionGuard from "@/components/PermissionGuard";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import { PAYMENT_STATUSES, PAYMENT_STATUS_STYLES, formatDate } from "@/pages/orders/orders";
import { SUPPLIER_TYPE_MANUFACTURING } from "@/pages/purchases/purchases";
import NewSupplierBillDialog from "./NewSupplierBillDialog";
import SupplierBillDetailsDialog from "./SupplierBillDetailsDialog";
import {
  SUPPLIER_BILL_STATUSES,
  SUPPLIER_BILL_STATUS_ACTIVE,
  SUPPLIER_BILL_STATUS_CANCELLED,
  SupplierBill,
  billBalance,
} from "./supplierBills";

// Bills for suppliers' finished production steps (/supplier-bills). ?new=<supplierId> opens a new
// bill for that supplier and ?view=<billId> opens a bill, e.g. from a production order
export default function SupplierBills() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const [searchParams, setSearchParams] = useSearchParams();
  const [bills, setBills] = useState<SupplierBill[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(String(SUPPLIER_BILL_STATUS_ACTIVE));
  const [supplierFilter, setSupplierFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [newFor, setNewFor] = useState<number | null | undefined>(undefined);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [billToDelete, setBillToDelete] = useState<SupplierBill | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const newSupplierId = Number(searchParams.get("new"));
    const viewId = Number(searchParams.get("view"));
    if (!newSupplierId && !viewId) return;
    if (newSupplierId) setNewFor(newSupplierId);
    if (viewId) setViewingId(viewId);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!tenantId) return;
    api.get("/suppliers", { params: { type: SUPPLIER_TYPE_MANUFACTURING } })
      .then((res) => setSuppliers(res.data?.data || []))
      .catch((err) => console.error("Failed to load suppliers", err));
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId) {
      setBills([]);
      setLoading(false);
      return;
    }
    fetchBills({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, statusFilter, supplierFilter, paymentFilter, dateFrom, dateTo]);

  const fetchBills = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (statusFilter) params.status = statusFilter;
      if (supplierFilter) params.supplier_id = supplierFilter;
      if (paymentFilter) params.payment_status = paymentFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/supplier-bills", { params });
      const dataPayload = res.data?.data;
      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setBills(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setBills(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch supplier bills", err);
      toast.error(errorMessage(err, "Failed to load supplier bills"));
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
    fetchBills({ page: 1, per_page: perPage });
  };

  const hasFilters = search || supplierFilter || paymentFilter || dateFrom || dateTo;

  const handleClearSearch = () => {
    const onlySearch = !supplierFilter && !paymentFilter && !dateFrom && !dateTo;
    setSearch("");
    setSupplierFilter("");
    setPaymentFilter("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    if (onlySearch) fetchBills({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchBills({ page: currentPage, per_page: perPage });

  const printBill = async (bill: SupplierBill) => {
    const error = await openPdf(`/supplier-bills/${bill.id}/pdf`, "Failed to open the bill PDF");
    if (error) toast.error(error);
  };

  const deleteBill = async () => {
    if (!billToDelete) return;
    try {
      setDeleting(true);
      await api.delete(`/supplier-bills/${billToDelete.id}`);
      toast.success("Bill deleted successfully");
      setBillToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete the bill", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the bill"));
    } finally {
      setDeleting(false);
    }
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Supplier Bills</h1>
        <p className="text-sm text-muted-foreground">Bill suppliers for the production steps they finished, print the bill and record payments.</p>
      </div>
      {tenantId && (
        <PermissionGuard requires="create supplier bill">
          <Button onClick={() => setNewFor(null)} className="shadow-[var(--shadow-elegant)]">
            <Plus className="mr-1.5 h-4 w-4" /> New Bill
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
          <p>Select a tenant from the header to view its supplier bills.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
          {[["", "All"], ...Object.entries(SUPPLIER_BILL_STATUSES)].map(([value, label]) => (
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
                Bill, Supplier or Production Code
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by bill code, supplier or production order..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 min-w-[170px]">
              <Label htmlFor="filter-supplier" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Supplier
              </Label>
              <select
                id="filter-supplier"
                value={supplierFilter}
                onChange={(e) => { setSupplierFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All Suppliers</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                ))}
              </select>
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
            <div className="space-y-1.5">
              <Label htmlFor="filter-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">From</Label>
              <Input id="filter-date-from" type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">To</Label>
              <Input id="filter-date-to" type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }} />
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
                <th className="px-6 py-3 font-medium">BILL</th>
                <th className="px-6 py-3 font-medium">SUPPLIER</th>
                <th className="px-6 py-3 font-medium text-right">STEPS</th>
                <th className="px-6 py-3 font-medium text-right">TOTAL</th>
                <th className="px-6 py-3 font-medium text-right">BALANCE</th>
                <th className="px-6 py-3 font-medium">PAYMENT</th>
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
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">No supplier bills found.</td>
                </tr>
              ) : (
                bills.map((bill, index) => {
                  const cancelled = bill.status === SUPPLIER_BILL_STATUS_CANCELLED;
                  return (
                    <tr key={bill.id} className={`hover:bg-muted/30 transition-colors ${cancelled ? "opacity-60" : ""}`}>
                      <td className="px-6 py-4 text-muted-foreground align-middle">{(currentPage - 1) * perPage + index + 1}</td>
                      <td className="px-6 py-4 align-middle whitespace-nowrap">
                        <button type="button" className="font-mono font-medium text-primary hover:underline" onClick={() => setViewingId(bill.id)}>
                          {bill.code}
                        </button>
                        <div className="text-xs text-muted-foreground">{formatDate(bill.bill_date)}</div>
                      </td>
                      <td className="px-6 py-4 align-middle">{bill.supplier?.name ?? "-"}</td>
                      <td className="px-6 py-4 align-middle text-right">{bill.lines_count ?? 0}</td>
                      <td className="px-6 py-4 align-middle text-right whitespace-nowrap font-medium">{formatMoney(bill.total)}</td>
                      <td className="px-6 py-4 align-middle text-right whitespace-nowrap">
                        {cancelled ? <span className="text-muted-foreground">-</span> : formatMoney(billBalance(bill))}
                      </td>
                      <td className="px-6 py-4 align-middle">
                        {cancelled ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">Cancelled</span>
                        ) : (
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[bill.payment_status] || ""}`}>
                            {bill.payment_status_label}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right align-middle">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors"
                            onClick={() => setViewingId(bill.id)}
                            title="View Bill"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => printBill(bill)}
                            title="Print Bill"
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          {cancelled && (
                            <PermissionGuard requires="delete supplier bill">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                                onClick={() => setBillToDelete(bill)}
                                title="Delete Bill"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </PermissionGuard>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/10">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <select
              value={perPage}
              onChange={(e) => { setPerPage(Number(e.target.value)); setCurrentPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value={10}>10</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">Page {currentPage} of {totalPages || 1} ({totalRecords} total)</span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1 || loading}>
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
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages || loading}>
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <NewSupplierBillDialog
        open={newFor !== undefined}
        onOpenChange={(open) => !open && setNewFor(undefined)}
        initialSupplierId={newFor ?? null}
        onSaved={(id) => {
          refetch();
          if (id) setViewingId(id);
        }}
      />

      <SupplierBillDetailsDialog
        open={viewingId !== null}
        onOpenChange={(open) => !open && setViewingId(null)}
        supplierBillId={viewingId}
        onChanged={refetch}
      />

      <AlertDialog open={billToDelete !== null} onOpenChange={(open) => !open && setBillToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Bill</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete cancelled bill <strong>{billToDelete?.code}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); deleteBill(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
            >
              {deleting ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...</> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
