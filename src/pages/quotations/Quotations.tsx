import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Building2, ChevronDown, Download, Eye, FileText, Loader2, Pencil, Plus, Search, ShoppingCart, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney } from "@/pages/catalogue/catalogue";
import OrderDetailsDialog from "@/pages/orders/OrderDetailsDialog";
import { formatDate } from "@/pages/invoices/invoices";
import { formatDateTime } from "@/pages/orders/orders";
import {
  QUOTATION_MANUAL_STATUSES,
  QUOTATION_STATUSES,
  QUOTATION_STATUS_STYLES,
  Quotation,
  canConvertQuotation,
  canEditQuotation,
  downloadQuotationPdf,
  openQuotationPdf,
} from "./quotations";
import { PdfLayoutToggle } from "@/pages/customizations/CustomizationDisplay";

export default function Quotations() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const navigate = useNavigate();
  const canEdit = usePermission("edit quotation");
  const canViewOrder = usePermission("view order");

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  // The quotation whose PDF is being fetched, and how
  const [busy, setBusy] = useState<{ id: number; action: "view" | "download" } | null>(null);
  const [statusSavingId, setStatusSavingId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [viewingOrderId, setViewingOrderId] = useState<number | null>(null);
  const [quotationToDelete, setQuotationToDelete] = useState<Quotation | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setQuotations([]);
      setLoading(false);
      return;
    }
    fetchQuotations({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, statusFilter, dateFrom, dateTo]);

  const fetchQuotations = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (statusFilter) params.status = statusFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/quotations", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setQuotations(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setQuotations(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch quotations", err);
      toast.error(errorMessage(err, "Failed to load quotations"));
    } finally {
      setLoading(false);
    }
  };

  const refetch = () => fetchQuotations({ page: currentPage, per_page: perPage });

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
    fetchQuotations({ page: 1, per_page: perPage });
  };

  const hasFilters = search || dateFrom || dateTo;

  const handleClearSearch = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    if (!dateFrom && !dateTo) fetchQuotations({ search: "", page: 1, per_page: perPage });
  };

  const viewPdf = async (quotation: Quotation) => {
    setBusy({ id: quotation.id, action: "view" });
    const error = await openQuotationPdf(quotation.id);
    if (error) toast.error(error);
    setBusy(null);
  };

  const downloadPdf = async (quotation: Quotation) => {
    setBusy({ id: quotation.id, action: "download" });
    const error = await downloadQuotationPdf(quotation);
    if (error) toast.error(error);
    setBusy(null);
  };

  const changeStatus = async (quotation: Quotation, status: number) => {
    try {
      setStatusSavingId(quotation.id);
      await api.put(`/quotations/${quotation.id}/status`, { status });
      toast.success(`Quotation ${quotation.code} marked ${QUOTATION_STATUSES[status].toLowerCase()}`);
      refetch();
    } catch (err) {
      console.error("Failed to update quotation status", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to update the status"));
    } finally {
      setStatusSavingId(null);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!quotationToDelete) return;
    try {
      setSubmitLoading(true);
      await api.delete(`/quotations/${quotationToDelete.id}`);
      toast.success("Quotation deleted successfully");
      setQuotationToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete quotation", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete quotation"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Quotations</h1>
        <p className="text-sm text-muted-foreground">Price items for customers and turn the accepted ones into orders.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PdfLayoutToggle />
        {tenantId && (
          <PermissionGuard requires="create quotation">
            <Button onClick={() => navigate("/quotations/create")} className="shadow-[var(--shadow-elegant)]">
              <Plus className="mr-1.5 h-4 w-4" /> New Quotation
            </Button>
          </PermissionGuard>
        )}
      </div>
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its quotations.</p>
        </div>
      </div>
    );
  }

  const iconButton = "h-8 w-8 border border-border rounded-lg transition-colors";

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        {/* Status tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
          {[["", "All"], ...Object.entries(QUOTATION_STATUSES)].map(([value, label]) => (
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
              <Label htmlFor="quotation-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Quotation, Customer, Phone or Order
              </Label>
              <Input
                id="quotation-search"
                placeholder="Filter by quotation no., customer, phone or order code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="quotation-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                From
              </Label>
              <Input
                id="quotation-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="quotation-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                To
              </Label>
              <Input
                id="quotation-date-to"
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
                <th className="px-6 py-3 font-medium">QUOTATION</th>
                <th className="px-6 py-3 font-medium">CUSTOMER</th>
                <th className="px-6 py-3 font-medium">ITEMS</th>
                <th className="px-6 py-3 font-medium">TOTAL</th>
                <th className="px-6 py-3 font-medium">VALID UNTIL</th>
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
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="h-6 w-6" />
                      No quotations found.
                    </div>
                  </td>
                </tr>
              ) : (
                quotations.map((quotation, index) => (
                  <tr key={quotation.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <button
                        type="button"
                        className="font-mono text-xs font-medium text-primary hover:underline"
                        onClick={() => viewPdf(quotation)}
                      >
                        {quotation.code}
                      </button>
                      <div className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(quotation.created_at)}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="font-medium">{quotation.customer?.name ?? "-"}</div>
                      <div className="text-xs text-muted-foreground">
                        {quotation.customer?.phone}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-middle">{quotation.items_count ?? "-"}</td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap font-medium">{formatMoney(quotation.total)}</td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap">
                      {quotation.valid_until ? (
                        <span className={quotation.is_expired ? "text-red-600 dark:text-red-400" : ""}>
                          {formatDate(quotation.valid_until)}
                          {quotation.is_expired && <span className="block text-xs">Expired</span>}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="flex flex-col items-start gap-1">
                        {canEdit && canEditQuotation(quotation) ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                disabled={statusSavingId === quotation.id}
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${QUOTATION_STATUS_STYLES[quotation.status] || ""}`}
                                title="Change status"
                              >
                                {statusSavingId === quotation.id && <Loader2 className="h-3 w-3 animate-spin" />}
                                {quotation.status_label}
                                <ChevronDown className="h-3 w-3" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              <DropdownMenuLabel className="text-xs">Mark as</DropdownMenuLabel>
                              {QUOTATION_MANUAL_STATUSES.filter((status) => status !== quotation.status).map((status) => (
                                <DropdownMenuItem key={status} onClick={() => changeStatus(quotation, status)}>
                                  {QUOTATION_STATUSES[status]}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${QUOTATION_STATUS_STYLES[quotation.status] || ""}`}>
                            {quotation.status_label}
                          </span>
                        )}
                        {quotation.order && (
                          canViewOrder ? (
                            <button
                              type="button"
                              className="font-mono text-xs text-muted-foreground hover:text-foreground hover:underline"
                              onClick={() => setViewingOrderId(quotation.order!.id)}
                            >
                              {quotation.order.code}
                            </button>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">{quotation.order.code}</span>
                          )
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={`${iconButton} text-muted-foreground hover:text-foreground`}
                          onClick={() => viewPdf(quotation)}
                          disabled={busy?.id === quotation.id}
                          title="View Quotation"
                        >
                          {busy?.id === quotation.id && busy.action === "view" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={`${iconButton} text-violet-600 hover:text-violet-700 hover:bg-violet-50 dark:hover:bg-violet-900/30 hover:border-violet-200 dark:hover:border-violet-800`}
                          onClick={() => downloadPdf(quotation)}
                          disabled={busy?.id === quotation.id}
                          title="Download PDF"
                        >
                          {busy?.id === quotation.id && busy.action === "download" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </Button>
                        {canConvertQuotation(quotation) && (
                          <PermissionGuard requires="create order">
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`${iconButton} text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-900/30 hover:border-green-200 dark:hover:border-green-800`}
                              onClick={() => navigate(`/orders/create?quotation=${quotation.id}`)}
                              title="Convert to Order"
                            >
                              <ShoppingCart className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        )}
                        {canEditQuotation(quotation) && (
                          <PermissionGuard requires="edit quotation">
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`${iconButton} text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:border-blue-200 dark:hover:border-blue-800`}
                              onClick={() => navigate(`/quotations/${quotation.id}/edit`)}
                              title="Edit Quotation"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        )}
                        {canEditQuotation(quotation) && (
                          <PermissionGuard requires="delete quotation">
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`${iconButton} text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 hover:border-red-200 dark:hover:border-red-800`}
                              onClick={() => setQuotationToDelete(quotation)}
                              title="Delete Quotation"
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

      <OrderDetailsDialog
        open={viewingOrderId !== null}
        onOpenChange={(open) => !open && setViewingOrderId(null)}
        orderId={viewingOrderId}
        onEdit={(orderId) => navigate(`/orders/${orderId}/edit`)}
        onChanged={refetch}
      />

      <AlertDialog open={quotationToDelete !== null} onOpenChange={(open) => !open && setQuotationToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Quotation</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete quotation <strong>{quotationToDelete?.code}</strong>? This action cannot be undone.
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
