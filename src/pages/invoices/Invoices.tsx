import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, Loader2, Eye, Download, X, Building2, FileText } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import OrderDetailsDialog from "@/pages/orders/OrderDetailsDialog";
import QuotationLink from "@/pages/quotations/QuotationLink";
import { ORDER_STATUS_STYLES, PAYMENT_STATUSES, PAYMENT_STATUS_STYLES } from "@/pages/orders/orders";
import { downloadInvoicePdf, formatDate, Invoice, openInvoicePdf } from "./invoices";
import { PdfLayoutToggle } from "@/pages/customizations/CustomizationDisplay";

export default function Invoices() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const navigate = useNavigate();
  const canViewOrder = usePermission("view order");

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  // The invoice whose PDF is being fetched, and how
  const [busy, setBusy] = useState<{ id: number; action: "view" | "download" } | null>(null);

  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [viewingOrderId, setViewingOrderId] = useState<number | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setInvoices([]);
      setLoading(false);
      return;
    }
    fetchInvoices({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, paymentFilter, dateFrom, dateTo]);

  const fetchInvoices = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (paymentFilter) params.payment_status = paymentFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/invoices", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setInvoices(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setInvoices(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch invoices", err);
      toast.error(errorMessage(err, "Failed to load invoices"));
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
    fetchInvoices({ page: 1, per_page: perPage });
  };

  const hasFilters = search || paymentFilter || dateFrom || dateTo;

  const handleClearSearch = () => {
    setSearch("");
    setPaymentFilter("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    if (!paymentFilter && !dateFrom && !dateTo) fetchInvoices({ search: "", page: 1, per_page: perPage });
  };

  const viewPdf = async (invoice: Invoice) => {
    setBusy({ id: invoice.id, action: "view" });
    const error = await openInvoicePdf(invoice.id);
    if (error) toast.error(error);
    setBusy(null);
  };

  const downloadPdf = async (invoice: Invoice) => {
    setBusy({ id: invoice.id, action: "download" });
    const error = await downloadInvoicePdf(invoice);
    if (error) toast.error(error);
    setBusy(null);
  };

  const balanceOf = (invoice: Invoice) =>
    Math.max(0, Math.round((Number(invoice.order.total) - Number(invoice.order.paid_amount)) * 100) / 100);

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Invoices</h1>
        <p className="text-sm text-muted-foreground">
          Invoices generated from orders. Each one shows the order's latest items and payments.
        </p>
      </div>
      <PdfLayoutToggle />
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view its invoices.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="invoice-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Invoice, Order, Customer or Phone
              </Label>
              <Input
                id="invoice-search"
                placeholder="Filter by invoice no., order code, customer or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="invoice-payment" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment
              </Label>
              <select
                id="invoice-payment"
                value={paymentFilter}
                onChange={(e) => { setPaymentFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All</option>
                {Object.entries(PAYMENT_STATUSES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="invoice-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                From
              </Label>
              <Input
                id="invoice-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="invoice-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                To
              </Label>
              <Input
                id="invoice-date-to"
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
                <th className="px-6 py-3 font-medium">INVOICE</th>
                <th className="px-6 py-3 font-medium">ORDER</th>
                <th className="px-6 py-3 font-medium">CUSTOMER</th>
                <th className="px-6 py-3 font-medium">TOTAL</th>
                <th className="px-6 py-3 font-medium">BALANCE</th>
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
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="h-6 w-6" />
                      {hasFilters
                        ? "No invoices match these filters."
                        : "No invoices yet. Generate one from an order."}
                    </div>
                  </td>
                </tr>
              ) : (
                invoices.map((invoice, index) => (
                  <tr key={invoice.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <button
                        type="button"
                        className="font-mono text-xs font-medium text-primary hover:underline"
                        onClick={() => viewPdf(invoice)}
                      >
                        {invoice.code}
                      </button>
                      <div className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(invoice.issued_at)}
                        {invoice.created_by ? ` · ${invoice.created_by.name}` : ""}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-middle">
                      {canViewOrder ? (
                        <button
                          type="button"
                          className="font-mono text-xs font-medium hover:underline"
                          onClick={() => setViewingOrderId(invoice.order.id)}
                        >
                          {invoice.order.code}
                        </button>
                      ) : (
                        <span className="font-mono text-xs font-medium">{invoice.order.code}</span>
                      )}
                      {invoice.order.quotation && (
                        <div className="text-xs text-muted-foreground whitespace-nowrap">
                          from <QuotationLink quotation={invoice.order.quotation} />
                        </div>
                      )}
                      <div className="mt-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ORDER_STATUS_STYLES[invoice.order.status] || ""}`}>
                          {invoice.order.status_label}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="font-medium">{invoice.order.customer?.name ?? invoice.order.recipient_name}</div>
                      {invoice.order.customer?.code && (
                        <div className="text-xs text-muted-foreground font-mono">{invoice.order.customer.code}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap font-medium">{formatMoney(invoice.order.total)}</td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap">
                      {balanceOf(invoice) > 0 ? (
                        <span className="font-medium text-red-600 dark:text-red-400">{formatMoney(balanceOf(invoice))}</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[invoice.order.payment_status] || ""}`}>
                          {invoice.order.payment_status_label}
                        </span>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">{invoice.order.payment_method_label}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors"
                          onClick={() => viewPdf(invoice)}
                          disabled={busy?.id === invoice.id}
                          title="View Invoice"
                        >
                          {busy?.id === invoice.id && busy.action === "view" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-violet-600 hover:text-violet-700 hover:bg-violet-50 dark:hover:bg-violet-900/30 border border-border hover:border-violet-200 dark:hover:border-violet-800 rounded-lg transition-colors"
                          onClick={() => downloadPdf(invoice)}
                          disabled={busy?.id === invoice.id}
                          title="Download PDF"
                        >
                          {busy?.id === invoice.id && busy.action === "download" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </Button>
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
        onChanged={() => fetchInvoices({ page: currentPage, per_page: perPage })}
      />
    </div>
  );
}
