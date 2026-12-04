import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Search, Loader2, X, Building2, Package, ArrowDownUp, History, Layers } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { format } from "date-fns";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import {
  BATCH_STATUS_OPEN,
  MOVEMENT_ADJUSTMENT,
  MOVEMENT_STOCK_IN,
  PRODUCT_SOURCE_FILTERS,
  ProductBatch,
  ProductVariant,
  StockMovement,
  batchSource,
  formatMoney,
  formatQty,
  selectClass,
  variantTitle,
} from "./catalogue";
import ProductSourceBadges from "./ProductSourceBadges";
import BatchesDialog from "./BatchesDialog";

interface AdjustForm {
  type: string;
  direction: "add" | "remove";
  quantity: string;
  unitCost: string;
  remarks: string;
  // The batch an adjustment moves: "" adds a new batch (or, removing, takes the oldest first)
  batchId: string;
}

const emptyAdjustForm: AdjustForm = {
  type: String(MOVEMENT_STOCK_IN),
  direction: "add",
  quantity: "",
  unitCost: "",
  remarks: "",
  batchId: "",
};

export default function Stock() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");

  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Adjust dialog
  const [adjustVariant, setAdjustVariant] = useState<ProductVariant | null>(null);
  const [adjustForm, setAdjustForm] = useState<AdjustForm>(emptyAdjustForm);
  const [adjustErrors, setAdjustErrors] = useState<Record<string, string>>({});
  const [adjustBatches, setAdjustBatches] = useState<ProductBatch[]>([]);
  const [adjustBatchesLoading, setAdjustBatchesLoading] = useState(false);

  // Batches dialog
  const [batchVariant, setBatchVariant] = useState<ProductVariant | null>(null);

  // History dialog
  const [historyVariant, setHistoryVariant] = useState<ProductVariant | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLastPage, setHistoryLastPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    if (!tenantId) {
      setVariants([]);
      setLoading(false);
      return;
    }
    fetchVariants({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, sourceFilter]);

  const fetchVariants = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (sourceFilter) params[PRODUCT_SOURCE_FILTERS[sourceFilter].param] = 1;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/product-variants", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setVariants(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setVariants(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch stock", err);
      toast.error(errorMessage(err, "Failed to load stock"));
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
    fetchVariants({ page: 1, per_page: perPage });
  };

  const handleClearSearch = () => {
    setSearch("");
    setSourceFilter("");
    setCurrentPage(1);
    if (!sourceFilter) fetchVariants({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchVariants({ page: currentPage, per_page: perPage });

  // ---- Adjust ----
  const openAdjust = async (variant: ProductVariant) => {
    setAdjustVariant(variant);
    setAdjustForm(emptyAdjustForm);
    setAdjustErrors({});
    setAdjustBatches([]);
    try {
      setAdjustBatchesLoading(true);
      const res = await api.get("/product-batches", {
        params: { product_variant_id: variant.id, status: BATCH_STATUS_OPEN, per_page: 100 },
      });
      setAdjustBatches(res.data?.data?.data || []);
    } catch (err) {
      console.error("Failed to fetch batches", err);
    } finally {
      setAdjustBatchesLoading(false);
    }
  };

  const isStockIn = Number(adjustForm.type) === MOVEMENT_STOCK_IN;
  const isRemoving = !isStockIn && adjustForm.direction === "remove";
  const pickedBatch = adjustBatches.find((b) => String(b.id) === adjustForm.batchId) ?? null;

  // Removing defaults to the oldest batch; adding defaults to a new batch
  const changeAdjust = (changes: Partial<AdjustForm>) => {
    const next = { ...adjustForm, ...changes };
    const removing = Number(next.type) === MOVEMENT_ADJUSTMENT && next.direction === "remove";
    if (changes.type !== undefined || changes.direction !== undefined) {
      next.batchId = removing && adjustBatches.length > 0 ? String(adjustBatches[0].id) : "";
    }
    setAdjustForm(next);
  };

  const batchLabel = (batch: ProductBatch) =>
    `${batch.code} · ${formatQty(batch.quantity_left)} left`
    + (canViewCost && Number(batch.unit_cost) > 0 ? ` · ${formatMoney(batch.unit_cost)}` : "")
    + ` · ${batchSource(batch)}`;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustVariant) return;

    const errors: Record<string, string> = {};
    if (!adjustForm.quantity || Number(adjustForm.quantity) <= 0) errors.quantity = "Enter a quantity above zero";
    if (isStockIn && adjustForm.unitCost !== "" && Number(adjustForm.unitCost) < 0) errors.unit_cost = "The unit cost can't be negative";
    if (isRemoving && pickedBatch && Number(adjustForm.quantity) > Number(pickedBatch.quantity_left)) {
      errors.quantity = `Only ${formatQty(pickedBatch.quantity_left)} left in ${pickedBatch.code}`;
    }
    setAdjustErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const quantity = Number(adjustForm.quantity);
    const payload: Record<string, string | number | null> = {
      product_variant_id: adjustVariant.id,
      type: Number(adjustForm.type),
      quantity: !isStockIn && adjustForm.direction === "remove" ? -quantity : quantity,
      unit_cost: isStockIn && adjustForm.unitCost !== "" ? Number(adjustForm.unitCost) : null,
      product_batch_id: !isStockIn && adjustForm.batchId ? Number(adjustForm.batchId) : null,
      remarks: adjustForm.remarks.trim() || null,
    };

    try {
      setSubmitLoading(true);
      await api.post("/stock-movements", payload);
      toast.success("Stock updated successfully");
      setAdjustVariant(null);
      refetch();
    } catch (err) {
      console.error("Failed to update stock", err);
      toast.error(errorMessage(err, "Failed to update stock"));
      setAdjustErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  // ---- History ----
  const loadHistory = async (variant: ProductVariant, page: number) => {
    try {
      setHistoryLoading(true);
      const res = await api.get("/stock-movements", {
        params: { product_variant_id: variant.id, page, per_page: 15 },
      });
      const dataPayload = res.data?.data;
      const rows: StockMovement[] = dataPayload?.data || [];
      setMovements((prev) => (page === 1 ? rows : [...prev, ...rows]));
      setHistoryPage(page);
      setHistoryLastPage(dataPayload?.last_page || 1);
    } catch (err) {
      console.error("Failed to fetch stock history", err);
      toast.error(errorMessage(err, "Failed to load stock history"));
    } finally {
      setHistoryLoading(false);
    }
  };

  const openHistory = (variant: ProductVariant) => {
    setHistoryVariant(variant);
    setMovements([]);
    loadHistory(variant, 1);
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Stock</h1>
        <p className="text-sm text-muted-foreground">Stock on hand per variant, kept in batches at their own cost. Record stock-ins and adjustments.</p>
      </div>
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its stock.</p>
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
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                SKU, Product Code or Name
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by SKU, product code or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[180px]">
              <Label htmlFor="filter-source" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Source
              </Label>
              <select
                id="filter-source"
                value={sourceFilter}
                onChange={(e) => { setSourceFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All Products</option>
                {Object.entries(PRODUCT_SOURCE_FILTERS).map(([value, { label }]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {(search || sourceFilter) && (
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
                <th className="px-6 py-3 font-medium">SKU</th>
                <th className="px-6 py-3 font-medium">PRODUCT</th>
                <th className="px-6 py-3 font-medium">TYPE</th>
                <th className="px-6 py-3 font-medium text-right">ON HAND</th>
                {canViewCost && <th className="px-6 py-3 font-medium text-right">AVG COST</th>}
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={canViewCost ? 7 : 6} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : variants.length === 0 ? (
                <tr>
                  <td colSpan={canViewCost ? 7 : 6} className="px-6 py-8 text-center text-muted-foreground">
                    No variants found.
                  </td>
                </tr>
              ) : (
                variants.map((variant, index) => {
                  const stock = Number(variant.stock_quantity);
                  return (
                    <tr key={variant.id} className={`hover:bg-muted/30 transition-colors ${variant.is_active ? "" : "opacity-60"}`}>
                      <td className="px-6 py-4 text-muted-foreground align-middle">
                        {(currentPage - 1) * perPage + index + 1}
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-muted-foreground align-middle">{variant.sku}</td>
                      <td className="px-6 py-4 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
                            {variant.image_url ? (
                              <img src={variant.image_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div>
                            <div className="font-medium">{variant.product?.name}</div>
                            {variant.name && <div className="text-xs text-muted-foreground">{variant.name}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle">
                        {variant.product && <ProductSourceBadges product={variant.product} />}
                      </td>
                      <td className={`px-6 py-4 align-middle text-right whitespace-nowrap font-medium ${stock <= 0 ? "text-red-600 dark:text-red-400" : ""}`}>
                        {formatQty(stock)} {variant.product?.unit}
                      </td>
                      {canViewCost && (
                        <td className="px-6 py-4 align-middle text-right whitespace-nowrap text-muted-foreground">
                          {Number(variant.average_cost) > 0 ? formatMoney(variant.average_cost) : "-"}
                        </td>
                      )}
                      <td className="px-6 py-4 text-right align-middle">
                        <div className="flex items-center justify-end gap-2">
                          <PermissionGuard requires="create stock movement">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                              onClick={() => openAdjust(variant)}
                              title="Update Stock"
                            >
                              <ArrowDownUp className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                          <PermissionGuard requires="view stock movement">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-purple-500 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/30 border border-border hover:border-purple-200 dark:hover:border-purple-800 rounded-lg transition-colors"
                              onClick={() => setBatchVariant(variant)}
                              title="Batches"
                            >
                              <Layers className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                          <PermissionGuard requires="view stock movement">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-500 hover:text-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 border border-border rounded-lg transition-colors"
                              onClick={() => openHistory(variant)}
                              title="Stock History"
                            >
                              <History className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        </div>
                      </td>
                    </tr>
                  );
                })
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

      {/* Update Stock Dialog */}
      <Dialog open={adjustVariant !== null} onOpenChange={(open) => !open && setAdjustVariant(null)}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Update Stock</DialogTitle>
          </DialogHeader>
          {adjustVariant && (
            <form onSubmit={handleAdjustSubmit} className="space-y-4 pt-4">
              <div className="rounded-lg bg-muted/40 px-4 py-3 text-sm">
                <div className="font-medium">{variantTitle(adjustVariant)}</div>
                <div className="text-xs text-muted-foreground">
                  {adjustVariant.sku} · On hand {formatQty(adjustVariant.stock_quantity)} {adjustVariant.product?.unit}
                  {canViewCost && Number(adjustVariant.average_cost) > 0 && ` · Avg cost ${formatMoney(adjustVariant.average_cost)}`}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="adjust-type">Type <span className="text-red-500">*</span></Label>
                  <select
                    id="adjust-type"
                    value={adjustForm.type}
                    onChange={(e) => changeAdjust({ type: e.target.value })}
                    className={`${selectClass} border-input`}
                  >
                    <option value={MOVEMENT_STOCK_IN}>Stock In (received)</option>
                    <option value={MOVEMENT_ADJUSTMENT}>Adjustment (count, damage, loss)</option>
                  </select>
                </div>

                {!isStockIn && (
                  <div className="space-y-2">
                    <Label htmlFor="adjust-direction">Direction <span className="text-red-500">*</span></Label>
                    <select
                      id="adjust-direction"
                      value={adjustForm.direction}
                      onChange={(e) => changeAdjust({ direction: e.target.value as "add" | "remove" })}
                      className={`${selectClass} border-input`}
                    >
                      <option value="add">Add to stock</option>
                      <option value="remove">Remove from stock</option>
                    </select>
                  </div>
                )}

                {!isStockIn && (
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="adjust-batch">Batch</Label>
                    <select
                      id="adjust-batch"
                      value={adjustForm.batchId}
                      onChange={(e) => setAdjustForm({ ...adjustForm, batchId: e.target.value })}
                      disabled={adjustBatchesLoading}
                      className={`${selectClass} ${adjustErrors.product_batch_id ? "border-red-500" : "border-input"}`}
                    >
                      <option value="">{isRemoving ? "Oldest first (automatic)" : "New batch"}</option>
                      {adjustBatches.map((batch) => (
                        <option key={batch.id} value={batch.id}>{batchLabel(batch)}</option>
                      ))}
                    </select>
                    {adjustErrors.product_batch_id ? (
                      <p className="text-xs text-destructive">{adjustErrors.product_batch_id}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {isRemoving
                          ? "The stock is taken out of this batch, at its cost."
                          : adjustForm.batchId
                            ? "The stock goes back into this batch, at its cost."
                            : "Found stock starts a new batch at the average cost."}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="adjust-quantity">
                    Quantity ({adjustVariant.product?.unit}) <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="adjust-quantity"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={adjustForm.quantity}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                    className={adjustErrors.quantity ? "border-red-500 focus-visible:ring-red-500" : ""}
                  />
                  {adjustErrors.quantity && <p className="text-xs text-destructive">{adjustErrors.quantity}</p>}
                </div>

                {isStockIn && canViewCost && (
                  <div className="space-y-2">
                    <Label htmlFor="adjust-unit-cost">Unit Cost</Label>
                    <Input
                      id="adjust-unit-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={adjustForm.unitCost}
                      onChange={(e) => setAdjustForm({ ...adjustForm, unitCost: e.target.value })}
                      className={adjustErrors.unit_cost ? "border-red-500 focus-visible:ring-red-500" : ""}
                    />
                    {adjustErrors.unit_cost ? (
                      <p className="text-xs text-destructive">{adjustErrors.unit_cost}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Starts a new batch at this cost. Leave empty to use the average cost.</p>
                    )}
                  </div>
                )}

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="adjust-remarks">Remarks</Label>
                  <Textarea
                    id="adjust-remarks"
                    placeholder={isStockIn ? "e.g. Received from supplier" : "e.g. 2 damaged in transit"}
                    value={adjustForm.remarks}
                    onChange={(e) => setAdjustForm({ ...adjustForm, remarks: e.target.value })}
                    className={adjustErrors.remarks ? "border-red-500 focus-visible:ring-red-500" : ""}
                  />
                  {adjustErrors.remarks && <p className="text-xs text-destructive">{adjustErrors.remarks}</p>}
                </div>
              </div>

              <DialogFooter className="pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setAdjustVariant(null)} disabled={submitLoading}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitLoading}>
                  {submitLoading ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    "Update Stock"
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <BatchesDialog
        key={batchVariant?.id ?? 0}
        variant={batchVariant}
        onClose={() => setBatchVariant(null)}
        onChanged={refetch}
      />

      {/* Stock History Dialog */}
      <Dialog open={historyVariant !== null} onOpenChange={(open) => !open && setHistoryVariant(null)}>
        <DialogContent className="sm:max-w-[850px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Stock History</DialogTitle>
          </DialogHeader>
          {historyVariant && (
            <div className="space-y-4 pt-2">
              <div className="rounded-lg bg-muted/40 px-4 py-3 text-sm">
                <div className="font-medium">{variantTitle(historyVariant)}</div>
                <div className="text-xs text-muted-foreground">{historyVariant.sku}</div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-4 py-2 font-medium">DATE</th>
                      <th className="px-4 py-2 font-medium">TYPE</th>
                      <th className="px-4 py-2 font-medium">BATCH</th>
                      <th className="px-4 py-2 font-medium text-right">QTY</th>
                      <th className="px-4 py-2 font-medium text-right">BALANCE</th>
                      {canViewCost && <th className="px-4 py-2 font-medium text-right">UNIT COST</th>}
                      <th className="px-4 py-2 font-medium">REMARKS</th>
                      <th className="px-4 py-2 font-medium">BY</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {movements.map((movement) => {
                      const quantity = Number(movement.quantity);
                      return (
                        <tr key={movement.id}>
                          <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                            {format(new Date(movement.created_at), "MMM dd, yyyy HH:mm")}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">{movement.type_label}</td>
                          <td className="px-4 py-2 whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {movement.product_batch?.code ?? "-"}
                          </td>
                          <td className={`px-4 py-2 text-right font-medium whitespace-nowrap ${
                            quantity > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                          }`}>
                            {quantity > 0 ? "+" : ""}{formatQty(quantity)}
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">{formatQty(movement.balance_after)}</td>
                          {canViewCost && (
                            <td className="px-4 py-2 text-right whitespace-nowrap text-muted-foreground">
                              {movement.unit_cost !== null && Number(movement.unit_cost) > 0 ? formatMoney(movement.unit_cost) : "-"}
                            </td>
                          )}
                          <td className="px-4 py-2 text-muted-foreground max-w-[200px] truncate" title={movement.remarks || ""}>
                            {movement.remarks || "-"}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">{movement.created_by?.name || "-"}</td>
                        </tr>
                      );
                    })}
                    {!historyLoading && movements.length === 0 && (
                      <tr>
                        <td colSpan={canViewCost ? 8 : 7} className="px-4 py-6 text-center text-muted-foreground">No stock movements yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {historyLoading ? (
                <div className="text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
                </div>
              ) : historyPage < historyLastPage && (
                <div className="text-center">
                  <Button variant="outline" size="sm" onClick={() => loadHistory(historyVariant, historyPage + 1)}>
                    Load more
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
